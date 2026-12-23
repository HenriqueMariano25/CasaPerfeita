import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { app, criarUsuario, logar, pool, prepararBanco, SENHA, type Sessao } from './helpers.js';

describe('Gestão de usuários', () => {
  let admin: Sessao;
  let adminId: number;

  before(async () => {
    await prepararBanco();
    adminId = (await criarUsuario('admin', 'admin@teste.com')).id;
    admin = await logar('admin@teste.com');
  });
  after(() => pool.end());

  test('não permite desativar nem rebaixar o último admin', async () => {
    const desativar = await admin.patch(`/api/usuarios/${adminId}`, { ativo: false });
    assert.equal(desativar.status, 409);
    assert.match(desativar.body.erro, /último administrador/);

    const rebaixar = await admin.patch(`/api/usuarios/${adminId}`, { papel: 'editor' });
    assert.equal(rebaixar.status, 409);

    const { rows } = await pool.query('SELECT papel, ativo FROM users WHERE id = $1', [adminId]);
    assert.deepEqual(rows[0], { papel: 'admin', ativo: true });
  });

  test('com outro admin ativo, é possível desativar um; o restante volta a ser protegido', async () => {
    const criado = await admin.post('/api/usuarios', {
      nome: 'Segundo Admin',
      email: 'admin2@teste.com',
      senha: 'outra-senha-123',
      papel: 'admin',
    });
    assert.equal(criado.status, 201);
    assert.equal(criado.body.senha_hash, undefined);
    const outro = await logar('admin2@teste.com', 'outra-senha-123');

    const r = await admin.patch(`/api/usuarios/${criado.body.id}`, { ativo: false });
    assert.equal(r.status, 200);
    assert.equal(r.body.ativo, false);
    assert.equal((await outro.get('/api/auth/me')).status, 401, 'desativar encerra as sessões do usuário');

    assert.equal((await admin.patch(`/api/usuarios/${adminId}`, { ativo: false })).status, 409);
  });

  test('cria usuários com papel e recusa e-mail duplicado', async () => {
    const r = await admin.post('/api/usuarios', { nome: 'Leitor', email: 'Leitor@Teste.com', senha: SENHA, papel: 'leitor' });
    assert.equal(r.status, 201);
    assert.equal(r.body.email, 'leitor@teste.com');
    const dup = await admin.post('/api/usuarios', { nome: 'Outro', email: 'leitor@teste.com', senha: SENHA, papel: 'editor' });
    assert.equal(dup.status, 409);
    const papel = await admin.post('/api/usuarios', { nome: 'X', email: 'x@teste.com', senha: SENHA, papel: 'dono' });
    assert.equal(papel.status, 400);
  });

  test('admin redefine senha de outro usuário e as sessões dele são encerradas', async () => {
    const { id } = await criarUsuario('editor', 'reset@teste.com');
    const sessao = await logar('reset@teste.com');
    const r = await admin.post(`/api/usuarios/${id}/senha`, { senha: 'senha-nova-456' });
    assert.equal(r.status, 200);
    assert.equal((await sessao.get('/api/auth/me')).status, 401);
    const antiga = await request(app).post('/api/auth/login').send({ email: 'reset@teste.com', senha: SENHA });
    assert.equal(antiga.status, 401);
    await logar('reset@teste.com', 'senha-nova-456');
  });

  test('admin encerra sessões de um usuário', async () => {
    const { id } = await criarUsuario('leitor', 'sessoes@teste.com');
    const s = await logar('sessoes@teste.com');
    const r = await admin.post(`/api/usuarios/${id}/encerrar-sessoes`);
    assert.equal(r.status, 200);
    assert.equal((await s.get('/api/auth/me')).status, 401);
  });

  test('lista usuários sem expor hash de senha', async () => {
    const r = await admin.get('/api/usuarios');
    assert.equal(r.status, 200);
    assert.ok(r.body.length >= 3);
    assert.ok(r.body.every((u: Record<string, unknown>) => !('senha_hash' in u)));
  });
});
