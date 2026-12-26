import { createRouter, createWebHistory } from 'vue-router';
import { auth, carregarSessao } from './auth';
import { configuracao } from './configuracao';

declare module 'vue-router' {
  interface RouteMeta {
    publica?: boolean;
    admin?: boolean;
    titulo?: string;
  }
}

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/login', name: 'login', component: () => import('./views/LoginView.vue'), meta: { publica: true, titulo: 'Entrar' } },
    { path: '/', name: 'painel', component: () => import('./views/PainelView.vue'), meta: { titulo: 'Painel' } },
    { path: '/comodos', name: 'comodos', component: () => import('./views/ComodosView.vue'), meta: { admin: true, titulo: 'Cômodos' } },
    { path: '/usuarios', name: 'usuarios', component: () => import('./views/UsuariosView.vue'), meta: { admin: true, titulo: 'Usuários' } },
    { path: '/trocar-senha', name: 'trocar-senha', component: () => import('./views/TrocarSenhaView.vue'), meta: { titulo: 'Defina sua senha' } },
    { path: '/perfil', name: 'perfil', component: () => import('./views/PerfilView.vue'), meta: { titulo: 'Meu perfil' } },
    { path: '/:caminho(.*)*', redirect: '/' },
  ],
});

router.beforeEach(async (to) => {
  if (!auth.carregado) await carregarSessao();
  if (to.meta.publica) return auth.usuario && to.name === 'login' ? { name: 'painel' } : true;
  if (!auth.usuario) return { name: 'login', query: to.fullPath !== '/' ? { voltar: to.fullPath } : {} };
  // Senha definida pelo admin: nenhuma tela abre antes de a pessoa escolher a própria senha.
  if (auth.usuario.trocarSenha) {
    if (to.name === 'trocar-senha') return true;
    return { name: 'trocar-senha', query: to.fullPath !== '/' ? { voltar: to.fullPath } : {} };
  }
  if (to.name === 'trocar-senha') return { name: 'painel' };
  if (to.meta.admin && auth.usuario.papel !== 'admin') return { name: 'painel' };
  return true;
});

router.afterEach((to) => {
  document.title = to.meta.titulo ? `${to.meta.titulo} · ${configuracao.nome}` : configuracao.nome;
});
