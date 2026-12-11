<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import { useSession } from '../../stores/session'
import RegistryField from '../registry/RegistryField.vue'
import RegistryDialog from '../registry/RegistryDialog.vue'
import FeeFeedback from './FeeFeedback.vue'
import FeeSelect from './FeeSelect.vue'
import FeePager from './FeePager.vue'
import { feeGet, feeWrite, type FeeOptions, type Invoice, type Filters } from './api'
import { pkr, safePdfPath, safePrintPath, validId } from './model'
import { useFeeList, useRead, useWrite } from './state'

const route=useRoute()
const session=useSession()
const canLate=computed(()=>session.can('fees.generate'))
const context=useRead<FeeOptions>(signal=>feeGet('/fees/options',{},signal))
const year=ref(typeof route.query.year==='string'&&validId(route.query.year)?route.query.year:'')
const month=ref(typeof route.query.month==='string'&&/^\d{4}-\d{2}$/.test(route.query.month)?route.query.month:'')
const q=ref('')
const status=ref('')
const applied=ref<Filters>({year_id:year.value,month:month.value})
const ledger=useFeeList<Invoice>('/fee-invoices',()=>applied.value)
const years=computed(()=> (context.value.value?.years||[]).map(y=>({value:String(y.id),label:y.name})))
function filter() { applied.value={year_id:year.value,month:month.value,q:q.value.trim(),balance_status:status.value}; ledger.first() }
const invoiceId=ref<number>()
const detail=useRead<Invoice>(signal=>feeGet('/fee-invoices/'+invoiceId.value,{},signal),false)
const late=useWrite()
const confirmLate=ref(false)
function open(id:number) {
  invoiceId.value=id; late.clear(); confirmLate.value=false; void detail.load()
}
function close() {
  invoiceId.value=undefined; confirmLate.value=false; detail.reset()
}
const lateAvailable=computed(()=>{
  const row=detail.value.value
  const today=context.value.value?.today
  return row&&today&&canLate.value&&!row.late_applied&&row.balance_paisa>0&&row.late_fee_paisa>0&&row.due_on<today
})
function applyLate() {
  const id=invoiceId.value
  if(!id||!lateAvailable.value) return
  void late.run(async()=>{
    await feeWrite('/fee-invoices/'+id+'/late-fee',{})
    confirmLate.value=false; void detail.load(); void ledger.load()
    return 'Late charge posted.'
  })
}
</script>
<template>
  <section class="panel fee-panel fee-stack">
    <header><h2>Fee challans</h2><p class="fee-note">Search issued invoices, see current balances, and open a private printable challan.</p></header>
    <FeeFeedback :error="context.error.value" retry @retry="context.load" />
    <form class="fee-toolbar" @submit.prevent="filter">
      <RegistryField id="fee-invoice-q" v-model="q" label="Search invoices" field="q" :max="100" hint="Student, admission number or invoice." />
      <FeeSelect id="fee-invoice-year" v-model="year" label="Academic year" :options="years" blank="All years" />
      <RegistryField id="fee-invoice-month" v-model="month" label="Billing month" field="month" type="month" />
      <FeeSelect id="fee-invoice-status" v-model="status" label="Balance status" blank="All balances" :options="[{value:'outstanding',label:'Outstanding'},{value:'paid',label:'Paid'}]" />
      <button type="submit" class="btn btn-primary">Apply filters</button>
    </form>
    <FeeFeedback :error="ledger.error.value" retry @retry="ledger.load" />
    <p v-if="ledger.busy.value" class="fee-note" role="status">Loading challans…</p>
    <p v-else-if="ledger.value.value && !ledger.value.value.data.length" class="fee-empty">No issued invoices match these filters.</p>
    <div v-else-if="ledger.value.value" class="fee-scroll" tabindex="0" role="region" aria-label="Fee challans">
      <table class="fee-table">
        <thead><tr><th scope="col">Invoice</th><th scope="col">Student</th><th scope="col">Month</th><th scope="col">Due</th><th scope="col">Outstanding</th><th scope="col">Actions</th></tr></thead>
        <tbody>
          <tr v-for="row in ledger.value.value.data" :key="row.id">
            <td>{{ row.invoice_no }}</td><td>{{ row.student_name }}<br /><span class="fee-note">{{ row.admission_no }} · {{ row.class_name }}</span></td><td>{{ row.month }}</td><td>{{ row.due_on }}</td><td class="money">{{ pkr(row.balance_paisa) }}</td>
            <td><div class="fee-actions"><button class="text-link" type="button" :aria-label="'Details for '+row.invoice_no" @click="open(row.id)">Details</button><a class="text-link" :aria-label="'Print challan for '+row.invoice_no+' in new tab'" :href="safePrintPath('invoice',row.id)" target="_blank" rel="noopener">Print challan</a></div></td>
          </tr>
        </tbody>
      </table>
    </div>
    <FeePager v-model="ledger.page.value" :meta="ledger.value.value?.meta" />
    <RegistryDialog :open="invoiceId!==undefined" title="Invoice details" :busy="late.busy.value" @close="close">
      <div class="fee-stack">
        <FeeFeedback :error="detail.error.value" retry @retry="detail.load" />
        <FeeFeedback :error="late.error.value" :success="late.success.value" />
        <p v-if="detail.busy.value" class="fee-note" role="status">Loading details…</p>
        <template v-if="detail.value.value">
          <h3>{{ detail.value.value.invoice_no }} · {{ detail.value.value.student_name }}</h3>
          <p class="fee-note">{{ detail.value.value.month }} · {{ detail.value.value.class_name }} · {{ detail.value.value.section_name }} · due {{ detail.value.value.due_on }}</p>
          <div class="fee-counter">
            <div><strong>{{ pkr(detail.value.value.issued_paisa) }}</strong><span>Issued</span></div>
            <div><strong>{{ pkr(detail.value.value.adjustments_paisa) }}</strong><span>Net adjustments</span></div>
            <div><strong>{{ pkr(detail.value.value.net_paid_paisa) }}</strong><span>Paid</span></div>
            <div><strong>{{ pkr(detail.value.value.balance_paisa) }}</strong><span>Outstanding</span></div>
          </div>
          <ul class="registry-history"><li v-for="(line,index) in detail.value.value.items" :key="line.id??index"><strong>{{ line.label }}</strong> · {{ pkr(line.amount_paisa) }}</li></ul>
          <p v-if="detail.value.value.discount_paisa" class="fee-note">Included fee award: {{ pkr(detail.value.value.discount_paisa) }}</p>
          <div class="fee-actions">
            <a class="btn btn-secondary" :href="safePrintPath('invoice',detail.value.value.id)" target="_blank" rel="noopener">Open printable challan</a>
            <a class="btn btn-secondary" :href="safePdfPath('invoice',detail.value.value.id)">Download invoice PDF</a>
            <a class="btn btn-secondary" :href="safePdfPath('challan',detail.value.value.id)">Download challan PDF</a>
            <button v-if="lateAvailable&&!confirmLate" class="btn btn-secondary" type="button" @click="confirmLate=true">Review late fee</button>
          </div>
          <div v-if="confirmLate&&lateAvailable" class="fee-well fee-stack">
            <p>Post the configured <strong>{{ pkr(detail.value.value.late_fee_paisa) }}</strong> late fee to this invoice?</p>
            <div class="fee-actions">
              <button type="button" class="btn btn-primary" :disabled="late.busy.value" @click="applyLate">Confirm late fee</button>
              <button type="button" class="btn btn-secondary" :disabled="late.busy.value" @click="confirmLate=false">Cancel</button>
            </div>
          </div>
        </template>
      </div>
    </RegistryDialog>
  </section>
</template>
