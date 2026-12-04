import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  api,
  bearer,
  createTestRoom,
  dateFromToday,
  disconnect,
  loginAdmin,
  registerUser,
} from './helpers/api.js';

after(disconnect);

const day = (offset) => dateFromToday(60 + offset);

describe('bookings', () => {
  let adminToken;
  let alice;
  let bob;
  let room;
  let booking;
  let adjacent;

  before(async () => {
    adminToken = await loginAdmin();
    alice = await registerUser('alice');
    bob = await registerUser('bob');
    room = await createTestRoom(adminToken, { capacity: 2, pricePerNight: 15000 });
  });

  const invalidCases = [
    ['checkIn in the past', { checkIn: dateFromToday(-1), checkOut: dateFromToday(1) }, 'checkIn'],
    ['checkOut not after checkIn', { checkIn: day(10), checkOut: day(10) }, 'checkOut'],
    ['a stay longer than 30 nights', { checkIn: day(100), checkOut: day(131) }, 'checkOut'],
    ['more guests than the room capacity', { guestsCount: 3 }, 'guestsCount'],
    ['an unknown room', { roomId: 999999 }, 'roomId'],
  ];

  for (const [name, overrides, field] of invalidCases) {
    it(`rejects ${name}`, async () => {
      const res = await api
        .post('/api/bookings')
        .set(bearer(alice.token))
        .send({
          roomId: room.id,
          checkIn: day(20),
          checkOut: day(22),
          guestsCount: 2,
          ...overrides,
        });

      assert.equal(res.status, 400);
      assert.ok(res.body.error.details.some((detail) => detail.field === field));
    });
  }

  it('creates a booking for the authenticated user and ignores forged fields', async () => {
    const res = await api
      .post('/api/bookings')
      .set(bearer(alice.token))
      .send({
        roomId: room.id,
        checkIn: day(0),
        checkOut: day(3),
        guestsCount: 2,
        userId: bob.id,
        totalPrice: 1,
        status: 'CONFIRMED',
      });

    assert.equal(res.status, 201);
    booking = res.body.data;
    assert.equal(booking.userId, alice.id);
    assert.equal(booking.status, 'PENDING');
    assert.equal(Number(booking.totalPrice), 45000);
    assert.ok(booking.room.roomType.name);
    assert.deepEqual(Object.keys(booking.user).sort(), ['email', 'id', 'name']);
  });

  it('returns 409 for overlapping dates, whoever books', async () => {
    const dates = { roomId: room.id, checkIn: day(2), checkOut: day(4), guestsCount: 1 };
    const byBob = await api.post('/api/bookings').set(bearer(bob.token)).send(dates);
    const byAlice = await api.post('/api/bookings').set(bearer(alice.token)).send(dates);

    assert.equal(byBob.status, 409);
    assert.equal(byBob.body.error.code, 'CONFLICT');
    assert.equal(byAlice.status, 409);
  });

  it('allows a booking that starts on the checkout day of another one', async () => {
    const res = await api
      .post('/api/bookings')
      .set(bearer(bob.token))
      .send({ roomId: room.id, checkIn: day(3), checkOut: day(5), guestsCount: 1 });

    assert.equal(res.status, 201);
    adjacent = res.body.data;
  });

  it('shows a user only their own bookings and an administrator all of them', async () => {
    const aliceList = await api.get('/api/bookings?limit=50').set(bearer(alice.token));
    const bobList = await api.get('/api/bookings?limit=50').set(bearer(bob.token));
    const adminList = await api.get('/api/bookings?limit=50').set(bearer(adminToken));

    assert.equal(aliceList.status, 200);
    assert.ok(aliceList.body.data.every((item) => item.userId === alice.id));
    assert.ok(aliceList.body.data.some((item) => item.id === booking.id));
    assert.ok(!bobList.body.data.some((item) => item.id === booking.id));
    assert.ok(bobList.body.data.some((item) => item.id === adjacent.id));
    assert.ok(adminList.body.data.some((item) => item.id === booking.id));
    assert.ok(adminList.body.data.some((item) => item.id === adjacent.id));
    assert.ok(!JSON.stringify(adminList.body).includes('passwordHash'));
  });

  it('lets the owner and an administrator read a booking, but not another user', async () => {
    const owner = await api.get(`/api/bookings/${booking.id}`).set(bearer(alice.token));
    const admin = await api.get(`/api/bookings/${booking.id}`).set(bearer(adminToken));
    const stranger = await api.get(`/api/bookings/${booking.id}`).set(bearer(bob.token));
    const missing = await api.get('/api/bookings/999999').set(bearer(alice.token));

    assert.equal(owner.status, 200);
    assert.ok(owner.body.data.room.roomType.name);
    assert.equal(admin.status, 200);
    assert.equal(stranger.status, 403);
    assert.equal(missing.status, 404);
  });

  it('does not let a user change someone else’s booking', async () => {
    const res = await api
      .patch(`/api/bookings/${booking.id}`)
      .set(bearer(bob.token))
      .send({ guestsCount: 1 });

    assert.equal(res.status, 403);
  });

  it('checks overlap again when dates change', async () => {
    const res = await api
      .patch(`/api/bookings/${booking.id}`)
      .set(bearer(alice.token))
      .send({ checkOut: day(4) });

    assert.equal(res.status, 409);
  });

  it('updates guests and recalculates totalPrice when dates change', async () => {
    const guests = await api
      .patch(`/api/bookings/${booking.id}`)
      .set(bearer(alice.token))
      .send({ guestsCount: 1 });
    const dates = await api
      .patch(`/api/bookings/${booking.id}`)
      .set(bearer(alice.token))
      .send({ checkOut: day(2) });

    assert.equal(guests.status, 200);
    assert.equal(guests.body.data.guestsCount, 1);
    assert.equal(dates.status, 200);
    assert.equal(Number(dates.body.data.totalPrice), 30000);
  });

  it('rejects a PATCH that contains only forged fields', async () => {
    const res = await api
      .patch(`/api/bookings/${booking.id}`)
      .set(bearer(alice.token))
      .send({ totalPrice: 1, userId: bob.id });

    assert.equal(res.status, 400);
  });

  it('lets a user cancel but not confirm, and an administrator change any status', async () => {
    const confirm = await api
      .patch(`/api/bookings/${booking.id}`)
      .set(bearer(alice.token))
      .send({ status: 'CONFIRMED' });
    const cancel = await api
      .patch(`/api/bookings/${booking.id}`)
      .set(bearer(alice.token))
      .send({ status: 'CANCELLED' });
    const afterCancel = await api
      .patch(`/api/bookings/${booking.id}`)
      .set(bearer(alice.token))
      .send({ guestsCount: 2 });
    const byAdmin = await api
      .patch(`/api/bookings/${booking.id}`)
      .set(bearer(adminToken))
      .send({ status: 'CONFIRMED' });

    assert.equal(confirm.status, 403);
    assert.equal(cancel.status, 200);
    assert.equal(cancel.body.data.status, 'CANCELLED');
    assert.equal(afterCancel.status, 403);
    assert.equal(byAdmin.status, 200);
    assert.equal(byAdmin.body.data.status, 'CONFIRMED');
  });

  it('deletes bookings only for the owner or an administrator', async () => {
    const stranger = await api.delete(`/api/bookings/${booking.id}`).set(bearer(bob.token));
    const owner = await api.delete(`/api/bookings/${booking.id}`).set(bearer(alice.token));
    const again = await api.delete(`/api/bookings/${booking.id}`).set(bearer(alice.token));
    const byAdmin = await api.delete(`/api/bookings/${adjacent.id}`).set(bearer(adminToken));

    assert.equal(stranger.status, 403);
    assert.equal(owner.status, 200);
    assert.deepEqual(owner.body, { message: 'Booking deleted' });
    assert.equal(again.status, 404);
    assert.equal(byAdmin.status, 200);
  });
});
