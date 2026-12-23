import type { Db } from '../db/pool.js';

export interface Comodo {
  id: number;
  nome: string;
  prefixo: string;
  ordem: number;
}

export interface ResumoComodo {
  comodo_id: number;
  nome: string;
  total: number;
  abertos: number;
  vencidos: number;
  ajuste: number;
  novo: number;
  previsto: number;
}

const COLUNAS = 'id, nome, prefixo, ordem';

export async function listar(db: Db): Promise<Comodo[]> {
  const { rows } = await db.query<Comodo>(`SELECT ${COLUNAS} FROM comodos ORDER BY ordem, id`);
  return rows;
}

export async function buscarPorId(db: Db, id: number): Promise<Comodo | null> {
  const { rows } = await db.query<Comodo>(`SELECT ${COLUNAS} FROM comodos WHERE id = $1`, [id]);
  return rows[0] ?? null;
}

export async function buscarPorNome(db: Db, nome: string): Promise<Comodo | null> {
  const { rows } = await db.query<Comodo>(`SELECT ${COLUNAS} FROM comodos WHERE lower(nome) = lower($1)`, [nome]);
  return rows[0] ?? null;
}

export async function prefixoEmUso(db: Db, prefixo: string, excetoId?: number): Promise<boolean> {
  const { rows } = await db.query('SELECT 1 FROM comodos WHERE prefixo = $1 AND id IS DISTINCT FROM $2', [
    prefixo,
    excetoId ?? null,
  ]);
  return rows.length > 0;
}

export async function inserir(db: Db, nome: string, prefixo: string): Promise<Comodo> {
  const { rows } = await db.query<Comodo>(
    `INSERT INTO comodos (nome, prefixo, ordem)
     VALUES ($1, $2, (SELECT COALESCE(max(ordem), 0) + 1 FROM comodos))
     RETURNING ${COLUNAS}`,
    [nome, prefixo],
  );
  return rows[0];
}

export async function atualizar(db: Db, id: number, nome: string, prefixo: string): Promise<Comodo | null> {
  const { rows } = await db.query<Comodo>(
    `UPDATE comodos SET nome = $2, prefixo = $3 WHERE id = $1 RETURNING ${COLUNAS}`,
    [id, nome, prefixo],
  );
  return rows[0] ?? null;
}

export async function definirOrdem(db: Db, id: number, ordem: number): Promise<void> {
  await db.query('UPDATE comodos SET ordem = $2 WHERE id = $1', [id, ordem]);
}

export async function remover(db: Db, id: number): Promise<void> {
  await db.query('DELETE FROM comodos WHERE id = $1', [id]);
}

export async function possuiItens(db: Db, id: number): Promise<boolean> {
  const { rows } = await db.query('SELECT 1 FROM itens WHERE comodo_id = $1 LIMIT 1', [id]);
  return rows.length > 0;
}

/** Reserva o próximo número da sequência do cômodo (atômico). */
export async function reservarSequencia(db: Db, id: number): Promise<{ prefixo: string; seq: number } | null> {
  const { rows } = await db.query<{ prefixo: string; seq: number }>(
    'UPDATE comodos SET proximo_seq = proximo_seq + 1 WHERE id = $1 RETURNING prefixo, proximo_seq - 1 AS seq',
    [id],
  );
  return rows[0] ?? null;
}

/** Garante que a sequência do cômodo fique acima de um número já usado (importação). */
export async function avancarSequencia(db: Db, id: number, usado: number): Promise<void> {
  await db.query('UPDATE comodos SET proximo_seq = GREATEST(proximo_seq, $2) WHERE id = $1', [id, usado + 1]);
}

export async function resumo(db: Db, abertos: readonly string[]): Promise<ResumoComodo[]> {
  const { rows } = await db.query<ResumoComodo>(
    `SELECT c.id AS comodo_id, c.nome,
            count(i.id) AS total,
            count(i.id) FILTER (WHERE i.status = ANY($1)) AS abertos,
            count(i.id) FILTER (WHERE i.status = ANY($1) AND i.prazo < CURRENT_DATE) AS vencidos,
            count(i.id) FILTER (WHERE i.tipo = 'Ajuste') AS ajuste,
            count(i.id) FILTER (WHERE i.tipo = 'Novo') AS novo,
            count(i.id) FILTER (WHERE i.tipo = 'Previsto') AS previsto
       FROM comodos c
       LEFT JOIN itens i ON i.comodo_id = c.id AND i.excluido_em IS NULL
      GROUP BY c.id
      ORDER BY c.ordem, c.id`,
    [abertos],
  );
  return rows;
}
