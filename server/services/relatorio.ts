import { pool } from '../db/pool.js';
import * as anexos from '../repositories/anexos.js';
import * as comodos from '../repositories/comodos.js';
import * as itens from '../repositories/itens.js';
import type { FiltrosItens } from '../validacao.js';
import { caminhoAbsoluto } from './armazenamento.js';
import { gerarRelatorioPdf } from './relatorioPdf.js';

const FOTOS_POR_ITEM = 4;

const NOMES_STATUS_ESPECIAIS: Record<string, string> = {
  abertos: 'Em aberto (pendente, em andamento ou bloqueado)',
  vencidos: 'Com prazo vencido',
};

/** Descreve em português os filtros aplicados, para o cabeçalho do relatório. */
export async function descreverFiltros(f: FiltrosItens): Promise<string[]> {
  const linhas: string[] = [];
  if (f.comodo_id) linhas.push(`Cômodo: ${(await comodos.buscarPorId(pool, f.comodo_id))?.nome ?? '—'}`);
  if (f.status) linhas.push(`Status: ${NOMES_STATUS_ESPECIAIS[f.status] ?? f.status}`);
  if (f.tipo) linhas.push(`Tipo: ${f.tipo}`);
  if (f.q) linhas.push(`Busca: "${f.q}"`);
  linhas.push(`Ordenação: ${f.ordem === 'prazo' ? 'prazo' : 'código'}`);
  return linhas;
}

export async function gerarRelatorio(f: FiltrosItens, geradoPor: string, incluirFotos: boolean, comprimir = true) {
  const lista = await itens.listar(pool, f);

  let fotos: Map<number, { caminhos: string[]; total: number }> | undefined;
  if (incluirFotos) {
    fotos = new Map();
    for (const m of await anexos.miniaturasDosItens(pool, lista.map((i) => i.id))) {
      const atual = fotos.get(m.item_id) ?? { caminhos: [], total: 0 };
      atual.total++;
      if (atual.caminhos.length < FOTOS_POR_ITEM) atual.caminhos.push(caminhoAbsoluto(m.miniatura));
      fotos.set(m.item_id, atual);
    }
  }

  const filtros = await descreverFiltros(f);
  // "Ordenação" sozinha não é filtro: sem os demais, o cabeçalho diz "nenhum".
  const temFiltro = filtros.length > 1;
  return gerarRelatorioPdf(lista, { filtros: temFiltro ? filtros : [], geradoPor, fotos, comprimir });
}
