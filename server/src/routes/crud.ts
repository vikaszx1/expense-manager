import { Router } from 'express';
import type { z } from 'zod';
import { idParam, listQuery } from '../validators/common.js';

interface CrudService<TList, TCreate, TUpdate> {
  list: (params: TList) => Promise<unknown>;
  get: (id: number) => Promise<unknown>;
  create: (input: TCreate) => Promise<unknown>;
  update: (id: number, input: TUpdate) => Promise<unknown>;
  remove: (id: number) => Promise<void>;
}

interface CrudSchemas<TList, TCreate, TUpdate> {
  filters?: z.ZodType<Omit<TList, keyof z.infer<typeof listQuery>>>;
  create: z.ZodType<TCreate>;
  update: z.ZodType<TUpdate>;
}

/**
 * Builds the standard REST routes for a resource:
 *   GET / (paginated + filters) · GET /:id · POST / · PUT /:id · DELETE /:id
 * Every input is validated with Zod; errors flow to the central error handler.
 */
export function crudRouter<TList, TCreate, TUpdate>(
  service: CrudService<TList, TCreate, TUpdate>,
  schemas: CrudSchemas<TList, TCreate, TUpdate>,
  label: string,
) {
  const router = Router();

  router.get('/', async (req, res) => {
    const base = listQuery.parse(req.query);
    const filters = schemas.filters ? schemas.filters.parse(req.query) : {};
    res.json(await service.list({ ...base, ...filters } as TList));
  });

  router.get('/:id', async (req, res) => {
    const { id } = idParam.parse(req.params);
    res.json({ data: await service.get(id) });
  });

  router.post('/', async (req, res) => {
    const input = schemas.create.parse(req.body);
    res.status(201).json({ data: await service.create(input), message: `${label} created successfully` });
  });

  router.put('/:id', async (req, res) => {
    const { id } = idParam.parse(req.params);
    const input = schemas.update.parse(req.body);
    res.json({ data: await service.update(id, input), message: `${label} updated successfully` });
  });

  router.delete('/:id', async (req, res) => {
    const { id } = idParam.parse(req.params);
    await service.remove(id);
    res.json({ message: `${label} deleted successfully` });
  });

  return router;
}
