import * as bookingService from '../services/booking.service.js';

export async function list(req, res) {
  const result = await bookingService.listBookings(req.user, req.query);
  res.status(200).json(result);
}

export async function getOne(req, res) {
  const data = await bookingService.getBooking(req.params.id, req.user);
  res.status(200).json({ data });
}

export async function create(req, res) {
  const data = await bookingService.createBooking(req.user.id, req.body);
  res.status(201).json({ data });
}

export async function update(req, res) {
  const data = await bookingService.updateBooking(req.params.id, req.user, req.body);
  res.status(200).json({ data });
}

export async function remove(req, res) {
  await bookingService.deleteBooking(req.params.id, req.user);
  res.status(200).json({ message: 'Booking deleted' });
}
