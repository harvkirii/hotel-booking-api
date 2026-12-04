import * as roomTypeService from '../services/roomType.service.js';

export async function list(_req, res) {
  const data = await roomTypeService.listRoomTypes();
  res.status(200).json({ data });
}

export async function getOne(req, res) {
  const data = await roomTypeService.getRoomType(req.params.id);
  res.status(200).json({ data });
}

export async function create(req, res) {
  const data = await roomTypeService.createRoomType(req.body);
  res.status(201).json({ data });
}

export async function update(req, res) {
  const data = await roomTypeService.updateRoomType(req.params.id, req.body);
  res.status(200).json({ data });
}

export async function remove(req, res) {
  await roomTypeService.deleteRoomType(req.params.id);
  res.status(200).json({ message: 'Room type deleted' });
}
