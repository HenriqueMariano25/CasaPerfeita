<script setup lang="ts">
import { ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { mensagemDeErro } from '../api';
import { entrar } from '../auth';
import Icone from '../components/Icone.vue';
import { configuracao } from '../configuracao';

const route = useRoute();
const router = useRouter();
const email = ref('');
const senha = ref('');
const erro = ref('');
const enviando = ref(false);

async function enviar() {
  erro.value = '';
  if (!email.value.trim() || !senha.value) {
    erro.value = 'Informe e-mail e senha.';
    return;
  }
  enviando.value = true;
  try {
    await entrar(email.value.trim(), senha.value);
    const voltar = typeof route.query.voltar === 'string' && route.query.voltar.startsWith('/') ? route.query.voltar : '/';
    router.replace(voltar);
  } catch (err) {
    erro.value = mensagemDeErro(err);
    senha.value = '';
  } finally {
    enviando.value = false;
  }
}
</script>

<template>
  <div class="login-pagina">
    <form class="login-cartao" novalidate @submit.prevent="enviar">
      <div class="login-marca">
        <span class="marca-icone grande"><Icone nome="casa" :tamanho="26" /></span>
        <h1>{{ configuracao.nome }}</h1>
        <p class="login-subtitulo">Acompanhamento da obra</p>
        <p>Entre com o e-mail e a senha fornecidos pelo administrador.</p>
      </div>

      <div v-if="erro" class="alerta alerta-erro" role="alert">{{ erro }}</div>

      <label class="campo">
        <span>E-mail</span>
        <input v-model="email" type="email" autocomplete="username" inputmode="email" autofocus required />
      </label>
      <label class="campo">
        <span>Senha</span>
        <input v-model="senha" type="password" autocomplete="current-password" required />
      </label>

      <button type="submit" class="btn btn-primario btn-bloco" :disabled="enviando">
        {{ enviando ? 'Entrando…' : 'Entrar' }}
      </button>
      <p class="login-rodape">Esqueceu a senha? Peça ao administrador para redefini-la.</p>
    </form>
  </div>
</template>
