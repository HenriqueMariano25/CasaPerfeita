import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { criarUsuario, idDoComodo, logar, pool, prepararBanco, type Sessao } from './helpers.js';

describe('Permissões por papel', () => {
  let leitor: Sessao;
  let editor: Sessao;
  let itemId: number;
  let cozinha: number;

  before(async () => {
    await prepararBanco();
    await criarUsuario('admin');
    await criarUsuario('editor');
    await criarUsuario('leitor');
    leitor = await logar('leitor@teste.com');
    editor = await logar('editor@teste.com');
    cozinha = await idDoComodo('Cozinha');
    const r = await editor.post('/api/itens', { comodo_id: cozinha, tipo: 'Ajuste', descricao: 'Trocar torneira' });
    itemId = r.body.id;
  });
  after(() => pool.end());

  test('leitor pode ler itens, cômodos, resumo e histórico', async () => {
    for (const url of ['/api/itens', '/api/comodos', '/api/comodos/resumo', '/api/historico', `/api/itens/${itemId}`]) {
      assert.equal((await leitor.get(url)).status, 200, url);
    }
  });

  test('leitor não consegue escrever (verificado no servidor)', async () => {
    const tentativas = [
      leitor.post('/api/itens', { comodo_id: cozinha, tipo: 'Novo', descricao: 'Não deveria' }),
      leitor.put(`/api/itens/${itemId}`, { comodo_id: cozinha, tipo: 'Novo', descricao: 'Alterado' }),
      leitor.patch(`/api/itens/${itemId}/status`, { status: 'Concluído' }),
      leitor.del(`/api/itens/${itemId}`),
      leitor.post('/api/comodos', { nome: 'Garagem' }),
      leitor.get('/api/usuarios'),
      leitor.post('/api/usuarios', { nome: 'X', email: 'x@teste.com', senha: '12345678', papel: 'admin' }),
    ];
    const respostas = await Promise.all(tentativas);
    respostas.forEach((r, i) => assert.equal(r.status, 403, `tentativa #${i + 1}`));
    const { rows } = await pool.query('SELECT status, descricao FROM itens WHERE id = $1', [itemId]);
    assert.deepEqual(rows[0], { status: 'Pendente', descricao: 'Trocar torneira' });
    const { rows: itens } = await pool.query('SELECT count(*)::int AS n FROM itens');
    assert.equal(itens[0].n, 1);
  });

  test('editor cria e edita itens, mas não exclui nem gerencia usuários ou cômodos', async () => {
    assert.equal((await editor.patch(`/api/itens/${itemId}/status`, { status: 'Em andamento' })).status, 200);
    assert.equal((await editor.del(`/api/itens/${itemId}`)).status, 403);
    assert.equal((await editor.get('/api/usuarios')).status, 403);
    assert.equal((await editor.post('/api/comodos', { nome: 'Garagem' })).status, 403);
  });

  test('admin pode excluir item (exclusão lógica com registro no histórico)', async () => {
    const admin = await logar('admin@teste.com');
    assert.equal((await admin.del(`/api/itens/${itemId}`)).status, 204);
    assert.equal((await admin.get(`/api/itens/${itemId}`)).status, 404);
    const lista = await admin.get('/api/itens');
    assert.equal(lista.body.length, 0);
    const { rows } = await pool.query("SELECT detalhe FROM historico WHERE item_id = $1 AND acao = 'excluido'", [itemId]);
    assert.equal(rows.length, 1);
  });
});
