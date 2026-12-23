import fs from 'node:fs/promises';
import PDFDocument from 'pdfkit';
import { config } from '../config.js';
import { STATUS_ABERTOS, type Status } from '../dominio.js';
import type { Item } from '../repositories/itens.js';
import { formatarDataBr } from './itens.js';

export interface OpcoesRelatorio {
  /** Linhas como "Status: Em aberto", já em português. Vazio = sem filtros. */
  filtros: string[];
  geradoPor: string;
  /** Caminhos absolutos das miniaturas JPEG por item (até 4 exibidas). */
  fotos?: Map<number, { caminhos: string[]; total: number }>;
  comprimir?: boolean;
}

// A4 paisagem: cabe a tabela inteira com folga para o texto do item.
const LARGURA = 841.89;
const ALTURA = 595.28;
const MARGEM = 36;
const RODAPE = 30;
const UTIL = LARGURA - MARGEM * 2;

const COR = {
  texto: '#1c1c19',
  texto2: '#5c5b54',
  texto3: '#8a8980',
  borda: '#e3e2dc',
  fundo2: '#f0f0ec',
  primaria: '#0f766e',
  alerta: '#b45309',
  alertaSuave: '#fdf3e1',
};

const CORES_STATUS: Record<Status, [string, string]> = {
  Pendente: ['#eeeeea', '#4a4943'],
  'Em andamento': ['#e0ecfb', '#1d4f91'],
  Concluído: ['#dff3e6', '#166534'],
  Bloqueado: ['#fde4e1', '#a1261b'],
  Cancelado: ['#ececec', '#777777'],
};

const COLUNAS = [
  { chave: 'codigo', titulo: 'Código', largura: 58 },
  { chave: 'tipo', titulo: 'Tipo', largura: 56 },
  { chave: 'item', titulo: 'Item / detalhe', largura: 290 },
  { chave: 'responsavel', titulo: 'Responsável', largura: 104 },
  { chave: 'status', titulo: 'Status', largura: 80 },
  { chave: 'prazo', titulo: 'Prazo', largura: 66 },
  { chave: 'atualizacao', titulo: 'Última atualização', largura: UTIL - (58 + 56 + 290 + 104 + 80 + 66) },
] as const;
const PAD = 5;
const FOTO = { largura: 84, altura: 63, espaco: 6 };
const MAX_DETALHE = 450;

// As fontes padrão do PDF (Helvetica) usam a codificação WinAnsi: acentos do português funcionam,
// mas símbolos fora dela (emoji, setas) viram lixo. Trocamos por equivalentes ou "?".
const EXTRAS_WINANSI = new Set('€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ');
function texto(valor: string | null | undefined): string {
  if (!valor) return '';
  return valor
    .replace(/→/g, '->')
    .replace(/←/g, '<-')
    .replace(/[ -​ ]/g, ' ')
    .replace(/[^\n\t -ÿ]/gu, (c) => (EXTRAS_WINANSI.has(c) ? c : '?'));
}

const dataHora = (d: Date) =>
  new Intl.DateTimeFormat('pt-BR', { timeZone: process.env.TZ || 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' })
    .format(d)
    .replace(',', '');

const hojeIso = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: process.env.TZ || 'America/Sao_Paulo' }).format(new Date());

const estaVencido = (i: Item, hoje: string) => !!i.prazo && i.prazo < hoje && STATUS_ABERTOS.includes(i.status);

export async function gerarRelatorioPdf(itens: Item[], opcoes: OpcoesRelatorio): Promise<Buffer> {
  const doc = new PDFDocument({
    size: 'A4',
    layout: 'landscape',
    margins: { top: MARGEM, bottom: MARGEM, left: MARGEM, right: MARGEM },
    bufferPages: true,
    compress: opcoes.comprimir ?? true,
    info: { Title: texto(`Relatório da obra · ${config.appNome}`), Author: texto(opcoes.geradoPor), Creator: texto(config.appNome) },
  });
  const partes: Buffer[] = [];
  doc.on('data', (p: Buffer) => partes.push(p));
  const terminou = new Promise<Buffer>((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(partes)));
    doc.on('error', reject);
  });

  const geradoEm = new Date();
  const hoje = hojeIso();
  const limiteY = ALTURA - MARGEM - RODAPE;
  let y = MARGEM;

  // ---------- Cabeçalho ----------
  doc.fillColor(COR.primaria).font('Helvetica-Bold').fontSize(18).text('Relatório da obra', MARGEM, y);
  y = doc.y + 2;
  doc.fillColor(COR.texto2).font('Helvetica').fontSize(9)
    .text(texto(`Gerado em ${dataHora(geradoEm)} por ${opcoes.geradoPor}`), MARGEM, y);
  y = doc.y + 4;
  doc.fillColor(COR.texto).font('Helvetica-Bold').fontSize(9).text('Filtros: ', MARGEM, y, { continued: true })
    .font('Helvetica').text(texto(opcoes.filtros.length ? opcoes.filtros.join('  ·  ') : 'nenhum (todos os itens)'), { width: UTIL - 40 });
  y = doc.y + 10;

  // ---------- Resumo ----------
  const contar = (f: (i: Item) => boolean) => itens.filter(f).length;
  const caixas: [string, number, string?][] = [
    ['Itens', itens.length],
    ['Em aberto', contar((i) => STATUS_ABERTOS.includes(i.status))],
    ['Prazo vencido', contar((i) => estaVencido(i, hoje)), COR.alerta],
    ['Pendentes', contar((i) => i.status === 'Pendente')],
    ['Em andamento', contar((i) => i.status === 'Em andamento')],
    ['Bloqueados', contar((i) => i.status === 'Bloqueado')],
    ['Concluídos', contar((i) => i.status === 'Concluído')],
  ];
  const larguraCaixa = (UTIL - 8 * (caixas.length - 1)) / caixas.length;
  caixas.forEach(([rotulo, valor, cor], n) => {
    const x = MARGEM + n * (larguraCaixa + 8);
    doc.roundedRect(x, y, larguraCaixa, 42, 5).fillAndStroke('#ffffff', COR.borda);
    doc.fillColor(COR.texto3).font('Helvetica').fontSize(8).text(texto(rotulo), x + 8, y + 7, { width: larguraCaixa - 16 });
    doc.fillColor(cor && valor ? cor : COR.texto).font('Helvetica-Bold').fontSize(16).text(String(valor), x + 8, y + 19);
  });
  y += 42 + 14;

  if (itens.length === 0) {
    doc.fillColor(COR.texto2).font('Helvetica').fontSize(11).text('Nenhum item encontrado com os filtros aplicados.', MARGEM, y);
  }

  // ---------- Tabela por cômodo ----------
  const desenharCabecalhoTabela = () => {
    doc.rect(MARGEM, y, UTIL, 18).fill(COR.fundo2);
    let x = MARGEM;
    doc.fillColor(COR.texto3).font('Helvetica-Bold').fontSize(7.5);
    for (const c of COLUNAS) {
      doc.text(c.titulo.toUpperCase(), x + PAD, y + 6, { width: c.largura - PAD * 2, lineBreak: false });
      x += c.largura;
    }
    y += 18;
  };

  const desenharTituloComodo = (nome: string, resumo: string) => {
    doc.fillColor(COR.texto).font('Helvetica-Bold').fontSize(12).text(texto(nome), MARGEM, y, { continued: true })
      .fillColor(COR.texto3).font('Helvetica').fontSize(9).text(`   ${resumo}`);
    y = doc.y + 4;
  };

  const novaPagina = (nomeComodo: string) => {
    doc.addPage();
    y = MARGEM;
    desenharTituloComodo(nomeComodo, '(continuação)');
    desenharCabecalhoTabela();
  };

  // Itens já vêm ordenados por cômodo; agrupamos mantendo a ordem.
  const grupos: { nome: string; itens: Item[] }[] = [];
  for (const i of itens) {
    const ultimo = grupos[grupos.length - 1];
    if (ultimo && ultimo.itens[0].comodo_id === i.comodo_id) ultimo.itens.push(i);
    else grupos.push({ nome: i.comodo_nome, itens: [i] });
  }

  for (const g of grupos) {
    const abertos = g.itens.filter((i) => STATUS_ABERTOS.includes(i.status)).length;
    const resumo = `${g.itens.length} ${g.itens.length === 1 ? 'item' : 'itens'} · ${abertos} em aberto`;
    // Título + cabeçalho + ao menos uma linha precisam caber juntos.
    if (y + 60 > limiteY) {
      doc.addPage();
      y = MARGEM;
    }
    desenharTituloComodo(g.nome, resumo);
    desenharCabecalhoTabela();

    for (const item of g.itens) {
      const vencido = estaVencido(item, hoje);
      const detalhe = item.detalhe.length > MAX_DETALHE ? `${item.detalhe.slice(0, MAX_DETALHE - 1)}…` : item.detalhe;
      const larguraItem = COLUNAS[2].largura - PAD * 2;
      const atualizacao = `${dataHora(item.atualizado_em)}${item.atualizado_por_nome ? `\npor ${item.atualizado_por_nome}` : ''}`;

      doc.font('Helvetica-Bold').fontSize(9);
      let alturaItem = doc.heightOfString(texto(item.descricao), { width: larguraItem });
      doc.font('Helvetica').fontSize(8);
      if (detalhe) alturaItem += 2 + doc.heightOfString(texto(detalhe), { width: larguraItem });
      const alturaResp = doc.heightOfString(texto(item.responsavel) || '—', { width: COLUNAS[3].largura - PAD * 2 });
      const alturaAtual = doc.heightOfString(texto(atualizacao), { width: COLUNAS[6].largura - PAD * 2 });
      const fotos = opcoes.fotos?.get(item.id);
      const alturaFotos = fotos?.caminhos.length ? FOTO.altura + 6 : 0;
      const alturaLinha = Math.max(alturaItem, alturaResp, alturaAtual, 22) + alturaFotos + PAD * 2;

      if (y + alturaLinha > limiteY) novaPagina(g.nome);

      const topo = y;
      if (vencido) {
        doc.rect(MARGEM, topo, UTIL, alturaLinha).fill(COR.alertaSuave);
        doc.rect(MARGEM, topo, 3, alturaLinha).fill(COR.alerta);
      }

      let x = MARGEM;
      const col = (n: number) => {
        const inicio = x;
        x += COLUNAS[n].largura;
        return inicio + PAD;
      };

      doc.fillColor(COR.texto2).font('Courier-Bold').fontSize(8.5).text(item.codigo, col(0), topo + PAD + 1, { width: COLUNAS[0].largura - PAD * 2 });
      doc.fillColor(COR.texto2).font('Helvetica').fontSize(8.5).text(item.tipo, col(1), topo + PAD + 1, { width: COLUNAS[1].largura - PAD * 2 });

      const xItem = col(2);
      doc.fillColor(COR.texto).font('Helvetica-Bold').fontSize(9).text(texto(item.descricao), xItem, topo + PAD, { width: larguraItem });
      if (detalhe) doc.fillColor(COR.texto2).font('Helvetica').fontSize(8).text(texto(detalhe), xItem, doc.y + 2, { width: larguraItem });

      doc.fillColor(item.responsavel ? COR.texto : COR.texto3).font('Helvetica').fontSize(8.5)
        .text(texto(item.responsavel) || '—', col(3), topo + PAD + 1, { width: COLUNAS[3].largura - PAD * 2 });

      // Status como "pílula" colorida.
      const xStatus = col(4);
      const [fundo, frente] = CORES_STATUS[item.status];
      doc.font('Helvetica-Bold').fontSize(7.5);
      const larguraPilula = doc.widthOfString(texto(item.status)) + 12;
      doc.roundedRect(xStatus, topo + PAD, larguraPilula, 13, 6.5).fill(fundo);
      doc.fillColor(frente).text(texto(item.status), xStatus + 6, topo + PAD + 3, { lineBreak: false });

      const xPrazo = col(5);
      if (item.prazo) {
        doc.fillColor(vencido ? COR.alerta : COR.texto).font(vencido ? 'Helvetica-Bold' : 'Helvetica').fontSize(8.5)
          .text(formatarDataBr(item.prazo), xPrazo, topo + PAD + 1, { lineBreak: false });
        if (vencido) doc.fontSize(7).text('VENCIDO', xPrazo, topo + PAD + 12, { lineBreak: false });
      } else {
        doc.fillColor(COR.texto3).font('Helvetica').fontSize(8.5).text('—', xPrazo, topo + PAD + 1, { lineBreak: false });
      }

      doc.fillColor(COR.texto2).font('Helvetica').fontSize(8)
        .text(texto(atualizacao), col(6), topo + PAD + 1, { width: COLUNAS[6].largura - PAD * 2 });

      if (fotos?.caminhos.length) {
        const yFotos = topo + alturaLinha - PAD - FOTO.altura;
        let xf = xItem;
        for (const caminho of fotos.caminhos) {
          try {
            const imagem = await fs.readFile(caminho);
            doc.image(imagem, xf, yFotos, { fit: [FOTO.largura, FOTO.altura], align: 'center', valign: 'center' });
            doc.rect(xf, yFotos, FOTO.largura, FOTO.altura).lineWidth(0.5).stroke(COR.borda);
            xf += FOTO.largura + FOTO.espaco;
          } catch {
            // Arquivo ausente ou ilegível: segue sem a miniatura.
          }
        }
        const restantes = fotos.total - fotos.caminhos.length;
        if (restantes > 0) {
          doc.fillColor(COR.texto3).font('Helvetica').fontSize(8)
            .text(`+${restantes} foto${restantes > 1 ? 's' : ''}`, xf + 2, yFotos + FOTO.altura / 2 - 4, { lineBreak: false });
        }
      }

      y = topo + alturaLinha;
      doc.moveTo(MARGEM, y).lineTo(MARGEM + UTIL, y).lineWidth(0.5).stroke(COR.borda);
    }
    y += 16;
  }

  // ---------- Rodapé com paginação ----------
  const paginas = doc.bufferedPageRange();
  for (let n = 0; n < paginas.count; n++) {
    doc.switchToPage(paginas.start + n);
    doc.page.margins.bottom = 0; // escrever na área do rodapé sem criar página nova
    const yRodape = ALTURA - MARGEM + 6;
    doc.fillColor(COR.texto3).font('Helvetica').fontSize(7.5)
      .text(texto(`${config.appNome} · relatório gerado em ${dataHora(geradoEm)}`), MARGEM, yRodape, { lineBreak: false })
      .text(`Página ${n + 1} de ${paginas.count}`, MARGEM, yRodape, { width: UTIL, align: 'right', lineBreak: false });
  }

  doc.end();
  return terminou;
}
