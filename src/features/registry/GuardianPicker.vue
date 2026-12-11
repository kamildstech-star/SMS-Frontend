<script setup lang="ts">
import { onBeforeUnmount, ref, shallowRef, useId } from 'vue'
import Field from '../../components/Field.vue'
import { guardians } from './api'
import type { Guardian } from './model'
import RegistryError from './RegistryError.vue'
const emit = defineEmits<{select:[Guardian]}>()
const props = defineProps<{exclude?:number[]}>()
const id = useId()
const term = ref('')
const busy = ref(false)
const searched = ref(false)
const rows = ref<Guardian[]>([])
const error = shallowRef<unknown>()
let request:AbortController|undefined
async function search() {
  if (!term.value.trim()) return
  request?.abort()
  const next = new AbortController()
  request = next; busy.value = true; searched.value = true; error.value = undefined
  try {
    const result = await guardians({q:term.value.trim(),per_page:12},next.signal)
    if (!next.signal.aborted) rows.value = result.data
  } catch (failure) {
    if (!next.signal.aborted) { rows.value = []; error.value = failure }
  } finally { if (!next.signal.aborted) busy.value = false }
}
function pick(row:Guardian) {
  emit('select',row)
  rows.value = []; term.value = ''; searched.value = false
}
onBeforeUnmount(() => request?.abort())
</script>
<template>
  <div class="registry-section">
    <div class="registry-fields">
      <Field label="Find existing guardian" :for-id="id">
        <input :id="id" v-model="term" type="search" maxlength="120" placeholder="Guardian name or phone" @keydown.enter.prevent="search" />
      </Field>
      <div class="registry-actions self-end"><button type="button" class="btn btn-secondary" :disabled="busy || !term.trim()" @click="search">{{ busy ? 'Searching…' : 'Search guardians' }}</button></div>
    </div>
    <RegistryError :error="error" fallback="Guardian search could not be loaded." retry @retry="search" />
    <p v-if="!busy && searched && !error && !rows.some(row => !props.exclude?.includes(row.id))" class="registry-note" role="status">No available guardians found. Try a different search or create a guardian in the Guardian directory.</p>
    <ul v-if="!busy && rows.length" class="registry-history" aria-label="Matching guardians">
      <template v-for="row in rows" :key="row.id">
        <li v-if="!props.exclude?.includes(row.id)" class="registry-list-item">
          <div class="registry-actions"><strong>{{ row.name }}</strong><span v-if="row.phone" class="registry-muted">{{ row.phone }}</span>
            <button type="button" class="btn btn-small btn-secondary" :aria-label="'Select '+row.name" @click="pick(row)">Select</button>
          </div>
        </li>
      </template>
    </ul>
  </div>
</template>
