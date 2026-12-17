<script setup lang="ts">
import { ref } from 'vue'
import Alert from '../../components/Alert.vue'
import Field from '../../components/Field.vue'
import PageHeading from '../../components/PageHeading.vue'
import { useSession } from '../../stores/session'
import RecordPages from './RecordPages.vue'
import RecordState from './RecordState.vue'
import StaffPicker from './StaffPicker.vue'
import { sendData, useAction, useTable } from './shared'
import { attendanceChoices, type AttendanceStatus, type StaffAttendance } from './contracts'
import './hr.css'

const session=useSession()
const path='/hr/attendance'
const date=ref('')
const selected=ref('')
const table=useTable<StaffAttendance>(path,()=>({on:selected.value}),false)
const action=useAction()
const staff=ref<number>()
const initial=ref<AttendanceStatus>('present')
const correction=ref<{row:StaffAttendance; status:AttendanceStatus; reason:string}>()
function showDay() {
  if (!date.value) return
  correction.value=undefined
  initial.value='present'
  staff.value=undefined
  selected.value=date.value
  action.clear()
  void table.first()
}
function open(row:StaffAttendance) { action.clear(); correction.value={row,status:row.status,reason:''} }
async function record() {
  if (!staff.value || !selected.value || !session.can('hr.attendance.manage')) return
  await action.run(async () => {
    await sendData(path,'POST',{staff_id:staff.value,on:selected.value,status:initial.value})
    staff.value=undefined
    initial.value='present'
    await table.load()
  },'Attendance recorded.')
}
async function correct() {
  const item=correction.value
  if (!item || item.row.status===item.status || !session.can('hr.attendance.manage')) return
  await action.run(async () => {
    await sendData(path+'/'+item.row.id,'PATCH',{expected_version:item.row.version,status:item.status,reason:item.reason.trim()})
    correction.value=undefined
    await table.load()
  },'Attendance correction saved.')
}
const label=(status:AttendanceStatus)=>attendanceChoices.find(item=>item.value===status)?.label ?? status
</script>
<template>
  <PageHeading section="STAFF OPERATIONS" title="Staff attendance" description="Record one staff status per school-local date. Staff attendance is separate from student attendance and does not create a payroll deduction; approved leave follows the separate school policy." />
  <div class="hr-stack">
    <section class="panel hr-card hr-stack" aria-label="Attendance date">
      <form class="hr-row" @submit.prevent="showDay">
        <Field label="School date" for-id="staff-attendance-day" required><input id="staff-attendance-day" v-model="date" type="date" required /></Field>
        <button class="btn btn-secondary hr-form-actions" type="submit" :disabled="action.busy.value || table.loading.value">Load attendance</button>
      </form>
      <p v-if="!selected" class="hr-muted">Choose a date to view or record staff attendance.</p>
    </section>
    <template v-if="selected">
      <Alert v-if="action.error.value">{{ action.error.value }}</Alert>
      <Alert v-if="action.notice.value" kind="success">{{ action.notice.value }}</Alert>
      <section v-if="session.can('hr.attendance.manage')" class="panel hr-card hr-stack" aria-label="Record staff attendance">
        <h2>Record attendance for {{ selected }}</h2>
        <form class="hr-stack" @submit.prevent="record">
          <StaffPicker v-model="staff" :key="selected" id="staff-attendance-person" active-only required :disabled="action.busy.value" />
          <div class="hr-row">
            <Field label="Attendance status" for-id="staff-attendance-status">
              <select id="staff-attendance-status" v-model="initial" :disabled="action.busy.value"><option v-for="choice in attendanceChoices" :key="choice.value" :value="choice.value">{{ choice.label }}</option></select>
            </Field>
            <button class="btn btn-primary hr-form-actions" type="submit" :disabled="!staff || action.busy.value || table.loading.value">Record status</button>
          </div>
        </form>
      </section>
      <section class="panel hr-card hr-stack" aria-label="Staff attendance records">
        <h2>Recorded statuses for {{ selected }}</h2>
        <form v-if="correction" class="hr-stack" @submit.prevent="correct">
          <fieldset class="hr-stack" :disabled="action.busy.value || table.loading.value">
            <legend class="section-title">Correct {{ correction.row.staff_name }}’s attendance</legend>
            <Field label="Corrected status" for-id="staff-correct-status">
              <select id="staff-correct-status" v-model="correction.status"><option v-for="choice in attendanceChoices" :key="choice.value" :value="choice.value">{{ choice.label }}</option></select>
            </Field>
            <Field label="Correction reason" for-id="staff-correct-reason" required>
              <textarea id="staff-correct-reason" v-model.trim="correction.reason" required minlength="3" maxlength="500" />
            </Field>
            <div class="hr-row">
              <button class="btn btn-primary" type="submit" :disabled="correction.row.status===correction.status">Save correction</button>
              <button class="btn btn-secondary" type="button" @click="correction=undefined; action.clear()">Cancel</button>
            </div>
          </fieldset>
        </form>
        <RecordState :loading="table.loading.value" :error="table.error.value" :empty="!table.rows.value.length" empty-label="No attendance has been recorded for this date." @retry="table.load">
          <div class="hr-scroll" tabindex="0" role="region" aria-label="Attendance records table">
            <table class="hr-table">
              <thead><tr><th scope="col">Staff member</th><th scope="col">Status</th><th v-if="session.can('hr.attendance.manage')" scope="col">Actions</th></tr></thead>
              <tbody>
                <tr v-for="row in table.rows.value" :key="row.id">
                  <th scope="row">{{ row.staff_name }}<p class="hr-meta">{{ row.employee_no }}</p></th>
                  <td><span class="hr-chip" :data-status="row.status">{{ label(row.status) }}</span></td>
                  <td v-if="session.can('hr.attendance.manage')"><button type="button" class="btn btn-secondary btn-small" :disabled="action.busy.value" :aria-label="'Correct attendance for '+row.staff_name" @click="open(row)">Correct</button></td>
                </tr>
              </tbody>
            </table>
          </div>
          <RecordPages :meta="table.meta.value" :busy="table.loading.value" @move="table.move" />
        </RecordState>
      </section>
    </template>
  </div>
</template>
