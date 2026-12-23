import type { Db } from '../db/pool.js';

export type Acao = 'criado' | 'editado' | 'status_alterado' | 'excluido' | 'anexo_adicionado' | 'anexo_removido';

export interface RegistroHistorico {
  id: number;
  item_id: number;
  item_codigo: string;
  item_descricao: string;
  usuario_id: number | null;
  usuario_nome: string | null;
  acao: Acao;
  detalhe: string;
  criado_em: Date;
}

const SELECT = `
  SELECT h.id, h.item_id, i.codigo AS item_codigo, i.descricao AS item_descricao,
         h.usuario_id, u.nome AS usuario_nome, h.acao, h.detalhe, h.criado_em
    FROM historico h
    JOIN itens i ON i.id = h.item_id
    LEFT JOIN users u ON u.id = h.usuario_id`;

export async function registrar(
  db: Db,
  itemId: number,
  usuarioId: number | null,
  acao: Acao,
  detalhe: string,
): Promise<void> {
  await db.query('INSERT INTO historico (item_id, usuario_id, acao, detalhe) VALUES ($1, $2, $3, $4)', [
    itemId,
    usuarioId,
    acao,
    detalhe,
  ]);
}

export async function doItem(db: Db, itemId: number): Promise<RegistroHistorico[]> {
  const { rows } = await db.query<RegistroHistorico>(`${SELECT} WHERE h.item_id = $1 ORDER BY h.id DESC`, [itemId]);
  return rows;
}

export async function recentes(db: Db, limite: number): Promise<RegistroHistorico[]> {
  const { rows } = await db.query<RegistroHistorico>(`${SELECT} ORDER BY h.id DESC LIMIT $1`, [limite]);
  return rows;
}
