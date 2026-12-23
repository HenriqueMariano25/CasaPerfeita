import { Router, type Response } from 'express';
import multer from 'multer';
import { LIMITES } from '../dominio.js';
import { HttpError, naoEncontrado } from '../erros.js';
import { podeEditar } from '../middlewares/sessao.js';
import * as servico from '../services/anexos.js';
import { caminhoAbsoluto, descartar, pastaTemporaria } from '../services/armazenamento.js';
import { exibivelInline } from '../services/tiposArquivo.js';
import { idParam } from '../validacao.js';

const upload = multer({
  dest: pastaTemporaria(),
  limits: { fileSize: LIMITES.anexoBytes, files: 2, fields: 5, fieldSize: 1024 },
});

/** Upload: POST /api/itens/:id/anexos (campo "arquivo" e, para fotos, "miniatura" opcional). */
export const rotasAnexosDoItem = Router({ mergeParams: true });

rotasAnexosDoItem.post(
  '/',
  podeEditar,
  upload.fields([
    { name: 'arquivo', maxCount: 1 },
    { name: 'miniatura', maxCount: 1 },
  ]),
  async (req, res) => {
    const arquivos = (req.files ?? {}) as Record<string, Express.Multer.File[]>;
    const arquivo = arquivos.arquivo?.[0];
    const miniatura = arquivos.miniatura?.[0];
    let entregueAoServico = false;
    try {
      const itemId = idParam.parse((req.params as Record<string, string>).id);
      if (!arquivo) throw new HttpError(400, 'Selecione um arquivo.');
      const nome = typeof req.body?.nome === 'string' ? req.body.nome : undefined;
      entregueAoServico = true; // a partir daqui o serviço cuida dos temporários
      res.status(201).json(await servico.adicionar(itemId, arquivo, miniatura, nome, req.usuario!.id));
    } finally {
      if (!entregueAoServico) {
        await descartar(arquivo?.path);
        await descartar(miniatura?.path);
      }
    }
  },
);

/** Download e remoção: /api/anexos/:id */
export const rotasAnexos = Router();

function disposicao(tipo: 'inline' | 'attachment', nome: string): string {
  const ascii = nome.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
  return `${tipo}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(nome)}`;
}

function enviar(res: Response, caminhoRelativo: string, mime: string, disposicaoHeader: string) {
  res.setHeader('Content-Type', mime);
  res.setHeader('Content-Disposition', disposicaoHeader);
  res.setHeader('Cache-Control', 'private, max-age=86400');
  // Mesmo que um arquivo seja aberto direto no navegador, ele não consegue executar nada.
  res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox");
  res.sendFile(caminhoAbsoluto(caminhoRelativo));
}

rotasAnexos.get('/:id/arquivo', async (req, res) => {
  const anexo = await servico.buscarArquivo(idParam.parse(req.params.id));
  if (!anexo) throw naoEncontrado('Anexo');
  const inline = exibivelInline(anexo.tipo_mime) && req.query.baixar === undefined;
  enviar(res, anexo.arquivo, anexo.tipo_mime, disposicao(inline ? 'inline' : 'attachment', anexo.nome_original));
});

rotasAnexos.get('/:id/miniatura', async (req, res) => {
  const anexo = await servico.buscarArquivo(idParam.parse(req.params.id));
  if (!anexo?.miniatura) throw naoEncontrado('Miniatura');
  const mime = anexo.miniatura.endsWith('.webp') ? 'image/webp' : 'image/jpeg';
  enviar(res, anexo.miniatura, mime, disposicao('inline', `miniatura-${anexo.id}`));
});

rotasAnexos.delete('/:id', podeEditar, async (req, res) => {
  await servico.remover(idParam.parse(req.params.id), req.usuario!.id);
  res.status(204).end();
});
