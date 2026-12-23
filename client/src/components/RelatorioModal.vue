<script setup lang="ts">
import { computed, ref } from 'vue';
import BaseModal from './BaseModal.vue';
import Icone from './Icone.vue';

const props = defineProps<{ parametros: string; quantidade: number; filtros: string[] }>();
const emit = defineEmits<{ fechar: [] }>();

const incluirFotos = ref(false);
const url = computed(() => {
  const p = new URLSearchParams(props.parametros);
  if (incluirFotos.value) p.set('fotos', '1');
  return `/api/itens/relatorio.pdf?${p.toString()}`;
});
</script>

<template>
  <BaseModal titulo="Relatório em PDF" @fechar="emit('fechar')">
    <p>
      O relatório traz os <strong>{{ quantidade }} {{ quantidade === 1 ? 'item' : 'itens' }}</strong> que estão na tela agora,
      agrupados por cômodo, com resumo, status, responsável, prazo e destaque para prazos vencidos.
    </p>

    <div class="relatorio-filtros">
      <span class="relatorio-rotulo">Filtros aplicados</span>
      <ul v-if="filtros.length">
        <li v-for="f in filtros" :key="f">{{ f }}</li>
      </ul>
      <p v-else class="dica">Nenhum: o relatório terá todos os itens.</p>
    </div>

    <label class="opcao-caixa">
      <input v-model="incluirFotos" type="checkbox" />
      <span>
        <strong>Incluir miniaturas das fotos</strong>
        <small>Até 4 por item. O arquivo fica maior.</small>
      </span>
    </label>

    <p class="dica">Dica: para uma reunião sobre pendências, use o filtro de status "Em aberto (todos)" ou "Com prazo vencido".</p>

    <template #rodape>
      <button type="button" class="btn btn-secundario" @click="emit('fechar')">Cancelar</button>
      <a class="btn btn-primario" :href="url" target="_blank" rel="noopener" @click="emit('fechar')">
        <Icone nome="arquivo" :tamanho="16" /> Abrir relatório
      </a>
    </template>
  </BaseModal>
</template>
