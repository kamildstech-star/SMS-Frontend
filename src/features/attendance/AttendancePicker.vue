<script setup lang="ts">
import { ref, watch } from 'vue'
import Field from '../../components/Field.vue'
import RegistryPager from '../registry/RegistryPager.vue'
import AttendanceError from './AttendanceError.vue'
import { attendanceGet, type Options, type Student } from './api'
import { useAttendanceRead } from './state'

const props=defineProps<{id:string;year?:string;section?:string;date?:string;disabled?:boolean}>()
const student=defineModel<Student|null>({required:true})
const query=ref('')
const draft=ref('')
const page=ref(1)
const {value,error,busy,load,reset}=useAttendanceRead<Options>()
function search(next=1) {
  if (next===1) query.value=draft.value.trim()
  page.value=next
  const filters={q:query.value,year_id:props.year,section_id:props.section,date:props.date,page:next,per_page:15}
  void load(signal=>attendanceGet('/attendance/options',filters,signal))
}
function select(event:Event) {
  const id=(event.target as HTMLSelectElement).value
  student.value=value.value?.students.find(row=>String(row.enrollment_id)===id) || null
}
watch(()=>[props.year,props.section,props.date],()=>{student.value=null;reset()})
</script>
<template>
  <div class="at-stack">
    <div class="at-toolbar">
      <Field label="Find a student" :for-id="id+'-search'" hint="Search by name or admission number." v-slot="{description}">
        <input :id="id+'-search'" v-model="draft" type="search" maxlength="100" :aria-describedby="description" :disabled="disabled" @keydown.enter.prevent="search()" />
      </Field>
      <button class="btn btn-secondary" type="button" :disabled="busy || disabled" @click="search()">{{ busy ? 'Searching…' : 'Search students' }}</button>
    </div>
    <AttendanceError :error="error" retry @retry="load()" />
    <Field v-if="value?.students.length" label="Student from search results" :for-id="id+'-result'">
      <select :id="id+'-result'" :value="student?.enrollment_id || ''" :disabled="disabled" @change="select">
        <option value="">Select a student</option>
        <option v-for="row in value.students" :key="row.enrollment_id" :value="row.enrollment_id">{{ row.name }} · {{ row.admission_no }}</option>
      </select>
    </Field>
    <p v-else-if="value" class="at-note">No students match the selected date and scope.</p>
    <RegistryPager v-if="value?.student_meta && value.student_meta.last_page>1" :page="page" :last="value.student_meta.last_page" :total="value.student_meta.total" @page="search" />
    <div v-if="student" class="at-toolbar at-selected">
      <strong>{{ student.name }} · {{ student.admission_no }}</strong>
      <button class="text-link" type="button" :disabled="disabled" @click="student=null">Clear student</button>
    </div>
  </div>
</template>
