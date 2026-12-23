import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { config } from '../config.js';

/**
 * Armazenamento dos anexos em disco. Toda a leitura/escrita de arquivos passa por aqui,
 * para que trocar por um armazenamento tipo S3 no futuro afete só este módulo.
 */

export const pastaTemporaria = () => path.join(config.uploadsDir, 'tmp');

export async function prepararPastas(): Promise<void> {
  await fs.mkdir(pastaTemporaria(), { recursive: true });
}

/** Move um arquivo temporário para o local definitivo; devolve o caminho relativo (ex.: 2026/12/<uuid>.jpg). */
export async function guardar(caminhoTemporario: string, extensao: string): Promise<string> {
  const agora = new Date();
  const pasta = `${agora.getFullYear()}/${String(agora.getMonth() + 1).padStart(2, '0')}`;
  const relativo = `${pasta}/${crypto.randomUUID()}${extensao}`;
  await fs.mkdir(path.join(config.uploadsDir, pasta), { recursive: true });
  await fs.rename(caminhoTemporario, path.join(config.uploadsDir, relativo));
  return relativo;
}

/** Caminho absoluto de um arquivo guardado; recusa qualquer coisa fora de UPLOADS_DIR. */
export function caminhoAbsoluto(relativo: string): string {
  const absoluto = path.resolve(config.uploadsDir, relativo);
  if (!absoluto.startsWith(config.uploadsDir + path.sep)) throw new Error('Caminho de anexo inválido');
  return absoluto;
}

export async function descartar(caminho: string | undefined): Promise<void> {
  if (caminho) await fs.rm(caminho, { force: true }).catch(() => undefined);
}

/** Remove temporários esquecidos (envio interrompido, queda do servidor). */
export async function limparTemporarios(idadeMaximaMs = 60 * 60 * 1000): Promise<void> {
  const pasta = pastaTemporaria();
  const nomes = await fs.readdir(pasta).catch(() => [] as string[]);
  const limite = Date.now() - idadeMaximaMs;
  for (const nome of nomes) {
    const caminho = path.join(pasta, nome);
    const info = await fs.stat(caminho).catch(() => null);
    if (info && info.mtimeMs < limite) await descartar(caminho);
  }
}
