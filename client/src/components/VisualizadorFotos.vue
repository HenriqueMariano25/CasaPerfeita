<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { dataHora } from '../formato';
import type { Anexo } from '../types';
import Icone from './Icone.vue';

const props = defineProps<{ fotos: Anexo[]; inicial: number; podeRemover: (a: Anexo) => boolean }>();
const emit = defineEmits<{ fechar: []; remover: [Anexo] }>();

const indice = ref(Math.min(props.inicial, props.fotos.length - 1));
const confirmando = ref(false);
const atual = computed(() => props.fotos[indice.value]);
let toqueInicioX: number | null = null;

function ir(delta: number) {
  if (props.fotos.length < 2) return;
  indice.value = (indice.value + delta + props.fotos.length) % props.fotos.length;
  confirmando.value = false;
}

function aoTeclar(e: KeyboardEvent) {
  if (e.key === 'Escape') emit('fechar');
  else if (e.key === 'ArrowLeft') ir(-1);
  else if (e.key === 'ArrowRight') ir(1);
}

// Deslizar o dedo para os lados troca de foto no celular.
function toqueInicio(e: TouchEvent) {
  toqueInicioX = e.touches[0]?.clientX ?? null;
}
function toqueFim(e: TouchEvent) {
  if (toqueInicioX === null) return;
  const dx = (e.changedTouches[0]?.clientX ?? toqueInicioX) - toqueInicioX;
  if (Math.abs(dx) > 50) ir(dx < 0 ? 1 : -1);
  toqueInicioX = null;
}

onMounted(() => {
  document.addEventListener('keydown', aoTeclar);
  document.body.classList.add('sem-rolagem');
});
onBeforeUnmount(() => {
  document.removeEventListener('keydown', aoTeclar);
  document.body.classList.remove('sem-rolagem');
});
</script>

<template>
  <Teleport to="body">
    <div v-if="atual" class="visualizador" role="dialog" aria-modal="true" :aria-label="`Foto ${atual.nome_original}`" @touchstart.passive="toqueInicio" @touchend="toqueFim">
      <header class="visualizador-topo">
        <div class="visualizador-info">
          <strong>{{ atual.nome_original }}</strong>
          <small>{{ indice + 1 }} de {{ fotos.length }} · {{ atual.enviado_por_nome ?? '—' }} · {{ dataHora(atual.criado_em) }}</small>
        </div>
        <a class="btn-icone" :href="`/api/anexos/${atual.id}/arquivo?baixar=1`" aria-label="Baixar foto" title="Baixar"><Icone nome="baixar" /></a>
        <button v-if="podeRemover(atual) && !confirmando" type="button" class="btn-icone" aria-label="Remover foto" title="Remover" @click="confirmando = true">
          <Icone nome="lixeira" />
        </button>
        <button type="button" class="btn-icone" aria-label="Fechar" @click="emit('fechar')"><Icone nome="fechar" /></button>
      </header>

      <div v-if="confirmando" class="visualizador-confirmacao">
        <span>Remover esta foto?</span>
        <button type="button" class="btn btn-perigo btn-pequeno" @click="emit('remover', atual)">Sim, remover</button>
        <button type="button" class="btn btn-secundario btn-pequeno" @click="confirmando = false">Não</button>
      </div>

      <div class="visualizador-palco" @click.self="emit('fechar')">
        <button v-if="fotos.length > 1" type="button" class="visualizador-seta esquerda" aria-label="Foto anterior" @click="ir(-1)">
          <Icone nome="esquerda" :tamanho="28" />
        </button>
        <img :key="atual.id" :src="`/api/anexos/${atual.id}/arquivo`" :alt="atual.nome_original" />
        <button v-if="fotos.length > 1" type="button" class="visualizador-seta direita" aria-label="Próxima foto" @click="ir(1)">
          <Icone nome="direita" :tamanho="28" />
        </button>
      </div>
    </div>
  </Teleport>
</template>
