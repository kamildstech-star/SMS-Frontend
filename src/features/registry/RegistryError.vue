<script setup lang="ts">
import Alert from '../../components/Alert.vue'
import { availableError } from '../../services/request'
defineProps<{error:unknown; fallback?:string; retry?:boolean}>()
const emit = defineEmits<{retry:[]}>()
</script>
<template>
  <Alert v-if="error" class="mb-4" tabindex="-1">
    {{ availableError(error,fallback) }}
    <button v-if="retry" type="button" class="text-link ml-1" @click="emit('retry')">Try again</button>
  </Alert>
</template>
