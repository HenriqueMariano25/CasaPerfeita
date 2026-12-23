import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { criarUsuario, logar, pool, prepararBanco } from './helpers.js';
import { gerarCsvItens, lerCsv, lerData, limparCelula } from '../services/csv.js';
import { importarCsv } from '../services/importacao.js';

describe('CSV: leitura, escrita e importação', () => {
  before(prepararBanco);
  after(() => pool.end());

  test('lerCsv trata aspas, ponto e vírgula e quebras de linha dentro de campos', () => {
    const linhas = lerCsv('﻿a;b;c\r\n1;"x; y";"linha 1\nlinha 2"\r\n2;"diz ""oi""";\r\n');
    assert.deepEqual(linhas, [
      ['a', 'b', 'c'],
      ['1', 'x; y', 'linha 1\nlinha 2'],
      ['2', 'diz "oi"', ''],
    ]);
  });

  test('exportação protege contra fórmulas e a leitura desfaz a proteção', () => {
    const csv = gerarCsvItens([
      {
        id: 1, codigo: 'SAL-01', comodo_id: 1, comodo_nome: 'Sala', tipo: 'Novo', descricao: '=HYPERLINK("x")',
        detalhe: 'a; b', responsavel: '', prazo: null, status: 'Pendente', criado_por: null, criado_por_nome: null,
        atualizado_por: null, atualizado_por_nome: null, criado_em: new Date(), atualizado_em: new Date(), anexos: 0,
      },
    ]);
    const [, linha] = lerCsv(csv);
    assert.equal(linha[3], `'=HYPERLINK("x")`);
    assert.equal(limparCelula(linha[3]), '=HYPERLINK("x")');
    assert.equal(linha[4], 'a; b');
  });

  test('lerData aceita dd/mm/aaaa e aaaa-mm-dd e recusa datas impossíveis', () => {
    assert.equal(lerData('05/03/2027'), '2027-03-05');
    assert.equal(lerData('2027-03-05'), '2027-03-05');
    assert.equal(lerData(''), null);
    assert.equal(lerData('31/02/2027'), undefined);
    assert.equal(lerData('amanhã'), undefined);
  });

  test('importa itens no formato da exportação, mantendo códigos e ignorando linhas inválidas', async () => {
    const csv = [
      'Código;Cômodo;Tipo;Item;Detalhe;Responsável;Status;Prazo;Criado em;Atualizado em;Atualizado por',
      'COZ-07;Cozinha;Ajuste;Trocar puxadores;Inox;Marceneiro;Em andamento;10/02/2027;;;',
      ';Sala;Novo;Instalar cortineiro;;;;;;;',
      ';Garagem;Novo;Portão;;;;;;;',
      ';Sala;Inexistente;Algo;;;;;;;',
    ].join('\r\n');

    const simulado = await importarCsv(csv, { usuarioId: null, criarComodos: false, simular: true });
    assert.equal(simulado.criados.length, 2);
    assert.equal((await pool.query('SELECT count(*)::int AS n FROM itens')).rows[0].n, 0, 'simulação não grava');

    const r = await importarCsv(csv, { usuarioId: null, criarComodos: false, simular: false });
    assert.deepEqual(r.criados, ['COZ-07', 'SAL-01']);
    assert.equal(r.ignorados.length, 2);
    assert.match(r.ignorados[0].motivo, /Garagem/);
    assert.match(r.ignorados[1].motivo, /tipo inválido/);

    // A sequência da cozinha continua depois do código importado.
    await criarUsuario('editor');
    const editor = await logar('editor@teste.com');
    const cozinha = (await pool.query("SELECT id FROM comodos WHERE nome = 'Cozinha'")).rows[0].id;
    const novo = await editor.post('/api/itens', { comodo_id: cozinha, tipo: 'Novo', descricao: 'Depois da importação' });
    assert.equal(novo.body.codigo, 'COZ-08');

    const repetido = await importarCsv(csv, { usuarioId: null, criarComodos: true, simular: false });
    assert.match(repetido.ignorados[0].motivo, /COZ-07 já existe/);
    assert.deepEqual(repetido.comodosCriados, ['Garagem']);
  });
});
