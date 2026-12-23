import { createApp } from 'vue';
import App from './App.vue';
import { aoExpirarSessao } from './api';
import { auth } from './auth';
import { avisar } from './avisos';
import { router } from './router';
import './styles.css';

aoExpirarSessao(() => {
  if (!auth.usuario) return;
  auth.usuario = null;
  avisar('Sua sessão expirou. Entre novamente.', 'erro');
  router.push({ name: 'login' });
});

createApp(App).use(router).mount('#app');
