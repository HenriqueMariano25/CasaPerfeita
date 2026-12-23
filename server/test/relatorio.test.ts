import './ambiente.js';
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { app, criarUsuario, idDoComodo, logar, pool, prepararBanco, type Sessao } from './helpers.js';
import { gerarRelatorio } from '../services/relatorio.js';

/** O código do item é escrito em Courier (sem kerning), então aparece contíguo, em hexadecimal, no PDF sem compressão. */
const contemCodigo = (pdf: Buffer, codigo: string) => pdf.toString('latin1').includes(`<${Buffer.from(codigo).toString('hex')}>`);
const contarPaginas = (pdf: Buffer) => (pdf.toString('latin1').match(/\/Type \/Page\b/g) ?? []).length;

describe('Relatório PDF e filtros de pendências', () => {
  let editor: Sessao;
  let leitor: Sessao;
  let sala: number;
  let cozinha: number;

  before(async () => {
    await prepararBanco();
    await criarUsuario('editor');
    await criarUsuario('leitor');
    editor = await logar('editor@teste.com');
    leitor = await logar('leitor@teste.com');
    sala = await idDoComodo('Sala');
    cozinha = await idDoComodo('Cozinha');

    const criar = (corpo: object) => editor.post('/api/itens', corpo);
    await criar({ comodo_id: sala, tipo: 'Ajuste', descricao: 'Prumo da parede 🧱 → corrigir', prazo: '2020-01-10' }); // SAL-01 vencido
    await criar({ comodo_id: sala, tipo: 'Novo', descricao: 'Tomada extra', status: 'Em andamento', prazo: '2099-01-01' }); // SAL-02
    await criar({ comodo_id: cozinha, tipo: 'Previsto', descricao: 'Coifa', status: 'Concluído', prazo: '2020-01-10' }); // COZ-01
    await criar({ comodo_id: cozinha, tipo: 'Ajuste', descricao: 'Rejunte', status: 'Bloqueado' }); // COZ-02
    await criar({ comodo_id: cozinha, tipo: 'Ajuste', descricao: 'Pintura', status: 'Cancelado' }); // COZ-03
  });
  after(() => pool.end());

  test('filtro "abertos" traz pendente, em andamento e bloqueado', async () => {
    const r = await editor.get('/api/itens?status=abertos');
    assert.deepEqual(r.body.map((i: { codigo: string }) => i.codigo).sort(), ['COZ-02', 'SAL-01', 'SAL-02']);
  });

  test('filtro "vencidos" traz só itens em aberto com prazo passado', async () => {
    const r = await editor.get('/api/itens?status=vencidos');
    assert.deepEqual(r.body.map((i: { codigo: string }) => i.codigo), ['SAL-01'], 'COZ-01 tem prazo passado, mas está concluído');
  });

  test('relatório exige login e qualquer papel pode gerar', async () => {
    assert.equal((await request(app).get('/api/itens/relatorio.pdf')).status, 401);
    const r = await leitor.get('/api/itens/relatorio.pdf?status=abertos').buffer(true).parse((res, cb) => {
      const partes: Buffer[] = [];
      res.on('data', (c: Buffer) => partes.push(c));
      res.on('end', () => cb(null, Buffer.concat(partes)));
    });
    assert.equal(r.status, 200);
    assert.equal(r.headers['content-type'], 'application/pdf');
    assert.match(String(r.headers['content-disposition']), /^inline; filename="relatorio-obra-\d{4}-\d{2}-\d{2}\.pdf"$/);
    assert.equal((r.body as Buffer).subarray(0, 5).toString(), '%PDF-');
    assert.equal(r.headers['content-security-policy'], undefined, 'sem CSP para o leitor de PDF do navegador funcionar');
  });

  test('o relatório contém apenas os itens filtrados (e não quebra com emoji e setas)', async () => {
    const abertos = await gerarRelatorio({ status: 'abertos', ordem: 'codigo' }, 'Teste', false, false);
    for (const c of ['SAL-01', 'SAL-02', 'COZ-02']) assert.ok(contemCodigo(abertos, c), `deveria conter ${c}`);
    for (const c of ['COZ-01', 'COZ-03']) assert.ok(!contemCodigo(abertos, c), `não deveria conter ${c}`);

    const cozinhaApenas = await gerarRelatorio({ comodo_id: cozinha, ordem: 'codigo' }, 'Teste', false, false);
    assert.ok(contemCodigo(cozinhaApenas, 'COZ-03'));
    assert.ok(!contemCodigo(cozinhaApenas, 'SAL-01'));
  });

  test('sem resultados ainda gera um PDF válido', async () => {
    const vazio = await gerarRelatorio({ q: 'nada-com-isso', ordem: 'codigo' }, 'Teste', false, false);
    assert.equal(vazio.subarray(0, 5).toString(), '%PDF-');
    assert.equal(contarPaginas(vazio), 1);
  });

  test('muitos itens quebram em várias páginas', async () => {
    for (let n = 0; n < 45; n++) {
      await editor.post('/api/itens', { comodo_id: sala, tipo: 'Ajuste', descricao: `Item de volume ${n}`, detalhe: 'Detalhe '.repeat(20) });
    }
    const pdf = await gerarRelatorio({ ordem: 'codigo' }, 'Teste', false, false);
    assert.ok(contarPaginas(pdf) >= 3, `esperava 3+ páginas, veio ${contarPaginas(pdf)}`);
  });

  test('com fotos ativado, miniatura ilegível é ignorada sem quebrar o relatório', async () => {
    const itemId = (await editor.get('/api/itens?q=Tomada')).body[0].id;
    const jpegFalso = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(64, 7)]);
    const r = await editor.agente
      .post(`/api/itens/${itemId}/anexos`)
      .set('X-CSRF-Token', editor.csrf)
      .attach('arquivo', jpegFalso, 'foto.jpg')
      .attach('miniatura', jpegFalso, 'mini.jpg');
    assert.equal(r.status, 201);
    const pdf = await gerarRelatorio({ q: 'Tomada', ordem: 'codigo' }, 'Teste', true, false);
    assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
    assert.ok(contemCodigo(pdf, 'SAL-02'));
  });
});
