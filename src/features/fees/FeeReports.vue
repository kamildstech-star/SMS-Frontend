<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import RegistryField from '../registry/RegistryField.vue'
import FeeFeedback from './FeeFeedback.vue'
import FeePager from './FeePager.vue'
import FeeSelect from './FeeSelect.vue'
import FeeStudentPicker from './FeeStudentPicker.vue'
import FeeShifts from './FeeShifts.vue'
import { feeEnvelope, feeGet, type FeeOptions, type FeeStudent, type Invoice } from './api'
import { labelOf, pkr, safePrintPath } from './model'
import { useFeeList, useRead } from './state'

const props=defineProps<{mode:'overview'|'ledger'|'defaulters'|'daily'}>()
type Movement = {gross_paisa:number;refunded_paisa:number;corrected_paisa:number;out_paisa:number;net_paisa:number}
type MethodMovement=Movement & {method:string}
type Dashboard = { as_of:string;invoice_count:number;overdue_count:number;issued_paisa:number;adjustments_paisa:number;net_paid_paisa:number;balance_paisa:number;overdue_paisa:number;by_method:MethodMovement[] }
type Daily = Movement & {from:string;to:string;by_method:MethodMovement[];by_class:(MethodMovement&{year_id:number;year_class_id:number;class_name:string})[];by_date?:(Movement&{date:string})[]}
type Ledger = { student:FeeStudent;issued_paisa:number;adjustments_paisa:number;net_paid_paisa:number;balance_paisa:number;entries:{date:string;kind:string;invoice_id:number;invoice_no?:string;payment_id?:number|null;reference?:string;method?:string|null;delta_paisa:number}[] }
const year=ref('')
const yearFilter=ref('')
const options=useRead<FeeOptions>(signal=>feeGet('/fees/options',{},signal),props.mode!=='ledger')
const yearOptions=computed(()=>(options.value.value?.years||[]).map(y=>({value:String(y.id),label:y.name})))
const month=ref('')
const monthFilter=ref('')
const dashboard=useRead<Dashboard>(signal=>feeGet('/fees/dashboard',{year_id:yearFilter.value},signal),props.mode==='overview')
const defaulters=useFeeList<Invoice>('/fees/defaulters',()=>({year_id:yearFilter.value,month:monthFilter.value}),()=>props.mode==='defaulters')
const student=ref<FeeStudent|null>(null)
const ledgerPage=ref(1)
const ledger=useRead(signal=>feeEnvelope<Ledger>('/fees/ledger',{student_id:student.value!.id,page:ledgerPage.value},signal),false)
watch(student,()=>{
  if(!student.value){ledger.reset();return}
  if(ledgerPage.value!==1)ledgerPage.value=1
  else void ledger.load()
})
watch(ledgerPage,()=>{if(student.value)void ledger.load()})
const fromDate=ref('')
const toDate=ref('')
const fromFilter=ref('')
const toFilter=ref('')
const daily=useRead<Daily>(signal=>feeGet('/fees/collections',{
  year_id:yearFilter.value,...(fromFilter.value?(toFilter.value?{from:fromFilter.value,to:toFilter.value}:{date:fromFilter.value}):{})
},signal),props.mode==='daily')
const filterError=ref<unknown>()
function filter() {
  if(props.mode==='daily'&&toDate.value&&(!fromDate.value||toDate.value<fromDate.value)) {
    filterError.value=new Error('Choose a valid date range, or leave the end date blank for a single day.')
    return
  }
  filterError.value=undefined
  yearFilter.value=year.value;monthFilter.value=month.value;fromFilter.value=fromDate.value;toFilter.value=toDate.value
  if(props.mode==='overview')void dashboard.load()
  if(props.mode==='defaulters')defaulters.first()
  if(props.mode==='daily')void daily.load()
}
const modeName=computed(()=>({overview:'Fee dashboard',ledger:'Student fee ledger',defaulters:'Overdue invoice report',daily:'Daily collection report'}[props.mode]))
</script>
<template>
  <div class="fee-stack">
    <section class="panel fee-panel fee-stack">
      <header><h2>{{ modeName }}</h2>
        <p v-if="mode==='overview'" class="fee-note">Outstanding balances come from posted invoices and allocations. Collections are shown separately from billed charges.</p>
        <p v-if="mode==='ledger'" class="fee-note">Positive amounts increase the outstanding balance; payments reduce it.</p>
        <p v-if="mode==='defaulters'" class="fee-note">Posted invoices with a remaining balance after their due date, including records for students who later transferred or left.</p>
        <p v-if="mode==='daily'" class="fee-note">Reconcile gross receipts against recorded refunds and bookkeeping corrections by collection date. Bank entries do not affect the cash drawer.</p>
      </header>
      <FeeFeedback :error="options.error.value||filterError" />
      <FeeStudentPicker v-if="mode==='ledger'" v-model="student" id="ledger-student" />
      <form v-else class="fee-toolbar" @submit.prevent="filter">
        <FeeSelect id="report-academic-year" v-model="year" label="Academic year" :options="yearOptions" blank="All years" />
        <RegistryField v-if="mode==='defaulters'" id="report-month" v-model="month" label="Billing month" type="month" field="month" />
        <template v-if="mode==='daily'">
          <RegistryField id="collection-from" v-model="fromDate" label="From business date" type="date" field="from" hint="Blank defaults to today." />
          <RegistryField id="collection-to" v-model="toDate" label="To business date" type="date" field="to" hint="Optional, up to 93 days." />
        </template>
        <button type="submit" class="btn btn-secondary">Apply report filters</button>
      </form>

      <template v-if="mode==='overview'">
        <FeeFeedback :error="dashboard.error.value" retry @retry="dashboard.load" />
        <p v-if="dashboard.busy.value" class="fee-note" role="status">Loading dashboard…</p>
        <template v-if="dashboard.value.value">
          <p class="fee-note">As of {{ dashboard.value.value.as_of }} · {{ dashboard.value.value.invoice_count }} invoices</p>
          <div class="fee-counter">
            <div><strong>{{ pkr(dashboard.value.value.issued_paisa) }}</strong><span>Issued charges</span></div>
            <div><strong>{{ pkr(dashboard.value.value.adjustments_paisa) }}</strong><span>Net adjustments</span></div>
            <div><strong>{{ pkr(dashboard.value.value.net_paid_paisa) }}</strong><span>Net paid</span></div>
            <div><strong>{{ pkr(dashboard.value.value.balance_paisa) }}</strong><span>Outstanding</span></div>
            <div><strong>{{ pkr(dashboard.value.value.overdue_paisa) }}</strong><span>Overdue · {{ dashboard.value.value.overdue_count }} invoices</span></div>
          </div>
          <ul v-if="dashboard.value.value.by_method.length" class="registry-history">
            <li v-for="row in dashboard.value.value.by_method" :key="row.method"><strong>{{ row.method==='bank'?'Verified bank':labelOf(row.method) }}</strong> · {{ pkr(row.net_paisa) }} net collected</li>
          </ul>
        </template>
      </template>

      <template v-if="mode==='defaulters'">
        <FeeFeedback :error="defaulters.error.value" retry @retry="defaulters.load" />
        <p v-if="defaulters.busy.value" class="fee-note" role="status">Loading overdue invoices…</p>
        <p v-else-if="defaulters.value.value&&!defaulters.value.value.data.length" class="fee-empty">No overdue invoices match this filter.</p>
        <div v-else-if="defaulters.value.value" class="fee-scroll" tabindex="0" role="region" aria-label="Overdue invoices">
          <table class="fee-table">
            <thead><tr><th scope="col">Student</th><th scope="col">Invoice</th><th scope="col">Month / due</th><th scope="col">Outstanding</th></tr></thead>
            <tbody><tr v-for="row in defaulters.value.value.data" :key="row.id">
              <td>{{ row.student_name }}<br /><span class="fee-note">{{ row.admission_no }} · {{ row.class_name }} · {{ row.section_name }}</span></td>
              <td><a class="text-link" :href="safePrintPath('invoice',row.id)" target="_blank" rel="noopener" :aria-label="'Open challan '+row.invoice_no+' in new tab'">{{ row.invoice_no }}</a></td><td>{{ row.month }}<br />{{ row.due_on }}</td><td class="money">{{ pkr(row.balance_paisa) }}</td>
            </tr></tbody>
          </table>
        </div>
        <FeePager v-model="defaulters.page.value" :meta="defaulters.value.value?.meta" />
      </template>

      <template v-if="mode==='ledger'&&student">
        <FeeFeedback :error="ledger.error.value" retry @retry="ledger.load" />
        <p v-if="ledger.busy.value" class="fee-note" role="status">Loading ledger…</p>
        <template v-if="ledger.value.value">
          <div class="fee-counter">
            <div><strong>{{ pkr(ledger.value.value.data.issued_paisa) }}</strong><span>Issued</span></div>
            <div><strong>{{ pkr(ledger.value.value.data.adjustments_paisa) }}</strong><span>Adjustments</span></div>
            <div><strong>{{ pkr(ledger.value.value.data.net_paid_paisa) }}</strong><span>Net payments</span></div>
            <div><strong>{{ pkr(ledger.value.value.data.balance_paisa) }}</strong><span>Balance</span></div>
          </div>
          <p v-if="!ledger.value.value.data.entries.length" class="fee-empty">No ledger entries for this student.</p>
          <div v-else class="fee-scroll" tabindex="0" role="region" aria-label="Ledger entries">
            <table class="fee-table">
              <thead><tr><th scope="col">Date</th><th scope="col">Event</th><th scope="col">Invoice / reference</th><th scope="col">Change in balance</th></tr></thead>
              <tbody><tr v-for="(entry,index) in ledger.value.value.data.entries" :key="entry.kind+'-'+entry.invoice_id+'-'+index">
                <td>{{ entry.date }}</td><td>{{ labelOf(entry.kind) }}<br /><span v-if="entry.method" class="fee-note">{{ labelOf(entry.method) }}</span></td>
                <td><a v-if="entry.invoice_id" class="text-link" :href="safePrintPath('invoice',entry.invoice_id)" target="_blank" rel="noopener">{{ entry.invoice_no||'Invoice '+entry.invoice_id }}</a><br /><span v-if="entry.reference" class="fee-note">{{ entry.reference }}</span></td>
                <td class="money">{{ pkr(entry.delta_paisa) }}</td>
              </tr></tbody>
            </table>
          </div>
          <FeePager v-model="ledgerPage" :meta="ledger.value.value.meta" />
        </template>
      </template>

      <template v-if="mode==='daily'">
        <FeeFeedback :error="daily.error.value" retry @retry="daily.load" />
        <p v-if="daily.busy.value" class="fee-note" role="status">Loading daily collection…</p>
        <template v-if="daily.value.value">
          <p class="fee-note">{{ daily.value.value.from }}{{ daily.value.value.from!==daily.value.value.to?' to '+daily.value.value.to:'' }}</p>
          <div class="fee-counter">
            <div><strong>{{ pkr(daily.value.value.gross_paisa) }}</strong><span>Gross collections</span></div>
            <div><strong>{{ pkr(daily.value.value.refunded_paisa) }}</strong><span>Refunds</span></div>
            <div><strong>{{ pkr(daily.value.value.corrected_paisa) }}</strong><span>Corrections</span></div>
            <div><strong>{{ pkr(daily.value.value.net_paisa) }}</strong><span>Net collections</span></div>
          </div>
          <div v-if="daily.value.value.by_date?.length" class="fee-scroll" tabindex="0" role="region" aria-label="Collections by date">
            <table class="fee-table">
              <thead><tr><th scope="col">Date</th><th scope="col">Gross</th><th scope="col">Refunds</th><th scope="col">Corrections</th><th scope="col">Net</th></tr></thead>
              <tbody><tr v-for="row in daily.value.value.by_date" :key="row.date"><td>{{ row.date }}</td><td class="money">{{ pkr(row.gross_paisa) }}</td><td class="money">{{ pkr(row.refunded_paisa) }}</td><td class="money">{{ pkr(row.corrected_paisa) }}</td><td class="money">{{ pkr(row.net_paisa) }}</td></tr></tbody>
            </table>
          </div>
          <div v-if="daily.value.value.by_method.length" class="fee-scroll" tabindex="0" role="region" aria-label="Collections by payment method">
            <table class="fee-table">
              <thead><tr><th scope="col">Method</th><th scope="col">Gross</th><th scope="col">Refunds</th><th scope="col">Corrections</th><th scope="col">Net</th></tr></thead>
              <tbody><tr v-for="row in daily.value.value.by_method" :key="row.method"><td>{{ row.method==='bank'?'Verified bank':labelOf(row.method) }}</td><td class="money">{{ pkr(row.gross_paisa) }}</td><td class="money">{{ pkr(row.refunded_paisa) }}</td><td class="money">{{ pkr(row.corrected_paisa) }}</td><td class="money">{{ pkr(row.net_paisa) }}</td></tr></tbody>
            </table>
          </div>
          <div v-if="daily.value.value.by_class.length" class="fee-scroll" tabindex="0" role="region" aria-label="Collections by invoice class">
            <table class="fee-table">
              <thead><tr><th scope="col">Invoice class</th><th scope="col">Method</th><th scope="col">Gross</th><th scope="col">Out</th><th scope="col">Net</th></tr></thead>
              <tbody><tr v-for="row in daily.value.value.by_class" :key="row.year_class_id+'-'+row.method+'-'+row.class_name"><td>{{ row.class_name }}</td><td>{{ row.method==='bank'?'Verified bank':labelOf(row.method) }}</td><td class="money">{{ pkr(row.gross_paisa) }}</td><td class="money">{{ pkr(row.out_paisa) }}</td><td class="money">{{ pkr(row.net_paisa) }}</td></tr></tbody>
            </table>
          </div>
          <p v-if="!daily.value.value.by_method.length" class="fee-empty">No posted payment activity matches these dates.</p>
        </template>
      </template>
    </section>
    <FeeShifts v-if="mode==='daily'" mode="report" @updated="daily.load" />
  </div>
</template>
