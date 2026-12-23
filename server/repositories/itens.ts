import type { Db } from '../db/pool.js';
import { STATUS_ABERTOS, type Status, type Tipo } from '../dominio.js';
import type { FiltrosItens } from '../validacao.js';

export interface Item {
  id: number;
  codigo: string;
  comodo_id: number;
  comodo_nome: string;
  tipo: Tipo;
  descricao: string;
  detalhe: string;
  responsavel: string;
  prazo: string | null;
  status: Status;
  criado_por: number | null;
  criado_por_nome: string | null;
  atualizado_por: number | null;
  atualizado_por_nome: string | null;
  criado_em: Date;
  atualizado_em: Date;
  anexos: number;
}

export interface DadosItem {
  comodo_id: number;
  tipo: Tipo;
  descricao: string;
  detalhe: string;
  responsavel: string;
  prazo: string | null;
  status: Status;
}

const SELECT_ITEM = `
  SELECT i.id, i.codigo, i.comodo_id, c.nome AS comodo_nome, i.tipo, i.descricao, i.detalhe,
         i.responsavel, i.prazo, i.status,
         i.criado_por, uc.nome AS criado_por_nome,
         i.atualizado_por, ua.nome AS atualizado_por_nome,
         i.criado_em, i.atualizado_em,
         (SELECT count(*) FROM anexos a WHERE a.item_id = i.id AND a.excluido_em IS NULL) AS anexos
    FROM itens i
    JOIN comodos c ON c.id = i.comodo_id
    LEFT JOIN users uc ON uc.id = i.criado_por
    LEFT JOIN users ua ON ua.id = i.atualizado_por`;

// Ordena "COZ-2" antes de "COZ-10": prefixo, depois a parte numérica.
const ORDEM_CODIGO = `split_part(i.codigo, '-', 1),
  NULLIF(regexp_replace(split_part(i.codigo, '-', 2), '\\D', '', 'g'), '')::int NULLS LAST,
  i.codigo`;

function escaparLike(texto: string): string {
  return texto.replace(/[\\%_]/g, (c) => `\\${c}`);
}

export async function listar(db: Db, f: FiltrosItens): Promise<Item[]> {
  const condicoes = ['i.excluido_em IS NULL'];
  const params: unknown[] = [];
  const param = (v: unknown) => {
    params.push(v);
    return `$${params.length}`;
  };

  if (f.status === 'abertos') condicoes.push(`i.status = ANY(${param(STATUS_ABERTOS)})`);
  else if (f.status === 'vencidos') condicoes.push(`i.status = ANY(${param(STATUS_ABERTOS)}) AND i.prazo < CURRENT_DATE`);
  else if (f.status) condicoes.push(`i.status = ${param(f.status)}`);
  if (f.tipo) condicoes.push(`i.tipo = ${param(f.tipo)}`);
  if (f.comodo_id) condicoes.push(`i.comodo_id = ${param(f.comodo_id)}`);
  if (f.q) {
    const p = param(`%${escaparLike(f.q)}%`);
    condicoes.push(`(i.descricao ILIKE ${p} OR i.detalhe ILIKE ${p} OR i.codigo ILIKE ${p})`);
  }

  const ordem = f.ordem === 'prazo' ? `i.prazo NULLS LAST, ${ORDEM_CODIGO}` : ORDEM_CODIGO;
  const { rows } = await db.query<Item>(
    `${SELECT_ITEM} WHERE ${condicoes.join(' AND ')} ORDER BY c.ordem, c.id, ${ordem}`,
    params,
  );
  return rows;
}

export async function buscarPorId(db: Db, id: number): Promise<Item | null> {
  const { rows } = await db.query<Item>(`${SELECT_ITEM} WHERE i.id = $1 AND i.excluido_em IS NULL`, [id]);
  return rows[0] ?? null;
}

/** Linha crua travada para atualização (usar dentro de transação). */
export async function travar(db: Db, id: number): Promise<(DadosItem & { id: number; codigo: string }) | null> {
  const { rows } = await db.query(
    `SELECT id, codigo, comodo_id, tipo, descricao, detalhe, responsavel, prazo, status
       FROM itens WHERE id = $1 AND excluido_em IS NULL FOR UPDATE`,
    [id],
  );
  return rows[0] ?? null;
}

export async function codigoExiste(db: Db, codigo: string): Promise<boolean> {
  const { rows } = await db.query('SELECT 1 FROM itens WHERE codigo = $1', [codigo]);
  return rows.length > 0;
}

/** Insere; devolve null se o código já existir (para o chamador tentar o próximo). */
export async function inserir(
  db: Db,
  codigo: string,
  d: DadosItem,
  usuarioId: number | null,
): Promise<number | null> {
  const { rows } = await db.query<{ id: number }>(
    `INSERT INTO itens (codigo, comodo_id, tipo, descricao, detalhe, responsavel, prazo, status, criado_por, atualizado_por)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $9)
     ON CONFLICT (codigo) DO NOTHING
     RETURNING id`,
    [codigo, d.comodo_id, d.tipo, d.descricao, d.detalhe, d.responsavel, d.prazo, d.status, usuarioId],
  );
  return rows[0]?.id ?? null;
}

export async function atualizar(db: Db, id: number, d: DadosItem, usuarioId: number): Promise<void> {
  await db.query(
    `UPDATE itens SET comodo_id = $2, tipo = $3, descricao = $4, detalhe = $5, responsavel = $6,
            prazo = $7, status = $8, atualizado_por = $9, atualizado_em = now()
      WHERE id = $1`,
    [id, d.comodo_id, d.tipo, d.descricao, d.detalhe, d.responsavel, d.prazo, d.status, usuarioId],
  );
}

export async function marcarExcluido(db: Db, id: number, usuarioId: number): Promise<void> {
  await db.query(
    `UPDATE itens SET excluido_em = now(), excluido_por = $2, atualizado_por = $2, atualizado_em = now()
      WHERE id = $1`,
    [id, usuarioId],
  );
}
