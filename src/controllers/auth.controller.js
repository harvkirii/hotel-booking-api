import * as authService from '../services/auth.service.js';
import { loginSchema, registerSchema } from '../validators/auth.validator.js';

export async function register(req, res) {
  const data = registerSchema.parse(req.body);
  const user = await authService.register(data);
  res.status(201).json({ user });
}

export async function login(req, res) {
  const data = loginSchema.parse(req.body);
  const result = await authService.login(data);
  res.status(200).json(result);
}

export async function me(req, res) {
  const user = await authService.getProfile(req.user.id);
  res.status(200).json({ user });
}
