<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import Field from '../../components/Field.vue'
import RegistryPager from '../registry/RegistryPager.vue'
import AttendanceError from './AttendanceError.vue'
import AttendanceFields from './AttendanceFields.vue'
import AttendancePicker from './AttendancePicker.vue'
import { attendanceGet, type Options, type Report, type Student } from './api'
import { label, safeId } from './model'
import { useAttendanceRead } from './state'

const props=defineProps<{studentKey?:unknown}>()
const year=ref('')
const section=ref('')
const calendar=ref<'month'|'range'>('month')
const month=ref('')
const from=ref('')
const to=ref('')
const rosterDate=ref('')
const mode=ref<'class'|'student'>(safeId(props.studentKey) ? 'student' : 'class')
const student=ref<Student|null>(null)
const initialStudent=ref(safeId(props.studentKey))
const options=useAttendanceRead<Options>()
const state=useAttendanceRead<Report>()
const source=state.value
const studentId=computed(()=>student.value?.id || initialStudent.value)
let applied:{endpoint:string;filters:Record<string,string>}|undefined
const stats=computed(()=>{
  const value=source.value?.totals
  return value ? [
    {label:'Present',count:value.present},{label:'Late',count:value.late},
    {label:'Absent',count:value.absent},{label:'Leave',count:value.leave},
    {label:'Recorded',count:value.total},{label:'Attendance rate',count:rate(value.attendance_rate)},
  ] : []
})
function rate(value:number|null) {return value===null ? '—' : value.toLocaleString('en-PK',{maximumFractionDigits:2})+'%'}
function loadOptions() {
  const filters={year_id:year.value,date:rosterDate.value}
  void options.load(signal=>attendanceGet('/attendance/options',filters,signal))
}
function setYear(value:string) {year.value=value;section.value='';loadOptions()}
function selectDate() {section.value='';loadOptions()}
function turn(page=1) {
  if (!applied) return
  const {endpoint,filters}=applied
  void state.load(signal=>attendanceGet(endpoint,{...filters,page},signal))
}
function show() {
  if (mode.value==='student' && !studentId.value) return
  const filters={year_id:year.value,section_id:section.value,...(calendar.value==='month' ? {month:month.value} : {from:from.value,to:to.value})}
  const endpoint=mode.value==='student' ? '/students/'+studentId.value+'/attendance' : '/reports/attendance'
  applied={endpoint,filters}
  turn()
}
function changeMode() {state.reset();if (mode.value==='class') {initialStudent.value=undefined;show()} }
function pick(value:Student|null) {student.value=value;initialStudent.value=undefined}
watch(()=>props.studentKey,value=>{
  initialStudent.value=safeId(value)
  if (initialStudent.value) { mode.value='student';show() }
})
loadOptions()
show()
</script>
<template>
  <div class="at-stack">
    <section class="panel at-panel at-stack">
      <div><h2>Attendance reports</h2><p class="at-note">Compare monthly or date-range attendance by class or view one student’s official history.</p></div>
      <form class="at-stack" @submit.prevent="show">
        <div class="at-toolbar">
          <Field label="Report type" for-id="at-report-mode">
            <select id="at-report-mode" v-model="mode" @change="changeMode"><option value="class">Class attendance</option><option value="student">Student summary</option></select>
          </Field>
          <Field label="Reporting period" for-id="at-report-calendar">
            <select id="at-report-calendar" v-model="calendar"><option value="month">Month</option><option value="range">Custom date range</option></select>
          </Field>
          <Field v-if="calendar==='month'" label="Report month" for-id="at-report-month" hint="Leave blank for the current school month." v-slot="{description}">
            <input id="at-report-month" v-model="month" type="month" :aria-describedby="description" />
          </Field>
          <template v-else>
            <Field label="From date" for-id="at-report-from" required><input id="at-report-from" v-model="from" type="date" required :max="to || undefined" /></Field>
            <Field label="To date" for-id="at-report-to" required hint="Inclusive, up to 93 days." v-slot="{description}">
              <input id="at-report-to" v-model="to" type="date" required :min="from || undefined" :aria-describedby="description" />
            </Field>
          </template>
        </div>
        <div class="at-toolbar">
          <Field label="Date for roster choices" for-id="at-report-roster-date" hint="Use a past date to find a past section or student placement. This does not set the report dates." v-slot="{description}">
            <input id="at-report-roster-date" v-model="rosterDate" type="date" :aria-describedby="description" @change="selectDate" />
          </Field>
          <AttendanceFields prefix="at-report" :options="options.value.value" :year="year" :section="section" :busy="options.busy.value" @year="setYear" @section="section=$event" />
        </div>
        <AttendanceError :error="options.error.value" retry @retry="loadOptions" />
        <AttendancePicker v-if="mode==='student'" id="at-report-student" :model-value="student" :year="year" :section="section" :date="rosterDate" @update:model-value="pick" />
        <div class="at-actions">
          <button type="submit" class="btn btn-primary" :disabled="state.busy.value || options.busy.value || (mode==='student' && !studentId)">{{ state.busy.value ? 'Loading…' : 'Apply report filters' }}</button>
        </div>
      </form>
    </section>

    <AttendanceError :error="state.error.value" retry @retry="state.load()" />
    <p v-if="state.busy.value" class="at-note" role="status">Loading attendance report…</p>
    <template v-if="source">
      <section class="panel at-panel at-stack" aria-label="Attendance totals">
        <div>
          <h2>{{ source.student ? source.student.name+' · Attendance summary' : 'Class attendance report' }}</h2>
          <p class="at-note"><template v-if="source.student">{{ source.student.admission_no }} · </template>{{ source.from }} to {{ source.to }} · Official registers only.</p>
        </div>
        <div class="at-counters">
          <div v-for="item in stats" :key="item.label"><span>{{ item.label }}</span><strong>{{ item.count }}</strong></div>
        </div>
        <p class="at-note">Attendance rate is (Present + Late) ÷ (Present + Late + Absent). Approved or recorded leave is shown separately. Days without an official register are not counted as absences.</p>
      </section>
      <section v-if="!source.student" class="panel at-panel at-stack" aria-labelledby="at-group-heading">
        <h2 id="at-group-heading">By class and section</h2>
        <p v-if="!source.groups.length" class="at-note">No official registers match this report.</p>
        <div v-else class="at-scroll" role="region" aria-labelledby="at-group-heading" tabindex="0">
          <table class="at-table">
            <thead><tr><th scope="col">Class and section</th><th scope="col">Present</th><th scope="col">Late</th><th scope="col">Absent</th><th scope="col">Leave</th><th scope="col">Rate</th></tr></thead>
            <tbody><tr v-for="row in source.groups" :key="row.section_id">
              <th scope="row">{{ row.class_name }} · {{ row.section_name }}<small>{{ row.year_name }}</small></th>
              <td>{{ row.present }}</td><td>{{ row.late }}</td><td>{{ row.absent }}</td><td>{{ row.leave }}</td><td>{{ rate(row.attendance_rate) }}</td>
            </tr></tbody>
          </table>
        </div>
      </section>
      <section class="panel at-panel at-stack" aria-labelledby="at-detail-heading">
        <h2 id="at-detail-heading">Attendance records</h2>
        <p v-if="!source.rows.length" class="at-note">No official records match the selected period.</p>
        <ul v-else class="at-roster">
          <li v-for="row in source.rows" :key="row.session_id+':'+row.student_id" class="at-history-row">
            <div class="at-student">
              <div><strong>{{ row.student_name }}</strong><small>{{ row.admission_no }} · {{ row.class_name }} · {{ row.section_name }} · {{ row.attendance_date }}</small></div>
            </div>
            <div class="at-record"><span class="at-badge" :data-state="row.status">{{ label(row.status) }}</span><small v-if="row.original_status && row.status!==row.original_status" class="at-note">Originally {{ label(row.original_status).toLowerCase() }}</small></div>
            <RouterLink class="btn btn-secondary btn-small" :to="{name:'attendance',query:{view:'register',session:String(row.session_id)}}" :aria-label="'Open register '+row.session_id+' for '+row.student_name+' on '+row.attendance_date">View register</RouterLink>
          </li>
        </ul>
        <RegistryPager :page="source.row_meta.current_page" :last="source.row_meta.last_page" :total="source.row_meta.total" @page="turn" />
      </section>
    </template>
  </div>
</template>
