<script setup lang="ts">
import Icon from './Icon.vue'
defineProps<{ forbidden?: boolean }>()
</script>
<template>
  <section class="panel empty-state">
    <span class="module-icon"><Icon :name="forbidden ? 'shield' : 'search'" /></span>
    <h1>{{ forbidden ? 'Access restricted' : 'Page not found' }}</h1>
    <p>{{ forbidden ? 'Your account does not have permission to open this page.' : 'The page may have moved or the link may be incorrect.' }}</p>
    <RouterLink to="/dashboard" class="btn btn-primary">Back to overview</RouterLink>
  </section>
</template>
