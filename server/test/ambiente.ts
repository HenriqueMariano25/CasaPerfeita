// Precisa ser importado antes de qualquer módulo que leia a configuração.
import os from 'node:os';
import path from 'node:path';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? 'postgres://obra:obra@127.0.0.1:5433/obra_test';
process.env.SESSION_SECRET = 'segredo-de-teste-com-mais-de-32-caracteres';
process.env.LOGIN_MAX_ATTEMPTS = '5';
process.env.COOKIE_SECURE = 'false';
process.env.APP_NAME = 'Obra de Teste';
// Cada processo de teste usa uma pasta de anexos temporária própria.
process.env.UPLOADS_DIR = path.join(os.tmpdir(), `obra-test-uploads-${process.pid}`);
