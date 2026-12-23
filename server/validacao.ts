import { z } from 'zod';
import { LIMITES, PAPEIS, STATUS, TIPOS } from './dominio.js';

// Mensagens de validação em português.
z.config({
  customError: (issue) => {
    switch (issue.code) {
      case 'invalid_type':
        return issue.input === undefined || issue.input === null ? 'Campo obrigatório.' : 'Valor inválido.';
      case 'too_small':
        if (issue.origin === 'string') {
          return Number(issue.minimum) === 1 ? 'Campo obrigatório.' : `Mínimo de ${issue.minimum} caracteres.`;
        }
        if (issue.origin === 'array') return `Informe pelo menos ${issue.minimum} item(ns).`;
        return `Valor mínimo: ${issue.minimum}.`;
      case 'too_big':
        if (issue.origin === 'string') return `Máximo de ${issue.maximum} caracteres.`;
        if (issue.origin === 'array') return `Máximo de ${issue.maximum} itens.`;
        return `Valor máximo: ${issue.maximum}.`;
      case 'invalid_value':
        return `Valor inválido. Use: ${issue.values.map(String).join(', ')}.`;
      case 'invalid_format':
        return issue.format === 'email' ? 'E-mail inválido.' : 'Formato inválido.';
      default:
        return 'Valor inválido.';
    }
  },
});

const texto = (max: number) => z.string().trim().max(max);
const textoObrigatorio = (max: number) => z.string().trim().min(1).max(max);

const dataIso = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Data inválida (use AAAA-MM-DD).')
  .refine((v) => !Number.isNaN(Date.parse(`${v}T00:00:00Z`)), 'Data inválida.');

const ID_INVALIDO = 'Identificador inválido.';
export const idParam = z.coerce.number({ error: ID_INVALIDO }).int(ID_INVALIDO).positive(ID_INVALIDO);

export const senhaSchema = z.string().min(LIMITES.senhaMin).max(LIMITES.senhaMax);
export const emailSchema = z.string().trim().toLowerCase().email().max(LIMITES.email);

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().min(1).max(LIMITES.email),
  senha: z.string().min(1).max(200),
});

export const trocarSenhaSchema = z.object({
  senhaAtual: z.string().min(1).max(200),
  novaSenha: senhaSchema,
});

export const criarUsuarioSchema = z.object({
  nome: textoObrigatorio(LIMITES.nome),
  email: emailSchema,
  senha: senhaSchema,
  papel: z.enum(PAPEIS),
});

export const atualizarUsuarioSchema = z
  .object({
    nome: textoObrigatorio(LIMITES.nome),
    email: emailSchema,
    papel: z.enum(PAPEIS),
    ativo: z.boolean(),
  })
  .partial()
  .refine((o) => Object.keys(o).length > 0, 'Nada para alterar.');

export const redefinirSenhaSchema = z.object({ senha: senhaSchema });

export const comodoSchema = z.object({
  nome: textoObrigatorio(LIMITES.comodoNome),
  prefixo: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{2,6}$/, 'Use de 2 a 6 letras ou números, sem espaços.')
    .optional(),
});

export const ordemComodosSchema = z.object({
  ids: z.array(z.number().int().positive()).min(1).max(500),
});

export const itemSchema = z.object({
  comodo_id: z.number().int().positive(),
  tipo: z.enum(TIPOS),
  descricao: textoObrigatorio(LIMITES.descricao),
  detalhe: texto(LIMITES.detalhe).default(''),
  responsavel: texto(LIMITES.responsavel).default(''),
  prazo: dataIso.nullable().default(null),
  status: z.enum(STATUS).default('Pendente'),
});
export type ItemEntrada = z.infer<typeof itemSchema>;

export const statusSchema = z.object({ status: z.enum(STATUS) });

const vazioParaUndefined = (v: unknown) => (v === '' ? undefined : v);

export const filtrosItensSchema = z.object({
  // Além dos status, aceita 'abertos' (Pendente, Em andamento, Bloqueado) e 'vencidos' (abertos com prazo passado).
  status: z.preprocess(vazioParaUndefined, z.enum([...STATUS, 'abertos', 'vencidos']).optional()),
  tipo: z.preprocess(vazioParaUndefined, z.enum(TIPOS).optional()),
  comodo_id: z.preprocess(vazioParaUndefined, z.coerce.number().int().positive().optional()),
  q: z.preprocess(vazioParaUndefined, z.string().trim().max(LIMITES.busca).optional()),
  ordem: z.preprocess(vazioParaUndefined, z.enum(['codigo', 'prazo']).default('codigo')),
});
export type FiltrosItens = z.infer<typeof filtrosItensSchema>;

export const limiteSchema = z.object({
  limite: z.preprocess(vazioParaUndefined, z.coerce.number().int().min(1).max(200).default(20)),
});
