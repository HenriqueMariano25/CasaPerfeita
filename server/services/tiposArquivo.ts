import fs from 'node:fs/promises';

export interface TipoDetectado {
  mime: string;
  extensao: string;
  ehFoto: boolean;
}

const MARCAS_HEIC = new Set(['heic', 'heix', 'heim', 'heis', 'hevc', 'hevx', 'mif1', 'msf1']);

async function lerInicio(caminho: string, bytes = 16): Promise<Buffer> {
  const arquivo = await fs.open(caminho, 'r');
  try {
    const buffer = Buffer.alloc(bytes);
    const { bytesRead } = await arquivo.read(buffer, 0, bytes, 0);
    return buffer.subarray(0, bytesRead);
  } finally {
    await arquivo.close();
  }
}

/**
 * Identifica o tipo pelo conteúdo (assinatura dos primeiros bytes), nunca pela extensão ou pelo
 * Content-Type enviado pelo navegador. Para Excel, que usa formatos de contêiner genéricos (ZIP/OLE),
 * a extensão também precisa bater.
 */
export async function detectarTipo(caminho: string, nomeOriginal: string): Promise<TipoDetectado | null> {
  const b = await lerInicio(caminho);
  const ext = nomeOriginal.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? '';
  const comeca = (...bytes: number[]) => bytes.every((v, i) => b[i] === v);

  if (comeca(0xff, 0xd8, 0xff)) return { mime: 'image/jpeg', extensao: '.jpg', ehFoto: true };
  if (comeca(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return { mime: 'image/png', extensao: '.png', ehFoto: true };
  if (b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP') {
    return { mime: 'image/webp', extensao: '.webp', ehFoto: true };
  }
  if (b.subarray(4, 8).toString('latin1') === 'ftyp' && MARCAS_HEIC.has(b.subarray(8, 12).toString('latin1'))) {
    return { mime: 'image/heic', extensao: '.heic', ehFoto: true };
  }
  if (b.subarray(0, 5).toString('latin1') === '%PDF-') return { mime: 'application/pdf', extensao: '.pdf', ehFoto: false };
  if (comeca(0x50, 0x4b, 0x03, 0x04) && ext === 'xlsx') {
    return { mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', extensao: '.xlsx', ehFoto: false };
  }
  if (comeca(0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1) && ext === 'xls') {
    return { mime: 'application/vnd.ms-excel', extensao: '.xls', ehFoto: false };
  }
  return null;
}

/** Tipos que o navegador pode exibir inline com segurança (imagens raster; nada que execute código). */
export const exibivelInline = (mime: string) => ['image/jpeg', 'image/png', 'image/webp'].includes(mime);
