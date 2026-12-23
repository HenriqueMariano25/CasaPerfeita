import { computed, reactive } from 'vue';
import { api, definirCsrf } from './api';
import type { Usuario } from './types';

interface RespostaSessao {
  usuario: Usuario;
  csrfToken: string;
}

export const auth = reactive({
  usuario: null as Usuario | null,
  carregado: false,
});

export const ehAdmin = computed(() => auth.usuario?.papel === 'admin');
export const podeEditar = computed(() => auth.usuario?.papel === 'admin' || auth.usuario?.papel === 'editor');

export async function carregarSessao() {
  try {
    const r = await api.get<RespostaSessao>('/auth/me', { silencioso: true });
    auth.usuario = r.usuario;
    definirCsrf(r.csrfToken);
  } catch {
    auth.usuario = null;
  } finally {
    auth.carregado = true;
  }
}

export async function entrar(email: string, senha: string) {
  const r = await api.post<RespostaSessao>('/auth/login', { email, senha }, { silencioso: true });
  auth.usuario = r.usuario;
  definirCsrf(r.csrfToken);
}

export async function sair() {
  try {
    await api.post('/auth/logout', {}, { silencioso: true });
  } finally {
    auth.usuario = null;
    definirCsrf('');
  }
}
