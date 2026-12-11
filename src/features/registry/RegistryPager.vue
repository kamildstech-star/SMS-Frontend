<script setup lang="ts">
defineProps<{page:number; last:number; total:number}>()
const emit = defineEmits<{page:[number]}>()
</script>
<template>
  <p v-if="last <= 1 && total" class="registry-count">{{ total }} {{ total === 1 ? 'record' : 'records' }}</p>
  <nav v-else-if="last > 1" class="pager" aria-label="Results pages">
    <p>Page {{ page }} of {{ last }} · {{ total }} records</p>
    <div class="pager-actions">
      <button type="button" class="btn btn-small btn-secondary" :disabled="page <= 1" @click="emit('page',page - 1)">Previous</button>
      <button type="button" class="btn btn-small btn-secondary" :disabled="page >= last" @click="emit('page',page + 1)">Next</button>
    </div>
  </nav>
</template>
