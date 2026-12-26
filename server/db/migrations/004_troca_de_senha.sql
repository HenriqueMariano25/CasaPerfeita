-- Obriga a troca de senha no próximo acesso. Ligado quando o admin cria o usuário ou redefine a senha dele;
-- desligado quando o próprio usuário troca a senha. Contas já existentes não são afetadas.

ALTER TABLE users ADD COLUMN trocar_senha boolean NOT NULL DEFAULT false;
