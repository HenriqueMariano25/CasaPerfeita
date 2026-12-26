import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { config } from '../config.js';
import { pool } from '../db/pool.js';
import { COOKIE_SESSAO, exigirLogin, opcoesCookie } from '../middlewares/sessao.js';
import * as sessoes from '../repositories/sessoes.js';
import { autenticar, criarSessao, trocarPropriaSenha } from '../services/auth.js';
import { loginSchema, trocarSenhaSchema } from '../validacao.js';

export const rotasAuth = Router();

// Conta só tentativas que falharam; um login bem-sucedido não consome o limite.
const limiteLogin = rateLimit({
  windowMs: config.loginJanelaMinutos * 60 * 1000,
  limit: config.loginMaxTentativas,
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { erro: 'Muitas tentativas de login. Aguarde alguns minutos e tente novamente.' },
});

rotasAuth.post('/login', limiteLogin, async (req, res) => {
  const { email, senha } = loginSchema.parse(req.body);
  const usuario = await autenticar(email, senha);

  // Se já havia uma sessão neste navegador, descarta (evita fixação de sessão).
  if (req.sessao) await sessoes.remover(pool, req.sessao.id);

  const s = await criarSessao(usuario.id, { ip: req.ip, userAgent: req.get('user-agent') });
  res.cookie(COOKIE_SESSAO, s.token, opcoesCookie(s.expiraEm));
  res.json({
    usuario: {
      id: usuario.id,
      nome: usuario.nome,
      email: usuario.email,
      papel: usuario.papel,
      trocarSenha: usuario.trocar_senha,
    },
    csrfToken: s.csrfToken,
  });
});

rotasAuth.post('/logout', async (req, res) => {
  if (req.sessao) await sessoes.remover(pool, req.sessao.id);
  res.clearCookie(COOKIE_SESSAO, opcoesCookie());
  res.status(204).end();
});

rotasAuth.get('/me', exigirLogin, (req, res) => {
  res.json({ usuario: req.usuario, csrfToken: req.sessao!.csrfToken });
});

rotasAuth.post('/senha', exigirLogin, async (req, res) => {
  const { senhaAtual, novaSenha } = trocarSenhaSchema.parse(req.body);
  await trocarPropriaSenha(req.usuario!.id, req.sessao!.id, senhaAtual, novaSenha);
  res.json({ mensagem: 'Senha alterada. As outras sessões foram encerradas.' });
});
