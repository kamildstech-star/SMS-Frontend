<script setup lang="ts">
import Alert from '../../components/Alert.vue'
defineProps<{ loading:boolean; error:string; empty?:boolean; emptyLabel?:string }>()
defineEmits<{ retry:[] }>()
</script>
<template>
  <p v-if="loading" role="status" class="hr-muted">Loading school records…</p>
  <div v-else-if="error" class="hr-stack">
    <Alert>{{ error }}</Alert>
    <div><button class="btn btn-secondary btn-small" type="button" @click="$emit('retry')">Retry loading records</button></div>
  </div>
  <p v-else-if="empty" class="hr-muted">{{ emptyLabel || 'No matching records.' }}</p>
  <slot v-else />
</template>
