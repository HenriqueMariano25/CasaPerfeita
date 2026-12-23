import { pool, transacao, type Db } from '../db/pool.js';
import type { Status } from '../dominio.js';
import { HttpError, naoEncontrado } from '../erros.js';
import * as anexos from '../repositories/anexos.js';
import * as comodos from '../repositories/comodos.js';
import * as historico from '../repositories/historico.js';
import * as repo from '../repositories/itens.js';
import type { DadosItem } from '../repositories/itens.js';
import type { FiltrosItens } from '../validacao.js';

export const formatarCodigo = (prefixo: string, seq: number) => `${prefixo}-${String(seq).padStart(2, '0')}`;

export function formatarDataBr(iso: string | null): string {
  if (!iso) return '—';
  const [a, m, d] = iso.split('-');
  return `${d}/${m}/${a}`;
}

function resumir(texto: string, max = 60): string {
  if (!texto) return '—';
  return texto.length > max ? `${texto.slice(0, max - 1)}…` : texto;
}

export const listar = (f: FiltrosItens) => repo.listar(pool, f);

export async function obter(id: number) {
  const item = await repo.buscarPorId(pool, id);
  if (!item) throw naoEncontrado('Item');
  const [h, a] = await Promise.all([historico.doItem(pool, id), anexos.doItem(pool, id)]);
  return { item, historico: h, anexos: a };
}

async function exigirComodo(db: Db, id: number) {
  const c = await comodos.buscarPorId(db, id);
  if (!c) throw new HttpError(400, 'Cômodo inválido.', { comodo_id: 'Cômodo não encontrado.' });
  return c;
}

/**
 * Cria o item gerando o código PREFIXO-NN. Se `codigoFixo` vier (importação), usa esse código.
 * `ON CONFLICT DO NOTHING` + nova tentativa cobre códigos que já existam (ex.: prefixo reaproveitado).
 */
export async function criar(
  dados: DadosItem,
  usuarioId: number | null,
  opcoes: { codigoFixo?: string; detalheHistorico?: string; db?: Db } = {},
) {
  const executar = async (db: Db) => {
    const comodo = await exigirComodo(db, dados.comodo_id);
    let id: number | null = null;
    let codigo = '';

    if (opcoes.codigoFixo) {
      codigo = opcoes.codigoFixo;
      id = await repo.inserir(db, codigo, dados, usuarioId);
      if (!id) throw new HttpError(409, `O código ${codigo} já existe.`);
      const m = /^([A-Z0-9]+)-(\d+)$/.exec(codigo);
      if (m && m[1] === comodo.prefixo) await comodos.avancarSequencia(db, comodo.id, Number(m[2]));
    } else {
      for (let tentativa = 0; tentativa < 1000 && !id; tentativa++) {
        const r = (await comodos.reservarSequencia(db, comodo.id))!;
        codigo = formatarCodigo(r.prefixo, r.seq);
        id = await repo.inserir(db, codigo, dados, usuarioId);
      }
      if (!id) throw new Error(`Não foi possível gerar código para o cômodo ${comodo.id}`);
    }

    await historico.registrar(
      db,
      id,
      usuarioId,
      'criado',
      opcoes.detalheHistorico ?? `Item ${codigo} criado com status ${dados.status}`,
    );
    return id;
  };

  const id = opcoes.db ? await executar(opcoes.db) : await transacao(executar);
  return (await repo.buscarPorId(opcoes.db ?? pool, id))!;
}

export async function editar(id: number, dados: DadosItem, usuarioId: number) {
  await transacao(async (db) => {
    const atual = await repo.travar(db, id);
    if (!atual) throw naoEncontrado('Item');

    const mudancas: string[] = [];
    if (atual.comodo_id !== dados.comodo_id) {
      const [de, para] = await Promise.all([exigirComodo(db, atual.comodo_id), exigirComodo(db, dados.comodo_id)]);
      mudancas.push(`cômodo: ${de.nome} → ${para.nome}`);
    }
    if (atual.tipo !== dados.tipo) mudancas.push(`tipo: ${atual.tipo} → ${dados.tipo}`);
    if (atual.descricao !== dados.descricao) {
      mudancas.push(`item: "${resumir(atual.descricao)}" → "${resumir(dados.descricao)}"`);
    }
    if (atual.detalhe !== dados.detalhe) mudancas.push('detalhe alterado');
    if (atual.responsavel !== dados.responsavel) {
      mudancas.push(`responsável: ${resumir(atual.responsavel)} → ${resumir(dados.responsavel)}`);
    }
    if (atual.prazo !== dados.prazo) {
      mudancas.push(`prazo: ${formatarDataBr(atual.prazo)} → ${formatarDataBr(dados.prazo)}`);
    }
    const statusMudou = atual.status !== dados.status;
    if (mudancas.length === 0 && !statusMudou) return;

    await repo.atualizar(db, id, dados, usuarioId);
    if (mudancas.length > 0) await historico.registrar(db, id, usuarioId, 'editado', mudancas.join('; '));
    if (statusMudou) {
      await historico.registrar(db, id, usuarioId, 'status_alterado', `status: ${atual.status} → ${dados.status}`);
    }
  });
  return obter(id);
}

export async function alterarStatus(id: number, status: Status, usuarioId: number) {
  await transacao(async (db) => {
    const atual = await repo.travar(db, id);
    if (!atual) throw naoEncontrado('Item');
    if (atual.status === status) return;
    await repo.atualizar(db, id, { ...atual, status }, usuarioId);
    await historico.registrar(db, id, usuarioId, 'status_alterado', `status: ${atual.status} → ${status}`);
  });
  return (await repo.buscarPorId(pool, id))!;
}

/** Exclusão lógica (somente admin): o item some das listas, mas ele e seu histórico permanecem no banco. */
export async function excluir(id: number, usuarioId: number) {
  await transacao(async (db) => {
    const atual = await repo.travar(db, id);
    if (!atual) throw naoEncontrado('Item');
    await repo.marcarExcluido(db, id, usuarioId);
    await historico.registrar(db, id, usuarioId, 'excluido', `Item ${atual.codigo} excluído`);
  });
}
