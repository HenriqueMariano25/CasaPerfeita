<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import Icone from './Icone.vue';

const props = defineProps<{ titulo: string; largura?: 'normal' | 'larga' }>();
const emit = defineEmits<{ fechar: [] }>();
const caixa = ref<HTMLElement | null>(null);
let focoAnterior: Element | null = null;

function aoTeclar(e: KeyboardEvent) {
  if (e.key === 'Escape') emit('fechar');
}

onMounted(async () => {
  focoAnterior = document.activeElement;
  document.addEventListener('keydown', aoTeclar);
  document.body.classList.add('sem-rolagem');
  await nextTick();
  const primeiro = caixa.value?.querySelector<HTMLElement>('input:not([type=hidden]), select, textarea, button.btn');
  (primeiro ?? caixa.value)?.focus();
});

onBeforeUnmount(() => {
  document.removeEventListener('keydown', aoTeclar);
  document.body.classList.remove('sem-rolagem');
  (focoAnterior as HTMLElement | null)?.focus?.();
});
</script>

<template>
  <Teleport to="body">
    <div class="modal-fundo" @mousedown.self="emit('fechar')">
      <div
        ref="caixa"
        class="modal"
        :class="{ 'modal-larga': props.largura === 'larga' }"
        role="dialog"
        aria-modal="true"
        :aria-label="titulo"
        tabindex="-1"
      >
        <header class="modal-topo">
          <h2>{{ titulo }}</h2>
          <button type="button" class="btn-icone" aria-label="Fechar" @click="emit('fechar')">
            <Icone nome="fechar" />
          </button>
        </header>
        <div class="modal-corpo">
          <slot />
        </div>
        <footer v-if="$slots.rodape" class="modal-rodape">
          <slot name="rodape" />
        </footer>
      </div>
    </div>
  </Teleport>
</template>
