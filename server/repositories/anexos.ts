import type { Db } from '../db/pool.js';

export interface Anexo {
  id: number;
  item_id: number;
  nome_original: string;
  tipo_mime: string;
  tamanho: number;
  tem_miniatura: boolean;
  enviado_por: number | null;
  enviado_por_nome: string | null;
  criado_em: Date;
}

export interface AnexoArquivo {
  id: number;
  item_id: number;
  nome_original: string;
  arquivo: string;
  miniatura: string | null;
  tipo_mime: string;
  enviado_por: number | null;
}

const SELECT = `
  SELECT a.id, a.item_id, a.nome_original, a.tipo_mime, a.tamanho, a.miniatura IS NOT NULL AS tem_miniatura,
         a.enviado_por, u.nome AS enviado_por_nome, a.criado_em
    FROM anexos a
    LEFT JOIN users u ON u.id = a.enviado_por`;

export async function doItem(db: Db, itemId: number): Promise<Anexo[]> {
  const { rows } = await db.query<Anexo>(`${SELECT} WHERE a.item_id = $1 AND a.excluido_em IS NULL ORDER BY a.id`, [itemId]);
  return rows;
}

export async function buscarPorId(db: Db, id: number): Promise<Anexo | null> {
  const { rows } = await db.query<Anexo>(`${SELECT} WHERE a.id = $1 AND a.excluido_em IS NULL`, [id]);
  return rows[0] ?? null;
}

/** Arquivo de um anexo ativo de um item não excluído. */
export async function buscarArquivo(db: Db, id: number): Promise<AnexoArquivo | null> {
  const { rows } = await db.query<AnexoArquivo>(
    `SELECT a.id, a.item_id, a.nome_original, a.arquivo, a.miniatura, a.tipo_mime, a.enviado_por
       FROM anexos a JOIN itens i ON i.id = a.item_id
      WHERE a.id = $1 AND a.excluido_em IS NULL AND i.excluido_em IS NULL`,
    [id],
  );
  return rows[0] ?? null;
}

export async function inserir(
  db: Db,
  a: { itemId: number; nomeOriginal: string; arquivo: string; miniatura: string | null; tipoMime: string; tamanho: number; enviadoPor: number },
): Promise<number> {
  const { rows } = await db.query<{ id: number }>(
    `INSERT INTO anexos (item_id, nome_original, arquivo, miniatura, tipo_mime, tamanho, enviado_por)
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
    [a.itemId, a.nomeOriginal, a.arquivo, a.miniatura, a.tipoMime, a.tamanho, a.enviadoPor],
  );
  return rows[0].id;
}

export async function marcarExcluido(db: Db, id: number, usuarioId: number): Promise<void> {
  await db.query('UPDATE anexos SET excluido_em = now(), excluido_por = $2 WHERE id = $1', [id, usuarioId]);
}

/** Miniaturas JPEG das fotos ativas dos itens, em ordem de envio (para o relatório PDF). */
export async function miniaturasDosItens(db: Db, itemIds: number[]): Promise<{ item_id: number; miniatura: string }[]> {
  if (itemIds.length === 0) return [];
  const { rows } = await db.query<{ item_id: number; miniatura: string }>(
    `SELECT item_id, miniatura FROM anexos
      WHERE item_id = ANY($1) AND excluido_em IS NULL AND miniatura LIKE '%.jpg'
      ORDER BY item_id, id`,
    [itemIds],
  );
  return rows;
}
