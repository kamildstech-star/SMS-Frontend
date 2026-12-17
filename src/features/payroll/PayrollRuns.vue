<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref } from 'vue'
import Alert from '../../components/Alert.vue'
import Field from '../../components/Field.vue'
import { useSession } from '../../stores/session'
import RecordPages from '../hr/RecordPages.vue'
import RecordState from '../hr/RecordState.vue'
import { downloadPdf, getData, query, sendData, useAction, useQuery, useTable } from '../hr/shared'
import PayrollStaffPicker from './PayrollStaffPicker.vue'
import type { PayrollReport, PayrollRun, PayrollStatus } from './contracts'
import { payrollCommands, payslipPath, showPaisa, titleCase } from './model'

const session=useSession()
const path='/payroll/runs'
const filter=reactive<{month:string;staff?:number;status:PayrollStatus|''}>({month:'',status:''})
const applied=reactive<{month:string;staff?:number;status:PayrollStatus|''}>({month:'',status:''})
const table=useTable<PayrollRun>(path,()=>({month:applied.month,staff_id:applied.staff,status:applied.status}),false)
const report=useQuery(signal=>getData<PayrollReport>(query('/payroll/report',{month:applied.month}),signal),false)
const action=useAction()
const openPrepare=ref(false)
const prepare=reactive<{staff?:number;month:string}>({month:''})
const activeId=ref<number>()
const detail=useQuery(signal=>getData<PayrollRun>(path+'/'+activeId.value,signal),false)
const buttons=computed(()=> detail.value.value ? payrollCommands(detail.value.value.status,detail.value.value.payment_status,permission=>session.can(permission)) : null)
const command=ref<'return'|'record-payment'>()
const decision=reactive({reason:'',paid_on:'',reference:''})
const savingFile=ref(false)
let fileRequest:AbortController|undefined
function closeDetail() {
  fileRequest?.abort()
  savingFile.value=false
  command.value=undefined
  Object.assign(decision,{reason:'',paid_on:'',reference:''})
  activeId.value=undefined
  detail.reset()
}
onBeforeUnmount(() => fileRequest?.abort())
function openDetail(run:number) {
  closeDetail()
  action.clear()
  activeId.value=run
  void detail.load()
}
function apply() {
  if (!filter.month) return
  closeDetail()
  action.clear()
  Object.assign(applied,filter)
  void table.first()
  void report.load()
}
function startPrepare() {
  closeDetail()
  action.clear()
  Object.assign(prepare,{staff:undefined,month:applied.month||filter.month})
  openPrepare.value=true
}
async function prepareRun() {
  if (!prepare.staff || !prepare.month || !session.can('payroll.prepare')) return
  const {staff,month}=prepare
  await action.run(async () => {
    const row=await sendData<PayrollRun>(path,'POST',{staff_id:staff,month})
    if (month!==applied.month) {
      Object.assign(applied,{month,staff:undefined,status:''})
      Object.assign(filter,applied)
      void table.first()
      void report.load()
    } else {
      void table.load()
      void report.load()
    }
    openPrepare.value=false
    closeDetail()
    activeId.value=row.id
    detail.value.value=row
  },'Payroll draft loaded.')
}
function startCommand(operation:'return'|'record-payment') {
  action.clear()
  Object.assign(decision,{reason:'',paid_on:'',reference:''})
  command.value=operation
}
const verbs={
  submit:'Submit for independent review?',
  refresh:'Refresh this draft from the effective salary structure?',
  finalize:'Finalize this payroll obligation? The salary snapshot will be locked.',
  return:'Return this payroll run to draft?',
  'record-payment':'Record this payment as already completed outside the system?',
}
async function mutate(operation:keyof typeof verbs) {
  const row=detail.value.value
  if (!row || action.busy.value || savingFile.value || (operation==='record-payment' && !legacyPayment(row))) return
  if (!window.confirm(verbs[operation])) return
  const extra=operation==='return'?{reason:decision.reason.trim()}
    :operation==='record-payment'?{paid_on:decision.paid_on,reference:decision.reference.trim()}:{}
  await action.run(async () => {
    const updated=await sendData<PayrollRun>(path+'/'+row.id+'/'+operation,'POST',{expected_version:row.version,...extra})
    if (activeId.value===row.id) detail.value.value=updated
    command.value=undefined
    Object.assign(decision,{reason:'',paid_on:'',reference:''})
    await Promise.all([table.load(),report.load()])
  },'Payroll record updated.')
}
async function payslip() {
  const row=detail.value.value
  if (!row || action.busy.value || savingFile.value || row.status!=='finalized') return
  fileRequest=new AbortController()
  const signal=fileRequest.signal
  savingFile.value=true
  await action.run(async () => {
    await downloadPdf(payslipPath(row.id),'payslip-'+row.id+'.pdf',signal)
  },'Payslip downloaded.')
  if (!signal.aborted) savingFile.value=false
}
const payable=(run:PayrollRun)=>run.status!=='finalized'?'Not finalized'
  :run.uses_extended_settlement?'See settlement ledger':run.net_paisa===0?'No cash due':titleCase(run.payment_status)
const reconciliation=(run:PayrollRun)=>({name:'payroll-ledger',query:{month:run.month,run:String(run.id)}})
const legacyPayment=(run:PayrollRun)=>run.status==='finalized' && run.payment_status==='unpaid'
  && run.net_paisa>0 && !run.uses_extended_settlement && session.can('payroll.record-payment')
</script>
<template>
  <div class="hr-stack">
    <section class="panel hr-card hr-stack" aria-label="Payroll period">
      <div class="hr-row hr-row-spread">
        <div><h2>Monthly payroll</h2><p class="hr-muted">Prepare a draft, submit for independent review, finalize the obligation, then record any payment made outside the system.</p></div>
        <button v-if="session.can('payroll.prepare')" class="btn btn-primary" type="button" :disabled="action.busy.value" @click="startPrepare">Prepare payroll draft</button>
      </div>
      <Alert v-if="!activeId && action.error.value">{{ action.error.value }}</Alert>
      <Alert v-if="!activeId && action.notice.value" kind="success">{{ action.notice.value }}</Alert>
      <form v-if="openPrepare" class="hr-stack" @submit.prevent="prepareRun">
        <fieldset class="hr-stack" :disabled="action.busy.value">
          <legend class="section-title">Prepare payroll draft</legend>
          <PayrollStaffPicker v-model="prepare.staff" id="payroll-draft-staff" required active-only />
          <Field label="Draft payroll month" for-id="payroll-draft-month" required><input id="payroll-draft-month" v-model="prepare.month" type="month" required /></Field>
          <div class="hr-row">
            <button class="btn btn-primary" type="submit" :disabled="!prepare.staff || !prepare.month">Prepare draft</button>
            <button class="btn btn-secondary" type="button" @click="openPrepare=false; action.clear()">Cancel</button>
          </div>
        </fieldset>
      </form>
      <form class="hr-stack" @submit.prevent="apply">
        <fieldset class="hr-grid" :disabled="action.busy.value || savingFile">
          <legend class="sr-only">Choose payroll period and filters</legend>
          <Field label="Payroll month" for-id="payroll-month" required><input id="payroll-month" v-model="filter.month" type="month" required /></Field>
          <Field label="Payroll status" for-id="payroll-status">
            <select id="payroll-status" v-model="filter.status"><option value="">All statuses</option><option value="draft">Draft</option><option value="submitted">Submitted</option><option value="finalized">Finalized</option></select>
          </Field>
          <PayrollStaffPicker v-model="filter.staff" id="payroll-filter-staff" label="Filter by employee" />
          <div class="hr-form-actions"><button class="btn btn-secondary" type="submit" :disabled="table.loading.value">Load payroll period</button></div>
        </fieldset>
      </form>
      <p v-if="!applied.month" class="hr-muted">Choose a month to view pay runs and finalized totals.</p>
    </section>

    <template v-if="applied.month">
      <section class="panel hr-card hr-stack" aria-label="Payroll report">
        <div><h2>Original payroll totals: {{ applied.month }}</h2><p class="hr-muted">Original finalized payroll and legacy payment records. This report does not net corrections, recoveries or settlement entries.</p></div>
        <div v-if="session.can('payroll.ledger.view')"><RouterLink class="btn btn-secondary btn-small" :to="{name:'payroll-ledger',query:{month:applied.month}}">Open expense reconciliation</RouterLink></div>
        <RecordState :loading="report.loading.value" :error="report.error.value" @retry="report.load">
          <template v-if="report.value.value">
            <dl class="hr-totals">
              <div><dt>Finalized obligations</dt><dd>{{ report.value.value.finalized_count }}</dd></div>
              <div><dt>Legacy paid / unpaid</dt><dd>{{ report.value.value.paid_count }} / {{ report.value.value.unpaid_count }}</dd></div>
              <div v-if="report.value.value.no_cash_count != null"><dt>No cash due</dt><dd>{{ report.value.value.no_cash_count }}</dd></div>
              <div><dt>Net pay</dt><dd>{{ showPaisa(report.value.value.net_paisa) }}</dd></div>
              <div><dt>Base salaries</dt><dd>{{ showPaisa(report.value.value.base_paisa) }}</dd></div>
              <div><dt>Allowances</dt><dd>{{ showPaisa(report.value.value.allowances_paisa) }}</dd></div>
              <div><dt>Deductions</dt><dd>{{ showPaisa(report.value.value.deductions_paisa) }}</dd></div>
              <div><dt>Legacy paid</dt><dd>{{ showPaisa(report.value.value.paid_paisa) }}</dd></div>
              <div><dt>Original outstanding</dt><dd>{{ showPaisa(report.value.value.outstanding_paisa) }}</dd></div>
            </dl>
          </template>
        </RecordState>
      </section>
      <section class="panel hr-card hr-stack" aria-label="Payroll runs">
        <h2>Payroll runs: {{ applied.month }}</h2>
        <RecordState :loading="table.loading.value" :error="table.error.value" :empty="!table.rows.value.length" empty-label="No payroll runs match these filters." @retry="table.load">
          <div class="hr-scroll" tabindex="0" role="region" aria-label="Payroll runs table">
            <table class="hr-table">
              <thead><tr><th scope="col">Employee</th><th scope="col">Workflow</th><th scope="col">Payment</th><th scope="col" class="hr-money">Net pay</th><th scope="col">Actions</th></tr></thead>
              <tbody>
                <tr v-for="row in table.rows.value" :key="row.id">
                  <th scope="row">{{ row.staff_name }}<p class="hr-meta">{{ row.employee_no }}</p></th>
                  <td><span class="hr-chip" :data-status="row.status">{{ titleCase(row.status) }}</span></td>
                  <td>{{ payable(row) }}</td><td class="hr-money">{{ showPaisa(row.net_paisa) }}</td>
                  <td><button class="btn btn-secondary btn-small" type="button" :disabled="action.busy.value || savingFile" :aria-label="'Open payroll for '+row.staff_name" @click="openDetail(row.id)">Open payroll</button></td>
                </tr>
              </tbody>
            </table>
          </div>
          <RecordPages :meta="table.meta.value" :busy="table.loading.value" @move="table.move" />
        </RecordState>
      </section>
    </template>

    <section v-if="activeId" class="panel hr-card hr-stack" aria-label="Payroll record details">
      <div class="hr-row hr-row-spread">
        <div><h2>Payroll record details</h2><p v-if="detail.value.value" class="hr-muted">{{ detail.value.value.staff_name }} · {{ detail.value.value.employee_no }} · {{ detail.value.value.month }}</p></div>
        <div class="hr-row">
          <button class="btn btn-secondary btn-small" type="button" :disabled="action.busy.value || savingFile" @click="detail.load">Refresh details</button>
          <button class="btn btn-secondary btn-small" type="button" :disabled="action.busy.value || savingFile" @click="closeDetail">Close details</button>
        </div>
      </div>
      <Alert v-if="action.error.value">{{ action.error.value }}</Alert>
      <Alert v-if="action.notice.value" kind="success">{{ action.notice.value }}</Alert>
      <RecordState :loading="detail.loading.value" :error="detail.error.value" @retry="detail.load">
        <template v-if="detail.value.value">
          <dl class="hr-totals">
            <div><dt>Base salary</dt><dd>{{ showPaisa(detail.value.value.base_paisa) }}</dd></div>
            <div><dt>Allowances</dt><dd>{{ showPaisa(detail.value.value.allowances_paisa) }}</dd></div>
            <div><dt>Deductions</dt><dd>{{ showPaisa(detail.value.value.deductions_paisa) }}</dd></div>
            <div><dt>Net pay</dt><dd>{{ showPaisa(detail.value.value.net_paisa) }}</dd></div>
            <div><dt>Workflow</dt><dd>{{ titleCase(detail.value.value.status) }}</dd></div>
            <div><dt>Payment</dt><dd>{{ payable(detail.value.value) }}</dd></div>
          </dl>
          <p v-if="detail.value.value.payment_status==='paid'" class="hr-muted">Payment recorded for {{ detail.value.value.paid_on }}. Reference: {{ detail.value.value.payment_reference }}.</p>
          <p v-if="detail.value.value.return_reason" class="hr-muted">Latest return reason: {{ detail.value.value.return_reason }}</p>
          <div v-if="detail.value.value.items.length" class="hr-scroll" tabindex="0" role="region" aria-label="Payroll line items">
            <table class="hr-table">
              <thead><tr><th scope="col">Component</th><th scope="col">Kind</th><th scope="col" class="hr-money">Amount</th></tr></thead>
              <tbody>
                <tr v-for="(row,index) in detail.value.value.items" :key="row.code+':'+(row.source_policy_id??row.component_id??index)">
                  <th scope="row">{{ row.name }}<p class="hr-meta">{{ row.code }}<template v-if="row.source_calendar_days != null"> · {{ row.source_calendar_days }} unpaid calendar days</template></p></th>
                  <td>{{ titleCase(row.kind) }}</td><td class="hr-money">{{ showPaisa(row.amount_paisa) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div class="hr-row">
            <template v-if="buttons?.prepare">
              <button class="btn btn-secondary" type="button" :disabled="action.busy.value" @click="mutate('refresh')">Refresh draft amounts</button>
              <button class="btn btn-primary" type="button" :disabled="action.busy.value" @click="mutate('submit')">Submit for review</button>
            </template>
            <template v-if="buttons?.approve">
              <p class="hr-muted">A different authorized user must review this submission.</p>
              <button class="btn btn-secondary" type="button" :disabled="action.busy.value" @click="startCommand('return')">Return to draft</button>
              <button class="btn btn-primary" type="button" :disabled="action.busy.value" @click="mutate('finalize')">Finalize payroll</button>
            </template>
            <template v-if="detail.value.value.status==='finalized'">
              <RouterLink v-if="session.can('payroll.ledger.view')" class="btn btn-secondary" :to="reconciliation(detail.value.value)">Reconcile this payroll</RouterLink>
              <button v-if="legacyPayment(detail.value.value)" class="btn btn-primary" type="button" :disabled="action.busy.value || savingFile" @click="startCommand('record-payment')">Record completed payment</button>
              <button v-if="buttons?.pdf" class="btn btn-secondary" type="button" :disabled="action.busy.value || savingFile" @click="payslip">Download payslip PDF</button>
            </template>
          </div>
          <form v-if="command==='return'" class="hr-stack" @submit.prevent="mutate('return')">
            <Field label="Return reason" for-id="payroll-return-reason" required><textarea id="payroll-return-reason" v-model.trim="decision.reason" minlength="3" maxlength="300" required /></Field>
            <div class="hr-row"><button class="btn btn-primary" type="submit" :disabled="action.busy.value">Confirm return</button><button class="btn btn-secondary" type="button" :disabled="action.busy.value" @click="command=undefined">Cancel</button></div>
          </form>
          <form v-else-if="command==='record-payment' && legacyPayment(detail.value.value)" class="hr-stack" @submit.prevent="mutate('record-payment')">
            <p class="hr-muted">Only continue after verifying the payment was completed. This action does not send or transfer money.</p>
            <div class="hr-grid">
              <Field label="Payment date" for-id="payroll-payment-date" required><input id="payroll-payment-date" v-model="decision.paid_on" type="date" required /></Field>
              <Field label="Payment reference" for-id="payroll-payment-ref" required><input id="payroll-payment-ref" v-model.trim="decision.reference" maxlength="64" required /></Field>
            </div>
            <div class="hr-row"><button class="btn btn-primary" type="submit" :disabled="action.busy.value">Confirm external payment</button><button class="btn btn-secondary" type="button" :disabled="action.busy.value" @click="command=undefined">Cancel</button></div>
          </form>
        </template>
      </RecordState>
    </section>
  </div>
</template>
