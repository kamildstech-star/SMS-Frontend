<script setup lang="ts">
import Icon from './Icon.vue'
withDefaults(defineProps<{ kind?: 'danger'|'success'|'info' }>(), { kind:'danger' })
</script>

<template>
  <div :class="['notice', 'notice-' + kind]" :role="kind === 'danger' ? 'alert' : 'status'">
    <Icon :name="kind === 'success' ? 'check' : kind === 'info' ? 'shield' : 'alert'" :size="18" />
    <div><slot /></div>
  </div>
</template>
