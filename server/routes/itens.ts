import { Router } from 'express';
import { podeEditar, somenteAdmin } from '../middlewares/sessao.js';
import { gerarCsvItens } from '../services/csv.js';
import * as servico from '../services/itens.js';
import { gerarRelatorio } from '../services/relatorio.js';
import { filtrosItensSchema, idParam, itemSchema, statusSchema } from '../validacao.js';

export const rotasItens = Router();

rotasItens.get('/', async (req, res) => {
  res.json(await servico.listar(filtrosItensSchema.parse(req.query)));
});

rotasItens.get('/exportar.csv', async (req, res) => {
  const itens = await servico.listar(filtrosItensSchema.parse(req.query));
  const hoje = new Date().toISOString().slice(0, 10);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="obra-itens-${hoje}.csv"`);
  res.send(gerarCsvItens(itens));
});

rotasItens.get('/relatorio.pdf', async (req, res) => {
  const filtros = filtrosItensSchema.parse(req.query);
  const pdf = await gerarRelatorio(filtros, req.usuario!.nome, req.query.fotos === '1');
  const hoje = new Date().toISOString().slice(0, 10);
  res.setHeader('Content-Type', 'application/pdf');
  // inline: abre no visualizador do navegador; o nome é usado ao salvar ou compartilhar.
  res.setHeader('Content-Disposition', `inline; filename="relatorio-obra-${hoje}.pdf"`);
  // O leitor de PDF embutido do navegador não funciona com a CSP da aplicação (object-src 'none').
  res.removeHeader('Content-Security-Policy');
  res.send(pdf);
});

rotasItens.get('/:id', async (req, res) => {
  res.json(await servico.obter(idParam.parse(req.params.id)));
});

rotasItens.post('/', podeEditar, async (req, res) => {
  const dados = itemSchema.parse(req.body);
  res.status(201).json(await servico.criar(dados, req.usuario!.id));
});

rotasItens.put('/:id', podeEditar, async (req, res) => {
  const id = idParam.parse(req.params.id);
  const dados = itemSchema.parse(req.body);
  res.json(await servico.editar(id, dados, req.usuario!.id));
});

rotasItens.patch('/:id/status', podeEditar, async (req, res) => {
  const id = idParam.parse(req.params.id);
  const { status } = statusSchema.parse(req.body);
  res.json(await servico.alterarStatus(id, status, req.usuario!.id));
});

rotasItens.delete('/:id', somenteAdmin, async (req, res) => {
  await servico.excluir(idParam.parse(req.params.id), req.usuario!.id);
  res.status(204).end();
});
