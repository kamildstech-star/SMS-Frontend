<script setup lang="ts">
defineProps<{ label: string; forId: string; hint?: string; error?: string; required?: boolean }>()
</script>

<template>
  <div class="field">
    <label :for="forId"><span>{{ label }}</span><span v-if="required" aria-hidden="true" class="required">*</span></label>
    <slot :description="error || hint ? forId + '-note' : undefined" />
    <p v-if="error || hint" :id="forId + '-note'" :class="error ? 'field-error' : 'field-hint'">{{ error || hint }}</p>
  </div>
</template>
