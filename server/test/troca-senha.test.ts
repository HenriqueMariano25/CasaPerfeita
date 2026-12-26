import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { criarUsuario, logar, pool, prepararBanco, SENHA, type Sessao } from './helpers.js';

const SENHA_INICIAL = 'senha-do-admin-1';
const SENHA_PROPRIA = 'minha-senha-nova-1';

describe('Troca de senha obrigatória', () => {
  let admin: Sessao;

  before(async () => {
    await prepararBanco();
    await criarUsuario('admin', 'admin@teste.com');
    admin = await logar('admin@teste.com');
  });
  after(() => pool.end());

  test('admin criado por create-admin/ADMIN_EMAIL não precisa trocar a senha', async () => {
    const me = await admin.get('/api/auth/me');
    assert.equal(me.body.usuario.trocarSenha, false);
    assert.equal((await admin.get('/api/itens')).status, 200);
  });

  test('usuário criado pelo admin precisa trocar a senha e só acessa /api/auth até trocar', async () => {
    const criado = await admin.post('/api/usuarios', {
      nome: 'Novo',
      email: 'novo@teste.com',
      senha: SENHA_INICIAL,
      papel: 'editor',
    });
    assert.equal(criado.status, 201);
    assert.equal(criado.body.trocar_senha, true);

    const s = await logar('novo@teste.com', SENHA_INICIAL);
    const login = await s.get('/api/auth/me');
    assert.equal(login.status, 200);
    assert.equal(login.body.usuario.trocarSenha, true);

    for (const r of [await s.get('/api/itens'), await s.get('/api/comodos'), await s.post('/api/itens', {})]) {
      assert.equal(r.status, 403);
      assert.equal(r.body.codigo, 'TROCA_DE_SENHA');
    }

    const igual = await s.post('/api/auth/senha', { senhaAtual: SENHA_INICIAL, novaSenha: SENHA_INICIAL });
    assert.equal(igual.status, 400);
    assert.ok(igual.body.campos.novaSenha);

    const ok = await s.post('/api/auth/senha', { senhaAtual: SENHA_INICIAL, novaSenha: SENHA_PROPRIA });
    assert.equal(ok.status, 200);
    assert.equal((await s.get('/api/auth/me')).body.usuario.trocarSenha, false);
    assert.equal((await s.get('/api/itens')).status, 200, 'a sessão atual continua e é liberada');

    const lista = await admin.get('/api/usuarios');
    assert.equal(lista.body.find((u: { email: string }) => u.email === 'novo@teste.com').trocar_senha, false);
  });

  test('login devolve trocarSenha para o front-end redirecionar', async () => {
    await admin.post('/api/usuarios', { nome: 'Outro', email: 'outro@teste.com', senha: SENHA_INICIAL, papel: 'leitor' });
    const s = await logar('outro@teste.com', SENHA_INICIAL);
    const r = await s.agente.post('/api/auth/login').send({ email: 'outro@teste.com', senha: SENHA_INICIAL });
    assert.equal(r.body.usuario.trocarSenha, true);
  });

  test('senha redefinida pelo admin volta a exigir a troca', async () => {
    const { id } = await criarUsuario('editor', 'reset@teste.com');
    assert.equal((await (await logar('reset@teste.com')).get('/api/itens')).status, 200);

    assert.equal((await admin.post(`/api/usuarios/${id}/senha`, { senha: SENHA_INICIAL })).status, 200);
    const s = await logar('reset@teste.com', SENHA_INICIAL);
    assert.equal((await s.get('/api/itens')).status, 403);

    await s.post('/api/auth/senha', { senhaAtual: SENHA_INICIAL, novaSenha: SENHA });
    assert.equal((await s.get('/api/itens')).status, 200);
  });

  test('logout funciona com a troca pendente', async () => {
    await admin.post('/api/usuarios', { nome: 'Sai', email: 'sai@teste.com', senha: SENHA_INICIAL, papel: 'leitor' });
    const s = await logar('sai@teste.com', SENHA_INICIAL);
    assert.equal((await s.post('/api/auth/logout')).status, 204);
    assert.equal((await s.get('/api/auth/me')).status, 401);
  });
});
