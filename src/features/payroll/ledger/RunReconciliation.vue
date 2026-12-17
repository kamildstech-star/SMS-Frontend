<script setup lang="ts">
import { computed,reactive,ref,watch } from 'vue'
import Alert from '../../../components/Alert.vue'
import Field from '../../../components/Field.vue'
import { useSession } from '../../../stores/session'
import RecordState from '../../hr/RecordState.vue'
import { fetchOptions,getData,useQuery } from '../../hr/shared'
import type { PayrollRun } from '../contracts'
import { parsePaisa,showPaisa,titleCase } from '../model'
import type { AdjustmentKind,PayrollAdjustment,PayrollAdvance,PayrollSettlement,RunLedger } from './contracts'
import { adjustmentLabels } from './model'
import LedgerTotals from './LedgerTotals.vue'
import { useLedgerWrite } from './write'
const props=defineProps<{run:PayrollRun}>()
const emit=defineEmits<{changed:[];close:[];unresolved:[value:boolean]}>()
const session=useSession()
const endpoint='/payroll/runs/'+props.run.id
const ledger=useQuery(signal=>getData<RunLedger>(endpoint+'/ledger',signal))
const advances=useQuery(signal=>fetchOptions<PayrollAdvance>('/payroll/advances',{staff_id:props.run.staff_id},signal),false)
const action=useLedgerWrite()
watch([action.busy,action.unresolved],([busy,unconfirmed])=>emit('unresolved',busy||unconfirmed),{flush:'sync'})
const inspected=ref(false)
const task=ref<'adjustment'|'settlement'|'decision'>()
const adjustment=reactive<{kind:AdjustmentKind|'';advance?:number;amount:string;reason:string}>({kind:'',amount:'',reason:''})
const settlement=reactive({amount:'',date:'',reference:''})
const review=ref<{row:PayrollAdjustment;decision:'approve'|'reject'|'';reason:string}>()
const readyAdvances=computed(()=>advances.value.value?.filter(row=>row.outstanding_paisa>0)??[])
function cancel() {
  if (action.unresolved.value) return
  task.value=undefined
  action.discard()
}
function open(kind:'adjustment'|'settlement') {
  if (action.busy.value || action.unresolved.value) return
  cancel()
  task.value=kind
  Object.assign(adjustment,{kind:'',advance:undefined,amount:'',reason:''})
  Object.assign(settlement,{amount:'',date:'',reference:''})
}
function chooseAdjustment() {
  adjustment.advance=undefined
  advances.reset()
  if (adjustment.kind==='advance_recovery') void advances.load()
}
function decide(row:PayrollAdjustment) {
  if (action.busy.value || action.unresolved.value) return
  cancel()
  task.value='decision'
  review.value={row,decision:'',reason:''}
}
async function refresh() {
  await ledger.load()
  emit('changed')
}
async function inspect() {
  await refresh()
  inspected.value=!!ledger.value.value && !ledger.error.value
}
function discardAfterInspect() {
  if (!inspected.value || !window.confirm('Discard the pending form after checking the existing transaction or adjustment?')) return
  inspected.value=false
  action.discard()
  cancel()
}
async function requestAdjustment() {
  const kind=adjustment.kind
  if (!kind || !session.can('payroll.adjustment.request')) return
  if (!action.unresolved.value && !window.confirm('Send this adjustment for separate review? It does not edit the original payroll.')) return
  inspected.value=false
  await action.run(async()=>{
    if (kind==='advance_recovery' && !adjustment.advance) throw new Error('Select the recorded salary advance to recover.')
    await action.post<PayrollAdjustment>(endpoint+'/adjustments',{
      kind,amount_paisa:parsePaisa(adjustment.amount),reason:adjustment.reason.trim(),
      ...(kind==='advance_recovery'?{advance_id:adjustment.advance}:{}),
    })
    task.value=undefined
    await refresh()
  },'Adjustment sent for independent review.')
}
async function actOnReview() {
  const current=review.value
  if (!session.can('payroll.adjustment.approve') || !current?.decision) return
  if (!window.confirm(current.decision==='approve'?'Approve this adjustment without editing the original payroll?':'Reject this payroll adjustment?')) return
  const success=await action.run(async()=>{
    await action.post<PayrollAdjustment>('/payroll/adjustments/'+current.row.id+'/decision',{decision:current.decision,reason:current.reason.trim()},false)
    task.value=undefined
    review.value=undefined
    await refresh()
  },'Adjustment review saved.')
  if (!success) {
    await refresh()
    if (ledger.value.value?.adjustments.find(row=>row.id===current.row.id)?.status!=='pending') {
      task.value=undefined
      review.value=undefined
    }
  }
}
async function recordSettlement() {
  if (!session.can('payroll.record-payment')) return
  if (!action.unresolved.value && !window.confirm('Record this completed payment as external evidence? The system will not move money.')) return
  inspected.value=false
  await action.run(async()=>{
    const amount=parsePaisa(settlement.amount)
    if (!action.unresolved.value && (ledger.value.value?.outstanding_paisa??0) < amount) throw new Error('Amount cannot exceed the current outstanding payable.')
    await action.post<PayrollSettlement>(endpoint+'/settlements',{
      amount_paisa:amount,paid_on:settlement.date,reference:settlement.reference.trim(),
    })
    task.value=undefined
    await refresh()
  },'Settlement entry saved.')
}
function close() {
  if (!action.unresolved.value && !action.busy.value) emit('close')
}
</script>
<template>
  <section class="panel hr-card hr-stack" aria-label="Finalized payroll reconciliation">
    <div class="hr-row hr-row-spread"><div><h2>Reconcile finalized payroll</h2><p class="hr-muted">{{ run.staff_name }} · {{ run.employee_no }} · {{ run.month }}</p></div>
      <button class="btn btn-secondary btn-small" type="button" :disabled="action.busy.value || action.unresolved.value" @click="close">Close reconciliation</button>
    </div>
    <Alert v-if="action.error.value">{{ action.error.value }}</Alert>
    <Alert v-if="action.notice.value" kind="success">{{ action.notice.value }}</Alert>
    <Alert v-if="action.unresolved.value" kind="info">The result was not confirmed. Retry the same entry, or check this ledger before discarding the pending entry.</Alert>
    <RecordState :loading="ledger.loading.value" :error="ledger.error.value" @retry="ledger.load">
      <template v-if="ledger.value.value">
        <LedgerTotals :record="ledger.value.value" />
        <p v-if="ledger.value.value.credit_paisa>0" class="hr-muted">This employee and month have a reconciliation credit. Do not silently apply it to another period or employee.</p>
        <p v-if="ledger.value.value.legacy_cash_paid_paisa>0" class="hr-muted">Previously recorded salary payment: {{ showPaisa(ledger.value.value.legacy_cash_paid_paisa) }}. New settlement entries are tracked separately.</p>
        <div class="hr-row">
          <button v-if="session.can('payroll.adjustment.request')" class="btn btn-primary" type="button" :disabled="action.busy.value || action.unresolved.value" @click="open('adjustment')">Request payroll adjustment</button>
          <button v-if="session.can('payroll.record-payment') && ledger.value.value.outstanding_paisa>0" class="btn btn-secondary" type="button" :disabled="action.busy.value || action.unresolved.value" @click="open('settlement')">Record payroll settlement</button>
          <button v-if="!action.unresolved.value" class="btn btn-secondary btn-small" type="button" :disabled="action.busy.value" @click="refresh">Refresh reconciliation</button>
        </div>
        <form v-if="task==='adjustment'" class="hr-stack" @submit.prevent="requestAdjustment">
          <fieldset class="hr-stack" :disabled="action.busy.value">
            <legend class="section-title">Request finalized payroll adjustment</legend>
            <div class="hr-grid">
              <Field label="Adjustment type" for-id="adjustment-kind" required><select id="adjustment-kind" v-model="adjustment.kind" required :disabled="action.unresolved.value" @change="chooseAdjustment">
                <option disabled value="">Choose a type</option><option v-for="[key,label] in Object.entries(adjustmentLabels)" :key="key" :value="key">{{ label }}</option>
              </select></Field>
              <Field label="Adjustment amount (PKR)" for-id="adjustment-amount" required><input id="adjustment-amount" v-model="adjustment.amount" inputmode="decimal" maxlength="13" :readonly="action.unresolved.value" required /></Field>
            </div>
            <template v-if="adjustment.kind==='advance_recovery'">
              <Field label="Recorded advance to recover" for-id="adjustment-advance" required :error="advances.error.value" :hint="advances.loading.value?'Loading advances…':undefined">
                <template #default="{description}">
                  <select id="adjustment-advance" v-model="adjustment.advance" :aria-describedby="description" :disabled="advances.loading.value || action.unresolved.value" required>
                    <option :value="undefined">Select a recorded advance</option>
                    <option v-for="row in readyAdvances" :key="row.id" :value="row.id">{{ row.reference }} · {{ row.disbursed_on }} · {{ showPaisa(row.outstanding_paisa) }} remaining</option>
                  </select>
                </template>
              </Field>
              <p v-if="!advances.loading.value && !readyAdvances.length && !advances.error.value" class="hr-muted">This employee has no recorded advance with a remaining balance.</p>
            </template>
            <Field label="Adjustment reason" for-id="adjustment-reason" required><textarea id="adjustment-reason" v-model.trim="adjustment.reason" minlength="3" maxlength="500" :readonly="action.unresolved.value" required /></Field>
            <div class="hr-row">
              <button type="submit" class="btn btn-primary">{{ action.unresolved.value?'Retry same adjustment':'Submit adjustment request' }}</button>
              <button v-if="!action.unresolved.value" type="button" class="btn btn-secondary" @click="cancel">Cancel</button>
            </div>
          </fieldset>
        </form>
        <form v-if="task==='settlement'" class="hr-stack" @submit.prevent="recordSettlement">
          <fieldset class="hr-stack" :disabled="action.busy.value">
            <legend class="section-title">Record completed settlement</legend>
            <p class="hr-muted">Record only money already paid, for this employee and this payroll run. Partial payments remain visible and an outstanding balance can be settled separately.</p>
            <div class="hr-grid hr-grid-wide">
              <Field label="Settlement amount (PKR)" for-id="settlement-amount" required><input id="settlement-amount" v-model="settlement.amount" inputmode="decimal" maxlength="13" :readonly="action.unresolved.value" required /></Field>
              <Field label="Settlement paid on" for-id="settlement-date" required><input id="settlement-date" v-model="settlement.date" type="date" :readonly="action.unresolved.value" required /></Field>
              <Field label="Settlement evidence reference" for-id="settlement-reference" required><input id="settlement-reference" v-model.trim="settlement.reference" maxlength="64" :readonly="action.unresolved.value" required /></Field>
            </div>
            <div class="hr-row">
              <button type="submit" class="btn btn-primary">{{ action.unresolved.value?'Retry same settlement':'Confirm completed settlement' }}</button>
              <button v-if="!action.unresolved.value" type="button" class="btn btn-secondary" @click="cancel">Cancel</button>
            </div>
          </fieldset>
        </form>
        <div v-if="action.unresolved.value" class="hr-row">
          <button class="btn btn-secondary" type="button" :disabled="action.busy.value" @click="inspect">Check latest reconciliation</button>
          <button v-if="inspected" class="btn btn-secondary" type="button" :disabled="action.busy.value" @click="discardAfterInspect">Discard pending form after checking</button>
        </div>
        <form v-if="task==='decision' && review" class="hr-stack" @submit.prevent="actOnReview">
          <fieldset class="hr-stack" :disabled="action.busy.value">
            <legend class="section-title">Review payroll adjustment</legend>
            <p>{{ adjustmentLabels[review.row.kind] }}: {{ showPaisa(review.row.amount_paisa) }}. {{ review.row.reason }}</p>
            <p class="hr-muted">A different authorized account must review the request.</p>
            <Field label="Adjustment decision" for-id="adjustment-decision" required><select id="adjustment-decision" v-model="review.decision" required><option disabled value="">Choose a decision</option><option value="approve">Approve</option><option value="reject">Reject</option></select></Field>
            <Field label="Adjustment decision reason" for-id="adjustment-decision-reason" required><textarea id="adjustment-decision-reason" v-model.trim="review.reason" minlength="3" maxlength="500" required /></Field>
            <div class="hr-row"><button type="submit" class="btn btn-primary">Save adjustment decision</button><button type="button" class="btn btn-secondary" @click="cancel">Cancel</button></div>
          </fieldset>
        </form>
        <h3>Requested and decided adjustments</h3>
        <p v-if="!ledger.value.value.adjustments.length" class="hr-muted">No adjustments for this payroll run.</p>
        <div v-else class="hr-scroll" tabindex="0" role="region" aria-label="Adjustment entries">
          <table class="hr-table"><thead><tr><th scope="col">Type</th><th scope="col">Amount</th><th scope="col">Status</th><th scope="col">Evidence and decision</th><th v-if="session.can('payroll.adjustment.approve')" scope="col">Review</th></tr></thead>
            <tbody><tr v-for="row in ledger.value.value.adjustments" :key="row.id">
              <th scope="row">{{ adjustmentLabels[row.kind] }}<p v-if="row.advance_id" class="hr-meta">Advance #{{ row.advance_id }}</p></th><td>{{ showPaisa(row.amount_paisa) }}</td>
              <td><span class="hr-chip" :data-status="row.status">{{ titleCase(row.status) }}</span></td>
              <td>{{ row.reason }}<p class="hr-meta">Requested {{ row.requested_on }}</p><p v-if="row.decision_reason" class="hr-meta">{{ row.decided_on }} · {{ row.decision_reason }}</p></td>
              <td v-if="session.can('payroll.adjustment.approve')"><button v-if="row.status==='pending'" type="button" class="btn btn-secondary btn-small" :aria-label="'Review '+adjustmentLabels[row.kind]" :disabled="action.busy.value || action.unresolved.value" @click="decide(row)">Review</button></td>
            </tr></tbody>
          </table>
        </div>
        <h3>Recorded settlement entries</h3>
        <p v-if="!ledger.value.value.settlements.length" class="hr-muted">No new settlement entries for this payroll run.</p>
        <div v-else class="hr-scroll" tabindex="0" role="region" aria-label="Settlement entries">
          <table class="hr-table"><thead><tr><th scope="col">Reference</th><th scope="col">Paid date</th><th scope="col">Amount</th></tr></thead>
            <tbody><tr v-for="row in ledger.value.value.settlements" :key="row.id"><th scope="row">{{ row.reference }}</th><td>{{ row.paid_on }}</td><td>{{ showPaisa(row.amount_paisa) }}</td></tr></tbody>
          </table>
        </div>
      </template>
    </RecordState>
  </section>
</template>
