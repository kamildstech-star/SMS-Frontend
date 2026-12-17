<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import Alert from '../../components/Alert.vue'
import Field from '../../components/Field.vue'
import PageHeading from '../../components/PageHeading.vue'
import { useSession } from '../../stores/session'
import { useAttendanceRead } from '../attendance/state'
import { getTeacherWorkspace, teachingError } from './api'
import type { TeacherWorkspace } from './contracts'
import SlotTable from './SlotTable.vue'
import './teaching.css'

const session = useSession()
const read = useAttendanceRead<TeacherWorkspace>()
const data=computed(()=>read.value.value)
const date=ref('')
const appliedOn=ref('')
const section=ref<number>()
const query=ref('')
const shownStudents=computed(()=>{
  const search=query.value.trim().toLowerCase()
  return data.value?.students.filter(s=>(!section.value || s.section_id===section.value) && (!search || s.name.toLowerCase().includes(search) || s.admission_no.toLowerCase().includes(search))) ?? []
})
const quickLinks=computed(()=>[
  { label:'Timetable', to:{name:'timetable'}, allowed:session.can('timetable.view') },
  { label:'Homework', to:{name:'homework'}, allowed:session.can('homework.view') },
  { label:'Attendance register', to:{name:'attendance'}, allowed:session.can('attendance.view') },
  { label:'Exam marks', to:{name:'exams'}, allowed:session.can('exams.view') },
].filter(x=>x.allowed))
async function load(next?:string) {
  await read.load(signal=>getTeacherWorkspace(next,signal))
  if (data.value) {
    appliedOn.value=data.value.on ?? next ?? data.value.today
    date.value=appliedOn.value
  }
}
watch(data,row=>{ if (section.value && !row?.classes.some(x=>x.id===section.value)) section.value=undefined })
onMounted(()=>load())
</script>
<template>
  <div class="teach-stack">
    <PageHeading section="TEACHING" title="Teacher workspace" description="Review your assigned classes, students, timetable and homework." />
    <section class="panel teach-panel" aria-label="Teacher workspace date">
      <form class="teach-toolbar" @submit.prevent="load(date)">
        <Field label="School date" for-id="teacher-date" required><input id="teacher-date" v-model="date" type="date" required /></Field>
        <button class="btn btn-secondary" :disabled="read.busy.value||!date">Show school day</button>
      </form>
      <nav v-if="quickLinks.length" aria-label="Teaching tools" class="teach-toolbar">
        <RouterLink v-for="item in quickLinks" :key="item.label" class="btn btn-primary btn-small" :to="item.to">{{ item.label }}</RouterLink>
      </nav>
      <p v-if="read.busy.value" role="status">Loading teacher workspace…</p>
      <Alert v-if="read.error.value">{{ teachingError(read.error.value) }} <button type="button" class="text-link" @click="load(date||undefined)">Retry workspace</button></Alert>
    </section>
    <template v-if="data">
      <div class="teach-grid" aria-label="Teaching overview">
        <div class="panel teach-panel"><span>Assigned classes</span><strong class="teach-metric">{{ data.classes.length }}</strong></div>
        <div class="panel teach-panel"><span>Assigned students</span><strong class="teach-metric">{{ data.student_total }}</strong></div>
        <div class="panel teach-panel"><span>Teaching slots shown</span><strong class="teach-metric">{{ data.schedule.length }}</strong></div>
      </div>
      <section class="panel teach-panel" aria-labelledby="teacher-classes">
        <h2 id="teacher-classes">My Classes</h2>
        <p v-if="!data.classes.length" class="teach-muted">No effective teaching assignments for the selected date.</p>
        <ul v-else class="teach-list">
          <li v-for="group in data.classes" :key="group.id" class="teach-toolbar teach-between">
            <div><h3>{{ group.class_name }} · {{ group.name }}</h3><p class="teach-muted">{{ group.subjects.length ? group.subjects.join(', ') : 'Class assignment' }} · {{ group.student_count }} students</p></div>
            <button type="button" class="btn btn-secondary btn-small" @click="section=group.id; query=''">Filter student list</button>
          </li>
        </ul>
      </section>
      <section class="panel teach-panel" aria-labelledby="teacher-students">
        <h2 id="teacher-students">My Students</h2>
        <div v-if="data.classes.length" class="teach-grid">
          <Field label="Class and section" for-id="teacher-section"><select id="teacher-section" v-model.number="section"><option :value="undefined">All assigned classes</option><option v-for="group in data.classes" :key="group.id" :value="group.id">{{ group.class_name }} · {{ group.name }}</option></select></Field>
          <Field label="Find students in this roster" for-id="teacher-student-search"><input id="teacher-student-search" v-model.trim="query" type="search" placeholder="Name or admission number" /></Field>
        </div>
        <p v-if="data.students.length<data.student_total" class="teach-muted">Showing {{ data.students.length }} of {{ data.student_total }} assigned students. This filter searches the displayed roster.</p>
        <p v-if="!shownStudents.length" class="teach-muted">No students in this view.</p>
        <div v-else class="teach-scroll" role="region" aria-label="Assigned students" tabindex="0">
          <table class="teach-table"><thead><tr><th scope="col">Student</th><th scope="col">Admission number</th><th scope="col">Class and section</th></tr></thead>
            <tbody><tr v-for="student in shownStudents" :key="student.id+':'+student.section_id"><th scope="row">{{ student.name }}</th><td>{{ student.admission_no }}</td><td>{{ student.class_name }} · {{ student.section_name }}</td></tr></tbody>
          </table>
        </div>
      </section>
      <section class="panel teach-panel" aria-labelledby="teacher-schedule">
        <h2 id="teacher-schedule">My timetable</h2>
        <p class="teach-muted">Teaching slots for the selected school context: {{ appliedOn }}.</p>
        <SlotTable :slots="data.schedule" :anchor="appliedOn" />
      </section>
      <section class="panel teach-panel" aria-labelledby="teacher-homework">
        <h2 id="teacher-homework">My homework assignments</h2>
        <p v-if="!data.homework.length" class="teach-muted">No homework assignments in your current scope.</p>
        <ul v-else class="teach-list">
          <li v-for="item in data.homework" :key="item.id" class="teach-toolbar teach-between">
            <div><h3>{{ item.title }}</h3><p class="teach-muted">{{ item.class_name }} · {{ item.section_name }} · {{ item.subject_name }} · Due {{ item.due_on }}</p></div>
            <RouterLink v-if="session.can('homework.view')" class="btn btn-secondary btn-small" :to="{name:'homework',query:{assignment:String(item.id)}}">Open assignment</RouterLink>
          </li>
        </ul>
      </section>
    </template>
  </div>
</template>
