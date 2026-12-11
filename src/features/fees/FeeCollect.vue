<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useSession } from '../../stores/session'
import RegistryField from '../registry/RegistryField.vue'
import RegistryDialog from '../registry/RegistryDialog.vue'
import FeeFeedback from './FeeFeedback.vue'
import FeeSelect from './FeeSelect.vue'
import FeePager from './FeePager.vue'
import FeeStudentPicker from './FeeStudentPicker.vue'
import FeeShifts from './FeeShifts.vue'
import { feeWrite, type FeePayment, type FeeStudent, type Invoice } from './api'
import { allocationPayload, parseRupees, pkr, retryKey, rupeeInput, safePdfPath, safePrintPath } from './model'
import { financeWriteUnconfirmed, protectUnconfirmedFinanceWrite, useFeeList, useWrite } from './state'

const session=useSession()
const canCollect=computed(()=>session.can('fees.collect'))
const canBank=computed(()=>session.can('fees.bank.record'))
const student=ref<FeeStudent|null>(null)
const unbilled=useFeeList<Invoice>('/fee-invoices',()=>({student_id:student.value?.id,balance_status:'outstanding'}),()=>Boolean(student.value))
const rows=ref<Record<number,{ invoice:Invoice; value:string }>>({})
const method=ref('cash')
const channel=ref('')
const bankRef=ref('')
const confirmed=ref(false)
const receipt=ref<FeePayment>()
const form=useWrite()
const review=useWrite()
const retry=retryKey(()=>crypto.randomUUID())
const unconfirmed=ref(false)
protectUnconfirmedFinanceWrite(()=>unconfirmed.value||form.busy.value)
const candidate=ref<{
 student_id:number;
 method:'cash'|'bank';
 bank_channel?:string; bank_reference?:string; confirmed?:boolean;
 amount_paisa:number; allocations:{invoice_id:number;amount_paisa:number}[]
}>()
const total=computed(()=>Object.values(rows.value).reduce((sum,row)=>sum+(parseRupees(row.value)||0),0))
const count=computed(()=>Object.values(rows.value).filter(row=>row.value.trim()).length)
function setAmount(invoice:Invoice,value:string) {
  if(value.trim()==='') delete rows.value[invoice.id]
  else rows.value[invoice.id]={ invoice, value }
}
watch([method,channel,bankRef],()=>{confirmed.value=false},{flush:'sync'})
watch(student,()=>{
 rows.value={}; receipt.value=undefined; candidate.value=undefined; retry.clear(); form.clear(); review.clear()
 channel.value=''; bankRef.value=''; confirmed.value=false
 unbilled.first()
})
function prepare() {
  void review.run(async()=>{
    if(!student.value||!canCollect.value) throw new Error('Choose a student first.')
    if(method.value!=='cash'&&method.value!=='bank') throw new Error('Choose the payment method.')
    if(method.value==='bank'&&(!canBank.value||!confirmed.value||!channel.value.trim()||!bankRef.value.trim())) throw new Error('Confirm the matched bank entry and enter its channel and reference.')
    const allocation=allocationPayload(Object.values(rows.value).map(row=>({id:row.invoice.id,entered:row.value,balance:row.invoice.balance_paisa})))
    form.clear()
    candidate.value={
      student_id:student.value.id,method:method.value,...allocation,
      ...(method.value==='bank'?{bank_channel:channel.value.trim(),bank_reference:bankRef.value.trim(),confirmed:true}:{})
    }
  })
}
function post() {
  const payload=candidate.value
  if(!payload) return
  void form.run(async()=>{
    try {
      receipt.value=await feeWrite<FeePayment>('/fee-payments',{...payload,client_key:retry.for(payload)})
    } catch (error) {
      if (financeWriteUnconfirmed(error)) unconfirmed.value=true
      throw error
    }
    unconfirmed.value=false
    candidate.value=undefined; rows.value={}; channel.value=''; bankRef.value=''; confirmed.value=false; retry.clear()
    void unbilled.load()
    return 'Payment recorded.'
  })
}
function reload() { void unbilled.load() }
const locked=computed(()=>Boolean(candidate.value)||form.busy.value)
</script>
<template>
  <div class="fee-stack">
    <FeeShifts v-if="canCollect" :key="receipt?.id||0" :disabled="locked" @updated="reload" />
    <section class="panel fee-panel fee-stack">
      <header><h2>Collect fees</h2><p class="fee-note">Record money already received. A payment can cover part of one invoice or be allocated across multiple invoices for the same student.</p></header>
      <p v-if="!canCollect" class="fee-note">Your role cannot post payments. Use Payment history to view posted receipts.</p>
      <template v-else>
        <FeeFeedback :success="form.success.value" :error="review.error.value" />
        <div v-if="receipt" class="fee-well fee-receipt-banner">
          <strong>Receipt {{ receipt.receipt_no }} · {{ pkr(receipt.amount_paisa) }}</strong>
          <a class="btn btn-secondary" :href="safePrintPath('payment',receipt.id)" target="_blank" rel="noopener">Print receipt</a>
          <a class="btn btn-secondary" :href="safePdfPath('receipt',receipt.id)">Download receipt PDF</a>
        </div>
        <FeeStudentPicker v-model="student" id="collect-student" :disabled="locked" />
        <form v-if="student" class="fee-stack" @submit.prevent="prepare">
          <FeeFeedback :error="unbilled.error.value" retry @retry="reload" />
          <p v-if="unbilled.busy.value" class="fee-note" role="status">Loading balances…</p>
          <p v-else-if="unbilled.value.value && !unbilled.value.value.data.length" class="fee-empty">No outstanding invoices.</p>
          <fieldset v-else-if="unbilled.value.value" class="registry-fieldset fee-allocation-list" :disabled="locked">
            <legend>Allocate by invoice</legend>
            <div v-for="invoice in unbilled.value.value.data" :key="invoice.id" class="fee-allocation-line">
              <div><strong>{{ invoice.invoice_no }} · {{ invoice.month }}</strong><br /><span class="fee-note">{{ invoice.class_name }} · Outstanding {{ pkr(invoice.balance_paisa) }}</span><br />
              <button type="button" class="text-link" :aria-label="'Use full balance for '+invoice.invoice_no" @click="setAmount(invoice,rupeeInput(invoice.balance_paisa))">Use full balance</button></div>
              <RegistryField :id="'allocate-'+invoice.id" :model-value="rows[invoice.id]?.value||''" :label="'Allocate to '+invoice.invoice_no+' (PKR)'" field="allocations" :max="14" @update:model-value="setAmount(invoice,$event)" />
            </div>
          </fieldset>
          <FeePager v-if="!locked" v-model="unbilled.page.value" :meta="unbilled.value.value?.meta" />
          <div v-if="count" class="fee-well fee-stack">
            <strong>{{ count }} {{ count===1?'invoice':'invoices' }} selected · {{ pkr(total) }}</strong>
            <ul class="registry-history">
              <li v-for="row in Object.values(rows)" :key="row.invoice.id">{{ row.invoice.invoice_no }} · {{ pkr(parseRupees(row.value)) }} <button class="text-link" type="button" :disabled="locked" :aria-label="'Clear allocation '+row.invoice.invoice_no" @click="setAmount(row.invoice,'')">Remove</button></li>
            </ul>
          </div>
          <div v-if="count||unbilled.value.value?.data.length" class="fee-fields">
            <FeeSelect id="payment-method" v-model="method" label="Payment method" :options="[{value:'cash',label:'Cash'},...(canBank?[{value:'bank',label:'Verified bank entry'}]:[])]" required :disabled="locked" />
            <p v-if="method==='cash'" class="fee-note">An open cash shift for today is required.</p>
            <template v-if="method==='bank'">
              <RegistryField id="payment-bank-channel" v-model="channel" label="Bank channel" field="bank_channel" :max="50" required :readonly="locked" />
              <RegistryField id="payment-bank-reference" v-model="bankRef" label="Verified bank reference" field="bank_reference" :max="80" required :readonly="locked" />
              <label class="fee-wide fee-check"><input v-model="confirmed" type="checkbox" :disabled="locked" required /> I matched this payment to a verified bank entry. This does not initiate any transfer.</label>
            </template>
            <div class="fee-wide"><button class="btn btn-primary" type="submit" :disabled="!count||locked">Review payment</button></div>
          </div>
        </form>
      </template>
    </section>
    <RegistryDialog :open="Boolean(candidate)" title="Confirm fee collection"  :busy="form.busy.value||unconfirmed" @close="candidate=undefined">
      <div v-if="candidate" class="fee-stack">
        <FeeFeedback :error="form.error.value" />
        <p>Record <strong>{{ pkr(candidate.amount_paisa) }}</strong> received by {{ candidate.method==='cash'?'cash':'verified bank entry' }} from <strong>{{ student?.name }}</strong>?</p>
        <ul class="registry-history" aria-label="Invoices to pay">
          <li v-for="line in candidate.allocations" :key="line.invoice_id">
            {{ rows[line.invoice_id]?.invoice.invoice_no }} · {{ rows[line.invoice_id]?.invoice.month }} · {{ pkr(line.amount_paisa) }}
          </li>
        </ul>
        <p v-if="unconfirmed" role="alert" class="fee-note"><strong>Payment status not confirmed.</strong> Retry this exact allocation on this screen. If you leave or reload, check Payment history before creating another payment.</p>
        <p v-else class="fee-note">This records funds already received. Check the selected invoices and amounts before posting.</p>
        <div><button class="btn btn-primary" type="button" :disabled="form.busy.value" @click="post">{{ form.busy.value?'Recording…':unconfirmed?'Retry the same payment':'Confirm and record payment' }}</button></div>
      </div>
    </RegistryDialog>
  </div>
</template>
