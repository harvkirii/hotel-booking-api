import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { app } from '../../src/app.js';
import { prisma } from '../../src/config/prisma.js';

export const api = request(app);

export const disconnect = () => prisma.$disconnect();

export const bearer = (token) => ({ Authorization: `Bearer ${token}` });

export const uniqueEmail = (prefix) => `${prefix}-${randomUUID().slice(0, 8)}@example.com`;

export function dateFromToday(days) {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export async function loginAs(email, password) {
  const res = await api.post('/api/auth/login').send({ email, password });
  return res.body.accessToken;
}

export function loginAdmin() {
  return loginAs(process.env.SEED_ADMIN_EMAIL, process.env.SEED_ADMIN_PASSWORD);
}

export async function registerUser(prefix) {
  const email = uniqueEmail(prefix);
  const password = 'Password123';
  const res = await api.post('/api/auth/register').send({ email, name: 'Test User', password });
  const token = await loginAs(email, password);

  return { id: res.body.user.id, email, password, token };
}

export async function createTestRoom(adminToken, overrides = {}) {
  const roomTypes = await api.get('/api/room-types');
  const res = await api
    .post('/api/rooms')
    .set(bearer(adminToken))
    .send({
      number: `T${randomUUID().slice(0, 6)}`,
      floor: 1,
      capacity: 2,
      pricePerNight: 15000,
      roomTypeId: roomTypes.body.data[0].id,
      ...overrides,
    });

  return res.body.data;
}
