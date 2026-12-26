<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { auth, ehAdmin, sair } from './auth';
import { configuracao } from './configuracao';
import Avisos from './components/Avisos.vue';
import Icone from './components/Icone.vue';
import { NOMES_PAPEIS } from './types';

const route = useRoute();
const router = useRouter();
const menuAberto = ref(false);
const mostrarTopo = computed(() => !!auth.usuario && route.name !== 'login' && route.name !== 'trocar-senha');

async function fazerLogout() {
  menuAberto.value = false;
  await sair();
  router.push({ name: 'login' });
}
</script>

<template>
  <header v-if="mostrarTopo" class="topo">
    <div class="topo-conteudo">
      <RouterLink to="/" class="marca">
        <span class="marca-icone"><Icone nome="casa" :tamanho="18" /></span>
        <strong class="marca-texto">{{ configuracao.nome }}</strong>
      </RouterLink>

      <nav class="navegacao" aria-label="Principal">
        <RouterLink to="/" class="nav-link"><Icone nome="grade" :tamanho="16" /> <span>Painel</span></RouterLink>
        <RouterLink v-if="ehAdmin" to="/comodos" class="nav-link"><Icone nome="casa" :tamanho="16" /> <span>Cômodos</span></RouterLink>
        <RouterLink v-if="ehAdmin" to="/usuarios" class="nav-link"><Icone nome="usuarios" :tamanho="16" /> <span>Usuários</span></RouterLink>
      </nav>

      <div class="usuario-menu">
        <button
          type="button"
          class="usuario-botao"
          :aria-expanded="menuAberto"
          aria-haspopup="menu"
          @click="menuAberto = !menuAberto"
        >
          <span class="avatar" aria-hidden="true">{{ auth.usuario!.nome.charAt(0).toUpperCase() }}</span>
          <span class="usuario-nome">{{ auth.usuario!.nome }}</span>
        </button>
        <div v-if="menuAberto" class="menu-fundo" @click="menuAberto = false" />
        <div v-if="menuAberto" class="menu" role="menu">
          <div class="menu-cabecalho">
            <strong>{{ auth.usuario!.nome }}</strong>
            <small>{{ auth.usuario!.email }} · {{ NOMES_PAPEIS[auth.usuario!.papel] }}</small>
          </div>
          <RouterLink to="/perfil" class="menu-item" role="menuitem" @click="menuAberto = false">
            <Icone nome="usuario" :tamanho="16" /> Meu perfil
          </RouterLink>
          <button type="button" class="menu-item" role="menuitem" @click="fazerLogout">
            <Icone nome="sair" :tamanho="16" /> Sair
          </button>
        </div>
      </div>
    </div>
  </header>

  <main :class="mostrarTopo ? 'conteudo' : ''">
    <RouterView />
  </main>
  <Avisos />
</template>
