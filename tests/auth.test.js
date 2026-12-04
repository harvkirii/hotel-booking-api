import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { prisma } from '../src/config/prisma.js';
import { api, bearer, disconnect, registerUser, uniqueEmail } from './helpers/api.js';

const PASSWORD = 'Password123';

after(disconnect);

describe('POST /api/auth/register', () => {
  const email = uniqueEmail('register');

  it('creates a USER, ignores role, normalizes email and hides passwordHash', async () => {
    const res = await api
      .post('/api/auth/register')
      .send({ email: email.toUpperCase(), name: 'Test', password: PASSWORD, role: 'ADMIN' });

    assert.equal(res.status, 201);
    assert.equal(res.body.user.email, email);
    assert.equal(res.body.user.role, 'USER');
    assert.ok(!('passwordHash' in res.body.user));

    const stored = await prisma.user.findUnique({ where: { email } });
    assert.equal(stored.role, 'USER');
    assert.ok(stored.passwordHash.startsWith('$argon2id$'));
  });

  it('returns 409 for a duplicate email', async () => {
    const res = await api
      .post('/api/auth/register')
      .send({ email, name: 'Test', password: PASSWORD });

    assert.equal(res.status, 409);
    assert.equal(res.body.error.code, 'CONFLICT');
  });

  it('returns 400 for invalid data', async () => {
    const res = await api
      .post('/api/auth/register')
      .send({ email: 'bad', name: 'A', password: '123' });

    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'VALIDATION_ERROR');
    assert.deepEqual(res.body.error.details.map((detail) => detail.field).sort(), [
      'email',
      'name',
      'password',
    ]);
  });
});

describe('POST /api/auth/login', () => {
  let user;

  before(async () => {
    user = await registerUser('login');
  });

  it('returns a Bearer token and the user without passwordHash', async () => {
    const res = await api
      .post('/api/auth/login')
      .send({ email: user.email, password: user.password });

    assert.equal(res.status, 200);
    assert.equal(res.body.tokenType, 'Bearer');
    assert.equal(res.body.user.email, user.email);
    assert.ok(!('passwordHash' in res.body.user));

    const [header, payload] = res.body.accessToken
      .split('.')
      .slice(0, 2)
      .map((part) => JSON.parse(Buffer.from(part, 'base64url')));
    assert.equal(header.alg, 'HS256');
    assert.equal(payload.sub, String(user.id));
    assert.equal(payload.role, 'USER');
  });

  it('returns the same 401 for a wrong password and an unknown email', async () => {
    const wrongPassword = await api
      .post('/api/auth/login')
      .send({ email: user.email, password: 'WrongPass999' });
    const unknownEmail = await api
      .post('/api/auth/login')
      .send({ email: uniqueEmail('nobody'), password: PASSWORD });

    assert.equal(wrongPassword.status, 401);
    assert.equal(wrongPassword.body.error.message, 'Invalid email or password');
    assert.equal(unknownEmail.status, 401);
    assert.deepEqual(unknownEmail.body, wrongPassword.body);
  });
});

describe('GET /api/auth/me', () => {
  let user;

  before(async () => {
    user = await registerUser('me');
  });

  it('returns 401 without a token', async () => {
    const res = await api.get('/api/auth/me');
    assert.equal(res.status, 401);
  });

  it('returns 401 for an invalid token', async () => {
    const res = await api.get('/api/auth/me').set(bearer('abc.def.ghi'));
    assert.equal(res.status, 401);
  });

  it('returns the current user without passwordHash', async () => {
    const res = await api.get('/api/auth/me').set(bearer(user.token));

    assert.equal(res.status, 200);
    assert.equal(res.body.user.id, user.id);
    assert.ok(!('passwordHash' in res.body.user));
  });
});
