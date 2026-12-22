<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { safeNext } from '../../router/navigation'
import { ApiError } from '../../services/request'
import { useSession } from '../../stores/session'

const route = useRoute()
const router = useRouter()
const session = useSession()
const heading = ref<HTMLHeadingElement>()
const retrying = ref(false)
const attempt = ref(0)
const limited = computed(() => session.checkError instanceof ApiError && session.checkError.status === 429)

onMounted(() => heading.value?.focus())

async function retry() {
  if (retrying.value) return
  retrying.value = true
  try {
    await router.replace(safeNext(route.query.next))
  } finally {
    retrying.value = false
    attempt.value += 1
    await nextTick()
    heading.value?.focus()
  }
}
</script>

<template>
  <section class="panel panel-content">
    <h1 ref="heading" tabindex="-1">Session check unavailable</h1>
    <p v-if="limited">The school server received too many requests. Wait a moment before trying again.</p>
    <p v-else>We couldn’t verify your session right now. Try again before opening the requested page.</p>
    <p v-if="attempt" role="status">The session could not be verified. Retrying did not submit any changes.</p>
    <button type="button" class="btn btn-primary mt-4" :disabled="retrying" @click="retry">{{ retrying ? 'Checking session…' : 'Retry session check' }}</button>
  </section>
</template>
