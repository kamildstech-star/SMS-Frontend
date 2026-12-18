<script setup lang="ts">
import { reactive, ref } from 'vue'
import Alert from '../../components/Alert.vue'
import Field from '../../components/Field.vue'
import { useSession } from '../../stores/session'
import RecordPages from '../hr/RecordPages.vue'
import RecordState from '../hr/RecordState.vue'
import { fetchOptions, getData, query, sendData, useAction, useQuery, useTable } from '../hr/shared'
import { parsePaisa, showPaisa } from '../payroll/model'

const methods = {cash:'Cash',bank_transfer:'Bank transfer',cheque:'Cheque',card:'Card'} as const
type Method = keyof typeof methods
type Vendor = {id:number; code:string; name:string}
type ClassificationTotals = { expenses_paisa:number; reversals_paisa:number; net_paisa:number }
type Category = { id:number; name:string; code:string; version:number; is_active:boolean }
type Entry = { id:number; original_id:number|null; category_name:string; effective_on:string; description:string; reference:string;
  amount_paisa:number; payment_method:Method|null; vendor_name:string|null; vendor_code:string|null; kind:'expense'|'reversal'; status:'pending'|'posted'|'rejected'; created_by:number; review_reason:string|null }
type Report = { month:string; expenses_paisa:number; reversals_paisa:number; net_paisa:number;
  categories: (ClassificationTotals & { category_id:number; category_name:string })[]
  payment_methods: (ClassificationTotals & { payment_method:Method|null })[] }

const session = useSession()
const action = useAction()
const root = '/operations'
const path = root+'/expenses'
const catPath = root+'/expense-categories'
const filter = reactive({ status:'', month:'', payment_method:'' })
const entries = useTable<Entry>(path,()=>({...filter}))
const categories = useTable<Category>(catPath)
const active = useQuery(signal=>fetchOptions<Category>(catPath,{status:'active'},signal),session.can('operations.expenses.record'))
const vendorQuery = ref('')
const appliedVendorQuery = ref('')
const vendors = useTable<Vendor>(root+'/expense-vendors',()=>({q:appliedVendorQuery.value}),false)
const month = ref('')
const loadedMonth = ref('')
const report = useQuery(signal=>getData<Report>(query(root+'/expense-report',{month:loadedMonth.value}),signal),false)
const cat = reactive({code:'',name:''})
const form = reactive<{category_id?:number; vendor?:Vendor; payment_method:Method|''; amount:string; effective_on:string; reference:string; description:string}>({
  payment_method:'',amount:'',effective_on:'',reference:'',description:'',
})
const reversal = ref<Entry>()
const review = ref<Entry>()
const decision = ref<'approve'|'reject'>('approve')
const reason = ref('')
function searchVendors() {
  const q=vendorQuery.value.trim()
  if(q.length===1) return
  appliedVendorQuery.value=q
  void vendors.first()
}
let receiptKey: {fingerprint:string;value:string}|undefined
function key(path:string, payload:unknown) {
  const fingerprint=JSON.stringify([path,payload])
  if (receiptKey?.fingerprint !== fingerprint) receiptKey={fingerprint,value:crypto.randomUUID()}
  return receiptKey.value
}
function reset() {
  Object.assign(form,{category_id:undefined,vendor:undefined,payment_method:'',amount:'',effective_on:'',reference:'',description:''})
  reversal.value=undefined
  vendorQuery.value=''
  appliedVendorQuery.value=''
  vendors.reset()
}
async function refresh() {
  await entries.load()
  if (loadedMonth.value) await report.load()
}
function loadMonth() {
  loadedMonth.value=month.value
  void report.load()
}
async function createCategory() {
  await action.run(async()=>{
    await sendData(catPath,'POST',{...cat})
    Object.assign(cat,{code:'',name:''})
    await Promise.all([categories.first(),active.load()])
  },'Expense category created.')
}
async function changeCategory(row:Category) {
  await action.run(async()=>{
    await sendData(catPath+'/'+row.id,'PATCH',{is_active:!row.is_active,expected_version:row.version})
    if(form.category_id===row.id) form.category_id=undefined
    await Promise.all([categories.load(),active.load()])
  },'Expense category status updated.')
}
async function submit() {
  const rev=reversal.value
  await action.run(async()=>{
    let payload: Record<string, string|number> = {effective_on:form.effective_on,reference:form.reference,description:form.description}
    if (!rev) {
      const amount=parsePaisa(form.amount)
      if(amount<1||amount>9_000_000_000) throw new Error('Enter between PKR 0.01 and PKR 90,000,000.00.')
      if(!form.category_id) throw new Error('Choose an active operating expense category.')
      if(!form.payment_method) throw new Error('Choose the actual payment method.')
      payload={...payload,category_id:form.category_id,amount_paisa:amount,payment_method:form.payment_method,
        ...(form.vendor ? {vendor_id:form.vendor.id} : {})}
    }
    const endpoint=rev?path+'/'+rev.id+'/reverse':path
    await sendData(endpoint,'POST',{...payload,client_key:key(endpoint,payload)})
    receiptKey=undefined
    reset()
    await refresh()
  }, rev?'Full reversal submitted for independent review.':'Operating expense submitted for independent review.')
}
async function decide() {
  const row=review.value
  if(!row) return
  const choice=decision.value
  await action.run(async()=>{
    await sendData(path+'/'+row.id+'/decision','POST',{decision:choice,reason:reason.value})
    review.value=undefined
    reason.value=''
    await refresh()
  },choice==='approve'?'Entry posted.':'Entry rejected.')
}
</script>

<template>
  <section class="panel hr-stack hr-card" aria-label="Operating expenses">
    <div><h2>Operating expenses</h2><p class="hr-muted">Record non-payroll expenses only. This ledger tracks reviewed records, not money movement. Use payroll for salary, advances and payroll adjustments.</p></div>
    <Alert v-if="action.error.value">{{ action.error.value }}</Alert>
    <Alert v-if="action.notice.value" kind="success">{{ action.notice.value }}</Alert>
    <section v-if="session.can('operations.expenses.record')" class="hr-stack" aria-label="Manage expenses">
      <h3>Expense categories</h3>
      <form class="hr-stack" @submit.prevent="createCategory">
        <fieldset class="hr-stack" :disabled="action.busy.value">
          <legend class="sr-only">Add expense category</legend>
          <div class="hr-grid">
            <Field label="Category code" for-id="ops-exp-cat-code" required><input id="ops-exp-cat-code" v-model.trim="cat.code" maxlength="32" required /></Field>
            <Field label="Category name" for-id="ops-exp-cat-name" required><input id="ops-exp-cat-name" v-model.trim="cat.name" maxlength="120" required /></Field>
          </div>
          <div><button type="submit" class="btn btn-secondary">Add category</button></div>
        </fieldset>
      </form>
      <RecordState :loading="categories.loading.value" :error="categories.error.value" :empty="!categories.rows.value.length" @retry="categories.load">
        <ul class="hr-stack"><li v-for="row in categories.rows.value" :key="row.id" class="hr-row">
          <span>{{ row.name }} ({{ row.code }}) · {{ row.is_active?'Active':'Inactive' }}</span>
          <button class="btn btn-secondary btn-small" type="button" :disabled="action.busy.value" @click="changeCategory(row)">
            {{ row.is_active?'Deactivate':'Reactivate' }} {{ row.name }}
          </button></li></ul>
        <RecordPages :meta="categories.meta.value" :busy="categories.loading.value" @move="categories.move" />
      </RecordState>
      <form class="hr-stack" @submit.prevent="submit">
        <fieldset class="hr-stack" :disabled="action.busy.value">
          <legend>{{ reversal?'Request full reversal of '+reversal.reference:'Submit operating expense' }}</legend>
          <p v-if="reversal">This reversal is linked to the original {{ showPaisa(reversal.amount_paisa) }} entry and requires independent approval.</p>
          <div class="hr-grid">
            <Field v-if="!reversal" label="Active category" for-id="ops-exp-category" required><select id="ops-exp-category" v-model="form.category_id" required>
              <option :value="undefined">Choose category</option><option v-for="row in (active.value.value??[])" :key="row.id" :value="row.id">{{ row.name }}</option>
            </select></Field>
            <Field v-if="!reversal" label="Actual payment method" for-id="ops-exp-method" required>
              <select id="ops-exp-method" v-model="form.payment_method" required>
                <option value="">Choose method</option><option v-for="(name,method) in methods" :key="method" :value="method">{{name}}</option>
              </select>
            </Field>
            <Field v-if="!reversal" label="Amount (PKR)" for-id="ops-exp-amount" required><input id="ops-exp-amount" v-model.trim="form.amount" inputmode="decimal" required /></Field>
            <Field label="Actual date" for-id="ops-exp-date" required><input id="ops-exp-date" v-model="form.effective_on" type="date"
              :min="reversal?.effective_on" required /></Field>
            <Field label="Unique proof reference" for-id="ops-exp-ref" required><input id="ops-exp-ref" v-model.trim="form.reference" maxlength="72" required /></Field>
          </div>
          <Alert v-if="!reversal&&active.error.value">{{active.error.value}} <button type="button" class="btn btn-secondary" @click="active.load">Reload categories</button></Alert>
          <div v-if="!reversal" class="hr-stack" aria-label="Optional inventory vendor">
            <div class="hr-row">
              <Field label="Vendor code or name (optional)" for-id="ops-exp-vendor-search"><input id="ops-exp-vendor-search" v-model="vendorQuery" maxlength="120" @keydown.enter.prevent="searchVendors" /></Field>
              <button type="button" class="btn btn-secondary" :disabled="vendorQuery.trim().length===1||vendors.loading.value" @click="searchVendors">Find vendors</button>
            </div>
            <p v-if="form.vendor">Selected: {{form.vendor.name}} ({{form.vendor.code}}) <button type="button" class="btn btn-secondary btn-small" @click="form.vendor=undefined">Clear vendor</button></p>
            <RecordState v-if="vendors.loading.value||vendors.error.value||vendors.value.value" :loading="vendors.loading.value" :error="vendors.error.value" :empty="!vendors.rows.value.length" empty-label="No active vendors found." @retry="vendors.load">
              <ul class="hr-stack"><li v-for="vendor in vendors.rows.value" :key="vendor.id"><button type="button" class="btn btn-secondary btn-small" :aria-pressed="form.vendor?.id===vendor.id" @click="form.vendor=vendor">{{vendor.name}} ({{vendor.code}})</button></li></ul>
              <RecordPages :meta="vendors.meta.value" :busy="vendors.loading.value" @move="vendors.move" />
            </RecordState>
          </div>
          <Field :label="reversal?'Reversal explanation':'Description'" for-id="ops-exp-desc" required>
            <textarea id="ops-exp-desc" v-model.trim="form.description" maxlength="240" required />
          </Field>
          <div class="hr-row"><button type="submit" class="btn btn-primary" :disabled="!reversal && (!active.value.value?.length || !form.payment_method)">Submit for review</button>
            <button v-if="reversal" type="button" class="btn btn-secondary" @click="reset">Cancel reversal</button></div>
        </fieldset>
      </form>
    </section>
    <section class="hr-stack" aria-label="Expense register">
      <h3>Expense register</h3>
      <form class="hr-row" @submit.prevent="entries.first()">
        <Field label="Register month" for-id="ops-exp-filter-month"><input id="ops-exp-filter-month" v-model="filter.month" type="month" /></Field>
        <Field label="Entry status" for-id="ops-exp-status"><select id="ops-exp-status" v-model="filter.status">
          <option value="">All statuses</option><option value="pending">Pending</option><option value="posted">Posted</option><option value="rejected">Rejected</option>
        </select></Field>
        <Field label="Payment method filter" for-id="ops-exp-method-filter"><select id="ops-exp-method-filter" v-model="filter.payment_method">
          <option value="">All methods</option><option value="legacy_unknown">Legacy unclassified</option><option v-for="(name,method) in methods" :key="method" :value="method">{{name}}</option>
        </select></Field><button class="btn btn-secondary" type="submit">Filter entries</button>
      </form>
      <RecordState :loading="entries.loading.value" :error="entries.error.value" :empty="!entries.rows.value.length" @retry="entries.load">
        <ul class="hr-stack"><li v-for="row in entries.rows.value" :key="row.id">
          <strong>{{ row.reference }}</strong><p>{{ row.effective_on }} · {{ row.category_name }} · {{ row.kind }} · {{ row.status }} · {{ showPaisa(row.amount_paisa) }}</p>
          <p>{{ row.payment_method?methods[row.payment_method]:'Payment method not recorded' }}<span v-if="row.vendor_name"> · {{row.vendor_name}} ({{row.vendor_code}})</span></p>
          <p>{{ row.description }}<span v-if="row.original_id"> · Original entry {{ row.original_id }}</span></p>
          <p v-if="row.review_reason">Review: {{ row.review_reason }}</p>
          <div class="hr-row">
            <button v-if="row.status==='pending' && session.can('operations.expenses.approve') && row.created_by!==session.user?.id"
              type="button" class="btn btn-secondary btn-small" :disabled="action.busy.value" @click="review=row;decision='approve';reason=''">Review {{ row.reference }}</button>
            <button v-if="row.status==='posted' && row.kind==='expense' && session.can('operations.expenses.record')"
              type="button" class="btn btn-secondary btn-small" :disabled="action.busy.value" @click="reset();reversal=row">Request reversal for {{ row.reference }}</button>
          </div>
        </li></ul>
        <RecordPages :meta="entries.meta.value" :busy="entries.loading.value" @move="entries.move" />
      </RecordState>
      <form v-if="review" class="hr-stack" @submit.prevent="decide">
        <fieldset class="hr-stack" :disabled="action.busy.value">
          <legend>Independent review of {{ review.reference }}</legend>
          <Field label="Decision" for-id="ops-exp-decision"><select id="ops-exp-decision" v-model="decision">
            <option value="approve">Approve and post</option><option value="reject">Reject</option>
          </select></Field>
          <Field label="Review reason" for-id="ops-exp-reason" required><textarea id="ops-exp-reason" v-model.trim="reason" maxlength="300" required /></Field>
          <div class="hr-row"><button type="submit" class="btn btn-primary">Record decision</button><button type="button" class="btn btn-secondary" @click="review=undefined">Cancel</button></div>
        </fieldset>
      </form>
    </section>
    <section class="hr-stack" aria-label="Operating expense reconciliation">
      <h3>Monthly reconciliation</h3><p class="hr-muted">Posted entries only. Reversals apply in their own effective month. Payroll remains separate.</p>
      <form class="hr-row" @submit.prevent="loadMonth">
        <Field label="Report month" for-id="ops-exp-report-month" required><input id="ops-exp-report-month" v-model="month" type="month" required /></Field>
        <button type="submit" class="btn btn-secondary">Run report</button>
      </form>
      <RecordState v-if="loadedMonth" :loading="report.loading.value" :error="report.error.value" @retry="report.load">
        <template v-if="report.value.value">
          <dl class="hr-totals">
            <div><dt>Posted expenses</dt><dd>{{ showPaisa(report.value.value.expenses_paisa) }}</dd></div>
            <div><dt>Posted reversals</dt><dd>{{ showPaisa(report.value.value.reversals_paisa) }}</dd></div>
            <div><dt>Net operating expense</dt><dd>{{ showPaisa(report.value.value.net_paisa) }}</dd></div>
          </dl>
          <ul class="hr-stack"><li v-for="row in report.value.value.categories" :key="row.category_id">
            {{ row.category_name }}: {{ showPaisa(row.expenses_paisa) }} expenses, {{ showPaisa(row.reversals_paisa) }} reversals, {{ showPaisa(row.net_paisa) }} net.
          </li></ul>
          <h4>By original payment method</h4>
          <ul class="hr-stack"><li v-for="row in report.value.value.payment_methods" :key="row.payment_method??'legacy'">
            {{row.payment_method?methods[row.payment_method]:'Legacy unclassified'}}: {{showPaisa(row.expenses_paisa)}} expenses,
            {{showPaisa(row.reversals_paisa)}} reversals, {{showPaisa(row.net_paisa)}} net.
          </li></ul>
        </template>
      </RecordState>
    </section>
  </section>
</template>
