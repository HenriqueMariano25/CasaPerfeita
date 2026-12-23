import { transacao } from '../db/pool.js';
import { LIMITES, STATUS, TIPOS, type Status, type Tipo } from '../dominio.js';
import * as comodosRepo from '../repositories/comodos.js';
import * as itensRepo from '../repositories/itens.js';
import { sugerirPrefixo } from './comodos.js';
import { lerCsv, lerData, limparCelula } from './csv.js';
import { criar } from './itens.js';

export interface ResultadoImportacao {
  criados: string[];
  ignorados: { linha: number; motivo: string }[];
  comodosCriados: string[];
}

const normalizar = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();

/**
 * Importa itens de um CSV no formato da exportação. Colunas obrigatórias: Cômodo, Tipo, Item.
 * Opcionais: Código (mantido se ainda não existir), Detalhe, Responsável, Status, Prazo. As demais são ignoradas.
 * Com `simular`, tudo roda numa transação que é desfeita no final.
 */
export async function importarCsv(
  conteudo: string,
  opcoes: { usuarioId: number | null; criarComodos: boolean; simular: boolean },
): Promise<ResultadoImportacao> {
  const linhas = lerCsv(conteudo);
  if (linhas.length === 0) throw new Error('Arquivo vazio.');

  const cabecalho = linhas[0].map(normalizar);
  const col = (nome: string) => cabecalho.indexOf(normalizar(nome));
  const idx = {
    codigo: col('Código'),
    comodo: col('Cômodo'),
    tipo: col('Tipo'),
    item: col('Item'),
    detalhe: col('Detalhe'),
    responsavel: col('Responsável'),
    status: col('Status'),
    prazo: col('Prazo'),
  };
  for (const obrigatoria of ['comodo', 'tipo', 'item'] as const) {
    if (idx[obrigatoria] < 0) throw new Error(`Coluna obrigatória ausente: ${obrigatoria === 'item' ? 'Item' : obrigatoria === 'tipo' ? 'Tipo' : 'Cômodo'}.`);
  }

  const resultado: ResultadoImportacao = { criados: [], ignorados: [], comodosCriados: [] };
  const DESFAZER = Symbol('desfazer');

  try {
    await transacao(async (db) => {
      for (let n = 1; n < linhas.length; n++) {
        const l = linhas[n];
        const valor = (i: number) => (i >= 0 ? limparCelula(l[i]) : '');
        const numLinha = n + 1;
        const ignorar = (motivo: string) => resultado.ignorados.push({ linha: numLinha, motivo });

        const nomeComodo = valor(idx.comodo);
        const tipo = TIPOS.find((t) => normalizar(t) === normalizar(valor(idx.tipo))) as Tipo | undefined;
        const statusTexto = valor(idx.status);
        const status = statusTexto
          ? (STATUS.find((s) => normalizar(s) === normalizar(statusTexto)) as Status | undefined)
          : 'Pendente';
        const descricao = valor(idx.item);
        const prazo = lerData(valor(idx.prazo));
        const codigo = valor(idx.codigo).toUpperCase();

        if (!nomeComodo) { ignorar('cômodo vazio'); continue; }
        if (!tipo) { ignorar(`tipo inválido "${valor(idx.tipo)}"`); continue; }
        if (!status) { ignorar(`status inválido "${statusTexto}"`); continue; }
        if (!descricao) { ignorar('item vazio'); continue; }
        if (prazo === undefined) { ignorar(`prazo inválido "${valor(idx.prazo)}"`); continue; }
        if (descricao.length > LIMITES.descricao) { ignorar(`item com mais de ${LIMITES.descricao} caracteres`); continue; }
        if (codigo && !/^[A-Z0-9]{2,6}-\d{1,6}$/.test(codigo)) { ignorar(`código inválido "${codigo}"`); continue; }
        if (codigo && (await itensRepo.codigoExiste(db, codigo))) { ignorar(`código ${codigo} já existe`); continue; }

        let comodo = await comodosRepo.buscarPorNome(db, nomeComodo);
        if (!comodo) {
          if (!opcoes.criarComodos) { ignorar(`cômodo "${nomeComodo}" não existe (use --criar-comodos)`); continue; }
          const nome = nomeComodo.slice(0, LIMITES.comodoNome);
          comodo = await comodosRepo.inserir(db, nome, await sugerirPrefixo(db, nome));
          resultado.comodosCriados.push(comodo.nome);
        }

        const item = await criar(
          {
            comodo_id: comodo.id,
            tipo,
            descricao,
            detalhe: valor(idx.detalhe).slice(0, LIMITES.detalhe),
            responsavel: valor(idx.responsavel).slice(0, LIMITES.responsavel),
            prazo,
            status,
          },
          opcoes.usuarioId,
          { db, codigoFixo: codigo || undefined, detalheHistorico: `Item importado de CSV com status ${status}` },
        );
        resultado.criados.push(item.codigo);
      }
      if (opcoes.simular) throw DESFAZER;
    });
  } catch (err) {
    if (err !== DESFAZER) throw err;
  }
  return resultado;
}
