<script setup lang="ts">
import { useRoute, useRouter } from 'vue-router';
import { auth, sair } from '../auth';
import { avisar } from '../avisos';
import FormTrocarSenha from '../components/FormTrocarSenha.vue';
import Icone from '../components/Icone.vue';
import { configuracao } from '../configuracao';

const route = useRoute();
const router = useRouter();

function concluir() {
  if (auth.usuario) auth.usuario.trocarSenha = false;
  avisar('Senha definida. Bem-vindo!');
  const voltar = typeof route.query.voltar === 'string' && route.query.voltar.startsWith('/') ? route.query.voltar : '/';
  router.replace(voltar);
}

async function fazerLogout() {
  await sair();
  router.push({ name: 'login' });
}
</script>

<template>
  <div class="login-pagina">
    <div class="login-cartao">
      <div class="login-marca">
        <span class="marca-icone grande"><Icone nome="chave" :tamanho="26" /></span>
        <h1>Defina sua senha</h1>
        <p class="login-subtitulo">{{ configuracao.nome }}</p>
        <p>
          Olá, {{ auth.usuario?.nome }}. Sua senha foi definida pelo administrador. Antes de continuar, escolha uma senha
          nova, que só você conheça.
        </p>
      </div>

      <FormTrocarSenha texto-botao="Salvar e continuar" @trocada="concluir" />

      <p class="login-rodape">
        <button type="button" class="btn btn-texto btn-pequeno" @click="fazerLogout">Sair</button>
      </p>
    </div>
  </div>
</template>
