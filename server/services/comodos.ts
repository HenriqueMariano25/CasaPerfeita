import { pool, transacao, type Db } from '../db/pool.js';
import { STATUS_ABERTOS } from '../dominio.js';
import { HttpError, naoEncontrado } from '../erros.js';
import * as repo from '../repositories/comodos.js';

function semAcento(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '');
}

/** Sugere um prefixo de 3 letras a partir do nome ("Garagem" → "GAR"), evitando repetidos. */
export async function sugerirPrefixo(db: Db, nome: string): Promise<string> {
  const palavras = semAcento(nome).toUpperCase().replace(/[^A-Z0-9 ]/g, ' ').split(/\s+/).filter(Boolean);
  const base = (palavras[0] ?? 'CMD').padEnd(3, 'X').slice(0, 3);
  const candidatos = [base];
  if (palavras.length > 1) {
    candidatos.push((palavras[0][0] + palavras[palavras.length - 1].slice(0, 2)).padEnd(3, 'X'));
  }
  for (let i = 2; i < 100; i++) candidatos.push(`${base.slice(0, 2)}${i}`);
  for (const c of candidatos) {
    if (!(await repo.prefixoEmUso(db, c))) return c;
  }
  throw new HttpError(409, 'Não foi possível gerar um prefixo. Informe um manualmente.');
}

export const listar = () => repo.listar(pool);
export const resumo = () => repo.resumo(pool, STATUS_ABERTOS);

function tratarDuplicado(err: unknown): never {
  if ((err as { code?: string }).code === '23505') {
    throw new HttpError(409, 'Já existe um cômodo com este nome ou prefixo.');
  }
  throw err;
}

export async function criar(nome: string, prefixo?: string) {
  try {
    return await transacao(async (db) => {
      const p = prefixo ?? (await sugerirPrefixo(db, nome));
      if (await repo.prefixoEmUso(db, p)) {
        throw new HttpError(409, 'Prefixo já usado por outro cômodo.', { prefixo: 'Prefixo já usado.' });
      }
      return repo.inserir(db, nome, p);
    });
  } catch (err) {
    tratarDuplicado(err);
  }
}

/** Mudar o prefixo só afeta itens novos: os códigos existentes nunca mudam. */
export async function atualizar(id: number, nome: string, prefixo?: string) {
  try {
    return await transacao(async (db) => {
      const atual = await repo.buscarPorId(db, id);
      if (!atual) throw naoEncontrado('Cômodo');
      const p = prefixo ?? atual.prefixo;
      if (await repo.prefixoEmUso(db, p, id)) {
        throw new HttpError(409, 'Prefixo já usado por outro cômodo.', { prefixo: 'Prefixo já usado.' });
      }
      return (await repo.atualizar(db, id, nome, p))!;
    });
  } catch (err) {
    tratarDuplicado(err);
  }
}

export async function reordenar(ids: number[]) {
  await transacao(async (db) => {
    const existentes = await repo.listar(db);
    const conjunto = new Set(ids);
    if (conjunto.size !== ids.length || existentes.length !== ids.length || existentes.some((c) => !conjunto.has(c.id))) {
      throw new HttpError(400, 'A lista de ordenação deve conter todos os cômodos, sem repetição.');
    }
    for (const [i, id] of ids.entries()) await repo.definirOrdem(db, id, i + 1);
  });
  return repo.listar(pool);
}

export async function remover(id: number) {
  const atual = await repo.buscarPorId(pool, id);
  if (!atual) throw naoEncontrado('Cômodo');
  if (await repo.possuiItens(pool, id)) {
    throw new HttpError(409, 'Este cômodo possui itens e não pode ser removido. Renomeie-o ou mova os itens.');
  }
  await repo.remover(pool, id);
}
