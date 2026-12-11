<script setup lang="ts">
import Alert from '../../components/Alert.vue'
import { attendanceError } from './state'
defineProps<{error?:unknown;retry?:boolean}>()
const emit=defineEmits<{retry:[]}>()
</script>
<template>
  <Alert v-if="error">
    {{ attendanceError(error) }}
    <button v-if="retry" class="text-link ml-1" type="button" @click="emit('retry')">Retry</button>
    <slot />
  </Alert>
</template>
