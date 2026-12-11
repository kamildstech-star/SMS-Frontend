<script setup lang="ts">
import { computed, ref } from 'vue'
import Field from '../../components/Field.vue'
import { feeGet, type FeeOptions, type FeeStudent } from './api'
import FeeFeedback from './FeeFeedback.vue'
import FeePager from './FeePager.vue'
import FeeSelect from './FeeSelect.vue'
import { useRead } from './state'

const props = withDefaults(defineProps<{ id?:string; disabled?:boolean; yearId?:string }>(),{id:'fee-student'})
const student = defineModel<FeeStudent|null>({default:null})
const draft = ref('')
const query = ref('')
const selection = ref('')
const page = ref(1)
const state = useRead<FeeOptions>(signal => feeGet('/fees/options',{q:query.value,year_id:props.yearId,page:page.value,per_page:15},signal), false)
const options = computed(() => (state.value.value?.students || []).map(row => ({ value:String(row.id), label:row.name + ' · ' + row.admission_no })))
function search() {
  query.value = draft.value.trim()
  selection.value = ''
  page.value = 1
  void state.load()
}
function turn(next:number) { page.value = next; selection.value=''; void state.load() }
function select(id:string) {
  selection.value = id
  const item = state.value.value?.students.find(row => String(row.id) === id)
  student.value = item || null
}
</script>
<template>
  <div class="fee-stack">
    <div class="fee-toolbar">
      <Field label="Find a student" :for-id="id+'-search'" hint="Search by name or admission number." v-slot="{description}">
        <input :id="id+'-search'" v-model="draft" type="search" maxlength="100" :aria-describedby="description" :disabled="disabled" @keydown.enter.prevent="search" />
      </Field>
      <button class="btn btn-secondary" type="button" :disabled="state.busy.value || disabled" @click="search">{{ state.busy.value ? 'Searching…' : 'Search students' }}</button>
    </div>
    <FeeFeedback :error="state.error.value" retry @retry="state.load" />
    <FeeSelect v-if="state.value.value?.students.length" :id="id+'-result'" :model-value="selection" label="Student from search results" blank="Select a student" :options="options" :disabled="disabled" @update:model-value="select" />
    <FeePager v-if="state.value.value?.student_meta" :model-value="page" :meta="state.value.value.student_meta" @update:model-value="turn" />
    <p v-if="state.value.value && !state.value.value.students.length" class="fee-empty">No students matched this search.</p>
    <div v-if="student" class="fee-well fee-receipt-banner">
      <strong>{{ student.name }} · {{ student.admission_no }}</strong>
      <button class="text-link" type="button" :disabled="disabled" @click="student=null; selection=''">Clear student</button>
    </div>
  </div>
</template>
