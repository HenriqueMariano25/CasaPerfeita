import type { Item } from '../repositories/itens.js';
import { formatarDataBr } from './itens.js';

export const SEPARADOR = ';';
const BOM = '﻿';

export const CABECALHO = [
  'Código',
  'Cômodo',
  'Tipo',
  'Item',
  'Detalhe',
  'Responsável',
  'Status',
  'Prazo',
  'Criado em',
  'Atualizado em',
  'Atualizado por',
] as const;

// Células que começam com estes caracteres viram fórmula no Excel; prefixar com apóstrofo evita "CSV injection".
const INICIO_FORMULA = /^[=+\-@\t\r]/;

function celula(valor: string): string {
  let v = valor ?? '';
  if (INICIO_FORMULA.test(v)) v = `'${v}`;
  if (/[";\r\n]/.test(v)) v = `"${v.replace(/"/g, '""')}"`;
  return v;
}

function dataHoraBr(d: Date): string {
  const dt = new Intl.DateTimeFormat('pt-BR', {
    timeZone: process.env.TZ || 'America/Sao_Paulo',
    dateStyle: 'short',
    timeStyle: 'short',
  });
  return dt.format(d).replace(',', '');
}

/** CSV compatível com Excel em português: UTF-8 com BOM, separador ";" e quebra CRLF. */
export function gerarCsvItens(itens: Item[]): string {
  const linhas = [CABECALHO.map(celula).join(SEPARADOR)];
  for (const i of itens) {
    linhas.push(
      [
        i.codigo,
        i.comodo_nome,
        i.tipo,
        i.descricao,
        i.detalhe,
        i.responsavel,
        i.status,
        i.prazo ? formatarDataBr(i.prazo) : '',
        dataHoraBr(i.criado_em),
        dataHoraBr(i.atualizado_em),
        i.atualizado_por_nome ?? '',
      ]
        .map(celula)
        .join(SEPARADOR),
    );
  }
  return BOM + linhas.join('\r\n') + '\r\n';
}

/** Parser RFC 4180 simples (aspas, aspas duplicadas, quebras de linha dentro de aspas). */
export function lerCsv(conteudo: string): string[][] {
  const texto = conteudo.replace(/^﻿/, '');
  const primeiraLinha = texto.split(/\r?\n/, 1)[0] ?? '';
  const sep = primeiraLinha.includes(';') ? ';' : ',';

  const linhas: string[][] = [];
  let linha: string[] = [];
  let campo = '';
  let emAspas = false;

  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (emAspas) {
      if (c === '"') {
        if (texto[i + 1] === '"') {
          campo += '"';
          i++;
        } else {
          emAspas = false;
        }
      } else {
        campo += c;
      }
    } else if (c === '"') {
      emAspas = true;
    } else if (c === sep) {
      linha.push(campo);
      campo = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && texto[i + 1] === '\n') i++;
      linha.push(campo);
      linhas.push(linha);
      linha = [];
      campo = '';
    } else {
      campo += c;
    }
  }
  if (campo !== '' || linha.length > 0) {
    linha.push(campo);
    linhas.push(linha);
  }
  return linhas.filter((l) => l.some((v) => v.trim() !== ''));
}

/** Desfaz o apóstrofo de proteção colocado na exportação. */
export function limparCelula(valor: string | undefined): string {
  const v = (valor ?? '').trim();
  return v.startsWith("'") && INICIO_FORMULA.test(v.slice(1)) ? v.slice(1) : v;
}

/** Aceita "dd/mm/aaaa" ou "aaaa-mm-dd"; devolve "aaaa-mm-dd", null se vazio ou undefined se inválido. */
export function lerData(valor: string): string | null | undefined {
  const v = valor.trim();
  if (!v) return null;
  let iso: string | undefined;
  const br = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(v);
  if (br) iso = `${br[3]}-${br[2].padStart(2, '0')}-${br[1].padStart(2, '0')}`;
  else if (/^\d{4}-\d{2}-\d{2}$/.test(v)) iso = v;
  if (!iso) return undefined;
  const d = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(iso) ? iso : undefined;
}
