<script setup lang="ts">
import { reactive } from 'vue';
import { api, ApiError, mensagemDeErro } from '../api';
import { auth } from '../auth';
import { avisar } from '../avisos';
import { LIMITES, NOMES_PAPEIS } from '../types';

const form = reactive({ senhaAtual: '', novaSenha: '', confirmacao: '', erros: {} as Record<string, string>, erro: '', enviando: false });

async function trocarSenha() {
  form.erros = {};
  form.erro = '';
  if (form.novaSenha !== form.confirmacao) {
    form.erros = { confirmacao: 'As senhas não conferem.' };
    return;
  }
  form.enviando = true;
  try {
    const r = await api.post<{ mensagem: string }>('/auth/senha', { senhaAtual: form.senhaAtual, novaSenha: form.novaSenha });
    avisar(r.mensagem);
    Object.assign(form, { senhaAtual: '', novaSenha: '', confirmacao: '' });
  } catch (err) {
    if (err instanceof ApiError && Object.keys(err.campos).length) form.erros = err.campos;
    else form.erro = mensagemDeErro(err);
  } finally {
    form.enviando = false;
  }
}
</script>

<template>
  <div class="pagina-estreita">
    <div class="pagina-cabecalho">
      <h1>Meu perfil</h1>
    </div>

    <section v-if="auth.usuario" class="cartao">
      <dl class="detalhes">
        <div><dt>Nome</dt><dd>{{ auth.usuario.nome }}</dd></div>
        <div><dt>E-mail</dt><dd>{{ auth.usuario.email }}</dd></div>
        <div><dt>Papel</dt><dd>{{ NOMES_PAPEIS[auth.usuario.papel] }}</dd></div>
      </dl>
    </section>

    <section class="cartao">
      <h2>Trocar senha</h2>
      <form class="form-pilha" novalidate @submit.prevent="trocarSenha">
        <div v-if="form.erro" class="alerta alerta-erro" role="alert">{{ form.erro }}</div>
        <label class="campo">
          <span>Senha atual</span>
          <input v-model="form.senhaAtual" type="password" autocomplete="current-password" :class="{ invalido: form.erros.senhaAtual }" required />
          <small v-if="form.erros.senhaAtual" class="erro-campo">{{ form.erros.senhaAtual }}</small>
        </label>
        <label class="campo">
          <span>Nova senha</span>
          <input v-model="form.novaSenha" type="password" autocomplete="new-password" :class="{ invalido: form.erros.novaSenha }" required />
          <small v-if="form.erros.novaSenha" class="erro-campo">{{ form.erros.novaSenha }}</small>
          <small v-else class="dica">Mínimo de {{ LIMITES.senhaMin }} caracteres.</small>
        </label>
        <label class="campo">
          <span>Confirme a nova senha</span>
          <input v-model="form.confirmacao" type="password" autocomplete="new-password" :class="{ invalido: form.erros.confirmacao }" required />
          <small v-if="form.erros.confirmacao" class="erro-campo">{{ form.erros.confirmacao }}</small>
        </label>
        <div>
          <button type="submit" class="btn btn-primario" :disabled="form.enviando">
            {{ form.enviando ? 'Salvando…' : 'Trocar senha' }}
          </button>
        </div>
        <p class="dica">Ao trocar a senha, suas sessões em outros dispositivos são encerradas.</p>
      </form>
    </section>
  </div>
</template>
