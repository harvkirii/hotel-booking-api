import { prisma } from '../config/prisma.js';
import { AppError } from '../utils/AppError.js';

export function listRoomTypes() {
  return prisma.roomType.findMany({ orderBy: { id: 'asc' } });
}

export async function getRoomType(id) {
  const roomType = await prisma.roomType.findUnique({ where: { id } });

  if (!roomType) {
    throw AppError.notFound(`Room type with id ${id} not found`);
  }

  return roomType;
}

export function createRoomType(data) {
  return prisma.roomType.create({ data });
}

export function updateRoomType(id, data) {
  return prisma.roomType.update({ where: { id }, data });
}

export async function deleteRoomType(id) {
  const roomsCount = await prisma.room.count({ where: { roomTypeId: id } });

  if (roomsCount > 0) {
    throw AppError.conflict(`Cannot delete room type: it is used by ${roomsCount} room(s)`);
  }

  await prisma.roomType.delete({ where: { id } });
}
