import './ambiente.js';
import request from 'supertest';
import { criarApp } from '../app.js';
import { migrar } from '../db/migrate.js';
import { pool } from '../db/pool.js';
import type { Papel } from '../dominio.js';
import * as usuarios from '../services/usuarios.js';

export { pool };
export const app = criarApp();
export const SENHA = 'senha-segura-123';

/** Recria o schema do zero e aplica as migrações. Requer um banco exclusivo para testes. */
export async function prepararBanco() {
  if (!/test/i.test(process.env.DATABASE_URL ?? '')) {
    throw new Error('Por segurança, os testes só rodam em um banco cujo nome/URL contenha "test".');
  }
  await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrar(pool, () => undefined);
}

export function criarUsuario(papel: Papel, email = `${papel}@teste.com`, senha = SENHA) {
  return usuarios.criar({ nome: `Usuário ${papel}`, email, senha, papel });
}

export interface Sessao {
  agente: ReturnType<typeof request.agent>;
  csrf: string;
  /** Requisição de escrita já com o header CSRF. */
  post: (url: string, body?: object) => request.Test;
  put: (url: string, body?: object) => request.Test;
  patch: (url: string, body?: object) => request.Test;
  del: (url: string) => request.Test;
  get: (url: string) => request.Test;
}

export async function logar(email: string, senha = SENHA): Promise<Sessao> {
  const agente = request.agent(app);
  const r = await agente.post('/api/auth/login').send({ email, senha });
  if (r.status !== 200) throw new Error(`Login falhou para ${email}: ${r.status} ${JSON.stringify(r.body)}`);
  const csrf: string = r.body.csrfToken;
  return {
    agente,
    csrf,
    post: (url, body = {}) => agente.post(url).set('X-CSRF-Token', csrf).send(body),
    put: (url, body = {}) => agente.put(url).set('X-CSRF-Token', csrf).send(body),
    patch: (url, body = {}) => agente.patch(url).set('X-CSRF-Token', csrf).send(body),
    del: (url) => agente.delete(url).set('X-CSRF-Token', csrf),
    get: (url) => agente.get(url),
  };
}

export async function idDoComodo(nome: string): Promise<number> {
  const { rows } = await pool.query<{ id: number }>('SELECT id FROM comodos WHERE nome = $1', [nome]);
  return rows[0].id;
}
