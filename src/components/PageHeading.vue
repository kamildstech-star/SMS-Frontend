<script setup lang="ts">
defineProps<{ section?: string; title: string; description?: string }>()
</script>

<template>
  <header class="page-heading">
    <div>
      <p v-if="section" class="eyebrow">{{ section }}</p>
      <h1>{{ title }}</h1>
      <p v-if="description" class="heading-summary">{{ description }}</p>
    </div>
    <div v-if="$slots.actions" class="heading-actions"><slot name="actions" /></div>
  </header>
</template>
