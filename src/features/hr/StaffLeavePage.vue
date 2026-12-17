<script setup lang="ts">
import { reactive, ref } from 'vue'
import Alert from '../../components/Alert.vue'
import Field from '../../components/Field.vue'
import PageHeading from '../../components/PageHeading.vue'
import { useSession } from '../../stores/session'
import HrCatalog from './HrCatalog.vue'
import RecordPages from './RecordPages.vue'
import RecordState from './RecordState.vue'
import StaffPicker from './StaffPicker.vue'
import { getData, sendData, useAction, useQuery, useTable } from './shared'
import type { CatalogRow, LeaveStatus, StaffLeave } from './contracts'
import './hr.css'

const session=useSession()
const path='/hr/leave-requests'
const applied=reactive<{status?:LeaveStatus;staff?:number}>({})
const filter=reactive<{status:''|LeaveStatus;staff?:number}>({status:''})
const table=useTable<StaffLeave>(path,()=>({status:applied.status,staff_id:applied.staff}))
const leaveTypes=useQuery(signal=>getData<CatalogRow[]>('/hr/leave-types',signal))
const action=useAction()
const showForm=ref(false)
const request=reactive<{staff?:number;type?:number;start:string;end:string;reason:string}>({start:'',end:'',reason:''})
const review=ref<{row:StaffLeave;status:'approved'|'rejected';reason:string}>()
const tab=ref<'requests'|'types'>('requests')
function choose(view:'requests'|'types') {
  if (action.busy.value || view===tab.value) return
  closeForm(); review.value=undefined
  tab.value=view
  if (view==='requests') { void table.load(); void leaveTypes.load() }
}
function closeForm() {
  showForm.value=false
  Object.assign(request,{staff:undefined,type:undefined,start:'',end:'',reason:''})
  action.clear()
}
function search() {
  applied.status=filter.status || undefined
  applied.staff=filter.staff
  review.value=undefined
  action.clear()
  void table.first()
}
async function submit() {
  if (!request.staff || !request.type || !session.can('hr.leave.manage')) return
  await action.run(async () => {
    await sendData(path,'POST',{staff_id:request.staff,leave_type_id:request.type,starts_on:request.start,ends_on:request.end,reason:request.reason.trim()})
    closeForm()
    await table.load()
  },'Leave request submitted for review.')
}
function open(row:StaffLeave) {
  closeForm()
  review.value={row,status:'approved',reason:''}
}
async function decide() {
  const item=review.value
  if (!item || !session.can('hr.leave.approve')) return
  if (!window.confirm((item.status==='approved'?'Approve':'Reject')+' this leave request for '+item.row.staff_name+'?')) return
  await action.run(async () => {
    await sendData(path+'/'+item.row.id+'/review','POST',{expected_version:item.row.version,status:item.status,reason:item.reason.trim()})
    review.value=undefined
    await table.load()
  },'Leave decision recorded.')
}
</script>
<template>
  <PageHeading section="STAFF OPERATIONS" title="Staff leave" description="Configure leave types, request leave and record a separate approval decision. Configured unpaid leave can affect future payroll drafts; leave decisions do not edit finalized payroll.">
    <template #actions><RouterLink v-if="session.can('hr.leave.policy')" class="btn btn-secondary" to="/staff-leave-policy">Leave policy &amp; balances</RouterLink></template>
  </PageHeading>
  <div class="hr-stack">
    <div class="hr-nav" aria-label="Staff leave views">
      <button type="button" class="btn btn-secondary" :aria-pressed="tab==='requests'" :disabled="action.busy.value" @click="choose('requests')">Leave requests</button>
      <button type="button" class="btn btn-secondary" :aria-pressed="tab==='types'" :disabled="action.busy.value" @click="choose('types')">Leave types</button>
    </div>
    <HrCatalog v-if="tab==='types'" resource="leave-types" heading="Leave types" singular="leave type" :can-manage="session.can('hr.leave.manage')" @saved="leaveTypes.load" />
    <section v-else class="panel hr-card hr-stack" aria-label="Staff leave requests">
      <div class="hr-row hr-row-spread">
        <h2>Leave requests</h2>
        <button v-if="session.can('hr.leave.manage')" type="button" class="btn btn-primary" :disabled="action.busy.value" @click="review=undefined; action.clear(); showForm=true">New leave request</button>
      </div>
      <Alert v-if="action.error.value">{{ action.error.value }}</Alert>
      <Alert v-if="action.notice.value" kind="success">{{ action.notice.value }}</Alert>
      <form v-if="showForm" class="hr-stack" @submit.prevent="submit">
        <fieldset class="hr-stack" :disabled="action.busy.value">
          <legend class="section-title">Request leave</legend>
          <StaffPicker v-model="request.staff" id="staff-leave-person" required active-only />
          <Field label="Leave type" for-id="staff-leave-type" :error="leaveTypes.error.value" required>
            <select id="staff-leave-type" v-model="request.type" required :disabled="leaveTypes.loading.value || !!leaveTypes.error.value">
              <option :value="undefined">Select a leave type</option>
              <option v-for="leave in leaveTypes.value.value?.filter(item=>item.is_active)" :key="leave.id" :value="leave.id">{{ leave.name }}</option>
            </select>
          </Field>
          <div class="hr-grid">
            <Field label="First day" for-id="staff-leave-start" required><input id="staff-leave-start" v-model="request.start" type="date" required /></Field>
            <Field label="Last day (inclusive)" for-id="staff-leave-end" required><input id="staff-leave-end" v-model="request.end" type="date" :min="request.start || undefined" required /></Field>
          </div>
          <Field label="Leave request reason" for-id="staff-leave-reason" required><textarea id="staff-leave-reason" v-model.trim="request.reason" required minlength="3" maxlength="500" /></Field>
          <div class="hr-row">
            <button class="btn btn-primary" type="submit" :disabled="!request.staff || !request.type">Submit leave request</button>
            <button class="btn btn-secondary" type="button" @click="closeForm">Cancel</button>
          </div>
        </fieldset>
      </form>
      <form v-if="review" class="hr-stack" @submit.prevent="decide">
        <fieldset class="hr-stack" :disabled="action.busy.value">
          <legend class="section-title">Review leave request for {{ review.row.staff_name }}</legend>
          <p class="hr-muted">{{ review.row.leave_type_name }} • {{ review.row.starts_on }} through {{ review.row.ends_on }}</p>
          <p>{{ review.row.reason }}</p>
          <p class="hr-muted">A different authorized staff account must review the request.</p>
          <Field label="Leave decision" for-id="staff-leave-decision">
            <select id="staff-leave-decision" v-model="review.status"><option value="approved">Approve</option><option value="rejected">Reject</option></select>
          </Field>
          <Field label="Decision reason" for-id="staff-leave-decision-reason" required><textarea id="staff-leave-decision-reason" v-model.trim="review.reason" required minlength="3" maxlength="500" /></Field>
          <div class="hr-row"><button class="btn btn-primary" type="submit">Record decision</button><button class="btn btn-secondary" type="button" @click="review=undefined; action.clear()">Cancel</button></div>
        </fieldset>
      </form>
      <form class="hr-stack" @submit.prevent="search">
        <div class="hr-grid">
          <Field label="Leave request status" for-id="staff-leave-filter">
            <select id="staff-leave-filter" v-model="filter.status"><option value="">All statuses</option><option value="pending">Pending</option><option value="approved">Approved</option><option value="rejected">Rejected</option></select>
          </Field>
          <StaffPicker v-if="session.can('hr.staff.view')" v-model="filter.staff" id="staff-leave-filter-person" label="Filter by staff member" />
        </div>
        <div><button class="btn btn-secondary" type="submit" :disabled="table.loading.value || action.busy.value">Filter requests</button></div>
      </form>
      <RecordState :loading="table.loading.value" :error="table.error.value" :empty="!table.rows.value.length" @retry="table.load">
        <div class="hr-scroll" tabindex="0" role="region" aria-label="Leave requests table">
          <table class="hr-table">
            <thead><tr><th scope="col">Staff member</th><th scope="col">Date range</th><th scope="col">Status</th><th scope="col">Request and decision</th><th v-if="session.can('hr.leave.approve')" scope="col">Actions</th></tr></thead>
            <tbody>
              <tr v-for="row in table.rows.value" :key="row.id">
                <th scope="row">{{ row.staff_name }}<p class="hr-meta">{{ row.leave_type_name }}</p></th>
                <td>{{ row.starts_on }} – {{ row.ends_on }}</td>
                <td><span class="hr-chip" :data-status="row.status">{{ row.status.charAt(0).toUpperCase()+row.status.slice(1) }}</span></td>
                <td>{{ row.reason }}<p v-if="row.charge_days != null" class="hr-meta">Calendar days under policy: {{ row.charge_days }}</p><p v-if="row.review_reason" class="hr-meta">{{ row.review_reason }}</p></td>
                <td v-if="session.can('hr.leave.approve')"><button v-if="row.status==='pending'" type="button" class="btn btn-secondary btn-small" :disabled="action.busy.value" :aria-label="'Review leave for '+row.staff_name" @click="open(row)">Review</button></td>
              </tr>
            </tbody>
          </table>
        </div>
        <RecordPages :meta="table.meta.value" :busy="table.loading.value" @move="table.move" />
      </RecordState>
    </section>
  </div>
</template>
