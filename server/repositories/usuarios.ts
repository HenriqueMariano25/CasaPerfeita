import type { Db } from '../db/pool.js';
import type { Papel } from '../dominio.js';

export interface Usuario {
  id: number;
  nome: string;
  email: string;
  papel: Papel;
  ativo: boolean;
  /** O usuário precisa trocar a senha antes de usar o sistema. */
  trocar_senha: boolean;
  criado_em: Date;
}

export interface UsuarioComSenha extends Usuario {
  senha_hash: string;
}

const COLUNAS = 'id, nome, email, papel, ativo, trocar_senha, criado_em';

export async function listar(db: Db): Promise<Usuario[]> {
  const { rows } = await db.query<Usuario>(`SELECT ${COLUNAS} FROM users ORDER BY ativo DESC, nome`);
  return rows;
}

export async function buscarPorId(db: Db, id: number): Promise<Usuario | null> {
  const { rows } = await db.query<Usuario>(`SELECT ${COLUNAS} FROM users WHERE id = $1`, [id]);
  return rows[0] ?? null;
}

export async function buscarComSenhaPorEmail(db: Db, email: string): Promise<UsuarioComSenha | null> {
  const { rows } = await db.query<UsuarioComSenha>(
    `SELECT ${COLUNAS}, senha_hash FROM users WHERE lower(email) = lower($1)`,
    [email],
  );
  return rows[0] ?? null;
}

export async function buscarHashPorId(db: Db, id: number): Promise<string | null> {
  const { rows } = await db.query<{ senha_hash: string }>('SELECT senha_hash FROM users WHERE id = $1', [id]);
  return rows[0]?.senha_hash ?? null;
}

export async function contar(db: Db): Promise<number> {
  const { rows } = await db.query<{ n: number }>('SELECT count(*) AS n FROM users');
  return rows[0].n;
}

export async function inserir(
  db: Db,
  dados: { nome: string; email: string; senhaHash: string; papel: Papel; trocarSenha: boolean },
): Promise<Usuario> {
  const { rows } = await db.query<Usuario>(
    `INSERT INTO users (nome, email, senha_hash, papel, trocar_senha) VALUES ($1, $2, $3, $4, $5) RETURNING ${COLUNAS}`,
    [dados.nome, dados.email, dados.senhaHash, dados.papel, dados.trocarSenha],
  );
  return rows[0];
}

export async function atualizar(
  db: Db,
  id: number,
  dados: Partial<Pick<Usuario, 'nome' | 'email' | 'papel' | 'ativo'>>,
): Promise<Usuario | null> {
  const { rows } = await db.query<Usuario>(
    `UPDATE users SET
       nome  = COALESCE($2, nome),
       email = COALESCE($3, email),
       papel = COALESCE($4, papel),
       ativo = COALESCE($5, ativo)
     WHERE id = $1
     RETURNING ${COLUNAS}`,
    [id, dados.nome ?? null, dados.email ?? null, dados.papel ?? null, dados.ativo ?? null],
  );
  return rows[0] ?? null;
}

/** Grava a nova senha; trocarSenha = true obriga o usuário a trocá-la no próximo acesso. */
export async function atualizarSenha(db: Db, id: number, senhaHash: string, trocarSenha: boolean): Promise<void> {
  await db.query('UPDATE users SET senha_hash = $2, trocar_senha = $3 WHERE id = $1', [id, senhaHash, trocarSenha]);
}

/** Trava as linhas dos admins ativos (usar dentro de transação) e devolve os ids. */
export async function travarAdminsAtivos(db: Db): Promise<number[]> {
  const { rows } = await db.query<{ id: number }>(
    "SELECT id FROM users WHERE papel = 'admin' AND ativo ORDER BY id FOR UPDATE",
  );
  return rows.map((r) => r.id);
}
