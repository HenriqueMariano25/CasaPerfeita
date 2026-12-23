import pg from 'pg';
import { config } from '../config.js';

// Colunas DATE voltam como texto 'AAAA-MM-DD' para não sofrer conversão de fuso horário.
pg.types.setTypeParser(1082, (valor: string) => valor);
// COUNT(*) é bigint; os totais desta aplicação cabem com folga em number.
pg.types.setTypeParser(20, (valor: string) => Number(valor));

export type Db = pg.Pool | pg.PoolClient;

export const pool = new pg.Pool({
  connectionString: config.databaseUrl,
  max: 10,
});

pool.on('error', (err) => {
  console.error('[db] erro em conexão ociosa:', err.message);
});

/** Executa `fn` dentro de uma transação; faz rollback em caso de erro. */
export async function transacao<T>(fn: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const resultado = await fn(client);
    await client.query('COMMIT');
    return resultado;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}
