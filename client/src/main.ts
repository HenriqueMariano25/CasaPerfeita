import { createApp } from 'vue';
import App from './App.vue';
import { aoExigirTrocaDeSenha, aoExpirarSessao } from './api';
import { auth } from './auth';
import { avisar } from './avisos';
import { carregarConfiguracao } from './configuracao';
import { router } from './router';
import './styles.css';

aoExpirarSessao(() => {
  if (!auth.usuario) return;
  auth.usuario = null;
  avisar('Sua sessão expirou. Entre novamente.', 'erro');
  router.push({ name: 'login' });
});

// Ex.: o admin redefiniu a senha enquanto a pessoa estava com o sistema aberto em outra aba.
aoExigirTrocaDeSenha(() => {
  if (!auth.usuario || auth.usuario.trocarSenha) return;
  auth.usuario.trocarSenha = true;
  router.push({ name: 'trocar-senha' });
});

// O nome do sistema vem do servidor (APP_NAME); carrega antes de montar para não piscar.
carregarConfiguracao().finally(() => createApp(App).use(router).mount('#app'));
