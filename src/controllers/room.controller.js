import * as roomService from '../services/room.service.js';

export async function list(req, res) {
  const result = await roomService.listRooms(req.query);
  res.status(200).json(result);
}

export async function getOne(req, res) {
  const data = await roomService.getRoom(req.params.id);
  res.status(200).json({ data });
}

export async function create(req, res) {
  const data = await roomService.createRoom(req.body);
  res.status(201).json({ data });
}

export async function update(req, res) {
  const data = await roomService.updateRoom(req.params.id, req.body);
  res.status(200).json({ data });
}

export async function remove(req, res) {
  await roomService.deleteRoom(req.params.id);
  res.status(200).json({ message: 'Room deleted' });
}
