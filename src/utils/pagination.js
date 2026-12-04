import { prisma } from '../config/prisma.js';

export async function paginate(model, { page, limit, where, ...queryOptions }) {
  const [data, total] = await prisma.$transaction([
    model.findMany({ ...queryOptions, where, skip: (page - 1) * limit, take: limit }),
    model.count({ where }),
  ]);

  return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
}
