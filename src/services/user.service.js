import { prisma } from '../config/prisma.js';
import { AppError } from '../utils/AppError.js';
import { buildPaginationMeta } from '../utils/pagination.js';

const publicUserSelect = {
  id: true,
  email: true,
  name: true,
  role: true,
  createdAt: true,
};

export async function listUsers({ page, limit }) {
  const [data, total] = await prisma.$transaction([
    prisma.user.findMany({
      select: publicUserSelect,
      orderBy: { id: 'asc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.user.count(),
  ]);

  return { data, meta: buildPaginationMeta({ page, limit, total }) };
}

export function updateUserRole(targetId, role, currentUser) {
  return prisma.$transaction(
    async (tx) => {
      const target = await tx.user.findUnique({
        where: { id: targetId },
        select: publicUserSelect,
      });

      if (!target) {
        throw AppError.notFound(`User with id ${targetId} not found`);
      }

      const isSelfDemotion =
        target.id === currentUser.id && target.role === 'ADMIN' && role === 'USER';

      if (isSelfDemotion) {
        const adminsCount = await tx.user.count({ where: { role: 'ADMIN' } });

        if (adminsCount <= 1) {
          throw AppError.conflict('Cannot demote the last administrator');
        }
      }

      return tx.user.update({
        where: { id: targetId },
        data: { role },
        select: publicUserSelect,
      });
    },
    { isolationLevel: 'Serializable' },
  );
}
