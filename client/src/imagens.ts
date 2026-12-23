/**
 * Prepara fotos no próprio navegador antes do envio:
 * - reduz para no máximo 2560 px no lado maior, JPEG qualidade 0,85 (detalhe suficiente para ver fissuras e acabamento);
 * - gera uma miniatura de 480 px para a galeria;
 * - a recodificação descarta os metadados EXIF (inclusive a localização GPS da foto).
 * Arquivos que não são imagem, ou fotos que o navegador não consegue abrir (ex.: HEIC fora do Safari), vão como estão.
 */
const LADO_MAXIMO = 2560;
const QUALIDADE = 0.85;
const LADO_MINIATURA = 480;
const QUALIDADE_MINIATURA = 0.75;

export const TAMANHO_MAXIMO = 20 * 1024 * 1024;
export const ACEITOS = 'image/*,.heic,.heif,application/pdf,.pdf,.xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel';

export interface ArquivoPreparado {
  arquivo: Blob;
  nome: string;
  miniatura?: Blob;
}

const ehImagem = (f: File) => f.type.startsWith('image/') || /\.(jpe?g|png|webp|heic|heif)$/i.test(f.name);

async function decodificar(arquivo: File): Promise<ImageBitmap | null> {
  try {
    return await createImageBitmap(arquivo, { imageOrientation: 'from-image' });
  } catch {
    return null;
  }
}

function redimensionar(imagem: ImageBitmap, ladoMaximo: number, qualidade: number): Promise<Blob> {
  const escala = Math.min(1, ladoMaximo / Math.max(imagem.width, imagem.height));
  const largura = Math.round(imagem.width * escala);
  const altura = Math.round(imagem.height * escala);
  const canvas = document.createElement('canvas');
  canvas.width = largura;
  canvas.height = altura;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff'; // PNG com transparência não fica com fundo preto
  ctx.fillRect(0, 0, largura, altura);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(imagem, 0, 0, largura, altura);
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Falha ao processar a foto.'))), 'image/jpeg', qualidade),
  );
}

export async function prepararArquivo(arquivo: File): Promise<ArquivoPreparado> {
  if (!ehImagem(arquivo)) return { arquivo, nome: arquivo.name };
  const imagem = await decodificar(arquivo);
  if (!imagem) return { arquivo, nome: arquivo.name };
  try {
    const [reduzida, miniatura] = await Promise.all([
      redimensionar(imagem, LADO_MAXIMO, QUALIDADE),
      redimensionar(imagem, LADO_MINIATURA, QUALIDADE_MINIATURA),
    ]);
    const nome = arquivo.name.replace(/\.[^.]+$/, '') + '.jpg';
    return { arquivo: reduzida, nome, miniatura };
  } finally {
    imagem.close();
  }
}

export function formatarTamanho(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
}
