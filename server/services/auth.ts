import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { config } from '../config.js';
import { pool } from '../db/pool.js';
import { HttpError } from '../erros.js';
import * as sessoes from '../repositories/sessoes.js';
import * as usuarios from '../repositories/usuarios.js';

// Hash fixo usado quando o e-mail não existe, para que o tempo de resposta não revele quais e-mails estão cadastrados.
const HASH_FALSO = bcrypt.hashSync('senha-inexistente', 4);

export function gerarHashSenha(senha: string): Promise<string> {
  return bcrypt.hash(senha, config.bcryptCusto);
}

export function conferirSenha(senha: string, hash: string): Promise<boolean> {
  return bcrypt.compare(senha, hash);
}

/** O banco guarda só o HMAC do token; quem lê a tabela não consegue se passar pelo usuário. */
export function idDaSessao(token: string): string {
  return crypto.createHmac('sha256', config.sessionSecret).update(token).digest('hex');
}

export const ttlMs = () => config.sessionTtlHoras * 60 * 60 * 1000;

export async function autenticar(email: string, senha: string): Promise<usuarios.Usuario> {
  const usuario = await usuarios.buscarComSenhaPorEmail(pool, email);
  const ok = await conferirSenha(senha, usuario?.senha_hash ?? HASH_FALSO);
  if (!usuario || !ok || !usuario.ativo) {
    throw new HttpError(401, 'E-mail ou senha inválidos.');
  }
  const { senha_hash: _ignorado, ...semSenha } = usuario;
  return semSenha;
}

export async function criarSessao(
  userId: number,
  meta: { ip?: string; userAgent?: string },
): Promise<{ token: string; csrfToken: string; expiraEm: Date }> {
  const token = crypto.randomBytes(32).toString('base64url');
  const csrfToken = crypto.randomBytes(24).toString('base64url');
  const expiraEm = new Date(Date.now() + ttlMs());
  await sessoes.inserir(pool, { id: idDaSessao(token), userId, csrfToken, expiraEm, ...meta });
  return { token, csrfToken, expiraEm };
}

export async function trocarPropriaSenha(
  userId: number,
  sessaoAtualId: string,
  senhaAtual: string,
  novaSenha: string,
): Promise<void> {
  const hash = await usuarios.buscarHashPorId(pool, userId);
  if (!hash || !(await conferirSenha(senhaAtual, hash))) {
    throw new HttpError(400, 'Senha atual incorreta.', { senhaAtual: 'Senha atual incorreta.' });
  }
  if (novaSenha === senhaAtual) {
    const msg = 'A nova senha precisa ser diferente da atual.';
    throw new HttpError(400, msg, { novaSenha: msg });
  }
  await usuarios.atualizarSenha(pool, userId, await gerarHashSenha(novaSenha), false);
  // Encerra as outras sessões; a atual continua válida.
  await sessoes.removerDoUsuario(pool, userId, sessaoAtualId);
}
