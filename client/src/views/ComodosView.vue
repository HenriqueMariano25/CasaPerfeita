<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import { api, ApiError, mensagemDeErro } from '../api';
import { avisar } from '../avisos';
import Icone from '../components/Icone.vue';
import { LIMITES, type Comodo } from '../types';

interface Linha extends Comodo {
  nomeEditado: string;
  prefixoEditado: string;
}

const linhas = ref<Linha[]>([]);
const carregando = ref(true);
const erro = ref('');
const novo = reactive({ nome: '', prefixo: '', erros: {} as Record<string, string>, enviando: false });

function montar(lista: Comodo[]) {
  linhas.value = lista.map((c) => ({ ...c, nomeEditado: c.nome, prefixoEditado: c.prefixo }));
}

async function carregar() {
  try {
    montar(await api.get<Comodo[]>('/comodos'));
  } catch (err) {
    erro.value = mensagemDeErro(err);
  } finally {
    carregando.value = false;
  }
}
onMounted(carregar);

const alterado = (l: Linha) => l.nomeEditado.trim() !== l.nome || l.prefixoEditado.trim().toUpperCase() !== l.prefixo;

async function criar() {
  novo.erros = {};
  novo.enviando = true;
  try {
    const c = await api.post<Comodo>('/comodos', { nome: novo.nome, prefixo: novo.prefixo.trim() || undefined });
    avisar(`Cômodo ${c.nome} criado (prefixo ${c.prefixo}).`);
    Object.assign(novo, { nome: '', prefixo: '' });
    await carregar();
  } catch (err) {
    if (err instanceof ApiError && Object.keys(err.campos).length) novo.erros = err.campos;
    else avisar(mensagemDeErro(err), 'erro');
  } finally {
    novo.enviando = false;
  }
}

async function salvar(l: Linha) {
  try {
    await api.put(`/comodos/${l.id}`, { nome: l.nomeEditado, prefixo: l.prefixoEditado });
    avisar('Cômodo atualizado.');
    await carregar();
  } catch (err) {
    const e = err as ApiError;
    avisar(e.campos?.nome ?? e.campos?.prefixo ?? mensagemDeErro(err), 'erro');
  }
}

async function mover(indice: number, direcao: -1 | 1) {
  const destino = indice + direcao;
  if (destino < 0 || destino >= linhas.value.length) return;
  const ids = linhas.value.map((l) => l.id);
  [ids[indice], ids[destino]] = [ids[destino], ids[indice]];
  try {
    montar(await api.put<Comodo[]>('/comodos/ordem', { ids }));
  } catch (err) {
    avisar(mensagemDeErro(err), 'erro');
  }
}

async function remover(l: Linha) {
  try {
    await api.delete(`/comodos/${l.id}`);
    avisar(`Cômodo ${l.nome} removido.`);
    await carregar();
  } catch (err) {
    avisar(mensagemDeErro(err), 'erro');
  }
}
</script>

<template>
  <div class="pagina-estreita">
    <div class="pagina-cabecalho">
      <div>
        <h1>Cômodos</h1>
        <p class="subtitulo">
          A ordem aqui é a ordem das tabelas no painel. O prefixo forma o código dos novos itens (ex.: COZ-01);
          mudar o prefixo não altera códigos já criados.
        </p>
      </div>
    </div>

    <form class="cartao form-linha" novalidate @submit.prevent="criar">
      <label class="campo">
        <span>Novo cômodo</span>
        <input v-model="novo.nome" type="text" placeholder="Ex.: Garagem" :maxlength="LIMITES.comodoNome" :class="{ invalido: novo.erros.nome }" />
        <small v-if="novo.erros.nome" class="erro-campo">{{ novo.erros.nome }}</small>
      </label>
      <label class="campo campo-prefixo">
        <span>Prefixo (opcional)</span>
        <input v-model="novo.prefixo" type="text" placeholder="Automático" maxlength="6" :class="{ invalido: novo.erros.prefixo }" />
        <small v-if="novo.erros.prefixo" class="erro-campo">{{ novo.erros.prefixo }}</small>
      </label>
      <button type="submit" class="btn btn-primario" :disabled="novo.enviando || !novo.nome.trim()">
        <Icone nome="mais" :tamanho="16" /> Adicionar
      </button>
    </form>

    <div v-if="erro" class="alerta alerta-erro" role="alert">{{ erro }}</div>
    <p v-if="carregando" class="carregando">Carregando…</p>

    <ol v-else class="lista-comodos">
      <li v-for="(l, i) in linhas" :key="l.id" class="cartao linha-comodo">
        <div class="ordem-botoes">
          <button type="button" class="btn-icone" :disabled="i === 0" :aria-label="`Mover ${l.nome} para cima`" @click="mover(i, -1)">
            <Icone nome="cima" :tamanho="16" />
          </button>
          <button type="button" class="btn-icone" :disabled="i === linhas.length - 1" :aria-label="`Mover ${l.nome} para baixo`" @click="mover(i, 1)">
            <Icone nome="baixo" :tamanho="16" />
          </button>
        </div>
        <input v-model="l.nomeEditado" class="entrada-nome" type="text" :maxlength="LIMITES.comodoNome" :aria-label="`Nome de ${l.nome}`" @keyup.enter="alterado(l) && salvar(l)" />
        <input v-model="l.prefixoEditado" class="entrada-prefixo" type="text" maxlength="6" :aria-label="`Prefixo de ${l.nome}`" @keyup.enter="alterado(l) && salvar(l)" />
        <div class="linha-acoes">
          <button v-if="alterado(l)" type="button" class="btn btn-primario btn-pequeno" @click="salvar(l)">
            <Icone nome="salvar" :tamanho="14" /> Salvar
          </button>
          <button type="button" class="btn-icone perigo" :aria-label="`Remover ${l.nome}`" title="Remover (só se não tiver itens)" @click="remover(l)">
            <Icone nome="lixeira" :tamanho="16" />
          </button>
        </div>
      </li>
    </ol>
  </div>
</template>
