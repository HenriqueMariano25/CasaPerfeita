import { reactive } from 'vue';

export interface Aviso {
  id: number;
  texto: string;
  tipo: 'sucesso' | 'erro';
}

export const avisos = reactive<Aviso[]>([]);
let proximoId = 1;

export function avisar(texto: string, tipo: Aviso['tipo'] = 'sucesso') {
  const id = proximoId++;
  avisos.push({ id, texto, tipo });
  setTimeout(() => fecharAviso(id), tipo === 'erro' ? 6000 : 3500);
}

export function fecharAviso(id: number) {
  const i = avisos.findIndex((a) => a.id === id);
  if (i >= 0) avisos.splice(i, 1);
}
