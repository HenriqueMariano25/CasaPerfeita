<script setup lang="ts">
import { classeStatus } from '../formato';
import { STATUS, type Status } from '../types';

defineProps<{ status: Status; desabilitado?: boolean; rotulo?: string }>();
const emit = defineEmits<{ alterar: [Status] }>();
</script>

<template>
  <span v-if="desabilitado" class="pilula" :class="classeStatus(status)">{{ status }}</span>
  <select
    v-else
    class="pilula pilula-select"
    :class="classeStatus(status)"
    :value="status"
    :aria-label="rotulo ?? 'Status'"
    @change="emit('alterar', ($event.target as HTMLSelectElement).value as Status)"
  >
    <option v-for="s in STATUS" :key="s" :value="s">{{ s }}</option>
  </select>
</template>
