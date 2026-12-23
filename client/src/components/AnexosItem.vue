<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref } from 'vue';
import { api, enviarArquivo, mensagemDeErro } from '../api';
import { auth, podeEditar } from '../auth';
import { avisar } from '../avisos';
import { dataHora } from '../formato';
import { ACEITOS, formatarTamanho, prepararArquivo, TAMANHO_MAXIMO } from '../imagens';
import type { Anexo } from '../types';
import Icone from './Icone.vue';
import VisualizadorFotos from './VisualizadorFotos.vue';

/**
 * Com `itemId`, envia na hora. Sem `itemId` (item ainda não criado), guarda os arquivos na fila
 * e o modal chama `enviarPendentes(id)` depois de criar o item.
 */
const props = defineProps<{ itemId: number | null; anexos: Anexo[] }>();
const emit = defineEmits<{ alterado: [] }>();

interface Envio {
  chave: number;
  arquivo: File;
  previa: string | null;
  progresso: number;
  estado: 'fila' | 'preparando' | 'enviando' | 'erro';
  erro: string;
}

const envios = reactive<Envio[]>([]);
const visualizando = ref<number | null>(null);
let proximaChave = 1;

const ehFotoExibivel = (a: Anexo) => ['image/jpeg', 'image/png', 'image/webp'].includes(a.tipo_mime);
const fotos = computed(() => props.anexos.filter(ehFotoExibivel));
const outros = computed(() => props.anexos.filter((a) => !ehFotoExibivel(a)));
const total = computed(() => props.anexos.length + (props.itemId === null ? envios.length : 0));
const podeRemover = (a: Anexo) => podeEditar.value && a.enviado_por === auth.usuario?.id;
const pendentes = computed(() => envios.filter((e) => e.estado === 'fila'));

function rotuloArquivo(a: Anexo) {
  if (a.tipo_mime === 'application/pdf') return 'PDF';
  if (a.tipo_mime.includes('sheet') || a.tipo_mime.includes('excel')) return 'XLS';
  if (a.tipo_mime === 'image/heic') return 'HEIC';
  return 'ARQ';
}

function selecionar(evento: Event) {
  const entrada = evento.target as HTMLInputElement;
  const arquivos = Array.from(entrada.files ?? []);
  entrada.value = '';
  for (const arquivo of arquivos) {
    // Fotos grandes são reduzidas antes; o limite vale para o que realmente é enviado.
    const ehFoto = arquivo.type.startsWith('image/');
    if (!ehFoto && arquivo.size > TAMANHO_MAXIMO) {
      avisar(`${arquivo.name}: maior que 20 MB.`, 'erro');
      continue;
    }
    envios.push({
      chave: proximaChave++,
      arquivo,
      previa: ehFoto ? URL.createObjectURL(arquivo) : null,
      progresso: 0,
      estado: 'fila',
      erro: '',
    });
  }
  if (props.itemId !== null) processarFila(props.itemId);
}

async function enviarUm(envio: Envio, itemId: number): Promise<boolean> {
  try {
    envio.estado = 'preparando';
    const preparado = await prepararArquivo(envio.arquivo);
    if (preparado.arquivo.size > TAMANHO_MAXIMO) throw new Error('Arquivo maior que 20 MB.');
    const dados = new FormData();
    dados.append('nome', preparado.nome);
    dados.append('arquivo', preparado.arquivo, preparado.nome);
    if (preparado.miniatura) dados.append('miniatura', preparado.miniatura, 'miniatura.jpg');
    envio.estado = 'enviando';
    await enviarArquivo(`/itens/${itemId}/anexos`, dados, (f) => (envio.progresso = f));
    descartarEnvio(envio);
    return true;
  } catch (err) {
    envio.estado = 'erro';
    envio.erro = mensagemDeErro(err);
    return false;
  }
}

let processando = false;
async function processarFila(itemId: number) {
  if (processando) return;
  processando = true;
  let enviados = 0;
  try {
    // Um por vez: no 4G da obra, envios simultâneos competem pela banda e falham mais.
    for (let envio = pendentes.value[0]; envio; envio = pendentes.value[0]) {
      if (await enviarUm(envio, itemId)) enviados++;
    }
  } finally {
    processando = false;
  }
  if (enviados) emit('alterado');
}

/** Usado pelo modal ao criar um item novo. Devolve quantos falharam. */
async function enviarPendentes(itemId: number): Promise<number> {
  await processarFila(itemId);
  return envios.filter((e) => e.estado === 'erro').length;
}
defineExpose({ enviarPendentes });

function tentarNovamente(envio: Envio) {
  envio.estado = 'fila';
  envio.erro = '';
  envio.progresso = 0;
  if (props.itemId !== null) processarFila(props.itemId);
}

function descartarEnvio(envio: Envio) {
  if (envio.previa) URL.revokeObjectURL(envio.previa);
  const i = envios.indexOf(envio);
  if (i >= 0) envios.splice(i, 1);
}

async function remover(anexo: Anexo) {
  try {
    await api.delete(`/anexos/${anexo.id}`);
    avisar(`${anexo.nome_original} removido.`);
    visualizando.value = null;
    emit('alterado');
  } catch (err) {
    avisar(mensagemDeErro(err), 'erro');
  }
}

onBeforeUnmount(() => envios.forEach((e) => e.previa && URL.revokeObjectURL(e.previa)));
</script>

<template>
  <section class="anexos">
    <h3><Icone nome="clipe" :tamanho="16" /> Fotos e arquivos <span v-if="total" class="contagem">{{ total }}</span></h3>

    <div v-if="podeEditar" class="anexos-acoes">
      <label class="btn btn-secundario btn-pequeno">
        <input class="entrada-arquivo" type="file" accept="image/*" capture="environment" @change="selecionar" />
        <Icone nome="camera" :tamanho="16" /> Tirar foto
      </label>
      <label class="btn btn-secundario btn-pequeno">
        <input class="entrada-arquivo" type="file" multiple :accept="ACEITOS" @change="selecionar" />
        <Icone nome="mais" :tamanho="16" /> Adicionar arquivos
      </label>
      <small class="dica">Fotos, PDF ou Excel (até 20 MB). As fotos são reduzidas antes do envio.</small>
    </div>

    <ul v-if="envios.length" class="envios">
      <li v-for="e in envios" :key="e.chave" :class="`envio-${e.estado}`">
        <img v-if="e.previa" :src="e.previa" alt="" class="envio-previa" />
        <span v-else class="envio-previa icone-arquivo"><Icone nome="arquivo" :tamanho="18" /></span>
        <div class="envio-info">
          <span class="envio-nome">{{ e.arquivo.name }}</span>
          <small v-if="e.estado === 'fila'">{{ itemId === null ? 'Será enviado ao salvar o item' : 'Na fila' }}</small>
          <small v-else-if="e.estado === 'preparando'">Preparando…</small>
          <span v-else-if="e.estado === 'enviando'" class="barra"><span :style="{ width: `${Math.round(e.progresso * 100)}%` }" /></span>
          <small v-else class="erro-campo">{{ e.erro }}</small>
        </div>
        <button v-if="e.estado === 'erro' && itemId !== null" type="button" class="btn btn-texto btn-pequeno" @click="tentarNovamente(e)">Tentar de novo</button>
        <button v-if="e.estado === 'fila' || e.estado === 'erro'" type="button" class="btn-icone" :aria-label="`Descartar ${e.arquivo.name}`" @click="descartarEnvio(e)">
          <Icone nome="fechar" :tamanho="16" />
        </button>
      </li>
    </ul>

    <div v-if="fotos.length" class="galeria">
      <button v-for="(f, i) in fotos" :key="f.id" type="button" class="galeria-foto" :aria-label="`Ver foto ${f.nome_original}`" @click="visualizando = i">
        <img :src="`/api/anexos/${f.id}/${f.tem_miniatura ? 'miniatura' : 'arquivo'}`" :alt="f.nome_original" loading="lazy" />
      </button>
    </div>

    <ul v-if="outros.length" class="lista-arquivos">
      <li v-for="a in outros" :key="a.id">
        <span class="selo-arquivo">{{ rotuloArquivo(a) }}</span>
        <div class="arquivo-info">
          <a :href="`/api/anexos/${a.id}/arquivo`" class="arquivo-nome">{{ a.nome_original }}</a>
          <small>{{ formatarTamanho(a.tamanho) }} · {{ a.enviado_por_nome ?? '—' }} · {{ dataHora(a.criado_em) }}</small>
        </div>
        <button v-if="podeRemover(a)" type="button" class="btn-icone perigo" :aria-label="`Remover ${a.nome_original}`" title="Remover" @click="remover(a)">
          <Icone nome="lixeira" :tamanho="16" />
        </button>
      </li>
    </ul>

    <p v-if="!total && !podeEditar" class="vazio">Nenhum anexo.</p>

    <VisualizadorFotos
      v-if="visualizando !== null"
      :fotos="fotos"
      :inicial="visualizando"
      :pode-remover="podeRemover"
      @fechar="visualizando = null"
      @remover="remover"
    />
  </section>
</template>
