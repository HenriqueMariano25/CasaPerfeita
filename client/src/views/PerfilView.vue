<script setup lang="ts">
import { auth } from '../auth';
import { avisar } from '../avisos';
import FormTrocarSenha from '../components/FormTrocarSenha.vue';
import { NOMES_PAPEIS } from '../types';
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
      <FormTrocarSenha @trocada="avisar">
        <p class="dica">Ao trocar a senha, suas sessões em outros dispositivos são encerradas.</p>
      </FormTrocarSenha>
    </section>
  </div>
</template>
