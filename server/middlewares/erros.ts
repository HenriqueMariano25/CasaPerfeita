import type { NextFunction, Request, Response } from 'express';
import { MulterError } from 'multer';
import { ZodError } from 'zod';
import { config } from '../config.js';
import { HttpError } from '../erros.js';

export function rotaApiNaoEncontrada(_req: Request, _res: Response, next: NextFunction) {
  next(new HttpError(404, 'Rota não encontrada.'));
}

/** Converte erros em JSON { erro, campos? }. Em produção nunca devolve stack trace nem detalhes do banco. */
export function tratarErros(err: unknown, req: Request, res: Response, _next: NextFunction) {
  if (err instanceof ZodError) {
    const campos: Record<string, string> = {};
    for (const issue of err.issues) {
      const chave = issue.path.join('.') || '_';
      if (!campos[chave]) campos[chave] = issue.message;
    }
    const primeira = err.issues[0];
    const mensagem = primeira && primeira.path.length === 0 ? primeira.message : 'Verifique os campos destacados.';
    return res.status(400).json({ erro: mensagem, campos });
  }

  if (err instanceof MulterError) {
    const mensagem =
      err.code === 'LIMIT_FILE_SIZE' ? 'Arquivo maior que 20 MB.' : 'Envio inválido: mande um arquivo por vez.';
    return res.status(err.code === 'LIMIT_FILE_SIZE' ? 413 : 400).json({ erro: mensagem });
  }

  if (err instanceof HttpError) {
    return res.status(err.status).json({
      erro: err.message,
      ...(err.campos ? { campos: err.campos } : {}),
      ...(err.codigo ? { codigo: err.codigo } : {}),
    });
  }

  // JSON malformado ou corpo grande demais (body-parser).
  const e = err as { type?: string; status?: number; message?: string; stack?: string };
  if (e.type === 'entity.parse.failed') return res.status(400).json({ erro: 'Requisição inválida.' });
  if (e.type === 'entity.too.large') return res.status(413).json({ erro: 'Requisição grande demais.' });
  if (typeof e.status === 'number' && e.status >= 400 && e.status < 500) {
    return res.status(e.status).json({ erro: e.status === 404 ? 'Não encontrado.' : 'Requisição inválida.' });
  }

  console.error(`${new Date().toISOString()} ERRO ${req.method} ${req.originalUrl}\n${e.stack ?? String(err)}`);
  return res.status(500).json({
    erro: 'Erro interno. Tente novamente em instantes.',
    ...(config.isProd ? {} : { detalhe: e.message }),
  });
}
