<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue'
import Alert from '../../components/Alert.vue'
import Field from '../../components/Field.vue'
import { useSession } from '../../stores/session'
import RegistryDialog from '../registry/RegistryDialog.vue'
import RegistryPager from '../registry/RegistryPager.vue'
import AttendanceError from './AttendanceError.vue'
import AttendanceFields from './AttendanceFields.vue'
import AttendancePicker from './AttendancePicker.vue'
import { attendanceGet, attendanceList, attendanceWrite, type Amendment, type LeaveRequest, type List, type Options, type Student } from './api'
import { label, validDay } from './model'
import { needsReload, useAttendanceRead, useEditGuard } from './state'

type RequestRow=(LeaveRequest|Amendment)
const props=defineProps<{mode:'leave'|'corrections'}>()
const access=useSession()
const leave=computed(()=>props.mode==='leave')
const base=computed(()=>leave.value ? '/attendance/leave-requests' : '/attendance/amendments')
const canReview=computed(()=>access.can(leave.value ? 'attendance.leave.review' : 'attendance.correct.review'))
const year=ref('')
const section=ref('')
const date=ref('')
const status=ref('')
const options=useAttendanceRead<Options>()
const state=useAttendanceRead<List<RequestRow>>()
const actions=ref<'create'|'approve'|'reject'|null>(null)
const item=shallowRef<RequestRow>()
const student=ref<Student|null>(null)
const starts=ref('')
const ends=ref('')
const reason=ref('')
const saving=ref(false)
const writeError=shallowRef<unknown>()
const flash=ref('')
const uncertain=ref(false)
const title=computed(()=>actions.value==='create' ? 'Request student leave' : (actions.value==='approve' ? 'Approve ' : 'Reject ')+(leave.value ? 'leave request' : 'attendance correction'))
const confirmDeparture=useEditGuard(()=>saving.value || !!actions.value && !!(student.value || reason.value || starts.value || ends.value),'Leave without saving this attendance request?')
let applied={year_id:'',section_id:'',status:''}
function loadOptions() {
  const filters={year_id:year.value,date:date.value}
  void options.load(signal=>attendanceGet('/attendance/options',filters,signal))
}
function page(next=1) {
  const filters={...applied,page:next}
  const endpoint=base.value
  void state.load(signal=>attendanceList(endpoint,filters,signal))
}
function apply() {applied={year_id:year.value,section_id:section.value,status:status.value};page()}
function yearChanged(value:string) {year.value=value;section.value='';loadOptions()}
function dateChanged() {section.value='';loadOptions()}
function open(action:'create'|'approve'|'reject',row?:RequestRow) {
  writeError.value=undefined;flash.value='';uncertain.value=false
  actions.value=action;item.value=row;student.value=null;starts.value='';ends.value='';reason.value=''
}
function close() {
  if (saving.value || !confirmDeparture()) return
  actions.value=null;writeError.value=undefined
}
async function submit() {
  const action=actions.value
  const request=item.value
  if (!action || saving.value) return
  saving.value=true;writeError.value=undefined
  try {
    if (action==='create' && student.value && validDay(starts.value) && validDay(ends.value) && starts.value<=ends.value && reason.value) {
      await attendanceWrite(base.value,'POST',{enrollment_id:student.value.enrollment_id,starts_on:starts.value,ends_on:ends.value,reason:reason.value})
      flash.value='Leave requested. It will not affect the register until reviewed.'
    } else if (action!=='create' && request && (action!=='reject' || reason.value)) {
      await attendanceWrite(base.value+'/'+request.id+'/'+action,'POST',{expected_version:request.version,...(reason.value ? {reason:reason.value} : {})})
      flash.value=leave.value ? 'Leave request '+(action==='approve' ? 'approved. Official attendance has not been changed.' : 'rejected.') : 'Correction '+(action==='approve' ? 'approved. Current attendance was updated; the original mark was kept.' : 'rejected.')
    } else { return }
    actions.value=null
    apply()
  } catch (failure) {
    writeError.value=failure
    if (needsReload(failure)) {
      actions.value=null;uncertain.value=true
      page()
    }
  } finally { saving.value=false }
}
loadOptions()
apply()
</script>
<template>
  <div class="at-stack">
    <section class="panel at-panel at-stack">
      <div class="at-topline">
        <div><h2>{{ leave ? 'Student leave' : 'Attendance corrections' }}</h2>
          <p class="at-note">{{ leave ? 'Record and review leave requests without changing submitted attendance.' : 'Open an official register to request a correction. The requesting staff member cannot review their own request.' }}</p>
        </div>
        <button v-if="leave && access.can('attendance.leave.request')" class="btn btn-primary" type="button" @click="open('create')">Request leave</button>
        <RouterLink v-else-if="!leave" class="btn btn-secondary" :to="{name:'attendance',query:{view:'history'}}">Find an official register</RouterLink>
      </div>
      <form class="at-toolbar" @submit.prevent="apply">
        <Field label="Date for section choices" :for-id="'at-'+mode+'-date'" hint="Optional. Use the date of a past teaching assignment." v-slot="{description}">
          <input :id="'at-'+mode+'-date'" v-model="date" type="date" :aria-describedby="description" @change="dateChanged" />
        </Field>
        <AttendanceFields :prefix="'at-'+mode" :options="options.value.value" :year="year" :section="section" :busy="options.busy.value" @year="yearChanged" @section="section=$event" />
        <Field label="Request status" :for-id="'at-'+mode+'-status'">
          <select :id="'at-'+mode+'-status'" v-model="status">
            <option value="">All statuses</option><option value="requested">Requested</option><option value="approved">Approved</option><option value="rejected">Rejected</option>
          </select>
        </Field>
        <button class="btn btn-secondary" type="submit" :disabled="state.busy.value || options.busy.value">Filter requests</button>
      </form>
      <AttendanceError :error="options.error.value" retry @retry="loadOptions" />
    </section>
    <Alert v-if="flash" kind="success">{{ flash }}</Alert>
    <AttendanceError v-if="!actions" :error="writeError" />
    <Alert v-if="uncertain" kind="info">The last write was not confirmed. Check the refreshed request list before trying again. Nothing is replayed automatically.</Alert>
    <section class="panel at-panel at-stack" aria-label="Requests">
      <h2>Requests</h2>
      <AttendanceError :error="state.error.value" retry @retry="state.load()" />
      <p v-if="state.busy.value" class="at-note" role="status">Loading requests…</p>
      <template v-if="state.value.value">
        <p v-if="!state.value.value.data.length" class="at-note">No requests match the applied filters.</p>
        <ul v-else class="at-roster">
          <li v-for="row in state.value.value.data" :key="row.id" class="at-request-row">
            <div class="at-topline">
              <div class="at-student"><div><strong>{{ row.student_name }}</strong><small>{{ row.admission_no }} · {{ row.class_name }} · {{ row.section_name }}</small></div></div>
              <span class="at-badge" :data-state="row.status">{{ label(row.status) }}</span>
            </div>
            <p v-if="'starts_on' in row" class="at-note">{{ row.starts_on }} to {{ row.ends_on }} · Request #{{ row.id }}</p>
            <p v-else class="at-note">{{ row.attendance_date }} · {{ label(row.old_status) }} to {{ label(row.new_status) }} · Request #{{ row.id }}</p>
            <p v-if="row.reason" class="at-reason"><strong>Reason:</strong> {{ row.reason }}</p>
            <p v-if="row.decision_reason" class="at-reason"><strong>Decision note:</strong> {{ row.decision_reason }}</p>
            <div v-if="canReview && row.status==='requested' && row.requested_by!==access.user?.id" class="at-actions">
              <button class="btn btn-secondary btn-small" type="button" :aria-label="'Approve request '+row.id+' for '+row.student_name" @click="open('approve',row)">Approve</button>
              <button class="btn btn-ghost btn-small" type="button" :aria-label="'Reject request '+row.id+' for '+row.student_name" @click="open('reject',row)">Reject</button>
            </div>
            <p v-else-if="canReview && row.status==='requested' && row.requested_by===access.user?.id" class="at-note">Your request needs a separate reviewer.</p>
          </li>
        </ul>
        <RegistryPager :page="state.value.value.meta.current_page" :last="state.value.value.meta.last_page" :total="state.value.value.meta.total" @page="page" />
      </template>
    </section>

    <RegistryDialog :open="actions!==null" :title="title" :busy="saving" @close="close">
      <form class="at-stack" @submit.prevent="submit">
        <AttendanceError :error="writeError" />
        <template v-if="actions==='create'">
          <div class="at-form-grid">
            <Field label="Leave starts" for-id="at-leave-start" required><input id="at-leave-start" v-model="starts" type="date" :max="ends || undefined" required :disabled="saving" /></Field>
            <Field label="Leave ends (inclusive)" for-id="at-leave-end" required><input id="at-leave-end" v-model="ends" type="date" :min="starts || undefined" required :disabled="saving" /></Field>
          </div>
          <AttendancePicker v-if="validDay(starts)" id="at-leave-student" v-model="student" :year="year" :section="section" :date="starts" :disabled="saving" />
          <p v-else class="at-note">Select the first day of leave to find enrolled students.</p>
          <Field label="Leave reason" for-id="at-leave-reason" required>
            <textarea id="at-leave-reason" v-model.trim="reason" maxlength="500" rows="3" :disabled="saving" required />
          </Field>
        </template>
        <template v-else-if="item">
          <p class="at-note">{{ item.student_name }} · {{ item.admission_no }} · Request #{{ item.id }}</p>
          <p v-if="'starts_on' in item" class="at-note">{{ item.starts_on }} to {{ item.ends_on }}</p>
          <p v-else class="at-note">{{ item.attendance_date }} · {{ label(item.old_status) }} to {{ label(item.new_status) }}</p>
          <p v-if="item.reason" class="at-reason"><strong>Reason:</strong> {{ item.reason }}</p>
          <Field :label="actions==='reject' ? 'Rejection reason' : 'Approval note (optional)'" for-id="at-decision-reason" :required="actions==='reject'">
            <textarea id="at-decision-reason" v-model.trim="reason" maxlength="500" rows="3" :disabled="saving" :required="actions==='reject'" />
          </Field>
        </template>
        <div class="at-actions">
          <button class="btn btn-secondary" type="button" :disabled="saving" @click="close">Cancel</button>
          <button class="btn btn-primary" type="submit" :disabled="saving || (actions==='create' && (!student || !reason || !validDay(ends))) || (actions==='reject' && !reason)">{{ saving ? 'Saving…' : title }}</button>
        </div>
      </form>
    </RegistryDialog>
  </div>
</template>
