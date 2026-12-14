import { z } from 'zod';
import prisma from '@/lib/prisma';

export const stageInput = z.object({
  kind: z.enum(['SALE', 'DEVELOPMENT', 'CONSTRUCTION']),
  name: z.string().trim().min(1).max(120),
  status: z.enum(['PLANNED', 'ACTIVE', 'DONE']),
  currency: z.enum(['EGP', 'USD', 'SAR']),
  notes: z.string().trim().max(2000).optional(),
  budget: z.string().regex(/^\d{1,13}(\.\d{1,2})?$/).optional(),
  targetDate: z.string().date().optional(),
}).strict();

export async function createProjectStage(projectId: string, input: z.infer<typeof stageInput>) {
  const project = await prisma.project.findUnique({ where: { id: projectId }, select: { id: true } });
  if (!project) return null;
  const { budget, targetDate, ...data } = input;
  const [whole, fraction = ''] = budget?.split('.') ?? ['0'];
  return prisma.projectStage.create({
    data: {
      ...data, projectId: project.id,
      targetDate: targetDate ? new Date(targetDate) : null,
      budgetMinor: budget ? BigInt(whole) * BigInt(100) + BigInt(fraction.padEnd(2, '0')) : null,
    },
    select: { id: true },
  });
}
