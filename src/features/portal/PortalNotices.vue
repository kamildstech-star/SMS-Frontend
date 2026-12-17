<script setup lang="ts">
import {onMounted} from 'vue'
import Alert from '../../components/Alert.vue'
import {useAttendanceRead} from '../attendance/state'
import {notices,portalError} from './api'
import type {Notice} from './contracts'
const feed=useAttendanceRead<Notice[]>()
function refresh(){return feed.load(notices)}
onMounted(refresh)
</script>
<template>
  <section class="panel portal-panel" aria-labelledby="portal-notices-title">
    <div class="portal-flex portal-between"><h2 id="portal-notices-title">School announcements</h2><button type="button" class="btn btn-secondary btn-small" :disabled="feed.busy.value" @click="refresh">Refresh announcements</button></div>
    <p v-if="feed.busy.value" role="status">Loading announcements…</p>
    <Alert v-if="feed.error.value">{{ portalError(feed.error.value) }}</Alert>
    <p v-if="feed.value.value && !feed.value.value.length" class="portal-empty">No announcements to show.</p>
    <ul v-if="feed.value.value" class="portal-list">
      <li v-for="item in feed.value.value" :key="item.id"><h3>{{ item.title }}</h3><p class="portal-muted">{{ item.published_at?.slice(0,10) }}</p><p class="portal-prose">{{ item.body }}</p></li>
    </ul>
  </section>
</template>
