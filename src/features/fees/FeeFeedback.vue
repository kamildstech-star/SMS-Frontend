<script setup lang="ts">
import Alert from '../../components/Alert.vue'
import { financeError } from './state'
defineProps<{error?:unknown; success?:string; retry?:boolean}>()
const emit = defineEmits<{retry:[]}>()
</script>
<template>
  <Alert v-if="error">{{ financeError(error) }} <button v-if="retry" type="button" class="text-link" @click="emit('retry')">Try again</button></Alert>
  <Alert v-if="success" kind="success">{{ success }}</Alert>
</template>
