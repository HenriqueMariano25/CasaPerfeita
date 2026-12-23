// Cria um usuário administrador.
// Uso: npm run create-admin -- --email admin@exemplo.com --nome "Fulano" [--senha "..."]
// Sem --senha (ou sem os outros parâmetros) pergunta no terminal; a senha não é exibida.
import { validarConfig } from '../config.js';
import { migrar } from '../db/migrate.js';
import { pool } from '../db/pool.js';
import { emailSchema, senhaSchema } from '../validacao.js';
import { criarAdmin } from '../services/usuarios.js';
import { lerArgumentos, perguntar } from './argumentos.js';

const { opcoes } = lerArgumentos();
const texto = (v: string | true | undefined) => (typeof v === 'string' ? v : undefined);

try {
  validarConfig();
  await migrar(pool, () => undefined);

  const email = emailSchema.parse(texto(opcoes.email) ?? (await perguntar('E-mail: ')));
  const nome = texto(opcoes.nome) ?? ((await perguntar('Nome (Administrador): ')) || 'Administrador');
  let senha = texto(opcoes.senha) ?? process.env.ADMIN_PASSWORD;
  if (!senha) {
    senha = await perguntar('Senha (mín. 8 caracteres): ', true);
    const confirmacao = await perguntar('Confirme a senha: ', true);
    if (senha !== confirmacao) throw new Error('As senhas não conferem.');
  }
  senhaSchema.parse(senha);

  const admin = await criarAdmin(nome, email, senha);
  console.log(`Administrador criado: ${admin.nome} <${admin.email}> (id ${admin.id}).`);
} catch (err) {
  const e = err as { issues?: { message: string }[]; message: string };
  console.error('Não foi possível criar o administrador:', e.issues?.[0]?.message ?? e.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
