<script setup lang="ts">
defineProps<{ name: string; size?: number }>()
const icons: Record<string, string[]> = {
  school:['M2 10l10-6 10 6','M4 9v11h16V9','M9 20v-6h6v6','M12 9v1'],
  grid:['M3 3h7v7H3z','M14 3h7v7h-7z','M3 14h7v7H3z','M14 14h7v7h-7z'],
  users:['M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2','M22 21v-2a4 4 0 0 0-3-3.9','M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0','M16 3.1a4 4 0 0 1 0 7.8'],
  key:['M8 13a5 5 0 1 1 3-2l-6.5 6.5L2 20v-4l4-4','M15 12l7 7-2 2-2-2-1 1-2-2 1-1-2-2'],
  settings:['M10 2h4l.6 2.6 2.4 1.4 2.6-.8 2 3.5-2 1.8v3l2 1.8-2 3.5-2.6-.8-2.4 1.4L14 22h-4l-.6-2.6L7 18l-2.6.8-2-3.5 2-1.8v-3l-2-1.8 2-3.5L7 6l2.4-1.4z','M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0'],
  user:['M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0','M3 21v-2a5 5 0 0 1 5-5h8a5 5 0 0 1 5 5v2'],
  logout:['M10 17l5-5-5-5','M15 12H3','M13 3h8v18h-8'],
  menu:['M4 6h16','M4 12h16','M4 18h16'],
  close:['M5 5l14 14','M19 5L5 19'],
  plus:['M12 5v14','M5 12h14'],
  search:['M16 10a6 6 0 1 1-12 0 6 6 0 0 1 12 0','M15 15l5 5'],
  chevron:['M9 18l6-6-6-6'],
  back:['M15 18l-6-6 6-6'],
  arrow:['M4 12h15','M13 6l6 6-6 6'],
  lock:['M7 10V7a5 5 0 0 1 10 0v3','M4 10h16v11H4z','M12 14v3'],
  shield:['M12 2l8 4v5c0 5-3 8-8 11-5-3-8-6-8-11V6z','M9 12l2 2 4-4'],
  mail:['M3 5h18v14H3z','M3 6l9 7 9-7'],
  edit:['M4 20l4-1 11-11-3-3L5 16z','M14 7l3 3'],
  check:['M5 12l4 4L19 6'],
  alert:['M12 3l10 17H2z','M12 9v4','M12 16v.1'],
  eye:['M2 12s4-6 10-6 10 6 10 6-4 6-10 6-10-6-10-6Z','M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0'],
  eyeOff:['M3 3l18 18','M10 6a13 13 0 0 1 12 6 14 14 0 0 1-3 3','M6 8a15 15 0 0 0-4 4s4 6 10 6c1.4 0 2.6-.3 3.7-.8'],
}
</script>

<template>
  <svg :width="size || 20" :height="size || 20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path v-for="path in icons[name] || []" :key="path" :d="path" />
  </svg>
</template>
