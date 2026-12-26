<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { api, ApiError, mensagemDeErro } from '../api';
import { ehAdmin, podeEditar } from '../auth';
import { avisar } from '../avisos';
import { classeStatus, dataBr, dataHora, estaVencido, NOMES_ACOES } from '../formato';
import { LIMITES, STATUS, TIPOS, type Anexo, type Comodo, type Item, type RegistroHistorico, type Status, type Tipo } from '../types';
import AnexosItem from './AnexosItem.vue';
import BaseModal from './BaseModal.vue';
import Icone from './Icone.vue';

const props = defineProps<{ itemId: number | null; comodos: Comodo[]; comodoInicial: number | null }>();
const emit = defineEmits<{ fechar: []; salvo: [] }>();

const item = ref<Item | null>(null);
const historico = ref<RegistroHistorico[]>([]);
const anexos = ref<Anexo[]>([]);
const anexosRef = ref<InstanceType<typeof AnexosItem> | null>(null);
const carregando = ref(false);
const salvando = ref(false);
const erroGeral = ref('');
const erros = ref<Record<string, string>>({});
const confirmarExclusao = ref(false);

const form = reactive({
  comodo_id: props.comodoInicial ?? props.comodos[0]?.id ?? 0,
  tipo: 'Ajuste' as Tipo,
  descricao: '',
  detalhe: '',
  responsavel: '',
  prazo: '',
  status: 'Pendente' as Status,
});

const novo = computed(() => props.itemId === null);
const somenteLeitura = computed(() => !podeEditar.value);
const titulo = computed(() => {
  if (novo.value) return 'Novo item';
  if (!item.value) return 'Item';
  return `${item.value.codigo} · ${item.value.comodo_nome}`;
});

onMounted(async () => {
  if (props.itemId === null) return;
  carregando.value = true;
  try {
    const r = await api.get<DetalheItem>(`/itens/${props.itemId}`);
    preencher(r.item, r.historico);
    anexos.value = r.anexos;
  } catch (err) {
    erroGeral.value = mensagemDeErro(err);
  } finally {
    carregando.value = false;
  }
});

interface DetalheItem {
  item: Item;
  historico: RegistroHistorico[];
  anexos: Anexo[];
}

/** Depois de enviar/remover anexos: atualiza anexos e histórico sem perder edições não salvas do formulário. */
async function aoAlterarAnexos() {
  // Item novo: os anexos da fila são enviados ao salvar, e salvar() já fecha o modal e atualiza a lista.
  if (props.itemId === null) return;
  try {
    const r = await api.get<DetalheItem>(`/itens/${props.itemId}`);
    item.value = r.item;
    historico.value = r.historico;
    anexos.value = r.anexos;
    emit('salvo');
  } catch (err) {
    avisar(mensagemDeErro(err), 'erro');
  }
}

function preencher(i: Item, h: RegistroHistorico[]) {
  item.value = i;
  historico.value = h;
  Object.assign(form, {
    comodo_id: i.comodo_id,
    tipo: i.tipo,
    descricao: i.descricao,
    detalhe: i.detalhe,
    responsavel: i.responsavel,
    prazo: i.prazo ?? '',
    status: i.status,
  });
}

async function salvar() {
  erros.value = {};
  erroGeral.value = '';
  if (!form.descricao.trim()) {
    erros.value = { descricao: 'Descreva o item.' };
    return;
  }
  salvando.value = true;
  const corpo = { ...form, prazo: form.prazo || null };
  try {
    if (novo.value) {
      const criado = await api.post<Item>('/itens', corpo);
      const falhas = (await anexosRef.value?.enviarPendentes(criado.id)) ?? 0;
      if (falhas) avisar(`Item ${criado.codigo} criado, mas ${falhas} arquivo(s) não foram enviados. Abra o item e tente de novo.`, 'erro');
      else avisar(`Item ${criado.codigo} criado.`);
    } else {
      await api.put(`/itens/${props.itemId}`, corpo);
      avisar('Alterações salvas.');
    }
    emit('salvo');
    emit('fechar');
  } catch (err) {
    erroGeral.value = mensagemDeErro(err);
    if (err instanceof ApiError) erros.value = err.campos;
  } finally {
    salvando.value = false;
  }
}

async function excluir() {
  salvando.value = true;
  try {
    await api.delete(`/itens/${props.itemId}`);
    avisar(`Item ${item.value?.codigo} excluído.`);
    emit('salvo');
    emit('fechar');
  } catch (err) {
    erroGeral.value = mensagemDeErro(err);
  } finally {
    salvando.value = false;
  }
}
</script>

<template>
  <BaseModal :titulo="titulo" largura="larga" @fechar="emit('fechar')">
    <p v-if="carregando" class="carregando">Carregando…</p>

    <template v-else>
      <div v-if="erroGeral" class="alerta alerta-erro" role="alert">{{ erroGeral }}</div>

      <!-- Leitura: apenas exibe os dados -->
      <dl v-if="somenteLeitura && item" class="detalhes">
        <div><dt>Tipo</dt><dd>{{ item.tipo }}</dd></div>
        <div><dt>Status</dt><dd><span class="pilula" :class="classeStatus(item.status)">{{ item.status }}</span></dd></div>
        <div class="largura-total"><dt>Item</dt><dd class="forte">{{ item.descricao }}</dd></div>
        <div v-if="item.detalhe" class="largura-total"><dt>Detalhe</dt><dd class="texto-livre">{{ item.detalhe }}</dd></div>
        <div><dt>Responsável</dt><dd>{{ item.responsavel || '—' }}</dd></div>
        <div>
          <dt>Prazo</dt>
          <dd :class="{ vencido: estaVencido(item) }">
            {{ item.prazo ? dataBr(item.prazo) : '—' }}
            <span v-if="estaVencido(item)" class="etiqueta-vencido">vencido</span>
          </dd>
        </div>
      </dl>

      <!-- Edição -->
      <form v-else-if="!somenteLeitura" id="form-item" class="form-grade" novalidate @submit.prevent="salvar">
        <label class="campo">
          <span>Cômodo</span>
          <select v-model.number="form.comodo_id" :class="{ invalido: erros.comodo_id }">
            <option v-for="c in comodos" :key="c.id" :value="c.id">{{ c.nome }}</option>
          </select>
          <small v-if="erros.comodo_id" class="erro-campo">{{ erros.comodo_id }}</small>
        </label>

        <fieldset class="campo">
          <legend>Tipo</legend>
          <div class="segmentado">
            <label v-for="t in TIPOS" :key="t" :class="{ ativo: form.tipo === t }">
              <input v-model="form.tipo" type="radio" name="tipo" :value="t" />
              {{ t }}
            </label>
          </div>
        </fieldset>

        <label class="campo largura-total">
          <span>Item <em class="obrigatorio">*</em></span>
          <input
            v-model="form.descricao"
            type="text"
            :maxlength="LIMITES.descricao"
            placeholder="Ex.: Trocar torneira da pia"
            :class="{ invalido: erros.descricao }"
            required
          />
          <small v-if="erros.descricao" class="erro-campo">{{ erros.descricao }}</small>
        </label>

        <label class="campo largura-total">
          <span>Detalhe</span>
          <textarea
            v-model="form.detalhe"
            rows="4"
            :maxlength="LIMITES.detalhe"
            placeholder="Medidas, modelo, observações…"
            :class="{ invalido: erros.detalhe }"
          />
          <small class="contador">{{ form.detalhe.length }}/{{ LIMITES.detalhe }}</small>
          <small v-if="erros.detalhe" class="erro-campo">{{ erros.detalhe }}</small>
        </label>

        <label class="campo">
          <span>Responsável</span>
          <input
            v-model="form.responsavel"
            type="text"
            :maxlength="LIMITES.responsavel"
            placeholder="Ex.: Construtora, Eletricista"
            :class="{ invalido: erros.responsavel }"
          />
          <small v-if="erros.responsavel" class="erro-campo">{{ erros.responsavel }}</small>
        </label>

        <label class="campo">
          <span>Prazo</span>
          <input v-model="form.prazo" type="date" :class="{ invalido: erros.prazo }" />
          <small v-if="erros.prazo" class="erro-campo">{{ erros.prazo }}</small>
        </label>

        <label class="campo">
          <span>Status</span>
          <select v-model="form.status">
            <option v-for="s in STATUS" :key="s" :value="s">{{ s }}</option>
          </select>
        </label>

        <p v-if="item" class="meta largura-total">
          Criado por {{ item.criado_por_nome ?? '—' }} em {{ dataHora(item.criado_em) }} · Atualizado por
          {{ item.atualizado_por_nome ?? '—' }} em {{ dataHora(item.atualizado_em) }}
        </p>
      </form>

      <AnexosItem
        v-if="novo || item"
        ref="anexosRef"
        :item-id="novo ? null : props.itemId"
        :anexos="anexos"
        @alterado="aoAlterarAnexos"
      />

      <section v-if="!novo && historico.length" class="historico-item">
        <h3><Icone nome="relogio" :tamanho="16" /> Histórico</h3>
        <ol class="linha-tempo">
          <li v-for="h in historico" :key="h.id">
            <span class="acao" :class="`acao-${h.acao}`">{{ NOMES_ACOES[h.acao] }}</span>
            <div>
              <p>{{ h.detalhe }}</p>
              <small>{{ h.usuario_nome ?? 'Sistema' }} · {{ dataHora(h.criado_em) }}</small>
            </div>
          </li>
        </ol>
      </section>
    </template>

    <template #rodape>
      <div v-if="ehAdmin && !novo && item" class="rodape-esquerda">
        <template v-if="!confirmarExclusao">
          <button type="button" class="btn btn-perigo-texto" @click="confirmarExclusao = true">
            <Icone nome="lixeira" :tamanho="16" /> Excluir
          </button>
        </template>
        <template v-else>
          <span class="confirmacao">Excluir {{ item.codigo }}?</span>
          <button type="button" class="btn btn-perigo" :disabled="salvando" @click="excluir">Sim, excluir</button>
          <button type="button" class="btn btn-secundario" @click="confirmarExclusao = false">Não</button>
        </template>
      </div>
      <button type="button" class="btn btn-secundario" @click="emit('fechar')">
        {{ somenteLeitura ? 'Fechar' : 'Cancelar' }}
      </button>
      <button v-if="!somenteLeitura" type="submit" form="form-item" class="btn btn-primario" :disabled="salvando || carregando">
        {{ salvando ? 'Salvando…' : novo ? 'Criar item' : 'Salvar' }}
      </button>
    </template>
  </BaseModal>
</template>
