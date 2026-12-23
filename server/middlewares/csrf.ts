import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { HttpError } from '../erros.js';

const METODOS_SEGUROS = new Set(['GET', 'HEAD', 'OPTIONS']);
// O login ainda não tem sessão; ele é protegido por sameSite=lax e pelo rate limit.
const ISENTAS = new Set(['/api/auth/login']);

function iguais(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}

/**
 * Token sincronizador: o token fica guardado na sessão e o front-end o envia no header X-CSRF-Token
 * (obtido em GET /api/auth/me). Um site de terceiros não consegue ler esse valor.
 */
export function protecaoCsrf(req: Request, _res: Response, next: NextFunction) {
  if (METODOS_SEGUROS.has(req.method) || ISENTAS.has(req.path)) return next();
  // Sem sessão, a rota em si responde 401.
  if (!req.sessao) return next();
  const enviado = req.get('x-csrf-token');
  if (!enviado || !iguais(enviado, req.sessao.csrfToken)) {
    throw new HttpError(403, 'Token de segurança inválido. Recarregue a página e tente novamente.');
  }
  next();
}
