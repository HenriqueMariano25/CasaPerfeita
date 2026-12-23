<script setup lang="ts">
import { avisos, fecharAviso } from '../avisos';
</script>

<template>
  <div class="avisos" aria-live="polite">
    <TransitionGroup name="aviso">
      <div v-for="a in avisos" :key="a.id" class="aviso" :class="`aviso-${a.tipo}`" role="status">
        <span>{{ a.texto }}</span>
        <button type="button" class="btn-icone" aria-label="Fechar aviso" @click="fecharAviso(a.id)">×</button>
      </div>
    </TransitionGroup>
  </div>
</template>
