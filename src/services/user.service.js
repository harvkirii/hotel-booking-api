import { prisma } from '../config/prisma.js';
import { AppError } from '../utils/AppError.js';
import { paginate } from '../utils/pagination.js';

const publicUserSelect = {
  id: true,
  email: true,
  name: true,
  role: true,
  createdAt: true,
};

export function listUsers({ page, limit }) {
  return paginate(prisma.user, {
    page,
    limit,
    select: publicUserSelect,
    orderBy: { id: 'asc' },
  });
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
