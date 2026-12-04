import * as authService from '../services/auth.service.js';

export async function register(req, res) {
  const data = await authService.register(req.body);
  res.status(201).json({ data });
}

export async function login(req, res) {
  const result = await authService.login(req.body);
  res.status(200).json(result);
}

export async function me(req, res) {
  const data = await authService.getProfile(req.user.id);
  res.status(200).json({ data });
}
