import { prisma } from '../config/prisma.js';
import { AppError } from '../utils/AppError.js';
import { paginate } from '../utils/pagination.js';

const BLOCKING_BOOKING_STATUSES = ['PENDING', 'CONFIRMED'];
const withRoomType = { roomType: true };

async function assertRoomTypeExists(roomTypeId) {
  if (roomTypeId === undefined) {
    return;
  }

  const roomType = await prisma.roomType.findUnique({
    where: { id: roomTypeId },
    select: { id: true },
  });

  if (!roomType) {
    throw AppError.validation([{ field: 'roomTypeId', message: 'Room type does not exist' }]);
  }
}

export function listRooms({
  page,
  limit,
  roomTypeId,
  minPrice,
  maxPrice,
  capacity,
  checkIn,
  checkOut,
}) {
  return paginate(prisma.room, {
    page,
    limit,
    where: {
      roomTypeId,
      capacity: capacity === undefined ? undefined : { gte: capacity },
      pricePerNight: { gte: minPrice, lte: maxPrice },
      bookings:
        checkIn === undefined
          ? undefined
          : {
              none: {
                status: { in: BLOCKING_BOOKING_STATUSES },
                checkIn: { lt: checkOut },
                checkOut: { gt: checkIn },
              },
            },
    },
    include: withRoomType,
    orderBy: { number: 'asc' },
  });
}

export async function getRoom(id) {
  const room = await prisma.room.findUnique({ where: { id }, include: withRoomType });

  if (!room) {
    throw AppError.notFound(`Room with id ${id} not found`);
  }

  return room;
}

export async function createRoom(data) {
  await assertRoomTypeExists(data.roomTypeId);
  return prisma.room.create({ data, include: withRoomType });
}

export async function updateRoom(id, data) {
  await assertRoomTypeExists(data.roomTypeId);
  return prisma.room.update({ where: { id }, data, include: withRoomType });
}

export async function deleteRoom(id) {
  const bookingsCount = await prisma.booking.count({ where: { roomId: id } });

  if (bookingsCount > 0) {
    throw AppError.conflict(
      `Cannot delete room: it has ${bookingsCount} booking(s). Set isActive to false instead`,
    );
  }

  await prisma.room.delete({ where: { id } });
}
