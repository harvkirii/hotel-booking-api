import * as userService from '../services/user.service.js';

export async function list(req, res) {
  const result = await userService.listUsers(req.query);
  res.status(200).json(result);
}

export async function updateRole(req, res) {
  const data = await userService.updateUserRole(req.params.id, req.body.role, req.user);
  res.status(200).json({ data });
}
