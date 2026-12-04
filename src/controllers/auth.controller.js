import * as authService from '../services/auth.service.js';

export async function register(req, res) {
  const user = await authService.register(req.body);
  res.status(201).json({ user });
}

export async function login(req, res) {
  const result = await authService.login(req.body);
  res.status(200).json(result);
}

export async function me(req, res) {
  const user = await authService.getProfile(req.user.id);
  res.status(200).json({ user });
}
