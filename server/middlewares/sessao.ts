import type { CookieOptions, NextFunction, Request, Response } from 'express';
import { config } from '../config.js';
import { pool } from '../db/pool.js';
import type { Papel } from '../dominio.js';
import { naoAutenticado, proibido, trocaDeSenhaPendente } from '../erros.js';
import * as sessoes from '../repositories/sessoes.js';
import { idDaSessao, ttlMs } from '../services/auth.js';

export const COOKIE_SESSAO = config.cookieSecure ? '__Host-obra_sid' : 'obra_sid';

export interface UsuarioLogado {
  id: number;
  nome: string;
  email: string;
  papel: Papel;
  trocarSenha: boolean;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      usuario?: UsuarioLogado;
      sessao?: { id: string; csrfToken: string };
    }
  }
}

export function opcoesCookie(expiraEm?: Date): CookieOptions {
  return {
    httpOnly: true,
    secure: config.cookieSecure,
    sameSite: 'lax',
    path: '/',
    ...(expiraEm ? { expires: expiraEm } : {}),
  };
}

/** Carrega usuário e sessão a partir do cookie, renovando a expiração quando passou da metade. */
export async function carregarSessao(req: Request, res: Response, next: NextFunction) {
  const token: unknown = req.cookies?.[COOKIE_SESSAO];
  if (typeof token !== 'string' || token.length < 20 || token.length > 100) return next();

  const id = idDaSessao(token);
  const s = await sessoes.buscarValida(pool, id);
  if (!s) {
    res.clearCookie(COOKIE_SESSAO, opcoesCookie());
    return next();
  }

  if (s.expira_em.getTime() - Date.now() < ttlMs() / 2) {
    const novaExpiracao = new Date(Date.now() + ttlMs());
    await sessoes.renovar(pool, id, novaExpiracao);
    res.cookie(COOKIE_SESSAO, token, opcoesCookie(novaExpiracao));
  }

  req.usuario = { id: s.user_id, nome: s.nome, email: s.email, papel: s.papel, trocarSenha: s.trocar_senha };
  req.sessao = { id, csrfToken: s.csrf_token };
  next();
}

export function exigirLogin(req: Request, _res: Response, next: NextFunction) {
  if (!req.usuario) throw naoAutenticado();
  next();
}

/** Enquanto a troca de senha obrigatória estiver pendente, só as rotas de /api/auth respondem. */
export function exigirSenhaDefinida(req: Request, _res: Response, next: NextFunction) {
  if (req.usuario?.trocarSenha) throw trocaDeSenhaPendente();
  next();
}

/** Sessão válida e sem troca de senha pendente: o que as rotas da aplicação exigem. */
export const exigirAcesso = [exigirLogin, exigirSenhaDefinida];

export function exigirPapel(...papeis: Papel[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.usuario) throw naoAutenticado();
    if (!papeis.includes(req.usuario.papel)) throw proibido();
    next();
  };
}

export const podeEditar = exigirPapel('admin', 'editor');
export const somenteAdmin = exigirPapel('admin');
