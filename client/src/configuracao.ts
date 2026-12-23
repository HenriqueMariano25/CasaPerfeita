import { reactive } from 'vue';

/** Configuração pública vinda do servidor (GET /api/config). */
export const configuracao = reactive({
  // Usa o <title> que o servidor já preencheu; o fetch abaixo confirma (e cobre o modo de desenvolvimento).
  nome: document.title || 'CasaPerfeita',
});

export async function carregarConfiguracao() {
  try {
    const r = await fetch('/api/config', { headers: { Accept: 'application/json' } });
    if (r.ok) {
      const dados = (await r.json()) as { nome?: string };
      if (dados.nome) configuracao.nome = dados.nome;
    }
  } catch {
    // Sem conexão: segue com o nome do <title>.
  }
}
