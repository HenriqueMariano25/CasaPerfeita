import fs from 'node:fs/promises';
import path from 'node:path';
import type pg from 'pg';
import { ROOT } from '../config.js';

export const PASTA_MIGRACOES = path.join(ROOT, 'server', 'db', 'migrations');
const CHAVE_LOCK = 72_727_001; // advisory lock para duas instâncias não migrarem ao mesmo tempo

/** Aplica, em ordem, os arquivos NNN_nome.sql ainda não registrados em schema_migrations. */
export async function migrar(pool: pg.Pool, log: (msg: string) => void = console.log): Promise<string[]> {
  const client = await pool.connect();
  const aplicadas: string[] = [];
  try {
    await client.query('SELECT pg_advisory_lock($1)', [CHAVE_LOCK]);
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        versao      text PRIMARY KEY,
        aplicada_em timestamptz NOT NULL DEFAULT now()
      )`);
    const { rows } = await client.query<{ versao: string }>('SELECT versao FROM schema_migrations');
    const jaAplicadas = new Set(rows.map((r) => r.versao));

    const arquivos = (await fs.readdir(PASTA_MIGRACOES)).filter((f) => /^\d+_.+\.sql$/.test(f)).sort();

    for (const arquivo of arquivos) {
      if (jaAplicadas.has(arquivo)) continue;
      const sql = await fs.readFile(path.join(PASTA_MIGRACOES, arquivo), 'utf8');
      try {
        await client.query('BEGIN');
        await client.query(sql);
        await client.query('INSERT INTO schema_migrations (versao) VALUES ($1)', [arquivo]);
        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK');
        throw new Error(`Falha na migração ${arquivo}: ${(err as Error).message}`);
      }
      aplicadas.push(arquivo);
      log(`[migração] aplicada ${arquivo}`);
    }
  } finally {
    await client.query('SELECT pg_advisory_unlock($1)', [CHAVE_LOCK]).catch(() => undefined);
    client.release();
  }
  return aplicadas;
}
