import { Router } from 'express';
import { somenteAdmin } from '../middlewares/sessao.js';
import * as servico from '../services/comodos.js';
import { comodoSchema, idParam, ordemComodosSchema } from '../validacao.js';

export const rotasComodos = Router();

rotasComodos.get('/', async (_req, res) => {
  res.json(await servico.listar());
});

rotasComodos.get('/resumo', async (_req, res) => {
  res.json(await servico.resumo());
});

rotasComodos.post('/', somenteAdmin, async (req, res) => {
  const { nome, prefixo } = comodoSchema.parse(req.body);
  res.status(201).json(await servico.criar(nome, prefixo));
});

rotasComodos.put('/ordem', somenteAdmin, async (req, res) => {
  const { ids } = ordemComodosSchema.parse(req.body);
  res.json(await servico.reordenar(ids));
});

rotasComodos.put('/:id', somenteAdmin, async (req, res) => {
  const id = idParam.parse(req.params.id);
  const { nome, prefixo } = comodoSchema.parse(req.body);
  res.json(await servico.atualizar(id, nome, prefixo));
});

rotasComodos.delete('/:id', somenteAdmin, async (req, res) => {
  await servico.remover(idParam.parse(req.params.id));
  res.status(204).end();
});
