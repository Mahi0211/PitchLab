import type { FastifyInstance } from 'fastify';
import { createFormationSchema, updateFormationSchema } from '../domain/schemas.js';
import type { FormationRepository } from '../repositories/formationRepo.js';

export function registerFormationRoutes(
  app: FastifyInstance,
  formationRepo: FormationRepository
): void {
  app.get('/api/formations', async () => {
    return { formations: formationRepo.list() };
  });

  app.get<{ Params: { id: string } }>('/api/formations/:id', async (request, reply) => {
    const formation = formationRepo.getById(request.params.id);
    if (!formation) {
      return reply.code(404).send({ error: 'Formation not found' });
    }
    return { formation };
  });

  app.post('/api/formations', async (request, reply) => {
    const parsed = createFormationSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: 'Invalid formation payload',
        details: parsed.error.flatten(),
      });
    }

    const formation = formationRepo.create(parsed.data);
    return reply.code(201).send({ formation });
  });

  app.put<{ Params: { id: string } }>('/api/formations/:id', async (request, reply) => {
    const parsed = updateFormationSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: 'Invalid formation update payload',
        details: parsed.error.flatten(),
      });
    }

    const updated = formationRepo.update(request.params.id, parsed.data);
    if (!updated) {
      return reply.code(404).send({ error: 'Formation not found' });
    }
    return { formation: updated };
  });

  app.delete<{ Params: { id: string } }>('/api/formations/:id', async (request, reply) => {
    const deleted = formationRepo.delete(request.params.id);
    if (!deleted) {
      return reply.code(404).send({ error: 'Formation not found' });
    }
    return { deleted: true, id: request.params.id };
  });
}
