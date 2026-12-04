import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { api, bearer, disconnect, loginAdmin } from './helpers/api.js';

after(disconnect);

describe('room types', () => {
  let adminToken;
  let roomTypes;

  before(async () => {
    adminToken = await loginAdmin();
    roomTypes = (await api.get('/api/room-types')).body.data;
  });

  it('lists room types publicly', async () => {
    const names = roomTypes.map((roomType) => roomType.name);

    assert.ok(names.includes('Standard'));
    assert.ok(names.includes('Deluxe'));
    assert.ok(names.includes('Suite'));
  });

  it('lets an administrator create and delete an unused room type', async () => {
    const created = await api
      .post('/api/room-types')
      .set(bearer(adminToken))
      .send({ name: `Type-${randomUUID().slice(0, 8)}` });
    assert.equal(created.status, 201);

    const removed = await api
      .delete(`/api/room-types/${created.body.data.id}`)
      .set(bearer(adminToken));
    assert.equal(removed.status, 200);
  });

  it('returns 409 when deleting a room type that is in use', async () => {
    const standard = roomTypes.find((roomType) => roomType.name === 'Standard');
    const res = await api.delete(`/api/room-types/${standard.id}`).set(bearer(adminToken));

    assert.equal(res.status, 409);
    assert.match(res.body.error.message, /used by/);
  });
});

describe('GET /api/rooms', () => {
  it('returns paginated rooms with roomType included', async () => {
    const res = await api.get('/api/rooms');

    assert.equal(res.status, 200);
    assert.ok(res.body.data.length > 0 && res.body.data.length <= 10);
    for (const room of res.body.data) {
      assert.equal(room.roomType.id, room.roomTypeId);
      assert.ok(room.roomType.name);
    }
    assert.equal(res.body.meta.page, 1);
    assert.equal(res.body.meta.limit, 10);
    assert.ok(res.body.meta.total >= 10);
    assert.equal(res.body.meta.totalPages, Math.ceil(res.body.meta.total / 10));
  });

  it('filters by roomTypeId', async () => {
    const roomTypes = (await api.get('/api/room-types')).body.data;
    const suite = roomTypes.find((roomType) => roomType.name === 'Suite');
    const res = await api.get(`/api/rooms?roomTypeId=${suite.id}&limit=50`);

    assert.equal(res.status, 200);
    assert.ok(res.body.data.length >= 2);
    assert.ok(res.body.data.every((room) => room.roomType.name === 'Suite'));
  });

  it('filters by price range and capacity', async () => {
    const byPrice = await api.get('/api/rooms?minPrice=28000&maxPrice=32000&limit=50');
    assert.ok(byPrice.body.data.length > 0);
    assert.ok(
      byPrice.body.data.every((room) => {
        const price = Number(room.pricePerNight);
        return price >= 28000 && price <= 32000;
      }),
    );

    const byCapacity = await api.get('/api/rooms?capacity=4&limit=50');
    assert.ok(byCapacity.body.data.length > 0);
    assert.ok(byCapacity.body.data.every((room) => room.capacity >= 4));
  });

  it('excludes rooms with overlapping PENDING/CONFIRMED bookings', async () => {
    const busy = await api.get('/api/rooms?checkIn=2026-12-11&checkOut=2026-12-13&limit=50');
    const free = await api.get('/api/rooms?checkIn=2026-12-14&checkOut=2026-12-16&limit=50');

    assert.ok(!busy.body.data.some((room) => room.number === '201'));
    assert.ok(free.body.data.some((room) => room.number === '201'));
  });

  it('returns 400 for invalid filters', async () => {
    const onlyCheckIn = await api.get('/api/rooms?checkIn=2026-12-11');
    const hugeLimit = await api.get('/api/rooms?limit=100');
    const negativePrice = await api.get('/api/rooms?minPrice=-5');

    assert.equal(onlyCheckIn.status, 400);
    assert.equal(hugeLimit.status, 400);
    assert.equal(negativePrice.status, 400);
  });
});

describe('GET /api/rooms/:id', () => {
  it('returns a room with its roomType', async () => {
    const list = await api.get('/api/rooms');
    const res = await api.get(`/api/rooms/${list.body.data[0].id}`);

    assert.equal(res.status, 200);
    assert.ok(res.body.data.roomType.name);
  });

  it('returns 404 for a missing room and 400 for a bad id', async () => {
    const missing = await api.get('/api/rooms/999999');
    const badId = await api.get('/api/rooms/abc');

    assert.equal(missing.status, 404);
    assert.equal(missing.body.error.code, 'NOT_FOUND');
    assert.equal(badId.status, 400);
  });
});

describe('admin room management', () => {
  let adminToken;
  let roomTypeId;
  let room;
  const number = `T${randomUUID().slice(0, 6)}`;

  before(async () => {
    adminToken = await loginAdmin();
    roomTypeId = (await api.get('/api/room-types')).body.data[0].id;
  });

  it('creates a room with its roomType', async () => {
    const res = await api
      .post('/api/rooms')
      .set(bearer(adminToken))
      .send({ number, floor: 4, capacity: 3, pricePerNight: 21000.5, roomTypeId });

    assert.equal(res.status, 201);
    assert.equal(res.body.data.number, number);
    assert.ok(res.body.data.roomType.name);
    room = res.body.data;
  });

  it('returns 409 for a duplicate room number', async () => {
    const res = await api
      .post('/api/rooms')
      .set(bearer(adminToken))
      .send({ number, floor: 4, capacity: 3, pricePerNight: 21000, roomTypeId });

    assert.equal(res.status, 409);
  });

  it('returns 400 for a negative price, a string price and an unknown room type', async () => {
    const base = { number: 'T-bad', floor: 1, capacity: 2, pricePerNight: 100, roomTypeId };
    const invalidBodies = [
      { ...base, pricePerNight: -5 },
      { ...base, pricePerNight: '100' },
      { ...base, roomTypeId: 999999 },
    ];

    for (const body of invalidBodies) {
      const res = await api.post('/api/rooms').set(bearer(adminToken)).send(body);
      assert.equal(res.status, 400);
    }
  });

  it('updates a room and rejects an empty PATCH', async () => {
    const updated = await api
      .patch(`/api/rooms/${room.id}`)
      .set(bearer(adminToken))
      .send({ pricePerNight: 23000 });
    const empty = await api.patch(`/api/rooms/${room.id}`).set(bearer(adminToken)).send({});

    assert.equal(updated.status, 200);
    assert.equal(Number(updated.body.data.pricePerNight), 23000);
    assert.equal(empty.status, 400);
  });

  it('returns 409 when deleting a room that has bookings', async () => {
    const list = await api.get('/api/rooms?limit=50');
    const bookedRoom = list.body.data.find((item) => item.number === '101');
    const res = await api.delete(`/api/rooms/${bookedRoom.id}`).set(bearer(adminToken));

    assert.equal(res.status, 409);
    assert.match(res.body.error.message, /booking/);
  });

  it('deletes a room without bookings, then returns 404', async () => {
    const removed = await api.delete(`/api/rooms/${room.id}`).set(bearer(adminToken));
    const again = await api.get(`/api/rooms/${room.id}`);

    assert.equal(removed.status, 200);
    assert.equal(again.status, 404);
  });
});
