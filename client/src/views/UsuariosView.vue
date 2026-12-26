<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import { api, ApiError, mensagemDeErro } from '../api';
import { auth } from '../auth';
import { avisar } from '../avisos';
import BaseModal from '../components/BaseModal.vue';
import Icone from '../components/Icone.vue';
import { dataBr } from '../formato';
import { LIMITES, NOMES_PAPEIS, PAPEIS, type Papel, type UsuarioAdmin } from '../types';

const usuarios = ref<UsuarioAdmin[]>([]);
const carregando = ref(true);
const erro = ref('');

const novo = reactive({ aberto: false, nome: '', email: '', senha: '', papel: 'editor' as Papel, erros: {} as Record<string, string>, erro: '', enviando: false });
const senha = reactive({ usuario: null as UsuarioAdmin | null, valor: '', erro: '', enviando: false });

const DESCRICAO_PAPEIS: Record<Papel, string> = {
  admin: 'Tudo, inclusive usuários e cômodos',
  editor: 'Cria e edita itens e altera status',
  leitor: 'Somente leitura',
};

async function carregar() {
  try {
    usuarios.value = await api.get<UsuarioAdmin[]>('/usuarios');
    erro.value = '';
  } catch (err) {
    erro.value = mensagemDeErro(err);
  } finally {
    carregando.value = false;
  }
}
onMounted(carregar);

function abrirNovo() {
  Object.assign(novo, { aberto: true, nome: '', email: '', senha: '', papel: 'editor', erros: {}, erro: '' });
}

async function criar() {
  novo.erros = {};
  novo.erro = '';
  novo.enviando = true;
  try {
    await api.post('/usuarios', { nome: novo.nome, email: novo.email, senha: novo.senha, papel: novo.papel });
    avisar(`Usuário ${novo.nome} criado.`);
    novo.aberto = false;
    await carregar();
  } catch (err) {
    novo.erro = mensagemDeErro(err);
    if (err instanceof ApiError) novo.erros = err.campos;
  } finally {
    novo.enviando = false;
  }
}

async function atualizar(u: UsuarioAdmin, dados: Partial<Pick<UsuarioAdmin, 'papel' | 'ativo'>>, mensagem: string) {
  try {
    await api.patch(`/usuarios/${u.id}`, dados);
    avisar(mensagem);
  } catch (err) {
    avisar(mensagemDeErro(err), 'erro');
  }
  await carregar();
}

function abrirSenha(u: UsuarioAdmin) {
  Object.assign(senha, { usuario: u, valor: '', erro: '', enviando: false });
}

async function redefinirSenha() {
  if (!senha.usuario) return;
  senha.enviando = true;
  senha.erro = '';
  try {
    await api.post(`/usuarios/${senha.usuario.id}/senha`, { senha: senha.valor });
    avisar(`Senha de ${senha.usuario.nome} redefinida.`);
    senha.usuario = null;
    await carregar();
  } catch (err) {
    senha.erro = err instanceof ApiError && err.campos.senha ? err.campos.senha : mensagemDeErro(err);
  } finally {
    senha.enviando = false;
  }
}

async function encerrarSessoes(u: UsuarioAdmin) {
  try {
    const r = await api.post<{ mensagem: string }>(`/usuarios/${u.id}/encerrar-sessoes`);
    avisar(r.mensagem);
    await carregar();
  } catch (err) {
    avisar(mensagemDeErro(err), 'erro');
  }
}
</script>

<template>
  <div class="pagina-estreita">
    <div class="pagina-cabecalho">
      <div>
        <h1>Usuários</h1>
        <p class="subtitulo">Só administradores criam contas. Não há autocadastro.</p>
      </div>
      <button type="button" class="btn btn-primario" @click="abrirNovo">
        <Icone nome="mais" :tamanho="16" /> <span>Novo usuário</span>
      </button>
    </div>

    <div v-if="erro" class="alerta alerta-erro" role="alert">{{ erro }}</div>
    <p v-if="carregando" class="carregando">Carregando…</p>

    <div v-else class="lista-cartoes">
      <article v-for="u in usuarios" :key="u.id" class="cartao-usuario" :class="{ inativo: !u.ativo }">
        <div class="usuario-info">
          <span class="avatar" aria-hidden="true">{{ u.nome.charAt(0).toUpperCase() }}</span>
          <div>
            <strong>{{ u.nome }} <span v-if="u.id === auth.usuario?.id" class="etiqueta">você</span>
              <span v-if="u.trocar_senha" class="etiqueta" title="A pessoa ainda não trocou a senha definida pelo administrador">troca de senha pendente</span></strong>
            <small>{{ u.email }}</small>
            <small class="meta">
              Desde {{ dataBr(u.criado_em) }} ·
              {{ u.sessoes_ativas === 1 ? '1 sessão ativa' : `${u.sessoes_ativas} sessões ativas` }}
            </small>
          </div>
        </div>

        <div class="usuario-controles">
          <label class="campo-inline">
            <span class="sr-only">Papel de {{ u.nome }}</span>
            <select
              :value="u.papel"
              @change="atualizar(u, { papel: ($event.target as HTMLSelectElement).value as Papel }, `Papel de ${u.nome} alterado.`)"
            >
              <option v-for="p in PAPEIS" :key="p" :value="p">{{ NOMES_PAPEIS[p] }}</option>
            </select>
          </label>
          <button
            type="button"
            class="interruptor"
            :class="{ ligado: u.ativo }"
            role="switch"
            :aria-checked="u.ativo"
            :aria-label="`${u.nome} ${u.ativo ? 'ativo' : 'inativo'}`"
            @click="atualizar(u, { ativo: !u.ativo }, u.ativo ? `${u.nome} desativado.` : `${u.nome} reativado.`)"
          >
            <span class="interruptor-bolinha" />
            <span class="interruptor-texto">{{ u.ativo ? 'Ativo' : 'Inativo' }}</span>
          </button>
          <button type="button" class="btn btn-secundario btn-pequeno" @click="abrirSenha(u)">
            <Icone nome="chave" :tamanho="14" /> Redefinir senha
          </button>
          <button
            type="button"
            class="btn btn-texto btn-pequeno"
            :disabled="u.sessoes_ativas === 0"
            @click="encerrarSessoes(u)"
          >
            Encerrar sessões
          </button>
        </div>
      </article>
    </div>

    <BaseModal v-if="novo.aberto" titulo="Novo usuário" @fechar="novo.aberto = false">
      <form id="form-usuario" class="form-pilha" novalidate @submit.prevent="criar">
        <div v-if="novo.erro" class="alerta alerta-erro" role="alert">{{ novo.erro }}</div>
        <label class="campo">
          <span>Nome</span>
          <input v-model="novo.nome" type="text" :maxlength="LIMITES.nome" :class="{ invalido: novo.erros.nome }" required />
          <small v-if="novo.erros.nome" class="erro-campo">{{ novo.erros.nome }}</small>
        </label>
        <label class="campo">
          <span>E-mail</span>
          <input v-model="novo.email" type="email" autocomplete="off" :class="{ invalido: novo.erros.email }" required />
          <small v-if="novo.erros.email" class="erro-campo">{{ novo.erros.email }}</small>
        </label>
        <label class="campo">
          <span>Senha inicial</span>
          <input v-model="novo.senha" type="password" autocomplete="new-password" :minlength="LIMITES.senhaMin" :class="{ invalido: novo.erros.senha }" required />
          <small v-if="novo.erros.senha" class="erro-campo">{{ novo.erros.senha }}</small>
          <small v-else class="dica">Mínimo de {{ LIMITES.senhaMin }} caracteres. A pessoa vai precisar trocá-la no primeiro acesso.</small>
        </label>
        <fieldset class="campo">
          <legend>Papel</legend>
          <div class="opcoes-papel">
            <label v-for="p in PAPEIS" :key="p" :class="{ ativo: novo.papel === p }">
              <input v-model="novo.papel" type="radio" name="papel" :value="p" />
              <strong>{{ NOMES_PAPEIS[p] }}</strong>
              <small>{{ DESCRICAO_PAPEIS[p] }}</small>
            </label>
          </div>
        </fieldset>
      </form>
      <template #rodape>
        <button type="button" class="btn btn-secundario" @click="novo.aberto = false">Cancelar</button>
        <button type="submit" form="form-usuario" class="btn btn-primario" :disabled="novo.enviando">
          {{ novo.enviando ? 'Criando…' : 'Criar usuário' }}
        </button>
      </template>
    </BaseModal>

    <BaseModal v-if="senha.usuario" :titulo="`Redefinir senha de ${senha.usuario.nome}`" @fechar="senha.usuario = null">
      <form id="form-senha" class="form-pilha" novalidate @submit.prevent="redefinirSenha">
        <p class="dica">As sessões abertas desse usuário serão encerradas, e ele vai precisar trocar a senha no próximo acesso.</p>
        <label class="campo">
          <span>Nova senha</span>
          <input v-model="senha.valor" type="password" autocomplete="new-password" :class="{ invalido: senha.erro }" required />
          <small v-if="senha.erro" class="erro-campo">{{ senha.erro }}</small>
        </label>
      </form>
      <template #rodape>
        <button type="button" class="btn btn-secundario" @click="senha.usuario = null">Cancelar</button>
        <button type="submit" form="form-senha" class="btn btn-primario" :disabled="senha.enviando">Redefinir</button>
      </template>
    </BaseModal>
  </div>
</template>
