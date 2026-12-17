<script setup lang="ts">
import { reactive,ref } from 'vue'
import Alert from '../../components/Alert.vue'
import Field from '../../components/Field.vue'
import PageHeading from '../../components/PageHeading.vue'
import { useSession } from '../../stores/session'
import StaffPicker from './StaffPicker.vue'
import LeaveTypeOptions from './LeaveTypeOptions.vue'
import RecordPages from './RecordPages.vue'
import RecordState from './RecordState.vue'
import { sendData,useAction,useTable } from './shared'
import { calendarYear,leavePolicyFlags,wholeDays } from './leave-policy-model'
import type { LeaveGrant,LeavePolicy } from './contracts'
import './hr.css'
const session=useSession()
const policies=useTable<LeavePolicy>('/hr/leave-policies')
const policyAction=useAction()
const rule=reactive<{type?:number;date:string;track:string;unpaid:string;divisor:string}>({date:'',track:'',unpaid:'',divisor:''})
async function savePolicy() {
  if (!rule.type || !rule.date || !session.can('hr.leave.policy')) return
  await policyAction.run(async()=>{
    await sendData<LeavePolicy>('/hr/leave-policies','POST',{leave_type_id:rule.type,effective_on:rule.date,
      ...leavePolicyFlags(rule.track,rule.unpaid,rule.divisor)})
    Object.assign(rule,{type:undefined,date:'',track:'',unpaid:'',divisor:''})
    await policies.first()
  },'Leave policy version saved.')
}
const scope=reactive<{year:string;staff?:number;type?:number}>({year:''})
const selected=ref<{year:number;staff:number;type:number}>()
const grantTable=useTable<LeaveGrant>('/hr/leave-grants',()=>({
  year:selected.value?.year,staff_id:selected.value?.staff,leave_type_id:selected.value?.type,
}),false)
const grantAction=useAction()
const grantDays=ref('')
async function loadGrant() {
  const {year,staff,type}=scope
  if (!staff || !type) return
  await grantAction.run(async()=>{
    selected.value={year:calendarYear(year),staff,type}
    grantDays.value=''
    await grantTable.first()
    const current=grantTable.rows.value[0]
    if (current) grantDays.value=String(current.total_days)
  },'')
}
async function saveGrant() {
  const snapshot=selected.value
  if (!snapshot || grantTable.loading.value || grantTable.error.value || !grantTable.value.value || !session.can('hr.leave.policy')) return
  const existing=grantTable.rows.value[0]
  await grantAction.run(async()=>{
    if (snapshot.year!==calendarYear(scope.year) || snapshot.staff!==scope.staff || snapshot.type!==scope.type) {
      throw new Error('Load the balance for the selected employee, leave type and year before saving.')
    }
    await sendData<LeaveGrant>('/hr/leave-grants','POST',{
      staff_id:snapshot.staff,leave_type_id:snapshot.type,year:snapshot.year,total_days:wholeDays(grantDays.value),expected_version:existing?.version??0,
    })
    await grantTable.first()
    const current=grantTable.rows.value[0]
    if (current) grantDays.value=String(current.total_days)
  },'Leave grant version saved.')
}
</script>
<template>
  <PageHeading section="STAFF OPERATIONS" title="Leave policy & balances" description="Publish school-approved calendar-day rules and manage versioned per-employee grants. Earlier policies and leave decisions remain on record.">
    <template #actions><RouterLink v-if="session.can('hr.leave.view')" class="btn btn-secondary" to="/staff-leave">Staff leave</RouterLink></template>
  </PageHeading>
  <div class="hr-stack">
    <section class="panel hr-card hr-stack" aria-label="Effective leave policies">
      <h2>Effective leave policies</h2>
      <p class="hr-muted">Confirm the school’s policy before saving. The applicable policy is recorded on each new request. Only approved, explicitly unpaid days can reduce a future payroll draft.</p>
      <Alert v-if="policyAction.error.value">{{ policyAction.error.value }}</Alert>
      <Alert v-if="policyAction.notice.value" kind="success">{{ policyAction.notice.value }}</Alert>
      <form v-if="session.can('hr.leave.view')" class="hr-stack" @submit.prevent="savePolicy">
        <fieldset class="hr-stack" :disabled="policyAction.busy.value">
          <legend class="section-title">Add policy version</legend>
          <div class="hr-grid">
            <LeaveTypeOptions v-model="rule.type" id="leave-policy-type" label="Policy leave type" required active-only />
            <Field label="Policy effective date" for-id="leave-policy-date" required><input id="leave-policy-date" v-model="rule.date" type="date" required /></Field>
            <Field label="Annual balance tracking" for-id="leave-policy-track" required>
              <select id="leave-policy-track" v-model="rule.track" required><option disabled value="">Select a balance rule</option><option value="yes">Require and reserve a grant</option><option value="no">Do not track a grant</option></select>
            </Field>
            <Field label="Payroll treatment" for-id="leave-policy-pay" required>
              <select id="leave-policy-pay" v-model="rule.unpaid" required><option disabled value="">Select a pay rule</option><option value="no">Paid leave</option><option value="yes">Unpaid leave</option></select>
            </Field>
            <Field v-if="rule.unpaid==='yes'" label="Base salary divisor (calendar days)" for-id="leave-policy-divisor" required hint="Use the school-approved divisor. No divisor is applied by default.">
              <input id="leave-policy-divisor" v-model="rule.divisor" inputmode="numeric" maxlength="3" required />
            </Field>
          </div>
          <div><button class="btn btn-primary" type="submit">Save policy version</button></div>
        </fieldset>
      </form>
      <p v-else class="hr-muted">Leave-type access is needed to create a policy version.</p>
      <RecordState :loading="policies.loading.value" :error="policies.error.value" :empty="!policies.rows.value.length" @retry="policies.load">
        <div class="hr-scroll" tabindex="0" role="region" aria-label="Leave policy history">
          <table class="hr-table"><thead><tr><th scope="col">Leave type</th><th scope="col">Effective date</th><th scope="col">Version</th><th scope="col">Balance</th><th scope="col">Pay treatment</th></tr></thead>
            <tbody><tr v-for="row in policies.rows.value" :key="row.id"><th scope="row">{{ row.leave_type_name }}</th><td>{{ row.effective_on }}</td><td>{{ row.version }}</td>
              <td>{{ row.track_balance?'Tracked':'Not tracked' }}</td><td>{{ row.is_unpaid?'Unpaid • divisor '+row.base_divisor:'Paid' }}</td>
            </tr></tbody>
          </table>
        </div>
        <RecordPages :meta="policies.meta.value" :busy="policies.loading.value" @move="policies.move" />
      </RecordState>
    </section>
    <section class="panel hr-card hr-stack" aria-label="Leave grants and balances">
      <h2>Leave grants &amp; balances</h2>
      <p class="hr-muted">A grant applies to one employee, one leave type and one calendar year. Pending requests reserve days until reviewed. Updating a grant does not rewrite earlier versions.</p>
      <Alert v-if="grantAction.error.value">{{ grantAction.error.value }}</Alert>
      <Alert v-if="grantAction.notice.value" kind="success">{{ grantAction.notice.value }}</Alert>
      <form v-if="session.can('hr.staff.view') && session.can('hr.leave.view')" class="hr-stack" @submit.prevent="loadGrant">
        <fieldset class="hr-stack" :disabled="grantAction.busy.value">
          <legend class="sr-only">Find a leave balance</legend>
          <StaffPicker v-model="scope.staff" id="grant-staff" required />
          <div class="hr-grid">
            <LeaveTypeOptions v-model="scope.type" id="grant-leave-type" label="Grant leave type" required />
            <Field label="Grant calendar year" for-id="grant-year" required><input id="grant-year" v-model="scope.year" inputmode="numeric" maxlength="4" required /></Field>
          </div>
          <div><button class="btn btn-secondary" type="submit" :disabled="grantTable.loading.value">Load leave balance</button></div>
        </fieldset>
      </form>
      <p v-else class="hr-muted">Staff and leave-type access are required to select and manage individual balances.</p>
      <template v-if="selected">
        <RecordState :loading="grantTable.loading.value" :error="grantTable.error.value" @retry="loadGrant">
          <div v-if="grantTable.rows.value[0]" class="hr-stack">
            <h3>{{ grantTable.rows.value[0].staff_name }} · {{ grantTable.rows.value[0].leave_type_name }} · {{ grantTable.rows.value[0].year }}</h3>
            <dl class="hr-totals">
              <div><dt>Granted</dt><dd>{{ grantTable.rows.value[0].total_days }} days</dd></div>
              <div><dt>Approved</dt><dd>{{ grantTable.rows.value[0].approved_days }} days</dd></div>
              <div><dt>Pending</dt><dd>{{ grantTable.rows.value[0].pending_days }} days</dd></div>
              <div><dt>Remaining after reservations</dt><dd>{{ grantTable.rows.value[0].remaining_days }} days</dd></div>
              <div><dt>Current version</dt><dd>{{ grantTable.rows.value[0].version }}</dd></div>
            </dl>
          </div>
          <p v-else class="hr-muted">No current grant for this selection. Save a grant to begin tracking days.</p>
          <form class="hr-row" @submit.prevent="saveGrant">
            <Field label="Total grant (calendar days)" for-id="grant-days" required><input id="grant-days" v-model="grantDays" inputmode="numeric" maxlength="3" :disabled="grantAction.busy.value" required /></Field>
            <button class="btn btn-primary hr-form-actions" type="submit" :disabled="grantAction.busy.value">Save grant version</button>
          </form>
        </RecordState>
      </template>
    </section>
  </div>
</template>
