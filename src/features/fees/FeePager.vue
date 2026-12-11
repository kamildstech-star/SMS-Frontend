<script setup lang="ts">
import RegistryPager from '../registry/RegistryPager.vue'
import type { Meta } from './api'
defineProps<{meta?:Meta}>()
const page = defineModel<number>({required:true})
</script>
<template><RegistryPager v-if="meta" :page="page" :last="meta.last_page" :total="meta.total" @page="page=$event" /></template>
