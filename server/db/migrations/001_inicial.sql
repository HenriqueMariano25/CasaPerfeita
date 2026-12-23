-- Estrutura inicial: usuários, sessões, cômodos, itens e histórico.

CREATE TABLE users (
  id          serial PRIMARY KEY,
  nome        text        NOT NULL,
  email       text        NOT NULL,
  senha_hash  text        NOT NULL,
  papel       text        NOT NULL CHECK (papel IN ('admin', 'editor', 'leitor')),
  ativo       boolean     NOT NULL DEFAULT true,
  criado_em   timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX users_email_unico ON users (lower(email));

-- O id é o HMAC do token enviado no cookie; o token em si nunca é gravado.
CREATE TABLE sessions (
  id          text PRIMARY KEY,
  user_id     integer     NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  csrf_token  text        NOT NULL,
  expira_em   timestamptz NOT NULL,
  criado_em   timestamptz NOT NULL DEFAULT now(),
  ip          text,
  user_agent  text
);
CREATE INDEX sessions_user_id ON sessions (user_id);
CREATE INDEX sessions_expira_em ON sessions (expira_em);

CREATE TABLE comodos (
  id           serial PRIMARY KEY,
  nome         text        NOT NULL,
  prefixo      text        NOT NULL,
  ordem        integer     NOT NULL DEFAULT 0,
  proximo_seq  integer     NOT NULL DEFAULT 1,
  criado_em    timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX comodos_nome_unico ON comodos (lower(nome));
CREATE UNIQUE INDEX comodos_prefixo_unico ON comodos (prefixo);

CREATE TABLE itens (
  id              serial PRIMARY KEY,
  codigo          text        NOT NULL UNIQUE,
  comodo_id       integer     NOT NULL REFERENCES comodos (id),
  tipo            text        NOT NULL CHECK (tipo IN ('Ajuste', 'Novo', 'Previsto')),
  descricao       text        NOT NULL,
  detalhe         text        NOT NULL DEFAULT '',
  responsavel     text        NOT NULL DEFAULT '',
  prazo           date,
  status          text        NOT NULL DEFAULT 'Pendente'
                  CHECK (status IN ('Pendente', 'Em andamento', 'Concluído', 'Bloqueado', 'Cancelado')),
  criado_por      integer     REFERENCES users (id),
  atualizado_por  integer     REFERENCES users (id),
  criado_em       timestamptz NOT NULL DEFAULT now(),
  atualizado_em   timestamptz NOT NULL DEFAULT now(),
  excluido_em     timestamptz,
  excluido_por    integer     REFERENCES users (id)
);
CREATE INDEX itens_comodo ON itens (comodo_id) WHERE excluido_em IS NULL;
CREATE INDEX itens_status ON itens (status) WHERE excluido_em IS NULL;

CREATE TABLE historico (
  id          bigserial PRIMARY KEY,
  item_id     integer     NOT NULL REFERENCES itens (id),
  usuario_id  integer     REFERENCES users (id),
  acao        text        NOT NULL CHECK (acao IN ('criado', 'editado', 'status_alterado', 'excluido')),
  detalhe     text        NOT NULL DEFAULT '',
  criado_em   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX historico_item ON historico (item_id, criado_em DESC);
CREATE INDEX historico_recente ON historico (criado_em DESC);

-- Histórico é somente-inserção: o próprio banco recusa UPDATE e DELETE.
CREATE FUNCTION historico_imutavel() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'Registros de histórico não podem ser alterados nem apagados';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER historico_somente_insercao
  BEFORE UPDATE OR DELETE ON historico
  FOR EACH ROW EXECUTE FUNCTION historico_imutavel();
