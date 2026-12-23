import { Router } from 'express';
import { pool } from '../db/pool.js';
import * as repo from '../repositories/historico.js';
import { limiteSchema } from '../validacao.js';

export const rotasHistorico = Router();

rotasHistorico.get('/', async (req, res) => {
  const { limite } = limiteSchema.parse(req.query);
  res.json(await repo.recentes(pool, limite));
});
