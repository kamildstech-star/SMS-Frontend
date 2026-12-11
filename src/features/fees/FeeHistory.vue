<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useSession } from '../../stores/session'
import RegistryField from '../registry/RegistryField.vue'
import RegistryDialog from '../registry/RegistryDialog.vue'
import FeeFeedback from './FeeFeedback.vue'
import FeePager from './FeePager.vue'
import FeeStudentPicker from './FeeStudentPicker.vue'
import { feeGet, feeWrite, type FeeAdjustment, type FeePayment, type FeeRefund, type FeeStudent, type Invoice } from './api'
import { labelOf, parseRupees, pkr, positivePaisa, retryKey, safePrintPath, validId } from './model'
import { useFeeList, useRead, useWrite } from './state'

const props=defineProps<{mode:'payments'|'corrections'}>()
const session=useSession()
const person=ref<FeeStudent|null>(null)
const date=ref('')
const dateFilter=ref('')
const paymentRows=useFeeList<FeePayment>('/fee-payments',()=>({date:dateFilter.value,student_id:person.value?.id}),()=>props.mode==='payments')
const paymentId=ref<number>()
const activePayment=useRead<FeePayment>(signal=>feeGet('/fee-payments/'+paymentId.value,{},signal),false)
const paymentEdit=ref<'refund'|'reverse'>()
const paymentReason=ref('')
const refundAmount=ref('')
const payAction=useWrite()
const payKeys=retryKey(()=>crypto.randomUUID())
const mayRefund=computed(()=>session.can('fees.refunds.request'))
const mayReverse=computed(()=>session.can('fees.reverse'))
const mayAdjust=computed(()=>session.can('fees.adjust'))
const refundRows=useFeeList<FeeRefund>('/fee-refunds',()=>({}),()=>props.mode==='corrections')
const refundRecord=ref<FeeRefund>()
const refundOperation=ref<'approve'|'reject'|'settle'>()
const refundReason=ref('')
const settlementRef=ref('')
const refundWrite=useWrite()
const refundKeys=retryKey(()=>crypto.randomUUID())

watch(person,()=>paymentRows.first())
function filter() { dateFilter.value=date.value; paymentRows.first() }
function openPayment(id:number) {
  paymentId.value=id
  resetPayEdit()
  void activePayment.load()
}
function resetPayEdit() { paymentEdit.value=undefined; payAction.clear(); payKeys.clear(); paymentReason.value='';refundAmount.value='' }
function closePayment() { paymentId.value=undefined;activePayment.reset();resetPayEdit() }
function recordPaymentAction() {
  const target=activePayment.value.value
  if(!target||!paymentEdit.value) return
  const action=paymentEdit.value
  void payAction.run(async()=>{
    const reason=paymentReason.value.trim()
    if(!reason) throw new Error('Enter a reason.')
    if(action==='refund') {
      const payload={payment_id:target.id,amount_paisa:positivePaisa(refundAmount.value,'Refund amount'),reason}
      await feeWrite('/fee-refunds',{...payload,client_key:payKeys.for(payload)})
    } else {
      const payload={payment_id:target.id,reason}
      await feeWrite('/fee-payments/'+target.id+'/reverse',{reason,client_key:payKeys.for(payload)})
    }
    payKeys.clear(); paymentEdit.value=undefined; paymentReason.value=''; refundAmount.value=''
    void activePayment.load(); void paymentRows.load()
    return action==='refund'?'Refund requested; no funds were moved.':'Payment correction recorded.'
  })
}
function askRefund(row:FeeRefund,op:'approve'|'reject'|'settle') {
  refundRecord.value=row;refundOperation.value=op;refundReason.value='';settlementRef.value='';refundWrite.clear();refundKeys.clear()
}
function clearRefund() { refundRecord.value=undefined;refundOperation.value=undefined;refundWrite.clear();refundKeys.clear() }
function refundAction() {
  const row=refundRecord.value, op=refundOperation.value
  if(!row||!op) return
  void refundWrite.run(async()=>{
    if(op==='settle'&&!settlementRef.value.trim()) throw new Error('Enter the verified settlement reference.')
    if(op==='reject'&&!refundReason.value.trim()) throw new Error('Enter a rejection reason.')
    const payload=op==='reject'?{reason:refundReason.value.trim()}:
      op==='settle'?{settlement_reference:settlementRef.value.trim(),client_key:refundKeys.for({refund_id:row.id,settlement_reference:settlementRef.value.trim()})}:{}
    await feeWrite('/fee-refunds/'+row.id+'/'+op,payload)
    refundRecord.value=undefined; refundOperation.value=undefined;refundKeys.clear()
    void refundRows.load()
    return op==='approve'?'Refund approved, awaiting external settlement.':op==='reject'?'Refund rejected.':'Verified refund settlement recorded.'
  })
}

const adjustedStudent=ref<FeeStudent|null>(null)
const invoiceRows=useFeeList<Invoice>('/fee-invoices',()=>({student_id:adjustedStudent.value?.id}),()=>props.mode==='corrections'&&Boolean(adjustedStudent.value))
const adjustmentInvoice=ref<number>()
const adjustmentDetail=useRead<Invoice>(signal=>feeGet('/fee-invoices/'+adjustmentInvoice.value,{},signal),false)
const adjustments=useFeeList<FeeAdjustment>('/fee-adjustments',()=>({invoice_id:adjustmentInvoice.value}),()=>Boolean(adjustmentInvoice.value))
const adjustAmount=ref('')
const adjustReason=ref('')
const adjustAction=useWrite()
const adjustKeys=retryKey(()=>crypto.randomUUID())
watch(adjustedStudent,()=>{adjustmentInvoice.value=undefined;invoiceRows.first();adjustmentDetail.reset();adjustments.first()})
function chooseInvoice(id:number) {
  adjustmentInvoice.value=id
  adjustAmount.value=''; adjustReason.value='';adjustAction.clear(); adjustKeys.clear()
  void adjustmentDetail.load(); adjustments.first()
}
function adjust() {
  const id=adjustmentInvoice.value
  if(!id) return
  void adjustAction.run(async()=>{
    const amount=parseRupees(adjustAmount.value,true)
    if(amount===null||amount===0) throw new Error('Enter a nonzero PKR adjustment. Use a minus sign for a deduction.')
    const reason=adjustReason.value.trim()
    if(!reason) throw new Error('Enter an adjustment reason.')
    const payload={invoice_id:id,amount_paisa:amount,reason}
    await feeWrite('/fee-adjustments',{...payload,client_key:adjustKeys.for(payload)})
    adjustKeys.clear(); adjustAmount.value=''; adjustReason.value=''
    void adjustmentDetail.load(); void adjustments.load();void invoiceRows.load()
    return 'Invoice adjustment posted.'
  })
}
</script>
<template>
  <div class="fee-stack">
    <section v-if="mode==='payments'" class="panel fee-panel fee-stack">
      <header><h2>Payment history</h2><p class="fee-note">Find posted receipts. Corrections leave the original payment intact. Refund requests require approval and a separately recorded settlement.</p></header>
      <FeeStudentPicker v-model="person" id="history-student" />
      <form class="fee-toolbar" @submit.prevent="filter">
        <RegistryField id="payment-history-date" v-model="date" label="Business date" field="date" type="date" />
        <button type="submit" class="btn btn-secondary">Apply date filter</button>
      </form>
      <FeeFeedback :error="paymentRows.error.value" retry @retry="paymentRows.load" />
      <p v-if="paymentRows.busy.value" class="fee-note" role="status">Loading payments…</p>
      <p v-else-if="paymentRows.value.value&&!paymentRows.value.value.data.length" class="fee-empty">No payments match these filters.</p>
      <div v-else-if="paymentRows.value.value" class="fee-scroll" role="region" tabindex="0" aria-label="Payment history table">
        <table class="fee-table">
          <thead><tr><th scope="col">Receipt</th><th scope="col">Student</th><th scope="col">Date / method</th><th scope="col">Received</th><th scope="col">Reversed</th><th scope="col">Actions</th></tr></thead>
          <tbody>
            <tr v-for="row in paymentRows.value.value.data" :key="row.id">
              <td>{{ row.receipt_no }}</td><td>{{ row.student_name||'Student #'+row.student_id }}<br /><span class="fee-note">{{ row.admission_no }}</span></td>
              <td>{{ row.business_date }}<br />{{ row.method==='bank'?'Verified bank':'Cash' }}</td><td class="money">{{ pkr(row.amount_paisa) }}</td><td class="money">{{ pkr(row.reversed_paisa||0) }}</td>
              <td><div class="fee-actions"><button class="text-link" type="button" :aria-label="'Details for receipt '+row.receipt_no" @click="openPayment(row.id)">Details</button><a class="text-link" :href="safePrintPath('payment',row.id)" target="_blank" rel="noopener">Receipt</a></div></td>
            </tr>
          </tbody>
        </table>
      </div>
      <FeePager v-model="paymentRows.page.value" :meta="paymentRows.value.value?.meta" />
    </section>

    <template v-if="mode==='corrections'">
      <section class="panel fee-panel fee-stack">
        <header><h2>Refund approvals &amp; settlement</h2><p class="fee-note">Start a refund from Payment history. The requester cannot approve their own request. Recording settlement here never moves actual funds.</p></header>
        <div><RouterLink class="btn btn-secondary" :to="{name:'fees',query:{view:'payments'}}">Open payment history</RouterLink></div>
        <FeeFeedback :error="refundRows.error.value" retry @retry="refundRows.load" />
        <FeeFeedback v-if="!refundRecord" :success="refundWrite.success.value" />
        <p v-if="refundRows.busy.value" class="fee-note" role="status">Loading refunds…</p>
        <p v-else-if="refundRows.value.value && !refundRows.value.value.data.length" class="fee-empty">No refund requests.</p>
        <div v-else-if="refundRows.value.value" class="fee-scroll" role="region" tabindex="0" aria-label="Refund requests">
          <table class="fee-table">
            <thead><tr><th scope="col">Payment / amount</th><th scope="col">Reason</th><th scope="col">Status</th><th scope="col">Action</th></tr></thead>
            <tbody>
              <tr v-for="row in refundRows.value.value.data" :key="row.id">
                <td>{{ row.receipt_no || 'Payment #'+row.payment_id }}<br /><span class="money">{{ pkr(row.amount_paisa) }}</span></td><td>{{ row.reason }}</td><td>{{ labelOf(row.status) }}</td>
                <td><div class="fee-actions">
                  <template v-if="row.status==='requested'&&session.can('fees.refunds.approve')&&row.requested_by!==session.user?.id">
                    <button class="btn btn-small btn-secondary" type="button" @click="askRefund(row,'approve')">Approve</button>
                    <button class="btn btn-small btn-secondary" type="button" @click="askRefund(row,'reject')">Reject</button>
                  </template>
                  <button v-else-if="row.status==='approved'&&session.can('fees.refunds.settle')" type="button" class="btn btn-small btn-secondary" @click="askRefund(row,'settle')">Record settlement</button>
                  <span v-else-if="row.status==='requested'&&row.requested_by===session.user?.id" class="fee-note">Awaiting another authorized staff member</span>
                  <span v-else-if="row.settlement_reference" class="fee-note">{{ row.settlement_reference }}</span>
                </div></td>
              </tr>
            </tbody>
          </table>
        </div>
        <FeePager v-model="refundRows.page.value" :meta="refundRows.value.value?.meta" />
      </section>
      <section class="panel fee-panel fee-stack">
        <header><h2>Invoice adjustments</h2><p class="fee-note">Choose a posted invoice and enter a signed adjustment. A deduction cannot reduce the payable total below already allocated funds.</p></header>
        <FeeStudentPicker v-model="adjustedStudent" id="adjust-student" :disabled="adjustAction.busy.value" />
        <FeeFeedback :error="invoiceRows.error.value" retry @retry="invoiceRows.load" />
        <p v-if="invoiceRows.busy.value" class="fee-note" role="status">Loading invoices…</p>
        <p v-else-if="invoiceRows.value.value&&!invoiceRows.value.value.data.length" class="fee-empty">No posted invoices for this student.</p>
        <ul v-else-if="invoiceRows.value.value" class="registry-history"><li v-for="row in invoiceRows.value.value.data" :key="row.id"><button class="text-link" type="button" :disabled="adjustAction.busy.value" @click="chooseInvoice(row.id)">{{ row.invoice_no }} · {{ row.month }}</button> · {{ pkr(row.balance_paisa) }} outstanding</li></ul>
        <FeePager v-model="invoiceRows.page.value" :meta="invoiceRows.value.value?.meta" />
        <FeeFeedback :error="adjustmentDetail.error.value" retry @retry="adjustmentDetail.load" />
        <template v-if="adjustmentDetail.value.value">
          <h3>{{ adjustmentDetail.value.value.invoice_no }} · {{ pkr(adjustmentDetail.value.value.balance_paisa) }} outstanding</h3>
          <FeeFeedback :error="adjustAction.error.value" :success="adjustAction.success.value" />
          <form v-if="mayAdjust" class="fee-fields" @submit.prevent="adjust">
            <RegistryField id="adjustment-amount" v-model="adjustAmount" label="Signed adjustment (PKR)" field="amount_paisa" :max="15" hint="Use a minus sign for a deduction; e.g. -250.00." required :readonly="adjustAction.busy.value" />
            <RegistryField id="adjustment-reason" v-model="adjustReason" label="Adjustment reason" field="reason" :max="500" required :readonly="adjustAction.busy.value" />
            <div class="fee-wide"><button class="btn btn-primary" type="submit" :disabled="adjustAction.busy.value">Post adjustment</button></div>
          </form>
          <FeeFeedback :error="adjustments.error.value" retry @retry="adjustments.load" />
          <p v-if="adjustments.busy.value" class="fee-note" role="status">Loading adjustment history…</p>
          <p v-else-if="adjustments.value.value&&!adjustments.value.value.data.length" class="fee-empty">No adjustments for this invoice.</p>
          <ul v-else-if="adjustments.value.value" class="registry-history"><li v-for="row in adjustments.value.value.data" :key="row.id"><strong>{{ pkr(row.amount_paisa) }}</strong> · {{ labelOf(row.kind) }}<p v-if="row.reason" class="fee-note">{{ row.reason }}</p></li></ul>
          <FeePager v-model="adjustments.page.value" :meta="adjustments.value.value?.meta" />
        </template>
      </section>
    </template>

    <RegistryDialog :open="paymentId!==undefined" title="Posted payment" :busy="payAction.busy.value" @close="closePayment">
      <div class="fee-stack">
        <FeeFeedback :error="activePayment.error.value" retry @retry="activePayment.load" />
        <FeeFeedback :error="payAction.error.value" :success="payAction.success.value" />
        <p v-if="activePayment.busy.value" class="fee-note" role="status">Loading payment…</p>
        <template v-if="activePayment.value.value">
          <h3>{{ activePayment.value.value.receipt_no }} · {{ pkr(activePayment.value.value.amount_paisa) }}</h3>
          <p class="fee-note">{{ activePayment.value.value.business_date }} · {{ activePayment.value.value.method==='bank'?'Verified bank':'Cash' }} · Reversed {{ pkr(activePayment.value.value.reversed_paisa||0) }}</p>
          <ul class="registry-history"><li v-for="line in activePayment.value.value.allocations" :key="line.id">{{ line.invoice_no||'Invoice #'+line.invoice_id }} · {{ pkr(line.amount_paisa) }} <span v-if="line.reversed_paisa" class="fee-note">({{ pkr(line.reversed_paisa) }} reversed)</span></li></ul>
          <div class="fee-actions">
            <a class="btn btn-secondary" :href="safePrintPath('payment',activePayment.value.value.id)" target="_blank" rel="noopener">Open printable receipt</a>
            <template v-if="(activePayment.value.value.reversed_paisa||0)<activePayment.value.value.amount_paisa && !paymentEdit">
              <button v-if="mayRefund" class="btn btn-secondary" type="button" @click="paymentEdit='refund';payAction.clear()">Request refund</button>
              <button v-if="mayReverse" class="btn btn-secondary" type="button" @click="paymentEdit='reverse';payAction.clear()">Reverse remaining posting</button>
            </template>
          </div>
          <form v-if="paymentEdit" class="fee-well fee-stack" @submit.prevent="recordPaymentAction">
            <p v-if="paymentEdit==='reverse'" class="fee-note">Reverse the remaining {{ pkr(activePayment.value.value.amount_paisa-(activePayment.value.value.reversed_paisa||0)) }} of this posting as a bookkeeping correction. This is not a refund.</p>
            <RegistryField v-if="paymentEdit==='refund'" id="refund-amount" v-model="refundAmount" label="Refund amount (PKR)" field="amount_paisa" :max="14" required :readonly="payAction.busy.value" />
            <RegistryField id="finance-payment-reason" v-model="paymentReason" label="Reason" field="reason" type="textarea" :max="500" required :readonly="payAction.busy.value" />
            <div class="fee-actions">
              <button type="submit" class="btn btn-primary" :disabled="payAction.busy.value">{{ paymentEdit==='refund'?'Submit refund request':'Confirm reversal' }}</button>
              <button type="button" class="btn btn-secondary" :disabled="payAction.busy.value" @click="resetPayEdit">Cancel</button>
            </div>
          </form>
        </template>
      </div>
    </RegistryDialog>

    <RegistryDialog :open="Boolean(refundRecord)" :title="refundOperation==='settle'?'Record external settlement':refundOperation==='reject'?'Reject refund':'Approve refund'" :busy="refundWrite.busy.value" @close="clearRefund">
      <form v-if="refundRecord" class="fee-stack" @submit.prevent="refundAction">
        <FeeFeedback :error="refundWrite.error.value" />
        <p>{{ pkr(refundRecord.amount_paisa) }} against {{ refundRecord.receipt_no || 'payment #'+refundRecord.payment_id }}.</p>
        <p v-if="refundOperation==='settle'" class="fee-note">Confirm the funds were already returned outside this system. This action only records the settlement.</p>
        <p v-else-if="refundOperation==='approve'" class="fee-note">Approval allows separately authorized settlement recording; it does not return funds.</p>
        <RegistryField v-if="refundOperation==='reject'" id="refund-reject-reason" v-model="refundReason" label="Rejection reason" field="reason" :max="500" required />
        <RegistryField v-if="refundOperation==='settle'" id="refund-settlement-reference" v-model="settlementRef" label="Verified settlement reference" field="settlement_reference" :max="100" required />
        <div><button type="submit" class="btn btn-primary" :disabled="refundWrite.busy.value">{{ refundOperation==='settle'?'Confirm settlement record':refundOperation==='reject'?'Confirm rejection':'Confirm approval' }}</button></div>
      </form>
    </RegistryDialog>
  </div>
</template>
