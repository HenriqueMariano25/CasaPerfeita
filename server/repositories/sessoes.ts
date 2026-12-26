import type { Db } from '../db/pool.js';
import type { Papel } from '../dominio.js';

export interface SessaoComUsuario {
  id: string;
  csrf_token: string;
  expira_em: Date;
  user_id: number;
  nome: string;
  email: string;
  papel: Papel;
  trocar_senha: boolean;
}

export async function inserir(
  db: Db,
  s: { id: string; userId: number; csrfToken: string; expiraEm: Date; ip?: string; userAgent?: string },
): Promise<void> {
  await db.query(
    `INSERT INTO sessions (id, user_id, csrf_token, expira_em, ip, user_agent) VALUES ($1, $2, $3, $4, $5, $6)`,
    [s.id, s.userId, s.csrfToken, s.expiraEm, s.ip ?? null, s.userAgent?.slice(0, 300) ?? null],
  );
}

/** Sessão válida (não expirada) de um usuário ativo. */
export async function buscarValida(db: Db, id: string): Promise<SessaoComUsuario | null> {
  const { rows } = await db.query<SessaoComUsuario>(
    `SELECT s.id, s.csrf_token, s.expira_em, u.id AS user_id, u.nome, u.email, u.papel, u.trocar_senha
       FROM sessions s
       JOIN users u ON u.id = s.user_id
      WHERE s.id = $1 AND s.expira_em > now() AND u.ativo`,
    [id],
  );
  return rows[0] ?? null;
}

export async function renovar(db: Db, id: string, expiraEm: Date): Promise<void> {
  await db.query('UPDATE sessions SET expira_em = $2 WHERE id = $1', [id, expiraEm]);
}

export async function remover(db: Db, id: string): Promise<void> {
  await db.query('DELETE FROM sessions WHERE id = $1', [id]);
}

export async function removerDoUsuario(db: Db, userId: number, excetoId?: string): Promise<number> {
  const r = await db.query('DELETE FROM sessions WHERE user_id = $1 AND id IS DISTINCT FROM $2', [
    userId,
    excetoId ?? null,
  ]);
  return r.rowCount ?? 0;
}

export async function removerExpiradas(db: Db): Promise<number> {
  const r = await db.query('DELETE FROM sessions WHERE expira_em <= now()');
  return r.rowCount ?? 0;
}

export async function contarAtivasPorUsuario(db: Db): Promise<Map<number, number>> {
  const { rows } = await db.query<{ user_id: number; n: number }>(
    'SELECT user_id, count(*) AS n FROM sessions WHERE expira_em > now() GROUP BY user_id',
  );
  return new Map(rows.map((r) => [r.user_id, r.n]));
}
