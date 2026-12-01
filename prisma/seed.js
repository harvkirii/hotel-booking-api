import 'dotenv/config';
import argon2 from 'argon2';
import { prisma } from '../src/config/prisma.js';

const DEMO_USER_PASSWORD = 'User12345';
const MS_PER_DAY = 24 * 60 * 60 * 1000;

const roomTypes = [
  { name: 'Standard', description: 'Comfortable room with all essential amenities' },
  { name: 'Deluxe', description: 'Spacious room with a city view and a work area' },
  { name: 'Suite', description: 'Large suite with a separate living room' },
];

const rooms = [
  { number: '101', floor: 1, capacity: 2, pricePerNight: '15000.00', roomType: 'Standard' },
  { number: '102', floor: 1, capacity: 2, pricePerNight: '15000.00', roomType: 'Standard' },
  { number: '103', floor: 1, capacity: 2, pricePerNight: '16000.00', roomType: 'Standard' },
  { number: '104', floor: 1, capacity: 3, pricePerNight: '17000.00', roomType: 'Standard' },
  { number: '201', floor: 2, capacity: 2, pricePerNight: '28000.00', roomType: 'Deluxe' },
  { number: '202', floor: 2, capacity: 3, pricePerNight: '30000.00', roomType: 'Deluxe' },
  { number: '203', floor: 2, capacity: 3, pricePerNight: '30000.00', roomType: 'Deluxe' },
  { number: '204', floor: 2, capacity: 4, pricePerNight: '32000.00', roomType: 'Deluxe' },
  { number: '301', floor: 3, capacity: 4, pricePerNight: '55000.00', roomType: 'Suite' },
  { number: '302', floor: 3, capacity: 5, pricePerNight: '60000.00', roomType: 'Suite' },
];

const bookings = [
  {
    userEmail: 'anna@example.com',
    roomNumber: '101',
    checkIn: '2026-10-05',
    checkOut: '2026-10-08',
    guestsCount: 2,
    status: 'COMPLETED',
  },
  {
    userEmail: 'boris@example.com',
    roomNumber: '202',
    checkIn: '2026-11-20',
    checkOut: '2026-11-22',
    guestsCount: 3,
    status: 'CANCELLED',
  },
  {
    userEmail: 'anna@example.com',
    roomNumber: '201',
    checkIn: '2026-12-10',
    checkOut: '2026-12-14',
    guestsCount: 2,
    status: 'CONFIRMED',
  },
  {
    userEmail: 'boris@example.com',
    roomNumber: '301',
    checkIn: '2026-12-20',
    checkOut: '2026-12-27',
    guestsCount: 4,
    status: 'CONFIRMED',
  },
  {
    userEmail: 'boris@example.com',
    roomNumber: '102',
    checkIn: '2027-01-15',
    checkOut: '2027-01-17',
    guestsCount: 1,
    status: 'PENDING',
  },
];

function hashPassword(password) {
  return argon2.hash(password, { type: argon2.argon2id });
}

function getAdminCredentials() {
  const email = process.env.SEED_ADMIN_EMAIL;
  const password = process.env.SEED_ADMIN_PASSWORD;

  if (!email || !password) {
    throw new Error('SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD must be set in .env');
  }

  return { email, password };
}

async function seedUsers() {
  const admin = getAdminCredentials();
  const users = [
    { email: admin.email, name: 'Administrator', password: admin.password, role: 'ADMIN' },
    { email: 'anna@example.com', name: 'Anna', password: DEMO_USER_PASSWORD, role: 'USER' },
    { email: 'boris@example.com', name: 'Boris', password: DEMO_USER_PASSWORD, role: 'USER' },
  ];

  const idByEmail = new Map();

  for (const { email, name, password, role } of users) {
    const passwordHash = await hashPassword(password);
    const user = await prisma.user.upsert({
      where: { email },
      update: { name, passwordHash, role },
      create: { email, name, passwordHash, role },
    });
    idByEmail.set(email, user.id);
  }

  return idByEmail;
}

async function seedRoomTypes() {
  const idByName = new Map();

  for (const { name, description } of roomTypes) {
    const roomType = await prisma.roomType.upsert({
      where: { name },
      update: { description },
      create: { name, description },
    });
    idByName.set(name, roomType.id);
  }

  return idByName;
}

async function seedRooms(roomTypeIdByName) {
  const idByNumber = new Map();

  for (const { roomType, ...roomData } of rooms) {
    const data = { ...roomData, roomTypeId: roomTypeIdByName.get(roomType) };
    const room = await prisma.room.upsert({
      where: { number: roomData.number },
      update: data,
      create: data,
    });
    idByNumber.set(room.number, room.id);
  }

  return idByNumber;
}

async function seedBookings(userIdByEmail, roomIdByNumber) {
  for (const booking of bookings) {
    const userId = userIdByEmail.get(booking.userEmail);
    const roomId = roomIdByNumber.get(booking.roomNumber);
    const checkIn = new Date(booking.checkIn);
    const checkOut = new Date(booking.checkOut);
    const nights = (checkOut - checkIn) / MS_PER_DAY;

    const room = await prisma.room.findUniqueOrThrow({ where: { id: roomId } });
    const data = {
      guestsCount: booking.guestsCount,
      totalPrice: room.pricePerNight.mul(nights),
      status: booking.status,
    };

    const existing = await prisma.booking.findFirst({ where: { userId, roomId, checkIn } });

    if (existing) {
      await prisma.booking.update({ where: { id: existing.id }, data: { checkOut, ...data } });
    } else {
      await prisma.booking.create({ data: { userId, roomId, checkIn, checkOut, ...data } });
    }
  }
}

async function main() {
  const userIdByEmail = await seedUsers();
  const roomTypeIdByName = await seedRoomTypes();
  const roomIdByNumber = await seedRooms(roomTypeIdByName);
  await seedBookings(userIdByEmail, roomIdByNumber);

  console.log('Seed completed: 3 users, 3 room types, 10 rooms, 5 bookings');
}

try {
  await main();
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
