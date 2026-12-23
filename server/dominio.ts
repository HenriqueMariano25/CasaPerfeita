export const PAPEIS = ['admin', 'editor', 'leitor'] as const;
export type Papel = (typeof PAPEIS)[number];

export const TIPOS = ['Ajuste', 'Novo', 'Previsto'] as const;
export type Tipo = (typeof TIPOS)[number];

export const STATUS = ['Pendente', 'Em andamento', 'Concluído', 'Bloqueado', 'Cancelado'] as const;
export type Status = (typeof STATUS)[number];

/** Status que contam como "em aberto" no resumo e nos alertas de prazo vencido. */
export const STATUS_ABERTOS: readonly Status[] = ['Pendente', 'Em andamento', 'Bloqueado'];

export const LIMITES = {
  nome: 120,
  email: 254,
  senhaMin: 8,
  senhaMax: 72, // bcrypt considera só os primeiros 72 bytes
  comodoNome: 60,
  descricao: 200,
  detalhe: 4000,
  responsavel: 120,
  busca: 100,
  anexoBytes: 20 * 1024 * 1024,
  miniaturaBytes: 512 * 1024,
  nomeArquivo: 200,
};
