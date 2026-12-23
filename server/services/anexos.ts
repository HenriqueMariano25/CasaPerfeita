import { pool, transacao } from '../db/pool.js';
import { LIMITES } from '../dominio.js';
import { HttpError, naoEncontrado } from '../erros.js';
import * as repo from '../repositories/anexos.js';
import * as historico from '../repositories/historico.js';
import * as itens from '../repositories/itens.js';
import { caminhoAbsoluto, descartar, guardar } from './armazenamento.js';
import { detectarTipo } from './tiposArquivo.js';

export interface ArquivoRecebido {
  path: string;
  originalname: string;
  size: number;
}

export const TIPOS_PERMITIDOS = 'fotos (JPG, PNG, WebP, HEIC), PDF ou Excel (.xlsx, .xls)';

/** Nome exibido: sem caminho, sem caracteres de controle, com tamanho limitado. */
export function limparNome(nome: string): string {
  const base = nome.split(/[\\/]/).pop() ?? '';
  // eslint-disable-next-line no-control-regex
  const limpo = base.replace(/[\u0000-\u001f\u007f"]/g, '').trim();
  return (limpo || 'arquivo').slice(0, LIMITES.nomeArquivo);
}

/**
 * Guarda um anexo. A miniatura (gerada pelo navegador) é opcional e só aceita para fotos;
 * se vier inválida, é descartada sem impedir o envio da foto.
 */
export async function adicionar(
  itemId: number,
  arquivo: ArquivoRecebido,
  miniatura: ArquivoRecebido | undefined,
  nomeInformado: string | undefined,
  usuarioId: number,
) {
  const guardados: string[] = [];
  try {
    if (!(await itens.buscarPorId(pool, itemId))) throw naoEncontrado('Item');

    const tipo = await detectarTipo(arquivo.path, arquivo.originalname);
    if (!tipo) throw new HttpError(400, `Tipo de arquivo não permitido. Envie ${TIPOS_PERMITIDOS}.`);

    let caminhoMiniatura: string | null = null;
    if (miniatura && tipo.ehFoto && miniatura.size <= LIMITES.miniaturaBytes) {
      const tipoMini = await detectarTipo(miniatura.path, 'miniatura');
      if (tipoMini && ['image/jpeg', 'image/webp'].includes(tipoMini.mime)) {
        caminhoMiniatura = await guardar(miniatura.path, tipoMini.extensao);
        guardados.push(caminhoMiniatura);
      }
    }

    const relativo = await guardar(arquivo.path, tipo.extensao);
    guardados.push(relativo);

    const nome = limparNome(nomeInformado || arquivo.originalname);
    const id = await transacao(async (db) => {
      const novoId = await repo.inserir(db, {
        itemId,
        nomeOriginal: nome,
        arquivo: relativo,
        miniatura: caminhoMiniatura,
        tipoMime: tipo.mime,
        tamanho: arquivo.size,
        enviadoPor: usuarioId,
      });
      await historico.registrar(db, itemId, usuarioId, 'anexo_adicionado', `${tipo.ehFoto ? 'Foto adicionada' : 'Arquivo adicionado'}: ${nome}`);
      return novoId;
    });
    return (await repo.buscarPorId(pool, id))!;
  } catch (err) {
    for (const g of guardados) await descartar(caminhoAbsoluto(g));
    throw err;
  } finally {
    await descartar(arquivo.path);
    await descartar(miniatura?.path);
  }
}

/** Remoção lógica: só quem enviou pode remover. O arquivo permanece no disco. */
export async function remover(anexoId: number, usuarioId: number) {
  await transacao(async (db) => {
    const anexo = await repo.buscarArquivo(db, anexoId);
    if (!anexo) throw naoEncontrado('Anexo');
    if (anexo.enviado_por !== usuarioId) throw new HttpError(403, 'Só quem enviou o arquivo pode removê-lo.');
    await repo.marcarExcluido(db, anexoId, usuarioId);
    await historico.registrar(db, anexo.item_id, usuarioId, 'anexo_removido', `Anexo removido: ${anexo.nome_original}`);
  });
}

export const doItem = (itemId: number) => repo.doItem(pool, itemId);
export const buscarArquivo = (id: number) => repo.buscarArquivo(pool, id);
