<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import { api, mensagemDeErro } from '../api';
import { podeEditar } from '../auth';
import { avisar } from '../avisos';
import ItemModal from '../components/ItemModal.vue';
import RelatorioModal from '../components/RelatorioModal.vue';
import Icone from '../components/Icone.vue';
import SeletorStatus from '../components/SeletorStatus.vue';
import { dataBr, dataHora, estaVencido, NOMES_ACOES, tempoRelativo } from '../formato';
import { STATUS, TIPOS, type Comodo, type Item, type RegistroHistorico, type ResumoComodo, type Status } from '../types';

const CHAVE_FILTROS = 'obra.filtros';

const itens = ref<Item[]>([]);
const comodos = ref<Comodo[]>([]);
const resumo = ref<ResumoComodo[]>([]);
const historico = ref<RegistroHistorico[]>([]);
const carregando = ref(true);
const erro = ref('');

const filtros = reactive({ status: '', tipo: '', comodo_id: '', q: '', ordem: 'codigo' as 'codigo' | 'prazo' });
try {
  Object.assign(filtros, JSON.parse(sessionStorage.getItem(CHAVE_FILTROS) ?? '{}'));
} catch {
  /* armazenamento indisponível: usa os filtros padrão */
}

const modal = ref<{ itemId: number | null; comodoId: number | null } | null>(null);
const relatorioAberto = ref(false);

const NOMES_STATUS_ESPECIAIS: Record<string, string> = { abertos: 'Em aberto (todos)', vencidos: 'Com prazo vencido' };

/** Filtros atuais em texto, para mostrar no modal do relatório. */
const descricaoFiltros = computed(() => {
  const linhas: string[] = [];
  if (filtros.comodo_id) linhas.push(`Cômodo: ${comodos.value.find((c) => c.id === Number(filtros.comodo_id))?.nome ?? '—'}`);
  if (filtros.status) linhas.push(`Status: ${NOMES_STATUS_ESPECIAIS[filtros.status] ?? filtros.status}`);
  if (filtros.tipo) linhas.push(`Tipo: ${filtros.tipo}`);
  if (filtros.q.trim()) linhas.push(`Busca: "${filtros.q.trim()}"`);
  return linhas;
});

const parametros = computed(() => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(filtros)) if (v) p.set(k, String(v));
  return p.toString();
});
const filtrosAtivos = computed(() => !!(filtros.status || filtros.tipo || filtros.comodo_id || filtros.q.trim()));

const grupos = computed(() =>
  comodos.value
    .filter((c) => !filtros.comodo_id || c.id === Number(filtros.comodo_id))
    .map((c) => ({ comodo: c, itens: itens.value.filter((i) => i.comodo_id === c.id) }))
    .filter((g) => !filtrosAtivos.value || g.itens.length > 0),
);

const totais = computed(() =>
  resumo.value.reduce(
    (t, r) => ({ total: t.total + r.total, abertos: t.abertos + r.abertos, vencidos: t.vencidos + r.vencidos }),
    { total: 0, abertos: 0, vencidos: 0 },
  ),
);

async function carregarItens() {
  itens.value = await api.get<Item[]>(`/itens?${parametros.value}`);
}

async function carregarResumoEHistorico() {
  const [r, h] = await Promise.all([
    api.get<ResumoComodo[]>('/comodos/resumo'),
    api.get<RegistroHistorico[]>('/historico?limite=15'),
  ]);
  resumo.value = r;
  historico.value = h;
}

async function carregarTudo() {
  erro.value = '';
  try {
    const [c] = await Promise.all([api.get<Comodo[]>('/comodos'), carregarItens(), carregarResumoEHistorico()]);
    comodos.value = c;
  } catch (err) {
    erro.value = mensagemDeErro(err);
  } finally {
    carregando.value = false;
  }
}

let atraso: ReturnType<typeof setTimeout> | undefined;
watch(parametros, () => {
  try {
    sessionStorage.setItem(CHAVE_FILTROS, JSON.stringify(filtros));
  } catch {
    /* ignora */
  }
  clearTimeout(atraso);
  atraso = setTimeout(() => carregarItens().catch((err) => avisar(mensagemDeErro(err), 'erro')), 250);
});

onMounted(carregarTudo);
onBeforeUnmount(() => clearTimeout(atraso));

async function alterarStatus(item: Item, status: Status) {
  const anterior = item.status;
  item.status = status;
  try {
    Object.assign(item, await api.patch<Item>(`/itens/${item.id}/status`, { status }));
    avisar(`${item.codigo}: ${status}`);
    await carregarResumoEHistorico();
    if (filtros.status && filtros.status !== status) await carregarItens();
  } catch (err) {
    item.status = anterior;
    avisar(mensagemDeErro(err), 'erro');
  }
}

function alternarComodo(id: number) {
  filtros.comodo_id = filtros.comodo_id === String(id) ? '' : String(id);
}

function limparFiltros() {
  Object.assign(filtros, { status: '', tipo: '', comodo_id: '', q: '' });
}

function abrirItem(id: number) {
  modal.value = { itemId: id, comodoId: null };
}

function novoItem(comodoId: number | null = null) {
  modal.value = { itemId: null, comodoId: comodoId ?? (filtros.comodo_id ? Number(filtros.comodo_id) : null) };
}

async function aposSalvar() {
  await Promise.all([carregarItens(), carregarResumoEHistorico()]).catch((err) => avisar(mensagemDeErro(err), 'erro'));
}
</script>

<template>
  <div class="painel">
    <div class="pagina-cabecalho">
      <div>
        <h1>Painel da obra</h1>
        <p class="subtitulo">
          {{ totais.abertos }} em aberto de {{ totais.total }} itens
          <span v-if="totais.vencidos" class="texto-vencido">· {{ totais.vencidos }} com prazo vencido</span>
        </p>
      </div>
      <div class="acoes-cabecalho">
        <a class="btn btn-secundario" :href="`/api/itens/exportar.csv?${parametros}`" download>
          <Icone nome="baixar" :tamanho="16" /> <span>Exportar CSV</span>
        </a>
        <button type="button" class="btn btn-secundario" @click="relatorioAberto = true">
          <Icone nome="arquivo" :tamanho="16" /> <span>Relatório PDF</span>
        </button>
        <button v-if="podeEditar" type="button" class="btn btn-primario" @click="novoItem()">
          <Icone nome="mais" :tamanho="16" /> <span>Novo item</span>
        </button>
      </div>
    </div>

    <div v-if="erro" class="alerta alerta-erro" role="alert">
      {{ erro }} <button type="button" class="link" @click="carregarTudo">Tentar novamente</button>
    </div>

    <!-- Resumo por cômodo -->
    <section class="resumo" aria-label="Resumo por cômodo">
      <button
        v-for="r in resumo"
        :key="r.comodo_id"
        type="button"
        class="cartao-resumo"
        :class="{ selecionado: filtros.comodo_id === String(r.comodo_id), vazio: r.total === 0 }"
        :aria-pressed="filtros.comodo_id === String(r.comodo_id)"
        @click="alternarComodo(r.comodo_id)"
      >
        <span class="cartao-titulo">{{ r.nome }}</span>
        <span class="cartao-numeros">
          <strong>{{ r.abertos }}</strong>
          <span>em aberto · {{ r.total }} no total</span>
        </span>
        <span class="cartao-tipos">
          <span title="Ajustes">A {{ r.ajuste }}</span>
          <span title="Novos">N {{ r.novo }}</span>
          <span title="Previstos">P {{ r.previsto }}</span>
          <span v-if="r.vencidos" class="etiqueta-vencido" :title="`${r.vencidos} com prazo vencido`">
            <Icone nome="alerta" :tamanho="12" /> {{ r.vencidos }}
          </span>
        </span>
      </button>
    </section>

    <!-- Filtros -->
    <section class="filtros" aria-label="Filtros">
      <label class="busca">
        <Icone nome="busca" :tamanho="16" />
        <input v-model="filtros.q" type="search" placeholder="Buscar no item, detalhe ou código" maxlength="100" aria-label="Buscar" />
      </label>
      <select v-model="filtros.comodo_id" aria-label="Filtrar por cômodo">
        <option value="">Todos os cômodos</option>
        <option v-for="c in comodos" :key="c.id" :value="String(c.id)">{{ c.nome }}</option>
      </select>
      <select v-model="filtros.status" aria-label="Filtrar por status">
        <option value="">Todos os status</option>
        <optgroup label="Pendências">
          <option value="abertos">Em aberto (todos)</option>
          <option value="vencidos">Com prazo vencido</option>
        </optgroup>
        <optgroup label="Status">
          <option v-for="s in STATUS" :key="s" :value="s">{{ s }}</option>
        </optgroup>
      </select>
      <select v-model="filtros.tipo" aria-label="Filtrar por tipo">
        <option value="">Todos os tipos</option>
        <option v-for="t in TIPOS" :key="t" :value="t">{{ t }}</option>
      </select>
      <select v-model="filtros.ordem" aria-label="Ordenar por">
        <option value="codigo">Ordenar por código</option>
        <option value="prazo">Ordenar por prazo</option>
      </select>
      <button v-if="filtrosAtivos" type="button" class="btn btn-texto" @click="limparFiltros">Limpar filtros</button>
    </section>

    <div class="painel-grade">
      <div class="painel-tabelas">
        <p v-if="carregando" class="carregando">Carregando itens…</p>
        <div v-else-if="filtrosAtivos && grupos.length === 0" class="vazio-geral">
          Nenhum item encontrado com esses filtros.
          <button type="button" class="link" @click="limparFiltros">Limpar filtros</button>
        </div>

        <section v-for="g in grupos" :key="g.comodo.id" class="bloco-comodo">
          <header class="bloco-cabecalho">
            <h2>{{ g.comodo.nome }} <span class="contagem">{{ g.itens.length }}</span></h2>
            <button v-if="podeEditar" type="button" class="btn btn-texto btn-pequeno" @click="novoItem(g.comodo.id)">
              <Icone nome="mais" :tamanho="14" /> Adicionar
            </button>
          </header>

          <p v-if="g.itens.length === 0" class="vazio">Nenhum item cadastrado neste cômodo.</p>
          <div v-else class="tabela-rolagem">
            <table class="tabela-itens">
              <thead>
                <tr>
                  <th class="col-codigo">Código</th>
                  <th class="col-tipo">Tipo</th>
                  <th>Item</th>
                  <th class="col-responsavel">Responsável</th>
                  <th class="col-status">Status</th>
                  <th class="col-prazo">Prazo</th>
                  <th class="col-atualizacao">Última atualização</th>
                  <th class="col-acoes"><span class="sr-only">Ações</span></th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="i in g.itens"
                  :key="i.id"
                  :class="{ 'linha-vencida': estaVencido(i), 'linha-encerrada': i.status === 'Cancelado' || i.status === 'Concluído' }"
                >
                  <td class="col-codigo" data-rotulo="Código"><span class="codigo">{{ i.codigo }}</span></td>
                  <td class="col-tipo" data-rotulo="Tipo"><span class="tipo" :class="`tipo-${i.tipo.toLowerCase()}`">{{ i.tipo }}</span></td>
                  <td class="col-item" data-rotulo="Item">
                    <button type="button" class="item-titulo" @click="abrirItem(i.id)">{{ i.descricao }}</button>
                    <span v-if="i.anexos" class="selo-anexos" :title="`${i.anexos} anexo(s)`"><Icone nome="clipe" :tamanho="12" /> {{ i.anexos }}</span>
                    <p v-if="i.detalhe" class="item-detalhe">{{ i.detalhe }}</p>
                  </td>
                  <td class="col-responsavel" data-rotulo="Responsável">{{ i.responsavel || '—' }}</td>
                  <td class="col-status" data-rotulo="Status">
                    <SeletorStatus
                      :status="i.status"
                      :desabilitado="!podeEditar"
                      :rotulo="`Status de ${i.codigo}`"
                      @alterar="(s) => alterarStatus(i, s)"
                    />
                  </td>
                  <td class="col-prazo" data-rotulo="Prazo">
                    <span v-if="i.prazo" :class="{ vencido: estaVencido(i) }">
                      <Icone v-if="estaVencido(i)" nome="alerta" :tamanho="14" />
                      {{ dataBr(i.prazo) }}
                    </span>
                    <span v-else class="sem-valor">—</span>
                  </td>
                  <td class="col-atualizacao" data-rotulo="Atualizado">
                    <span :title="dataHora(i.atualizado_em)">{{ tempoRelativo(i.atualizado_em) }}</span>
                    <small v-if="i.atualizado_por_nome"> · {{ i.atualizado_por_nome }}</small>
                  </td>
                  <td class="col-acoes">
                    <button
                      type="button"
                      class="btn-icone"
                      :aria-label="podeEditar ? `Editar ${i.codigo}` : `Ver ${i.codigo}`"
                      :title="podeEditar ? 'Editar' : 'Ver detalhes'"
                      @click="abrirItem(i.id)"
                    >
                      <Icone :nome="podeEditar ? 'editar' : 'olho'" :tamanho="16" />
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <aside class="historico-geral" aria-label="Atividade recente">
        <h2><Icone nome="relogio" :tamanho="16" /> Atividade recente</h2>
        <p v-if="!historico.length" class="vazio">Nenhuma alteração registrada ainda.</p>
        <ol v-else class="linha-tempo compacta">
          <li v-for="h in historico" :key="h.id">
            <span class="acao" :class="`acao-${h.acao}`">{{ NOMES_ACOES[h.acao] }}</span>
            <div>
              <p>
                <button v-if="h.acao !== 'excluido'" type="button" class="link codigo" @click="abrirItem(h.item_id)">{{ h.item_codigo }}</button>
                <span v-else class="codigo">{{ h.item_codigo }}</span>
                {{ h.acao === 'criado' ? h.item_descricao : h.detalhe }}
              </p>
              <small :title="dataHora(h.criado_em)">{{ h.usuario_nome ?? 'Sistema' }} · {{ tempoRelativo(h.criado_em) }}</small>
            </div>
          </li>
        </ol>
      </aside>
    </div>

    <RelatorioModal
      v-if="relatorioAberto"
      :parametros="parametros"
      :quantidade="itens.length"
      :filtros="descricaoFiltros"
      @fechar="relatorioAberto = false"
    />

    <ItemModal
      v-if="modal"
      :item-id="modal.itemId"
      :comodo-inicial="modal.comodoId"
      :comodos="comodos"
      @fechar="modal = null"
      @salvo="aposSalvar"
    />
  </div>
</template>
