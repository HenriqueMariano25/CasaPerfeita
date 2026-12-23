#!/usr/bin/env node
// Executa um comando de linha da aplicação.
// Em desenvolvimento (tsx instalado) roda o código-fonte TypeScript;
// na imagem de produção (sem devDependencies) roda o JavaScript compilado em dist/.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const [comando, ...args] = process.argv.slice(2);
const comandos = ['migrate', 'create-admin', 'import-csv'];

if (!comandos.includes(comando)) {
  console.error(`Uso: node bin/cli.mjs <${comandos.join('|')}> [opções]`);
  process.exit(1);
}

let tsxDisponivel = false;
try {
  createRequire(import.meta.url).resolve('tsx/package.json');
  tsxDisponivel = true;
} catch {
  tsxDisponivel = false;
}

const fonte = path.join(raiz, 'server', 'cli', `${comando}.ts`);
const compilado = path.join(raiz, 'dist', 'server', 'cli', `${comando}.js`);

let resultado;
if (tsxDisponivel && existsSync(fonte)) {
  resultado = spawnSync(process.execPath, ['--import', 'tsx', fonte, ...args], { stdio: 'inherit', cwd: raiz });
} else if (existsSync(compilado)) {
  resultado = spawnSync(process.execPath, [compilado, ...args], { stdio: 'inherit', cwd: raiz });
} else {
  console.error('Código compilado não encontrado. Rode "npm run build" ou instale as dependências de desenvolvimento.');
  process.exit(1);
}
process.exit(resultado.status ?? 1);
