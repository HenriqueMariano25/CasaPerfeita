import './ambiente.js';
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import request from 'supertest';
import { config } from '../config.js';
import { app, criarUsuario, idDoComodo, logar, pool, prepararBanco, type Sessao } from './helpers.js';

// Arquivos mínimos com a assinatura correta de cada formato.
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200, 1)]);
const PDF = Buffer.from('%PDF-1.4\n%conteudo de teste\n');
const XLSX = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.alloc(100, 2)]);
const EXE = Buffer.concat([Buffer.from('MZ'), Buffer.alloc(100, 3)]);

describe('Anexos (fotos e arquivos)', () => {
  let editor: Sessao;
  let outroEditor: Sessao;
  let admin: Sessao;
  let leitor: Sessao;
  let itemId: number;

  before(async () => {
    await prepararBanco();
    await criarUsuario('admin');
    await criarUsuario('editor');
    await criarUsuario('editor', 'editor2@teste.com');
    await criarUsuario('leitor');
    [editor, outroEditor, admin, leitor] = await Promise.all([
      logar('editor@teste.com'),
      logar('editor2@teste.com'),
      logar('admin@teste.com'),
      logar('leitor@teste.com'),
    ]);
    const r = await editor.post('/api/itens', { comodo_id: await idDoComodo('Sala'), tipo: 'Ajuste', descricao: 'Fissura na parede' });
    itemId = r.body.id;
  });
  after(async () => {
    await pool.end();
    fs.rmSync(config.uploadsDir, { recursive: true, force: true });
  });

  const enviar = (s: Sessao, nome: string, conteudo: Buffer, miniatura?: Buffer) => {
    const req = s.agente.post(`/api/itens/${itemId}/anexos`).set('X-CSRF-Token', s.csrf).field('nome', nome).attach('arquivo', conteudo, nome);
    return miniatura ? req.attach('miniatura', miniatura, 'mini.jpg') : req;
  };

  test('envia foto com miniatura, PDF e Excel; registra no histórico e na contagem do item', async () => {
    const foto = await enviar(editor, 'Fissura sala – detalhe.jpg', JPEG, JPEG);
    assert.equal(foto.status, 201, JSON.stringify(foto.body));
    assert.equal(foto.body.tipo_mime, 'image/jpeg');
    assert.equal(foto.body.nome_original, 'Fissura sala – detalhe.jpg', 'nome com acentos/travessão preservado');
    assert.equal(foto.body.tem_miniatura, true);
    assert.equal(foto.body.enviado_por_nome, 'Usuário editor');

    const pdf = await enviar(editor, 'orcamento.pdf', PDF);
    assert.equal(pdf.status, 201);
    assert.equal(pdf.body.tipo_mime, 'application/pdf');
    assert.equal(pdf.body.tem_miniatura, false);

    const xlsx = await enviar(admin, 'medicao.xlsx', XLSX);
    assert.equal(xlsx.status, 201);

    const det = await editor.get(`/api/itens/${itemId}`);
    assert.equal(det.body.anexos.length, 3);
    assert.equal(det.body.historico[0].acao, 'anexo_adicionado');
    assert.equal(det.body.historico[0].detalhe, 'Arquivo adicionado: medicao.xlsx');
    assert.ok(det.body.historico.some((h: { detalhe: string }) => h.detalhe === 'Foto adicionada: Fissura sala – detalhe.jpg'));

    const lista = await editor.get('/api/itens');
    assert.equal(lista.body.find((i: { id: number }) => i.id === itemId).anexos, 3);
  });

  test('recusa tipo não permitido, mesmo com extensão disfarçada', async () => {
    const exe = await enviar(editor, 'foto.jpg', EXE);
    assert.equal(exe.status, 400);
    assert.match(exe.body.erro, /Tipo de arquivo não permitido/);
    const zipQualquer = await enviar(editor, 'pacote.zip', XLSX);
    assert.equal(zipQualquer.status, 400, 'ZIP só é aceito como .xlsx');
  });

  test('recusa arquivo acima de 20 MB', async () => {
    const grande = Buffer.concat([PDF, Buffer.alloc(20 * 1024 * 1024 + 1)]);
    const r = await enviar(editor, 'grande.pdf', grande);
    assert.equal(r.status, 413);
    assert.equal(r.body.erro, 'Arquivo maior que 20 MB.');
  });

  test('leitor vê e baixa, mas não envia nem remove', async () => {
    const det = await leitor.get(`/api/itens/${itemId}`);
    const pdf = det.body.anexos.find((a: { tipo_mime: string }) => a.tipo_mime === 'application/pdf');
    const download = await leitor.get(`/api/anexos/${pdf.id}/arquivo`);
    assert.equal(download.status, 200);
    assert.match(String(download.headers['content-disposition']), /^attachment; filename="orcamento.pdf"/);
    assert.match(String(download.headers['content-security-policy']), /sandbox/);

    assert.equal((await enviar(leitor, 'x.pdf', PDF)).status, 403);
    assert.equal((await leitor.del(`/api/anexos/${pdf.id}`)).status, 403);
  });

  test('foto é exibida inline e a miniatura é servida; sem login não há acesso', async () => {
    const det = await editor.get(`/api/itens/${itemId}`);
    const foto = det.body.anexos.find((a: { tipo_mime: string }) => a.tipo_mime === 'image/jpeg');
    const r = await editor.get(`/api/anexos/${foto.id}/arquivo`);
    assert.equal(r.status, 200);
    assert.match(String(r.headers['content-disposition']), /^inline;/);
    assert.equal((await editor.get(`/api/anexos/${foto.id}/arquivo?baixar=1`)).headers['content-disposition'].split(';')[0], 'attachment');
    assert.equal((await editor.get(`/api/anexos/${foto.id}/miniatura`)).status, 200);
    assert.equal((await request(app).get(`/api/anexos/${foto.id}/arquivo`)).status, 401);
  });

  test('só quem enviou pode remover (nem outro editor nem admin)', async () => {
    const det = await editor.get(`/api/itens/${itemId}`);
    const foto = det.body.anexos.find((a: { tipo_mime: string }) => a.tipo_mime === 'image/jpeg');

    assert.equal((await outroEditor.del(`/api/anexos/${foto.id}`)).status, 403);
    const doAdmin = await admin.del(`/api/anexos/${foto.id}`);
    assert.equal(doAdmin.status, 403);
    assert.equal(doAdmin.body.erro, 'Só quem enviou o arquivo pode removê-lo.');

    assert.equal((await editor.del(`/api/anexos/${foto.id}`)).status, 204);
    assert.equal((await editor.get(`/api/anexos/${foto.id}/arquivo`)).status, 404);

    const depois = await editor.get(`/api/itens/${itemId}`);
    assert.equal(depois.body.anexos.length, 2);
    assert.equal(depois.body.historico[0].acao, 'anexo_removido');

    // Remoção lógica: o registro e o arquivo continuam guardados.
    const { rows } = await pool.query('SELECT arquivo, excluido_por FROM anexos WHERE id = $1', [foto.id]);
    assert.ok(rows[0].excluido_por);
    assert.ok(fs.existsSync(path.join(config.uploadsDir, rows[0].arquivo)));
  });

  test('não deixa arquivos temporários para trás', async () => {
    const tmp = path.join(config.uploadsDir, 'tmp');
    assert.deepEqual(fs.existsSync(tmp) ? fs.readdirSync(tmp) : [], []);
  });
});
