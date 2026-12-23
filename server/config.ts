import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

function acharRaiz(inicio: string): string {
  let dir = inicio;
  for (;;) {
    if (fs.existsSync(path.join(dir, 'package.json'))) return dir;
    const pai = path.dirname(dir);
    if (pai === dir) return inicio;
    dir = pai;
  }
}

/** Raiz do projeto (funciona tanto rodando o fonte com tsx quanto o build em dist/). */
export const ROOT = acharRaiz(path.dirname(fileURLToPath(import.meta.url)));

const env = process.env;
const isProd = env.NODE_ENV === 'production';
const isTest = env.NODE_ENV === 'test';

function numero(valor: string | undefined, padrao: number): number {
  const n = Number(valor);
  return Number.isFinite(n) && valor !== undefined && valor !== '' ? n : padrao;
}

function trustProxy(valor: string | undefined): boolean | number | string {
  if (!valor) return false;
  if (valor === 'true') return true;
  if (valor === 'false') return false;
  const n = Number(valor);
  return Number.isInteger(n) ? n : valor;
}

const SEGREDO_DEV = 'segredo-apenas-para-desenvolvimento-nao-use-em-producao';

export const config = {
  isProd,
  isTest,
  /** Nome exibido na interface, no título da aba e no relatório PDF. */
  appNome: (env.APP_NAME ?? '').trim().slice(0, 60) || 'CasaPerfeita',
  port: numero(env.PORT, 3000),
  databaseUrl: env.DATABASE_URL ?? '',
  sessionSecret: env.SESSION_SECRET || (isProd ? '' : SEGREDO_DEV),
  sessionTtlHoras: numero(env.SESSION_TTL_HOURS, 24 * 7),
  cookieSecure: env.COOKIE_SECURE ? env.COOKIE_SECURE === 'true' : isProd,
  trustProxy: trustProxy(env.TRUST_PROXY),
  loginMaxTentativas: numero(env.LOGIN_MAX_ATTEMPTS, 10),
  loginJanelaMinutos: numero(env.LOGIN_WINDOW_MINUTES, 15),
  bcryptCusto: numero(env.BCRYPT_COST, isTest ? 4 : 12),
  uploadsDir: path.resolve(env.UPLOADS_DIR || path.join(ROOT, 'uploads')),
  adminInicial: {
    email: env.ADMIN_EMAIL ?? '',
    senha: env.ADMIN_PASSWORD ?? '',
    nome: env.ADMIN_NAME ?? 'Administrador',
  },
};

export function validarConfig(): void {
  if (!config.databaseUrl) {
    throw new Error('DATABASE_URL não definida. Veja o arquivo .env.example.');
  }
  if (config.isProd && config.sessionSecret.length < 32) {
    throw new Error('SESSION_SECRET precisa ter pelo menos 32 caracteres em produção.');
  }
  if (!config.isProd && config.sessionSecret === SEGREDO_DEV && !config.isTest) {
    console.warn('[aviso] SESSION_SECRET não definida; usando um segredo de desenvolvimento.');
  }
}
