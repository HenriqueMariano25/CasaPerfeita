import { validarConfig } from '../config.js';
import { migrar } from '../db/migrate.js';
import { pool } from '../db/pool.js';

try {
  validarConfig();
  const aplicadas = await migrar(pool);
  console.log(aplicadas.length ? `${aplicadas.length} migração(ões) aplicada(s).` : 'Banco já está atualizado.');
} catch (err) {
  console.error((err as Error).message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
