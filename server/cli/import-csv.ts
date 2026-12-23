// Importa itens de um CSV no mesmo formato da exportação.
// Uso: npm run import-csv -- arquivo.csv [--usuario email] [--criar-comodos] [--simular]
import fs from 'node:fs/promises';
import { validarConfig } from '../config.js';
import { migrar } from '../db/migrate.js';
import { pool } from '../db/pool.js';
import * as usuarios from '../repositories/usuarios.js';
import { importarCsv } from '../services/importacao.js';
import { lerArgumentos } from './argumentos.js';

const { opcoes, posicionais } = lerArgumentos();

try {
  validarConfig();
  const arquivo = posicionais[0];
  if (!arquivo) throw new Error('Informe o arquivo: npm run import-csv -- itens.csv [--usuario email] [--criar-comodos] [--simular]');
  await migrar(pool, () => undefined);

  let usuarioId: number | null = null;
  if (typeof opcoes.usuario === 'string') {
    const u = await usuarios.buscarComSenhaPorEmail(pool, opcoes.usuario);
    if (!u) throw new Error(`Usuário ${opcoes.usuario} não encontrado.`);
    usuarioId = u.id;
  }

  const simular = opcoes.simular === true;
  const r = await importarCsv(await fs.readFile(arquivo, 'utf8'), {
    usuarioId,
    criarComodos: opcoes['criar-comodos'] === true,
    simular,
  });

  if (simular) console.log('SIMULAÇÃO: nada foi gravado.');
  console.log(`Itens ${simular ? 'que seriam criados' : 'criados'}: ${r.criados.length}`);
  if (r.comodosCriados.length) console.log(`Cômodos ${simular ? 'que seriam criados' : 'criados'}: ${r.comodosCriados.join(', ')}`);
  if (r.ignorados.length) {
    console.log(`Linhas ignoradas: ${r.ignorados.length}`);
    for (const i of r.ignorados) console.log(`  linha ${i.linha}: ${i.motivo}`);
  }
} catch (err) {
  console.error('Falha na importação:', (err as Error).message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
