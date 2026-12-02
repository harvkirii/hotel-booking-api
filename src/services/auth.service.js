import argon2 from 'argon2';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { prisma } from '../config/prisma.js';
import { AppError } from '../utils/AppError.js';
import { toPublicUser } from '../utils/publicUser.js';

const DUMMY_HASH = await argon2.hash('timing-equalizer', { type: argon2.argon2id });

function signAccessToken(user) {
  return jwt.sign({ role: user.role }, env.JWT_SECRET, {
    algorithm: 'HS256',
    subject: String(user.id),
    expiresIn: env.JWT_EXPIRES_IN,
  });
}

export async function register({ email, name, password }) {
  const passwordHash = await argon2.hash(password, { type: argon2.argon2id });
  const user = await prisma.user.create({
    data: { email, name, passwordHash, role: 'USER' },
  });

  return toPublicUser(user);
}

export async function login({ email, password }) {
  const user = await prisma.user.findUnique({ where: { email } });
  const isPasswordValid = await argon2.verify(user?.passwordHash ?? DUMMY_HASH, password);

  if (!user || !isPasswordValid) {
    throw AppError.unauthorized('Invalid email or password');
  }

  return {
    accessToken: signAccessToken(user),
    tokenType: 'Bearer',
    user: toPublicUser(user),
  };
}

export async function getProfile(userId) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  return toPublicUser(user);
}
