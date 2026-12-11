<script setup lang="ts">
import { ref } from 'vue'
import Field from '../../components/Field.vue'
import RegistryPager from '../registry/RegistryPager.vue'
import AttendanceError from './AttendanceError.vue'
import AttendanceFields from './AttendanceFields.vue'
import { attendanceGet, attendanceList, type List, type Options, type Session } from './api'
import { label } from './model'
import { useAttendanceRead } from './state'

const year=ref('')
const section=ref('')
const from=ref('')
const to=ref('')
const status=ref('')
const options=useAttendanceRead<Options>()
const state=useAttendanceRead<List<Session>>()
let applied={year_id:'',section_id:'',from:'',to:'',status:''}
function loadOptions() {
  const filters={year_id:year.value,date:from.value}
  void options.load(signal=>attendanceGet('/attendance/options',filters,signal))
}
function page(next=1) {
  const filters={...applied,page:next}
  void state.load(signal=>attendanceList('/attendance/sessions',filters,signal))
}
function apply() {applied={year_id:year.value,section_id:section.value,from:from.value,to:to.value,status:status.value};page()}
function selectYear(value:string) {year.value=value;section.value='';loadOptions()}
function changeFrom() {section.value='';loadOptions()}
loadOptions()
apply()
</script>
<template>
  <div class="at-stack">
    <section class="panel at-panel at-stack">
      <div><h2>Register history</h2><p class="at-note">Open an existing register to see the saved roster, draft, or official attendance.</p></div>
      <form class="at-toolbar" @submit.prevent="apply">
        <Field label="From date" for-id="at-history-from"><input id="at-history-from" v-model="from" type="date" :max="to || undefined" @change="changeFrom" /></Field>
        <Field label="To date" for-id="at-history-to"><input id="at-history-to" v-model="to" type="date" :min="from || undefined" /></Field>
        <AttendanceFields prefix="at-history" :options="options.value.value" :year="year" :section="section" :busy="options.busy.value" @year="selectYear" @section="section=$event" />
        <Field label="Register status" for-id="at-history-status">
          <select id="at-history-status" v-model="status">
            <option value="">All statuses</option><option value="draft">Draft</option><option value="submitted">Submitted</option><option value="locked">Locked</option>
          </select>
        </Field>
        <button class="btn btn-primary" type="submit" :disabled="state.busy.value || options.busy.value">Filter history</button>
      </form>
      <AttendanceError :error="options.error.value" retry @retry="loadOptions" />
    </section>
    <section class="panel at-panel at-stack" aria-labelledby="at-history-results">
      <h2 id="at-history-results">Saved registers</h2>
      <AttendanceError :error="state.error.value" retry @retry="state.load()" />
      <p v-if="state.busy.value" class="at-note" role="status">Loading register history…</p>
      <template v-if="state.value.value">
        <p v-if="!state.value.value.data.length" class="at-note">No registers match the applied filters.</p>
        <ul v-else class="at-roster">
          <li v-for="row in state.value.value.data" :key="row.id" class="at-history-row">
            <div class="at-student">
              <div><strong>{{ row.class_name }} · {{ row.section_name }}</strong><small>{{ row.attendance_date }} · {{ row.year_name }} · #{{ row.id }}</small></div>
            </div>
            <span class="at-badge" :data-state="row.status">{{ label(row.status) }}</span>
            <RouterLink class="btn btn-secondary btn-small" :to="{name:'attendance',query:{view:'register',session:String(row.id)}}" :aria-label="'View register '+row.id+' for '+row.class_name+' '+row.section_name+' on '+row.attendance_date">View register</RouterLink>
          </li>
        </ul>
        <RegistryPager :page="state.value.value.meta.current_page" :last="state.value.value.meta.last_page" :total="state.value.value.meta.total" @page="page" />
      </template>
    </section>
  </div>
</template>
