import { Router } from 'express';
import { somenteAdmin } from '../middlewares/sessao.js';
import * as servico from '../services/usuarios.js';
import { atualizarUsuarioSchema, criarUsuarioSchema, idParam, redefinirSenhaSchema } from '../validacao.js';

export const rotasUsuarios = Router();
rotasUsuarios.use(somenteAdmin);

rotasUsuarios.get('/', async (_req, res) => {
  res.json(await servico.listar());
});

rotasUsuarios.post('/', async (req, res) => {
  const dados = criarUsuarioSchema.parse(req.body);
  // Senha inicial definida pelo admin: a pessoa troca no primeiro acesso.
  res.status(201).json(await servico.criar(dados, { trocarSenha: true }));
});

rotasUsuarios.patch('/:id', async (req, res) => {
  const id = idParam.parse(req.params.id);
  const dados = atualizarUsuarioSchema.parse(req.body);
  res.json(await servico.atualizar(id, dados));
});

rotasUsuarios.post('/:id/senha', async (req, res) => {
  const id = idParam.parse(req.params.id);
  const { senha } = redefinirSenhaSchema.parse(req.body);
  await servico.redefinirSenha(id, senha);
  res.json({ mensagem: 'Senha redefinida. A pessoa vai precisar trocá-la no próximo acesso.' });
});

rotasUsuarios.post('/:id/encerrar-sessoes', async (req, res) => {
  const id = idParam.parse(req.params.id);
  // Ao encerrar as próprias sessões, mantém a sessão atual.
  const exceto = id === req.usuario!.id ? req.sessao!.id : undefined;
  const n = await servico.encerrarSessoes(id, exceto);
  res.json({ mensagem: n === 1 ? '1 sessão encerrada.' : `${n} sessões encerradas.` });
});
