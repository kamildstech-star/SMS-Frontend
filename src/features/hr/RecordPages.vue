<script setup lang="ts">
import type { Page } from '../../services/contracts'
defineProps<{ meta?:Page<unknown>['meta']; busy?:boolean }>()
defineEmits<{ move:[page:number] }>()
</script>
<template>
  <nav v-if="meta && meta.last_page > 1" class="hr-row hr-pages" aria-label="Record pages">
    <button type="button" class="btn btn-secondary btn-small" :disabled="busy || meta.current_page===1" @click="$emit('move',meta.current_page-1)">Previous</button>
    <span>Page {{ meta.current_page }} of {{ meta.last_page }}</span>
    <button type="button" class="btn btn-secondary btn-small" :disabled="busy || meta.current_page>=meta.last_page" @click="$emit('move',meta.current_page+1)">Next</button>
  </nav>
</template>
