import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { criarUsuario, idDoComodo, logar, pool, prepararBanco, type Sessao } from './helpers.js';

describe('Itens e histórico', () => {
  let editor: Sessao;
  let cozinha: number;
  let banheiro: number;

  before(async () => {
    await prepararBanco();
    await criarUsuario('editor');
    editor = await logar('editor@teste.com');
    cozinha = await idDoComodo('Cozinha');
    banheiro = await idDoComodo('Banheiro');
  });
  after(() => pool.end());

  test('criação gera código sequencial por cômodo e registra histórico', async () => {
    const r1 = await editor.post('/api/itens', {
      comodo_id: cozinha,
      tipo: 'Ajuste',
      descricao: 'Trocar torneira da pia',
      detalhe: 'Modelo monocomando',
      responsavel: 'Construtora',
      prazo: '2027-01-15',
    });
    assert.equal(r1.status, 201);
    assert.equal(r1.body.codigo, 'COZ-01');
    assert.equal(r1.body.status, 'Pendente');
    assert.equal(r1.body.prazo, '2027-01-15');
    assert.equal(r1.body.criado_por_nome, 'Usuário editor');

    const r2 = await editor.post('/api/itens', { comodo_id: cozinha, tipo: 'Novo', descricao: 'Instalar coifa' });
    const r3 = await editor.post('/api/itens', { comodo_id: banheiro, tipo: 'Previsto', descricao: 'Box de vidro' });
    assert.equal(r2.body.codigo, 'COZ-02');
    assert.equal(r3.body.codigo, 'BAN-01');

    const det = await editor.get(`/api/itens/${r1.body.id}`);
    assert.equal(det.body.historico.length, 1);
    assert.equal(det.body.historico[0].acao, 'criado');
    assert.equal(det.body.historico[0].usuario_nome, 'Usuário editor');
  });

  test('valida entradas no servidor', async () => {
    const vazio = await editor.post('/api/itens', { comodo_id: cozinha, tipo: 'Ajuste', descricao: '   ' });
    assert.equal(vazio.status, 400);
    assert.equal(vazio.body.campos.descricao, 'Campo obrigatório.');

    const longo = await editor.post('/api/itens', { comodo_id: cozinha, tipo: 'Ajuste', descricao: 'x'.repeat(201) });
    assert.equal(longo.status, 400);
    assert.match(longo.body.campos.descricao, /Máximo de 200/);

    const tipo = await editor.post('/api/itens', { comodo_id: cozinha, tipo: 'Outro', descricao: 'ok' });
    assert.equal(tipo.status, 400);
    assert.ok(tipo.body.campos.tipo);

    const prazo = await editor.post('/api/itens', { comodo_id: cozinha, tipo: 'Novo', descricao: 'ok', prazo: '15/01/2027' });
    assert.equal(prazo.status, 400);

    const comodo = await editor.post('/api/itens', { comodo_id: 9999, tipo: 'Novo', descricao: 'ok' });
    assert.equal(comodo.status, 400);
  });

  test('troca de status gera registro no histórico', async () => {
    const criado = await editor.post('/api/itens', { comodo_id: cozinha, tipo: 'Ajuste', descricao: 'Rejunte' });
    const id = criado.body.id;

    const r = await editor.patch(`/api/itens/${id}/status`, { status: 'Em andamento' });
    assert.equal(r.status, 200);
    assert.equal(r.body.status, 'Em andamento');

    const det = await editor.get(`/api/itens/${id}`);
    const registro = det.body.historico[0];
    assert.equal(registro.acao, 'status_alterado');
    assert.equal(registro.detalhe, 'status: Pendente → Em andamento');

    // Mesmo status de novo não gera registro duplicado.
    await editor.patch(`/api/itens/${id}/status`, { status: 'Em andamento' });
    const det2 = await editor.get(`/api/itens/${id}`);
    assert.equal(det2.body.historico.length, 2);

    const invalido = await editor.patch(`/api/itens/${id}/status`, { status: 'Feito' });
    assert.equal(invalido.status, 400);
  });

  test('edição registra o que mudou', async () => {
    const criado = await editor.post('/api/itens', { comodo_id: cozinha, tipo: 'Ajuste', descricao: 'Pintura' });
    const id = criado.body.id;
    const r = await editor.put(`/api/itens/${id}`, {
      comodo_id: banheiro,
      tipo: 'Ajuste',
      descricao: 'Pintura',
      responsavel: 'Pintor',
      prazo: '2027-02-01',
      status: 'Concluído',
    });
    assert.equal(r.status, 200);
    assert.equal(r.body.item.comodo_nome, 'Banheiro');
    assert.equal(r.body.item.codigo, criado.body.codigo, 'o código não muda ao trocar de cômodo');

    const acoes = r.body.historico.map((h: { acao: string }) => h.acao);
    assert.deepEqual(acoes, ['status_alterado', 'editado', 'criado']);
    const editado = r.body.historico[1].detalhe;
    assert.match(editado, /cômodo: Cozinha → Banheiro/);
    assert.match(editado, /responsável: — → Pintor/);
    assert.match(editado, /prazo: — → 01\/02\/2027/);
  });

  test('histórico não pode ser alterado nem apagado, nem direto no banco', async () => {
    await assert.rejects(pool.query("UPDATE historico SET detalhe = 'adulterado'"), /não podem ser alterados/);
    await assert.rejects(pool.query('DELETE FROM historico'), /não podem ser alterados/);
  });

  test('filtros, busca e ordenação', async () => {
    const porTipo = await editor.get('/api/itens?tipo=Previsto');
    assert.ok(porTipo.body.length >= 1);
    assert.ok(porTipo.body.every((i: { tipo: string }) => i.tipo === 'Previsto'));

    const busca = await editor.get('/api/itens?q=monocomando');
    assert.equal(busca.body.length, 1, 'busca também no detalhe');
    assert.equal(busca.body[0].codigo, 'COZ-01');

    const curinga = await editor.get(`/api/itens?q=${encodeURIComponent('%')}`);
    assert.equal(curinga.body.length, 0, '% é tratado como texto, não como curinga');

    const porComodo = await editor.get(`/api/itens?comodo_id=${banheiro}&status=Conclu%C3%ADdo`);
    assert.ok(porComodo.body.every((i: { comodo_id: number; status: string }) => i.comodo_id === banheiro && i.status === 'Concluído'));

    const porPrazo = await editor.get(`/api/itens?comodo_id=${cozinha}&ordem=prazo`);
    assert.equal(porPrazo.body[0].codigo, 'COZ-01', 'itens com prazo vêm antes dos sem prazo');

    assert.equal((await editor.get('/api/itens?ordem=qualquer')).status, 400);
  });

  test('resumo por cômodo e histórico geral recente', async () => {
    const resumo = await editor.get('/api/comodos/resumo');
    const coz = resumo.body.find((c: { nome: string }) => c.nome === 'Cozinha');
    assert.equal(coz.total, 3);
    assert.equal(coz.abertos, 3);
    assert.equal(coz.ajuste + coz.novo + coz.previsto, coz.total);

    const hist = await editor.get('/api/historico?limite=3');
    assert.equal(hist.body.length, 3);
    assert.ok(hist.body[0].item_codigo);
  });

  test('exporta CSV compatível com Excel (BOM, ponto e vírgula)', async () => {
    const r = await editor.get('/api/itens/exportar.csv?tipo=Ajuste').buffer(true).parse((res, cb) => {
      const partes: Buffer[] = [];
      res.on('data', (c: Buffer) => partes.push(c));
      res.on('end', () => cb(null, Buffer.concat(partes)));
    });
    assert.equal(r.status, 200);
    assert.match(String(r.headers['content-type']), /text\/csv/);
    assert.match(String(r.headers['content-disposition']), /attachment; filename="obra-itens-/);
    const bytes = r.body as Buffer;
    assert.deepEqual([...bytes.subarray(0, 3)], [0xef, 0xbb, 0xbf]);
    const texto = bytes.toString('utf8').slice(1);
    const linhas = texto.trim().split('\r\n');
    assert.equal(linhas[0], 'Código;Cômodo;Tipo;Item;Detalhe;Responsável;Status;Prazo;Criado em;Atualizado em;Atualizado por');
    assert.ok(linhas.slice(1).every((l) => l.split(';')[2] === 'Ajuste'));
    assert.ok(linhas.some((l) => l.startsWith('COZ-01;Cozinha;Ajuste;Trocar torneira da pia;') && l.includes('15/01/2027')));
  });
});
