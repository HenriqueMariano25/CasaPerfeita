export const PAPEIS = ['admin', 'editor', 'leitor'] as const;
export type Papel = (typeof PAPEIS)[number];
export const NOMES_PAPEIS: Record<Papel, string> = { admin: 'Administrador', editor: 'Editor', leitor: 'Leitor' };

export const TIPOS = ['Ajuste', 'Novo', 'Previsto'] as const;
export type Tipo = (typeof TIPOS)[number];

export const STATUS = ['Pendente', 'Em andamento', 'Concluído', 'Bloqueado', 'Cancelado'] as const;
export type Status = (typeof STATUS)[number];
export const STATUS_ABERTOS: readonly Status[] = ['Pendente', 'Em andamento', 'Bloqueado'];

export const LIMITES = { descricao: 200, detalhe: 4000, responsavel: 120, nome: 120, comodoNome: 60, senhaMin: 8 };

export interface Usuario {
  id: number;
  nome: string;
  email: string;
  papel: Papel;
  /** Senha definida pelo admin: precisa ser trocada antes de usar o sistema. */
  trocarSenha?: boolean;
}

export interface UsuarioAdmin extends Usuario {
  ativo: boolean;
  trocar_senha: boolean;
  criado_em: string;
  sessoes_ativas: number;
}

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
  criado_por_nome: string | null;
  atualizado_por_nome: string | null;
  criado_em: string;
  atualizado_em: string;
  anexos: number;
}

export interface Anexo {
  id: number;
  item_id: number;
  nome_original: string;
  tipo_mime: string;
  tamanho: number;
  tem_miniatura: boolean;
  enviado_por: number | null;
  enviado_por_nome: string | null;
  criado_em: string;
}

export interface RegistroHistorico {
  id: number;
  item_id: number;
  item_codigo: string;
  item_descricao: string;
  usuario_nome: string | null;
  acao: 'criado' | 'editado' | 'status_alterado' | 'excluido' | 'anexo_adicionado' | 'anexo_removido';
  detalhe: string;
  criado_em: string;
}
