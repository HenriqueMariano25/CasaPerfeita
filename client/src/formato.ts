import { STATUS_ABERTOS, type Item } from './types';

export function dataBr(iso: string | null | undefined): string {
  if (!iso) return '';
  const [a, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${a}`;
}

const formatoDataHora = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

export function dataHora(iso: string): string {
  return formatoDataHora.format(new Date(iso));
}

export function tempoRelativo(iso: string): string {
  const seg = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (seg < 60) return 'agora';
  const min = Math.round(seg / 60);
  if (min < 60) return `há ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.round(h / 24);
  if (d < 7) return d === 1 ? 'ontem' : `há ${d} dias`;
  return formatoData.format(new Date(iso));
}

const formatoData = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short' });

/** Data de hoje no fuso do navegador, no formato AAAA-MM-DD. */
export function hojeIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function estaVencido(item: Pick<Item, 'prazo' | 'status'>): boolean {
  return !!item.prazo && item.prazo < hojeIso() && STATUS_ABERTOS.includes(item.status);
}

export function classeStatus(status: string): string {
  return `status-${status
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, '-')}`;
}

export const NOMES_ACOES: Record<string, string> = {
  criado: 'Criado',
  editado: 'Editado',
  status_alterado: 'Status',
  excluido: 'Excluído',
  anexo_adicionado: 'Anexo',
  anexo_removido: 'Anexo',
};
