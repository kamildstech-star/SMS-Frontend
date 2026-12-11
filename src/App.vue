<script setup lang="ts">
import { useRoute } from 'vue-router'
const route = useRoute()
</script>

<template>
  <main v-if="!route.matched.length" class="startup-status" role="status">Opening the school workspace…</main>
  <RouterView v-else />
</template>
