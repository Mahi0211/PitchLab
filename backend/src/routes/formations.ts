import type { FastifyInstance } from 'fastify';
import {
  cloneFormationSchema,
  createFormationSchema,
  updateFormationSchema,
} from '../domain/schemas.js';
import type { FormationRepository } from '../repositories/formationRepo.js';

export function registerFormationRoutes(
  app: FastifyInstance,
  formationRepo: FormationRepository
): void {
  app.get('/api/formations', async () => {
    const formations = await formationRepo.list();
    return { formations };
  });

  app.get<{ Params: { id: string } }>('/api/formations/:id', async (request, reply) => {
    const formation = await formationRepo.getById(request.params.id);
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

    const formation = await formationRepo.create(parsed.data);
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

    const updated = await formationRepo.update(request.params.id, parsed.data);
    if (!updated) {
      return reply.code(404).send({ error: 'Formation not found' });
    }
    return { formation: updated };
  });

  app.post<{ Params: { id: string } }>(
    '/api/formations/:id/clone',
    async (request, reply) => {
      const parsed = cloneFormationSchema.safeParse(request.body ?? {});
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'Invalid clone formation payload',
          details: parsed.error.flatten(),
        });
      }

      const cloned = await formationRepo.clone(request.params.id, parsed.data);
      if (!cloned) {
        return reply.code(404).send({ error: 'Source formation not found' });
      }
      return reply.code(201).send({ formation: cloned });
    }
  );

  app.get<{ Params: { id: string; otherId: string } }>(
    '/api/formations/:id/diff/:otherId',
    async (request, reply) => {
      const diff = await formationRepo.diff(request.params.id, request.params.otherId);
      if (!diff) {
        return reply.code(404).send({ error: 'One or both formations not found' });
      }
      return { diff };
    }
  );

  app.delete<{ Params: { id: string } }>('/api/formations/:id', async (request, reply) => {
    const deleted = await formationRepo.delete(request.params.id);
    if (!deleted) {
      return reply.code(404).send({ error: 'Formation not found' });
    }
    return { deleted: true, id: request.params.id };
  });
}
