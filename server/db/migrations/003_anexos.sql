-- Fotos e arquivos anexados aos itens. O conteúdo fica no disco (UPLOADS_DIR); aqui só os metadados.

CREATE TABLE anexos (
  id             serial PRIMARY KEY,
  item_id        integer     NOT NULL REFERENCES itens (id),
  nome_original  text        NOT NULL,
  arquivo        text        NOT NULL UNIQUE,  -- caminho relativo dentro de UPLOADS_DIR
  miniatura      text,                         -- idem, só para fotos
  tipo_mime      text        NOT NULL,
  tamanho        integer     NOT NULL,
  enviado_por    integer     REFERENCES users (id),
  criado_em      timestamptz NOT NULL DEFAULT now(),
  excluido_em    timestamptz,
  excluido_por   integer     REFERENCES users (id)
);
CREATE INDEX anexos_item ON anexos (item_id) WHERE excluido_em IS NULL;

ALTER TABLE historico DROP CONSTRAINT historico_acao_check;
ALTER TABLE historico ADD CONSTRAINT historico_acao_check
  CHECK (acao IN ('criado', 'editado', 'status_alterado', 'excluido', 'anexo_adicionado', 'anexo_removido'));
