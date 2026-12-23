import { criarApp } from './app.js';
import { config, validarConfig } from './config.js';
import { migrar } from './db/migrate.js';
import { pool } from './db/pool.js';
import * as sessoes from './repositories/sessoes.js';
import * as usuarios from './repositories/usuarios.js';
import { limparTemporarios, prepararPastas } from './services/armazenamento.js';
import { criarAdmin } from './services/usuarios.js';

async function criarAdminInicialSeConfigurado() {
  const { email, senha, nome } = config.adminInicial;
  if (!email || !senha) return;
  if ((await usuarios.contar(pool)) > 0) return;
  if (senha.length < 8) throw new Error('ADMIN_PASSWORD precisa ter pelo menos 8 caracteres.');
  await criarAdmin(nome, email, senha);
  console.log(`[inicialização] administrador ${email} criado a partir das variáveis de ambiente.`);
  console.log('[inicialização] remova ADMIN_PASSWORD do ambiente e troque a senha pelo perfil.');
}

async function iniciar() {
  validarConfig();
  await migrar(pool);
  await prepararPastas();
  await limparTemporarios();
  await criarAdminInicialSeConfigurado();

  if ((await usuarios.contar(pool)) === 0) {
    console.warn('[inicialização] nenhum usuário cadastrado. Crie o primeiro admin com "npm run create-admin".');
  }

  const limparSessoes = () =>
    sessoes.removerExpiradas(pool).catch((err) => console.error('[sessões] falha na limpeza:', err.message));
  await limparSessoes();
  setInterval(limparSessoes, 60 * 60 * 1000).unref();

  const servidor = criarApp().listen(config.port, () => {
    console.log(`[servidor] ouvindo na porta ${config.port} (${config.isProd ? 'produção' : 'desenvolvimento'})`);
  });

  const encerrar = (sinal: string) => {
    console.log(`[servidor] ${sinal} recebido, encerrando...`);
    servidor.close(() => {
      pool.end().finally(() => process.exit(0));
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on('SIGTERM', () => encerrar('SIGTERM'));
  process.on('SIGINT', () => encerrar('SIGINT'));
}

iniciar().catch((err) => {
  console.error('[servidor] falha ao iniciar:', err instanceof Error ? err.message : err);
  process.exit(1);
});
