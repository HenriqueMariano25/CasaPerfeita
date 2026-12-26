# CasaPerfeita

Sistema de acompanhamento da obra.

Painel web onde a equipe da casa e a construtora registram e acompanham os itens da obra (ajustes, novos itens e previsões), separados por cômodo, com status, responsável, prazo e histórico de alterações. Acesso por login com três papéis (admin, editor, leitor).

- Resumo por cômodo (total, em aberto, por tipo, prazos vencidos)
- Uma tabela por cômodo, com troca de status direto na tabela
- Filtros por status, tipo e cômodo, busca no item/detalhe/código, ordenação por código ou prazo
- Formulário de item em modal, com o histórico do item
- **Fotos e arquivos por item** (fotos, PDF, Excel): câmera do celular, galeria com visualizador em tela cheia
- Atividade recente (histórico geral)
- Exportação CSV compatível com Excel e importação pelo mesmo formato
- **Relatório em PDF** dos itens filtrados, para reuniões ou para repassar a outras pessoas
- Atalhos de filtro para pendências: "Em aberto (todos)" e "Com prazo vencido"
- Gestão de usuários e de cômodos (admin), troca da própria senha
- Troca de senha obrigatória no primeiro acesso: quem recebe uma senha do admin (conta nova ou senha redefinida) precisa escolher a própria antes de usar o sistema. O admin criado por `create-admin` ou `ADMIN_EMAIL` não passa por isso
- Interface responsiva (no celular as tabelas viram cartões), tema claro/escuro automático

## Stack

| Camada | Escolha |
|---|---|
| Linguagem | TypeScript (servidor e cliente) |
| Back-end | Node.js 20+, **Express 5** |
| Front-end | Vue 3 + Vite + Vue Router, CSS próprio (sem framework de UI) |
| Banco | PostgreSQL 16 via `pg` com SQL direto; migrações em `server/db/migrations/NNN_*.sql` |
| Segurança | bcryptjs, sessões no Postgres, helmet (CSP), express-rate-limit, zod |
| Arquivos e PDF | multer (upload), pdfkit (relatório) |
| Testes | `node:test` + supertest contra um Postgres de teste |

**Por que essas escolhas**

- **Express em vez de Fastify**: o Express 5 já trata erros de rotas assíncronas e tem o ecossistema mais conhecido (helmet, rate limit). O volume de acesso de um painel de obra não exige o desempenho extra do Fastify.
- **bcryptjs (custo 12)**: implementação em JS puro, sem compilação nativa na imagem Docker. A segurança é a mesma do bcrypt.
- **Sessões em vez de JWT**: o cookie `httpOnly` carrega um token aleatório. No banco fica apenas o HMAC-SHA256 desse token (com `SESSION_SECRET`), então quem lê a tabela não consegue usar as sessões. Assim é possível encerrar sessões (logout, desativação, troca de senha, botão "Encerrar sessões").
- **CSRF**: token sincronizador guardado na sessão e enviado pelo front no header `X-CSRF-Token`. Toda rota que altera dados exige esse token, e o cookie é `sameSite=lax`.
- **CSS próprio**: o visual fica leve (cerca de 6 kB gzip), não depende de CDN e funciona com uma CSP rígida (`style-src 'self'`).

## Regras de negócio

- **Código do item**: `PREFIXO-NN`, gerado automaticamente. Cada cômodo tem um prefixo único (seed: SAL, SJA, COZ, QUA, BAN, ESC, LAV, EXT) e uma sequência própria. O admin pode alterar o prefixo de um cômodo; isso vale só para itens novos. O código de um item nunca muda, nem quando ele troca de cômodo.
- **Histórico**: cada criação, edição (com o que mudou, ex.: `prazo: — → 01/02/2027`) e troca de status gera um registro. O banco recusa UPDATE/DELETE na tabela `historico` (trigger).
- **Exclusão**: a interface não exclui itens; eles mudam para Concluído ou Cancelado. O admin pode excluir: a exclusão é lógica (o item some das listas, mas continua no banco) e fica registrada no histórico.
- **Último admin**: não é possível desativar nem rebaixar o último administrador ativo (checagem com lock na transação).
- **Cômodos**: só podem ser removidos se nunca tiveram itens.
- **Anexos**: cada item aceita quantas fotos e quantos arquivos forem necessários (veja a seção abaixo).

## Relatório em PDF

O botão **Relatório PDF** no painel gera um PDF (A4 paisagem) com **exatamente os itens filtrados na tela** (cômodo, status, tipo, busca e ordenação). O arquivo abre no visualizador do navegador e pode ser baixado, impresso ou compartilhado.

- **Cabeçalho**: data/hora, quem gerou e os filtros aplicados.
- **Resumo**: total, em aberto, prazo vencido, pendentes, em andamento, bloqueados e concluídos.
- **Tabela por cômodo** (na ordem cadastrada): código, tipo, item e detalhe (detalhes longos são cortados em ~450 caracteres), responsável, status colorido, prazo e última atualização. O título do cômodo se repete quando a tabela continua na página seguinte.
- **Prazo vencido** (item em aberto com prazo passado): linha destacada em laranja, com a marca "VENCIDO".
- **Fotos (opcional)**: até 4 miniaturas por item, com o aviso "+N fotos" quando houver mais.
- Rodapé com "Página X de Y".

Para uma reunião sobre o que falta, use no filtro de status **"Em aberto (todos)"** (pendente + em andamento + bloqueado) ou **"Com prazo vencido"**. Esses dois atalhos também valem para a tela e para o CSV.

O PDF é gerado no servidor com `pdfkit` (JavaScript puro, sem navegador embutido na imagem). Ele usa as fontes padrão do PDF, que cobrem os acentos do português; emoji e símbolos fora desse conjunto aparecem como "?" (setas viram "->").

## Fotos e arquivos (anexos)

- **Tipos aceitos**: fotos (JPG, PNG, WebP, HEIC), PDF e Excel (`.xlsx`, `.xls`), até **20 MB** por arquivo. O servidor identifica o tipo pelo conteúdo, não pela extensão: um `.exe` renomeado para `.jpg` é recusado.
- **Redução das fotos no navegador**, antes do envio: no máximo 2560 px no lado maior, JPEG com qualidade 85%. Esse tamanho mantém detalhe para ver fissuras e acabamento, com cerca de 0,5 a 1,5 MB por foto. Junto vai uma miniatura de 480 px para a galeria. A recodificação também **remove os metadados da foto, inclusive a localização GPS**. Fotos HEIC que o navegador não abre (Chrome/Android) vão sem redução e aparecem como arquivo para baixar; o iPhone normalmente já converte para JPEG ao enviar.
- **Onde ficam**: os arquivos ficam em disco, no volume `uploads` (`UPLOADS_DIR`). O banco guarda só os dados de cada arquivo (tabela `anexos`). Os arquivos não são públicos: passam pela rota `/api/anexos/:id/arquivo`, que exige login. PDF e Excel sempre baixam (não abrem dentro da aplicação).
- **Permissões**: editor e admin enviam; o leitor vê e baixa. **Só quem enviou pode remover** um anexo; nem o admin remove anexos de outra pessoa.
- **Remoção** é lógica: o anexo some da tela, mas o arquivo continua no disco e o histórico registra quem removeu. Envios e remoções aparecem no histórico do item.
- **"Em aberto"** = Pendente, Em andamento ou Bloqueado. Um item com prazo vencido e em aberto ganha destaque em laranja.

## Rodar com Docker (recomendado)

Pré-requisito: Docker com o plugin Compose.

```bash
cp .env.example .env
# edite .env: defina POSTGRES_PASSWORD e SESSION_SECRET (pelo menos 32 caracteres)
#   node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
docker compose up -d --build
```

A aplicação sobe em `http://127.0.0.1:3000` (ou na porta de `PORT`). As migrações rodam sozinhas na inicialização. O `app` só sobe depois que o healthcheck do banco passa.

> **Testando em http://** fora de `localhost` (ex.: pelo IP da rede local), defina `COOKIE_SECURE=false`. Senão o navegador descarta o cookie de sessão, que exige HTTPS. Em produção, mantenha `true`.

### Criar o primeiro admin

Opção 1, pelo comando (pergunta a senha sem exibi-la):

```bash
docker compose exec app npm run create-admin
# ou sem perguntas:
docker compose exec app npm run create-admin -- --email voce@exemplo.com --nome "Seu Nome" --senha "uma-senha-forte"
```

Opção 2, por variáveis de ambiente: preencha `ADMIN_EMAIL` e `ADMIN_PASSWORD` no `.env` antes do primeiro `up`. O admin só é criado se o banco não tiver nenhum usuário. Depois, apague `ADMIN_PASSWORD` do `.env`.

Os demais usuários são criados pelo admin na tela **Usuários**. Não existe autocadastro.

### Comandos do dia a dia

```bash
docker compose logs -f app              # logs de acesso e erro (stdout)
docker compose ps                       # estado dos serviços
docker compose up -d --build            # atualizar após mudar o código
docker compose down                     # parar (os dados ficam no volume "pgdata")
```

### Backup e restauração

O serviço `backup` do compose (código em `deploy/backup/`) faz **todo dia, às `BACKUP_TIME`** (padrão 03:00), o backup das **duas partes**: o banco (`pg_dump`) e a pasta de anexos. Uma sem a outra fica incompleta. Backups com mais de `BACKUP_KEEP_DAYS` dias (padrão 30) são apagados.

Os arquivos ficam no servidor em `/opt/backups/casaperfeita`:

```
/opt/backups/casaperfeita/banco/obra-2026-12-26_0300.sql.gz
/opt/backups/casaperfeita/anexos/anexos-2026-12-26_0300.tar.gz
```

Comandos, dentro do container `backup` (`docker compose exec backup <comando>` ou, no Coolify, aba **Terminal** do serviço `backup`):

```bash
backup                                            # faz um backup agora
restore                                           # lista os backups disponíveis
restore 2026-12-26_0300                           # mostra o que seria restaurado (não altera nada)
restore 2026-12-26_0300 --confirmar               # restaura banco e anexos
restore 2026-12-26_0300 --confirmar --so-banco    # ou --so-anexos
```

A restauração **sobrescreve o banco atual**. Depois dela, reinicie o serviço `app`. Os logs do serviço `backup` mostram cada execução e eventuais erros.

**Copie os backups para fora do servidor** de vez em quando: um backup que só existe no próprio VPS não protege contra perda do servidor. Do seu computador:

```bash
scp -r root@IP_DO_VPS:/opt/backups/casaperfeita ./backups-casaperfeita
```

### Importar itens de um CSV

O arquivo segue o formato da exportação: UTF-8, separador `;` ou `,`. As colunas são reconhecidas pelo nome no cabeçalho. Obrigatórias: **Cômodo, Tipo, Item**. Opcionais: Código, Detalhe, Responsável, Status (padrão Pendente), Prazo (`dd/mm/aaaa` ou `aaaa-mm-dd`). As demais são ignoradas.

```bash
docker compose cp itens.csv app:/tmp/itens.csv
docker compose exec app npm run import-csv -- /tmp/itens.csv --simular                     # só mostra o que faria
docker compose exec app npm run import-csv -- /tmp/itens.csv --usuario voce@exemplo.com    # grava
```

- `--criar-comodos` cria cômodos que não existirem (senão a linha é ignorada).
- Um código informado e ainda livre é mantido, e a sequência do cômodo avança depois dele. Um código já existente faz a linha ser ignorada, então reimportar o mesmo arquivo não duplica itens.
- A importação é feita numa transação única, e o histórico registra "importado de CSV".

## Desenvolvimento sem Docker

Pré-requisitos: Node.js 20+ e um PostgreSQL 16 local.

```bash
npm install
cp .env.example .env
# no .env: DATABASE_URL=postgres://usuario:senha@localhost:5432/obra
#          COOKIE_SECURE=false   (http em desenvolvimento)
npm run create-admin
npm run dev
```

`npm run dev` sobe a API em `:3000` (com recarga) e o Vite em `http://localhost:5173`, com proxy de `/api` para a API. Abra o endereço do Vite.

Outros scripts:

| Script | O que faz |
|---|---|
| `npm run build` | compila front (`dist/public`) e servidor (`dist/server`) |
| `npm start` | roda o build em produção; o Express serve a API e o front |
| `npm run migrate` | aplica migrações pendentes (também acontece no start) |
| `npm run typecheck` | checagem de tipos de servidor, testes e cliente |

Novas migrações: crie `server/db/migrations/003_descricao.sql`. Cada arquivo roda uma única vez, dentro de uma transação, em ordem numérica.

## Testes

Os testes rodam contra um Postgres descartável (em memória, porta 5433):

```bash
npm run test:db        # sobe o banco de teste (docker-compose.test.yml)
npm test
npm run test:db:down   # remove o banco de teste
```

Para usar outro banco, defina `TEST_DATABASE_URL`. Por segurança, a URL precisa conter "test", porque os testes apagam e recriam o schema.

Cobertura (52 testes em 8 arquivos):

- **auth**: login válido (cookie httpOnly/sameSite), hash bcrypt, sessão guardada como HMAC, mensagem genérica para erro, rotas exigem sessão, CSRF obrigatório, logout encerra a sessão, usuário inativo bloqueado, troca de senha encerra as outras sessões, rate limit no login
- **permissões**: leitor lê tudo mas recebe 403 em qualquer escrita (item, status, exclusão, cômodos, usuários); editor não exclui nem administra; admin exclui com registro no histórico
- **itens**: código sequencial por cômodo, validação no servidor, troca de status gera histórico, edição registra as mudanças, histórico imutável no banco, filtros/busca/ordenação, resumo, exportação CSV
- **troca de senha obrigatória**: conta criada pelo admin e senha redefinida exigem a troca; até trocar, só `/api/auth` responde (403 `TROCA_DE_SENHA`); a nova senha precisa ser diferente; admin do `create-admin` não é afetado; logout funciona com a troca pendente
- **usuários**: proteção do último admin (desativar/rebaixar), desativação encerra sessões, e-mail duplicado, redefinição de senha, encerrar sessões
- **anexos**: envio de foto (com miniatura), PDF e Excel; nome com acentos; histórico e contagem; recusa de tipo disfarçado e de arquivo acima de 20 MB; leitor só vê e baixa; foto exibida no navegador e PDF baixado; acesso exige login; só quem enviou remove (nem outro editor, nem admin); remoção lógica; nenhum temporário esquecido
- **relatório**: filtros "em aberto" e "vencidos"; PDF exige login e qualquer papel gera; contém só os itens filtrados; não quebra com emoji/setas; PDF válido sem resultados; paginação com muitos itens; miniatura ilegível é ignorada
- **csv**: parser (aspas, `;`, quebras de linha), proteção contra fórmulas, datas, importação com simulação, códigos mantidos e linhas inválidas

## Publicar em um VPS com HTTPS (Docker + Caddy)

Exemplo com Ubuntu 24.04 e um domínio `obra.seudominio.com.br` cujo registro DNS **A** aponta para o IP do VPS.

1. **Instale Docker e Caddy**
   ```bash
   curl -fsSL https://get.docker.com | sh
   sudo apt install -y caddy        # veja caddyserver.com/docs/install se o pacote não estiver disponível
   ```
2. **Firewall**: libere só SSH, 80 e 443.
   ```bash
   sudo ufw allow OpenSSH && sudo ufw allow 80 && sudo ufw allow 443 && sudo ufw enable
   ```
3. **Código e configuração**
   ```bash
   sudo mkdir -p /opt/obra && sudo chown $USER /opt/obra
   git clone <seu-repositorio> /opt/obra && cd /opt/obra
   cp .env.example .env && nano .env
   ```
   No `.env`: senhas fortes em `POSTGRES_PASSWORD` e `SESSION_SECRET`, `COOKIE_SECURE=true`, `TRUST_PROXY=1`, `APP_BIND=127.0.0.1` (a porta 3000 não fica exposta na internet, só o Caddy acessa).
4. **Suba e crie o admin**
   ```bash
   docker compose up -d --build
   docker compose exec app npm run create-admin
   ```
5. **Caddy como proxy reverso**, com certificado automático do Let's Encrypt:
   ```bash
   sudo cp Caddyfile.example /etc/caddy/Caddyfile
   sudo nano /etc/caddy/Caddyfile      # troque o domínio
   sudo systemctl reload caddy
   ```
   Acesse `https://obra.seudominio.com.br`.
6. **Backup**: o serviço `backup` já sobe junto e roda todo dia (veja a seção de backup). Copie os arquivos para fora do VPS de vez em quando.

**Atualizar**: `git pull && docker compose up -d --build`. As migrações novas rodam sozinhas.

## Publicar com o Coolify (deploy a cada push no GitHub)

O [Coolify](https://coolify.io) (open source, instalado no próprio VPS) faz o build a partir do GitHub, cuida do HTTPS pelo Traefik e permite vários projetos no mesmo servidor. O `docker-compose.yml` já está preparado para ele: o `app` não publica porta no host (o Traefik acessa pela rede interna) e o mapeamento de porta usado no fluxo com Caddy fica no `docker-compose.override.yml`, que o Coolify ignora.

1. **VPS** (Ubuntu 24.04): acesso SSH por chave e firewall liberando só 22, 80, 443 e, durante a instalação, 8000.
   ```bash
   sudo ufw allow OpenSSH && sudo ufw allow 80 && sudo ufw allow 443 && sudo ufw allow 8000 && sudo ufw enable
   curl -fsSL https://cdn.coollabs.io/coolify/install.sh | sudo bash
   ```
2. **Crie a conta admin imediatamente** em `http://IP_DO_VPS:8000`. O primeiro cadastro vira administrador.
3. Em **Settings**, defina o domínio do painel (ex.: `https://coolify.IP_DO_VPS.sslip.io`, com HTTPS) e **desative novos cadastros** (Registration). Fechar a 8000 no `ufw` não adianta: o Docker publica as portas dele passando por cima do `ufw`. A proteção é a conta criada, o cadastro desligado e uma senha forte.
4. **Sources → GitHub App**: conecte sua conta e libere o repositório.
5. **Projects → New → Private Repository (GitHub App)** → repositório e branch `main` → Build Pack **Docker Compose**, arquivo `/docker-compose.yml`.
6. No serviço **app**, defina o domínio com a porta interna: `https://obra.IP_DO_VPS.sslip.io:3000` (troque os pontos do IP normalmente, ex.: `obra.203.0.113.10.sslip.io`). O `:3000` só diz ao Traefik a porta do container; o acesso continua pela 443.
   - **Use `https://`**: com `COOKIE_SECURE=true` o login não funciona em `http://`.
   - Sem domínio próprio, o [sslip.io](https://sslip.io) resolve qualquer nome terminado em `IP.sslip.io` para esse IP, e o Let's Encrypt emite o certificado normalmente.
7. **Environment Variables**: preencha `POSTGRES_PASSWORD`, `SESSION_SECRET` (≥ 32 caracteres), `ADMIN_EMAIL` e `ADMIN_PASSWORD`. As demais têm padrão.
8. **Deploy**. Com o GitHub App, cada push na `main` gera um novo deploy (opção *Auto Deploy*).
9. Depois do primeiro login, **apague `ADMIN_PASSWORD`** das variáveis.

Banco (`pgdata`) e anexos (`uploads`) ficam em volumes do Docker e não se perdem entre deploys. O backup diário roda pelo serviço `backup` (veja a seção de backup).

### Plataformas que aceitam Dockerfile (Render, Railway, Fly.io)

O `Dockerfile` é autocontido e não usa recurso exclusivo de nenhuma plataforma:

- Crie um PostgreSQL 16 gerenciado (ou um serviço com a imagem `postgres:16`) e copie a URL de conexão.
- Crie o serviço a partir do repositório/Dockerfile com as variáveis `DATABASE_URL`, `SESSION_SECRET`, `COOKIE_SECURE=true`, `TRUST_PROXY=1` e, se a plataforma definir a porta, `PORT`.
- Crie o admin com `ADMIN_EMAIL`/`ADMIN_PASSWORD` na primeira subida (depois remova a senha) ou pelo console da plataforma com `npm run create-admin`.
- Se o Postgres gerenciado exigir SSL, acrescente `?sslmode=require` à `DATABASE_URL`.
- Health check: `GET /api/saude`.

## Variáveis de ambiente

| Variável | Padrão | Descrição |
|---|---|---|
| `APP_NAME` | CasaPerfeita | nome exibido na interface, na aba do navegador e no relatório PDF |
| `DATABASE_URL` | — | conexão com o Postgres (no compose é montada a partir de `POSTGRES_*`) |
| `SESSION_SECRET` | — | obrigatório em produção, ≥ 32 caracteres |
| `PORT` | 3000 | porta HTTP |
| `SESSION_TTL_HOURS` | 168 | validade da sessão; renovada com o uso |
| `COOKIE_SECURE` | `true` em produção | cookie só por HTTPS (nome `__Host-obra_sid`) |
| `TRUST_PROXY` | — (compose: `1`) | `1` atrás de um proxy reverso (IP real para rate limit e logs) |
| `LOGIN_MAX_ATTEMPTS` / `LOGIN_WINDOW_MINUTES` | 10 / 15 | rate limit de logins com erro por IP |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` / `ADMIN_NAME` | — | admin inicial, se o banco não tiver usuários |
| `APP_BIND` | 127.0.0.1 | interface em que o compose publica a porta (`docker-compose.override.yml`; não usado no Coolify) |
| `UPLOADS_DIR` | `./uploads` (Docker: volume `uploads`) | pasta dos anexos |
| `TZ` | America/Sao_Paulo | fuso para datas no CSV e "prazo vencido" no resumo |
| `BACKUP_TIME` | 03:00 | horário do backup diário (serviço `backup`) |
| `BACKUP_KEEP_DAYS` | 30 | por quantos dias os backups são guardados |

## Estrutura

```
├── Dockerfile, docker-compose.yml, docker-compose.override.yml, docker-compose.test.yml, Caddyfile.example, .env.example
├── deploy/backup/              # serviço de backup diário: agendador, backup e restore
├── bin/cli.mjs                 # executa os comandos (fonte com tsx em dev, dist/ em produção)
├── server/
│   ├── index.ts                # inicialização: migrações, admin inicial, limpeza de sessões, listen
│   ├── app.ts                  # Express: helmet/CSP, logs, sessão, CSRF, rotas, arquivos estáticos
│   ├── config.ts, dominio.ts, erros.ts, validacao.ts (zod)
│   ├── db/                     # pool, executor de migrações, migrations/*.sql
│   ├── middlewares/            # sessão e papéis, CSRF, tratamento de erros
│   ├── repositories/           # SQL parametrizado por tabela
│   ├── services/               # regras: auth, usuários, cômodos, itens/histórico, anexos/armazenamento, relatório PDF, CSV, importação
│   ├── routes/                 # auth, usuarios, comodos, itens, anexos, historico
│   ├── cli/                    # create-admin, import-csv, migrate
│   └── test/                   # testes da API (node:test + supertest)
└── client/
    ├── index.html, vite.config.ts
    └── src/                    # main.ts, router, api (fetch + CSRF), auth, styles.css
        ├── components/         # BaseModal, ItemModal, AnexosItem, VisualizadorFotos, SeletorStatus, Avisos, Icone
        └── views/              # Login, Painel, Usuários, Cômodos, Perfil
```

## API (resumo)

Todas as rotas ficam sob `/api` e exigem sessão, exceto login, saúde (`/saude`) e `GET /config` (nome do sistema). Escritas exigem o header `X-CSRF-Token`.

| Método e rota | Papel |
|---|---|
| `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`, `POST /auth/senha` | qualquer |
| `GET /itens` (`status` aceita também `abertos` e `vencidos`, `tipo`, `comodo_id`, `q`, `ordem`), `GET /itens/:id`, `GET /itens/exportar.csv` | todos |
| `GET /itens/relatorio.pdf` (mesmos filtros + `fotos=1`) | todos |
| `POST /itens`, `PUT /itens/:id`, `PATCH /itens/:id/status` | editor, admin |
| `DELETE /itens/:id` (lógico) | admin |
| `POST /itens/:id/anexos` (multipart: `arquivo`, `miniatura` opcional, `nome`) | editor, admin |
| `GET /anexos/:id/arquivo` (`?baixar=1` força download), `GET /anexos/:id/miniatura` | todos |
| `DELETE /anexos/:id` (lógico) | quem enviou |
| `GET /comodos`, `GET /comodos/resumo`, `GET /historico?limite=` | todos |
| `POST /comodos`, `PUT /comodos/:id`, `PUT /comodos/ordem`, `DELETE /comodos/:id` | admin |
| `GET/POST /usuarios`, `PATCH /usuarios/:id`, `POST /usuarios/:id/senha`, `POST /usuarios/:id/encerrar-sessoes` | admin |
