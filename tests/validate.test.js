import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import request from 'supertest';
import { z } from 'zod';
import { errorHandler } from '../src/middleware/errorHandler.js';
import { validate } from '../src/middleware/validate.js';
import {
  dateSchema,
  idParamsSchema,
  paginationQuerySchema,
  toPatchSchema,
} from '../src/validators/common.validator.js';

const roomSchema = z.object({
  number: z.string().min(1),
  pricePerNight: z.number().positive(),
});

const app = express();
app.use(express.json());

app.get('/items', validate({ query: paginationQuerySchema }), (req, res) => res.json(req.query));
app.get('/items/:id', validate({ params: idParamsSchema }), (req, res) => res.json(req.params));
app.get('/dates', validate({ query: z.object({ from: dateSchema }) }), (req, res) =>
  res.json(req.query),
);
app.post('/rooms', validate({ body: roomSchema }), (req, res) => res.status(201).json(req.body));
app.patch(
  '/rooms/:id',
  validate({ params: idParamsSchema, body: toPatchSchema(roomSchema) }),
  (req, res) => res.json(req.body),
);
app.use(errorHandler);

function fieldsOf(response) {
  return response.body.error.details.map((detail) => detail.field);
}

describe('pagination', () => {
  it('applies default values', async () => {
    const res = await request(app).get('/items');
    assert.equal(res.status, 200);
    assert.deepEqual(res.body, { page: 1, limit: 10 });
  });

  it('converts valid values to numbers', async () => {
    const res = await request(app).get('/items?page=2&limit=50');
    assert.equal(res.status, 200);
    assert.deepEqual(res.body, { page: 2, limit: 50 });
  });

  it('rejects limit above 50', async () => {
    const res = await request(app).get('/items?limit=51');
    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'VALIDATION_ERROR');
    assert.deepEqual(fieldsOf(res), ['limit']);
  });

  it('rejects a non-numeric page', async () => {
    const res = await request(app).get('/items?page=abc');
    assert.equal(res.status, 400);
    assert.deepEqual(fieldsOf(res), ['page']);
  });
});

describe('id param', () => {
  it('converts a valid id to a number', async () => {
    const res = await request(app).get('/items/5');
    assert.equal(res.status, 200);
    assert.deepEqual(res.body, { id: 5 });
  });

  it('rejects a string id', async () => {
    const res = await request(app).get('/items/abc');
    assert.equal(res.status, 400);
    assert.deepEqual(fieldsOf(res), ['id']);
  });

  it('rejects zero and negative ids', async () => {
    assert.equal((await request(app).get('/items/0')).status, 400);
    assert.equal((await request(app).get('/items/-5')).status, 400);
  });
});

describe('request body', () => {
  it('rejects a string instead of a number', async () => {
    const res = await request(app).post('/rooms').send({ number: '101', pricePerNight: '100' });
    assert.equal(res.status, 400);
    assert.deepEqual(fieldsOf(res), ['pricePerNight']);
  });

  it('rejects a negative price', async () => {
    const res = await request(app).post('/rooms').send({ number: '101', pricePerNight: -5 });
    assert.equal(res.status, 400);
    assert.deepEqual(fieldsOf(res), ['pricePerNight']);
  });

  it('removes unknown fields', async () => {
    const res = await request(app)
      .post('/rooms')
      .send({ number: '101', pricePerNight: 100, role: 'ADMIN' });
    assert.equal(res.status, 201);
    assert.deepEqual(res.body, { number: '101', pricePerNight: 100 });
  });

  it('reports all invalid fields at once', async () => {
    const res = await request(app).post('/rooms').send({});
    assert.equal(res.status, 400);
    assert.deepEqual(fieldsOf(res), ['number', 'pricePerNight']);
  });
});

describe('PATCH schema', () => {
  it('rejects an empty body', async () => {
    const res = await request(app).patch('/rooms/1').send({});
    assert.equal(res.status, 400);
    assert.deepEqual(fieldsOf(res), ['body']);
  });

  it('rejects a body with only unknown fields', async () => {
    const res = await request(app).patch('/rooms/1').send({ foo: 1 });
    assert.equal(res.status, 400);
  });

  it('accepts a partial body', async () => {
    const res = await request(app).patch('/rooms/1').send({ pricePerNight: 200 });
    assert.equal(res.status, 200);
    assert.deepEqual(res.body, { pricePerNight: 200 });
  });
});

describe('date schema', () => {
  it('accepts a valid YYYY-MM-DD date', async () => {
    const res = await request(app).get('/dates?from=2026-12-10');
    assert.equal(res.status, 200);
    assert.equal(res.body.from, '2026-12-10T00:00:00.000Z');
  });

  it('rejects a date that does not exist', async () => {
    const res = await request(app).get('/dates?from=2026-02-31');
    assert.equal(res.status, 400);
    assert.deepEqual(fieldsOf(res), ['from']);
  });

  it('rejects a wrong format', async () => {
    const res = await request(app).get('/dates?from=10.12.2026');
    assert.equal(res.status, 400);
    assert.deepEqual(fieldsOf(res), ['from']);
  });
});
