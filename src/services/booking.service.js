import { prisma } from '../config/prisma.js';
import { AppError } from '../utils/AppError.js';
import { buildPaginationMeta } from '../utils/pagination.js';

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const MAX_NIGHTS = 30;
const BLOCKING_STATUSES = ['PENDING', 'CONFIRMED'];
const USER_EDITABLE_STATUSES = ['PENDING', 'CONFIRMED'];
const TRANSACTION_OPTIONS = { isolationLevel: 'Serializable' };

const bookingInclude = {
  room: { include: { roomType: true } },
  user: { select: { id: true, name: true, email: true } },
};

function startOfTodayUtc() {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

function countNights(checkIn, checkOut) {
  return Math.round((checkOut - checkIn) / MS_PER_DAY);
}

function calculateTotalPrice(pricePerNight, checkIn, checkOut) {
  return pricePerNight.mul(countNights(checkIn, checkOut));
}

function assertStayRules({ checkIn, checkOut, checkInChanged }) {
  const details = [];

  if (checkInChanged && checkIn < startOfTodayUtc()) {
    details.push({ field: 'checkIn', message: 'checkIn must not be in the past' });
  }

  if (checkOut <= checkIn) {
    details.push({ field: 'checkOut', message: 'checkOut must be later than checkIn' });
  } else if (countNights(checkIn, checkOut) > MAX_NIGHTS) {
    details.push({ field: 'checkOut', message: `Stay must not exceed ${MAX_NIGHTS} nights` });
  }

  if (details.length > 0) {
    throw AppError.validation(details);
  }
}

function assertCapacity(room, guestsCount) {
  if (guestsCount > room.capacity) {
    throw AppError.validation([
      { field: 'guestsCount', message: `Room ${room.number} fits at most ${room.capacity} guests` },
    ]);
  }
}

async function assertNoOverlap(tx, { roomId, checkIn, checkOut, excludeBookingId }) {
  const overlapping = await tx.booking.findFirst({
    where: {
      roomId,
      id: excludeBookingId === undefined ? undefined : { not: excludeBookingId },
      status: { in: BLOCKING_STATUSES },
      checkIn: { lt: checkOut },
      checkOut: { gt: checkIn },
    },
    select: { id: true },
  });

  if (overlapping) {
    throw AppError.conflict('Room is already booked for the selected dates');
  }
}

function assertCanAccess(booking, currentUser) {
  if (currentUser.role !== 'ADMIN' && booking.userId !== currentUser.id) {
    throw AppError.forbidden();
  }
}

function assertUserCanUpdate(booking, data) {
  if (!USER_EDITABLE_STATUSES.includes(booking.status)) {
    throw AppError.forbidden(
      `Booking with status ${booking.status} can be changed only by an administrator`,
    );
  }

  if (data.status !== undefined && data.status !== 'CANCELLED') {
    throw AppError.forbidden('Only an administrator can set this status');
  }
}

async function findBookingOrThrow(id, db = prisma) {
  const booking = await db.booking.findUnique({ where: { id }, include: bookingInclude });

  if (!booking) {
    throw AppError.notFound(`Booking with id ${id} not found`);
  }

  return booking;
}

export async function listBookings(currentUser, { page, limit, status, roomId, dateFrom, dateTo }) {
  const where = {
    userId: currentUser.role === 'ADMIN' ? undefined : currentUser.id,
    status,
    roomId,
    checkIn: { gte: dateFrom, lte: dateTo },
  };

  const [data, total] = await prisma.$transaction([
    prisma.booking.findMany({
      where,
      include: bookingInclude,
      orderBy: [{ checkIn: 'desc' }, { id: 'desc' }],
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.booking.count({ where }),
  ]);

  return { data, meta: buildPaginationMeta({ page, limit, total }) };
}

export async function getBooking(id, currentUser) {
  const booking = await findBookingOrThrow(id);
  assertCanAccess(booking, currentUser);
  return booking;
}

export async function createBooking(userId, { roomId, checkIn, checkOut, guestsCount }) {
  assertStayRules({ checkIn, checkOut, checkInChanged: true });

  return prisma.$transaction(async (tx) => {
    const room = await tx.room.findUnique({ where: { id: roomId } });

    if (!room) {
      throw AppError.validation([{ field: 'roomId', message: 'Room does not exist' }]);
    }

    if (!room.isActive) {
      throw AppError.conflict('Room is not available for booking');
    }

    assertCapacity(room, guestsCount);
    await assertNoOverlap(tx, { roomId, checkIn, checkOut });

    return tx.booking.create({
      data: {
        userId,
        roomId,
        checkIn,
        checkOut,
        guestsCount,
        totalPrice: calculateTotalPrice(room.pricePerNight, checkIn, checkOut),
      },
      include: bookingInclude,
    });
  }, TRANSACTION_OPTIONS);
}

export async function updateBooking(id, currentUser, data) {
  return prisma.$transaction(async (tx) => {
    const booking = await findBookingOrThrow(id, tx);
    assertCanAccess(booking, currentUser);

    if (currentUser.role !== 'ADMIN') {
      assertUserCanUpdate(booking, data);
    }

    const checkIn = data.checkIn ?? booking.checkIn;
    const checkOut = data.checkOut ?? booking.checkOut;
    const status = data.status ?? booking.status;
    const datesChanged = data.checkIn !== undefined || data.checkOut !== undefined;
    const checkInChanged =
      data.checkIn !== undefined && data.checkIn.getTime() !== booking.checkIn.getTime();

    if (datesChanged) {
      assertStayRules({ checkIn, checkOut, checkInChanged });
    }

    if (data.guestsCount !== undefined) {
      assertCapacity(booking.room, data.guestsCount);
    }

    const becomesBlocking = BLOCKING_STATUSES.includes(status);
    const wasBlocking = BLOCKING_STATUSES.includes(booking.status);

    if (becomesBlocking && (datesChanged || !wasBlocking)) {
      await assertNoOverlap(tx, {
        roomId: booking.roomId,
        checkIn,
        checkOut,
        excludeBookingId: id,
      });
    }

    return tx.booking.update({
      where: { id },
      data: {
        checkIn,
        checkOut,
        status,
        guestsCount: data.guestsCount,
        totalPrice: datesChanged
          ? calculateTotalPrice(booking.room.pricePerNight, checkIn, checkOut)
          : undefined,
      },
      include: bookingInclude,
    });
  }, TRANSACTION_OPTIONS);
}

export async function deleteBooking(id, currentUser) {
  const booking = await findBookingOrThrow(id);
  assertCanAccess(booking, currentUser);
  await prisma.booking.delete({ where: { id } });
}
