import { pool, transacao } from '../db/pool.js';
import type { Papel } from '../dominio.js';
import { HttpError, naoEncontrado } from '../erros.js';
import * as sessoes from '../repositories/sessoes.js';
import * as repo from '../repositories/usuarios.js';
import { gerarHashSenha } from './auth.js';

const ULTIMO_ADMIN = 'Não é possível remover ou desativar o último administrador ativo.';

export async function listar() {
  const [lista, ativas] = await Promise.all([repo.listar(pool), sessoes.contarAtivasPorUsuario(pool)]);
  return lista.map((u) => ({ ...u, sessoes_ativas: ativas.get(u.id) ?? 0 }));
}

/**
 * trocarSenha: obriga a troca no primeiro acesso. Ligado quando o admin cria a conta pela tela de usuários;
 * desligado para o admin criado pelo comando create-admin ou por ADMIN_EMAIL, que já escolheu a própria senha.
 */
export async function criar(
  dados: { nome: string; email: string; senha: string; papel: Papel },
  { trocarSenha = false }: { trocarSenha?: boolean } = {},
) {
  const senhaHash = await gerarHashSenha(dados.senha);
  try {
    return await repo.inserir(pool, { ...dados, senhaHash, trocarSenha });
  } catch (err) {
    if ((err as { code?: string }).code === '23505') {
      throw new HttpError(409, 'Já existe um usuário com este e-mail.', { email: 'E-mail já cadastrado.' });
    }
    throw err;
  }
}

export async function atualizar(
  id: number,
  dados: Partial<{ nome: string; email: string; papel: Papel; ativo: boolean }>,
) {
  try {
    return await transacao(async (db) => {
      // Travar os admins ativos serializa alterações concorrentes que poderiam zerar os administradores.
      const admins = await repo.travarAdminsAtivos(db);
      const atual = await repo.buscarPorId(db, id);
      if (!atual) throw naoEncontrado('Usuário');

      const deixaDeSerAdminAtivo =
        admins.includes(id) && ((dados.papel && dados.papel !== 'admin') || dados.ativo === false);
      if (deixaDeSerAdminAtivo && admins.length <= 1) {
        throw new HttpError(409, ULTIMO_ADMIN);
      }

      const atualizado = await repo.atualizar(db, id, dados);
      if (dados.ativo === false) await sessoes.removerDoUsuario(db, id);
      return atualizado!;
    });
  } catch (err) {
    if ((err as { code?: string }).code === '23505') {
      throw new HttpError(409, 'Já existe um usuário com este e-mail.', { email: 'E-mail já cadastrado.' });
    }
    throw err;
  }
}

export async function redefinirSenha(id: number, senha: string) {
  const usuario = await repo.buscarPorId(pool, id);
  if (!usuario) throw naoEncontrado('Usuário');
  // Senha definida pelo admin: a pessoa precisa trocá-la no próximo acesso.
  await repo.atualizarSenha(pool, id, await gerarHashSenha(senha), true);
  await sessoes.removerDoUsuario(pool, id);
}

export async function encerrarSessoes(id: number, excetoId?: string) {
  const usuario = await repo.buscarPorId(pool, id);
  if (!usuario) throw naoEncontrado('Usuário');
  return sessoes.removerDoUsuario(pool, id, excetoId);
}

/** Cria um admin; usado pelo comando create-admin e pela variável ADMIN_EMAIL na primeira inicialização. */
export async function criarAdmin(nome: string, email: string, senha: string) {
  return criar({ nome, email: email.trim().toLowerCase(), senha, papel: 'admin' });
}
