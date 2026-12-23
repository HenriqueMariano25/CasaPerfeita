import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { app, criarUsuario, logar, pool, prepararBanco, SENHA } from './helpers.js';

describe('Autenticação', () => {
  before(async () => {
    await prepararBanco();
    await criarUsuario('admin', 'admin@teste.com');
    await criarUsuario('editor', 'editor@teste.com');
  });
  after(() => pool.end());

  test('login válido devolve o usuário, token CSRF e cookie httpOnly sameSite=lax', async () => {
    const r = await request(app).post('/api/auth/login').send({ email: 'ADMIN@teste.com', senha: SENHA });
    assert.equal(r.status, 200);
    assert.equal(r.body.usuario.email, 'admin@teste.com');
    assert.equal(r.body.usuario.papel, 'admin');
    assert.ok(r.body.csrfToken);
    assert.equal(r.body.usuario.senha_hash, undefined);
    const cookie = String(r.headers['set-cookie']);
    assert.match(cookie, /HttpOnly/i);
    assert.match(cookie, /SameSite=Lax/i);
  });

  test('nome do sistema (APP_NAME) é público, para a tela de login', async () => {
    const r = await request(app).get('/api/config');
    assert.equal(r.status, 200);
    assert.deepEqual(r.body, { nome: 'Obra de Teste' });
  });

  test('senha armazenada apenas como hash bcrypt', async () => {
    const { rows } = await pool.query("SELECT senha_hash FROM users WHERE email = 'admin@teste.com'");
    assert.match(rows[0].senha_hash, /^\$2[aby]\$/);
    assert.notEqual(rows[0].senha_hash, SENHA);
  });

  test('sessão guarda apenas o HMAC do token, não o token do cookie', async () => {
    const r = await request(app).post('/api/auth/login').send({ email: 'admin@teste.com', senha: SENHA });
    const token = /obra_sid=([^;]+)/.exec(String(r.headers['set-cookie']))![1];
    const { rows } = await pool.query('SELECT 1 FROM sessions WHERE id = $1', [token]);
    assert.equal(rows.length, 0);
  });

  test('senha errada e e-mail inexistente recebem a mesma mensagem genérica', async () => {
    const r1 = await request(app).post('/api/auth/login').send({ email: 'admin@teste.com', senha: 'errada' });
    const r2 = await request(app).post('/api/auth/login').send({ email: 'ninguem@teste.com', senha: 'errada' });
    assert.equal(r1.status, 401);
    assert.equal(r2.status, 401);
    assert.equal(r1.body.erro, 'E-mail ou senha inválidos.');
    assert.equal(r1.body.erro, r2.body.erro);
  });

  test('/me e rotas protegidas exigem sessão', async () => {
    assert.equal((await request(app).get('/api/auth/me')).status, 401);
    assert.equal((await request(app).get('/api/itens')).status, 401);
    const s = await logar('editor@teste.com');
    const me = await s.get('/api/auth/me');
    assert.equal(me.status, 200);
    assert.equal(me.body.usuario.papel, 'editor');
    assert.equal(me.body.csrfToken, s.csrf);
  });

  test('escrita sem token CSRF é recusada com 403', async () => {
    const s = await logar('editor@teste.com');
    const semToken = await s.agente.post('/api/itens').send({ comodo_id: 1, tipo: 'Novo', descricao: 'x' });
    assert.equal(semToken.status, 403);
    const tokenErrado = await s.agente
      .post('/api/itens')
      .set('X-CSRF-Token', 'invalido')
      .send({ comodo_id: 1, tipo: 'Novo', descricao: 'x' });
    assert.equal(tokenErrado.status, 403);
  });

  test('logout encerra a sessão no servidor', async () => {
    const s = await logar('editor@teste.com');
    const r = await s.post('/api/auth/logout');
    assert.equal(r.status, 204);
    assert.equal((await s.get('/api/auth/me')).status, 401);
  });

  test('usuário desativado não consegue entrar', async () => {
    await criarUsuario('leitor', 'inativo@teste.com');
    await pool.query("UPDATE users SET ativo = false WHERE email = 'inativo@teste.com'");
    const r = await request(app).post('/api/auth/login').send({ email: 'inativo@teste.com', senha: SENHA });
    assert.equal(r.status, 401);
  });

  test('trocar a própria senha exige a senha atual e encerra as outras sessões', async () => {
    await criarUsuario('editor', 'troca@teste.com');
    const s1 = await logar('troca@teste.com');
    const s2 = await logar('troca@teste.com');

    const errada = await s1.post('/api/auth/senha', { senhaAtual: 'errada', novaSenha: 'nova-senha-123' });
    assert.equal(errada.status, 400);
    const curta = await s1.post('/api/auth/senha', { senhaAtual: SENHA, novaSenha: '123' });
    assert.equal(curta.status, 400);
    assert.ok(curta.body.campos.novaSenha);

    const ok = await s1.post('/api/auth/senha', { senhaAtual: SENHA, novaSenha: 'nova-senha-123' });
    assert.equal(ok.status, 200);
    assert.equal((await s1.get('/api/auth/me')).status, 200);
    assert.equal((await s2.get('/api/auth/me')).status, 401);
    await logar('troca@teste.com', 'nova-senha-123');
  });

  // Fica por último: esgota o limite de tentativas deste processo.
  test('limita tentativas de login (rate limit)', async () => {
    let ultimo = 0;
    for (let i = 0; i < 8; i++) {
      const r = await request(app).post('/api/auth/login').send({ email: 'admin@teste.com', senha: 'errada' });
      ultimo = r.status;
    }
    assert.equal(ultimo, 429);
    const r = await request(app).post('/api/auth/login').send({ email: 'admin@teste.com', senha: SENHA });
    assert.equal(r.status, 429, 'mesmo com a senha certa, fica bloqueado durante a janela');
    assert.match(r.body.erro, /Muitas tentativas/);
  });
});
