import cookieParser from 'cookie-parser';
import express from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import fs from 'node:fs';
import path from 'node:path';
import { config, ROOT } from './config.js';
import { pool } from './db/pool.js';
import { protecaoCsrf } from './middlewares/csrf.js';
import { rotaApiNaoEncontrada, tratarErros } from './middlewares/erros.js';
import { carregarSessao, exigirAcesso } from './middlewares/sessao.js';
import { rotasAnexos, rotasAnexosDoItem } from './routes/anexos.js';
import { rotasAuth } from './routes/auth.js';
import { rotasComodos } from './routes/comodos.js';
import { rotasHistorico } from './routes/historico.js';
import { rotasItens } from './routes/itens.js';
import { rotasUsuarios } from './routes/usuarios.js';

export const PASTA_PUBLICA = path.join(ROOT, 'dist', 'public');

const escaparHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function criarApp() {
  const app = express();
  app.disable('x-powered-by');
  if (config.trustProxy) app.set('trust proxy', config.trustProxy);

  // O build do Vite gera apenas arquivos .js/.css do próprio domínio, sem scripts ou estilos inline.
  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: false,
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'"],
          imgSrc: ["'self'", 'data:', 'blob:'],
          fontSrc: ["'self'"],
          connectSrc: ["'self'"],
          objectSrc: ["'none'"],
          baseUri: ["'self'"],
          formAction: ["'self'"],
          frameAncestors: ["'none'"],
          ...(config.cookieSecure ? { upgradeInsecureRequests: [] } : {}),
        },
      },
      hsts: config.cookieSecure ? { maxAge: 15552000 } : false,
    }),
  );

  if (!config.isTest) {
    app.use(morgan(':date[iso] :remote-addr :method :url :status :res[content-length] - :response-time ms'));
  }

  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  // Pública: a tela de login precisa do nome antes de haver sessão.
  app.get('/api/config', (_req, res) => {
    res.json({ nome: config.appNome });
  });

  app.get('/api/saude', async (_req, res) => {
    try {
      await pool.query('SELECT 1');
      res.json({ ok: true });
    } catch {
      res.status(503).json({ ok: false });
    }
  });

  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
  app.use(carregarSessao);
  app.use(protecaoCsrf);

  app.use('/api/auth', rotasAuth);
  app.use('/api/usuarios', exigirAcesso, rotasUsuarios);
  app.use('/api/comodos', exigirAcesso, rotasComodos);
  app.use('/api/itens/:id/anexos', exigirAcesso, rotasAnexosDoItem);
  app.use('/api/itens', exigirAcesso, rotasItens);
  app.use('/api/anexos', exigirAcesso, rotasAnexos);
  app.use('/api/historico', exigirAcesso, rotasHistorico);
  app.use('/api', rotaApiNaoEncontrada);

  // Front-end compilado (produção). Em desenvolvimento o Vite serve o front e faz proxy de /api.
  if (fs.existsSync(path.join(PASTA_PUBLICA, 'index.html'))) {
    app.use(
      '/assets',
      express.static(path.join(PASTA_PUBLICA, 'assets'), { immutable: true, maxAge: '1y', fallthrough: false }),
    );
    app.use(express.static(PASTA_PUBLICA, { index: false, maxAge: '1h' }));
    // O <title> recebe o nome do sistema (APP_NAME) já no HTML, antes do JavaScript carregar.
    const indexHtml = fs
      .readFileSync(path.join(PASTA_PUBLICA, 'index.html'), 'utf8')
      .replace(/<title>[^<]*<\/title>/, `<title>${escaparHtml(config.appNome)}</title>`);
    app.get(/^\/(?!api\/).*/, (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.type('html').send(indexHtml);
    });
  }

  app.use(tratarErros);
  return app;
}
