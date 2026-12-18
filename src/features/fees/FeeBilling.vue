<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useSession } from '../../stores/session'
import RegistryField from '../registry/RegistryField.vue'
import RegistryDialog from '../registry/RegistryDialog.vue'
import FeeFeedback from './FeeFeedback.vue'
import FeeSelect from './FeeSelect.vue'
import { feeGet, feeList, feeWrite, type FeeHead, type FeeOptions, type Generation } from './api'
import { pkr, validId } from './model'
import { useRead, useWrite } from './state'

const session=useSession()
const allowed=computed(()=>session.can('fees.generate'))
const canApplyTransport=computed(()=>session.can('transport.view')&&session.can('transport.reconcile'))
const useTransport=ref(false)
const transportHead=ref('')
const heads=useRead<FeeHead[]>(async signal=>{
  const rows:FeeHead[]=[]
  for(let page=1;page<=25;page++){
    const reply=await feeList<FeeHead>('/fee-heads',{page,per_page:100},signal)
    rows.push(...reply.data)
    if(page>=reply.meta.last_page) return rows.filter(head=>head.is_active)
  }
  throw new Error('Too many fee heads to display. Ask the finance administrator to review the catalog.')
},false)
const headOptions=computed(()=>(heads.value.value??[]).map(head=>({value:String(head.id),label:`${head.name} (${head.code})`})))
watch(useTransport,shown=>{if(shown) void heads.load();else transportHead.value=''})
const context=useRead<FeeOptions>(signal=>feeGet('/fees/options',{},signal))
const years=computed(()=> (context.value.value?.years||[]).filter(y=>y.status!=='closed').map(y=>({value:String(y.id),label:y.name})))
const year=ref('')
const month=ref('')
const cutoff=ref('')
const due=ref('')
const plan=useWrite()
const issue=useWrite()
const quote=ref<Generation>()
const posted=ref<Generation>()
const reviewing=ref(false)
const locked=computed(()=>plan.busy.value||issue.busy.value||reviewing.value)
watch([year,month,cutoff,due,useTransport,transportHead],()=>{
  reviewing.value=false; quote.value=undefined; posted.value=undefined; plan.clear(); issue.clear()
})
function values() {
  if(!validId(year.value)||!month.value||!cutoff.value||!due.value) throw new Error('Select a year, billing month, cutoff and due date.')
  if(!cutoff.value.startsWith(month.value+'-')) throw new Error('The cutoff must fall in the selected billing month.')
  if(due.value<cutoff.value) throw new Error('The due date cannot be before the cutoff.')
  if(useTransport.value && (!canApplyTransport.value || !validId(transportHead.value))) throw new Error('Choose the fee head to replace with effective transport allocations.')
  return {year_id:Number(year.value),month:month.value,cutoff_on:cutoff.value,due_on:due.value,
    ...(useTransport.value ? {transport_fee_head_id:Number(transportHead.value)} : {})}
}
function review() {
  void plan.run(async()=>{
    quote.value=undefined; posted.value=undefined
    quote.value=await feeWrite<Generation>('/fee-invoices/generate',{...values(),mode:'preview'})
  })
}
function confirm() {
  void issue.run(async()=>{
    if(!quote.value?.preview_token) throw new Error('Preview this billing period again.')
    posted.value=await feeWrite<Generation>('/fee-invoices/generate',{...values(),mode:'issue',preview_token:quote.value.preview_token})
    quote.value=undefined; reviewing.value=false
    return posted.value.replayed ? 'The existing invoices were returned. Nothing was duplicated.' : 'The monthly invoices were issued.'
  })
}
</script>
<template>
  <section class="panel fee-panel fee-stack">
    <header><h2>Generate monthly fees</h2><p class="fee-note">The cutoff is the school date used to choose each student’s effective placement and fee structure. No charges are prorated automatically.</p></header>
    <FeeFeedback :error="context.error.value" retry @retry="context.load" />
    <p v-if="!allowed" class="fee-note">You can view issued challans, but your role cannot generate new fees.</p>
    <form v-else class="fee-fields" @submit.prevent="review">
      <FeeSelect id="billing-year" v-model="year" label="Academic year" required :options="years" :disabled="locked" field="year_id" :error="plan.error.value" />
      <RegistryField id="billing-month" v-model="month" label="Billing month" field="month" type="month" required :readonly="locked" :error="plan.error.value" />
      <RegistryField id="billing-cutoff" v-model="cutoff" label="Roster cutoff" field="cutoff_on" type="date" required :readonly="locked" :max-date="context.value.value?.today" :error="plan.error.value" />
      <RegistryField id="billing-due" v-model="due" label="Payment due date" field="due_on" type="date" required :readonly="locked" :min="cutoff||undefined" :error="plan.error.value" />
      <fieldset v-if="canApplyTransport" class="fee-wide fee-well fee-stack" :disabled="locked">
        <legend>Optional transport billing</legend>
        <label><input v-model="useTransport" type="checkbox" /> Use transport allocations for this billing batch</label>
        <p v-if="useTransport" class="fee-note">The chosen fee head is replaced, not added twice. One line sums the fares from eligible directions at cutoff. No charge is prorated, and no existing invoice changes.</p>
        <FeeFeedback v-if="useTransport" :error="heads.error.value" retry @retry="heads.load" />
        <p v-if="useTransport&&heads.busy.value" role="status">Loading active fee heads…</p>
        <FeeSelect v-if="useTransport" id="billing-transport-head" v-model="transportHead" label="Transport fee head" field="transport_fee_head_id"
          :options="headOptions" :disabled="locked||heads.busy.value" required :error="plan.error.value" />
      </fieldset>
      <div class="fee-wide"><button class="btn btn-primary" type="submit" :disabled="locked||!years.length">{{ plan.busy.value?'Preparing preview…':'Preview monthly invoices' }}</button></div>
    </form>
    <FeeFeedback :error="plan.error.value" :success="issue.success.value" />
    <div v-if="posted" class="fee-well fee-receipt-banner">
      <strong>{{ posted.invoice_ids?.length ?? posted.created_count ?? posted.issued_count ?? posted.eligible_count }} invoices · {{ pkr(posted.total_paisa) }}</strong>
      <RouterLink class="text-link" :to="{name:'fees',query:{view:'invoices',year,month}}">Open issued challans</RouterLink>
    </div>
    <section v-if="quote" class="fee-well fee-stack" aria-label="Billing preview">
      <h3>Billing preview</h3>
      <div class="fee-counter">
        <div><strong>{{ quote.eligible_count }}</strong><span>Eligible enrollments</span></div>
        <div><strong>{{ quote.existing_count }}</strong><span>Already issued</span></div>
        <div><strong>{{ quote.missing_plan_count }}</strong><span>Missing plans</span></div>
        <div><strong>{{ pkr(quote.total_paisa) }}</strong><span>Invoice total shown</span></div>
      </div>
      <p v-if="quote.transport" class="fee-note">Transport: {{ quote.transport.fee_head }} · {{ quote.transport.charged_invoice_count }} charged invoices · {{ pkr(quote.transport.total_paisa) }} before concessions.</p>
      <p v-if="quote.missing_plan_count" class="fee-note">Add an effective fee structure for every missing class before issuing. No partial batch will be posted.</p>
      <p v-else-if="!quote.eligible_count && !quote.existing_count" class="fee-note">No enrollments have an effective placement on this cutoff.</p>
      <RouterLink v-if="quote.existing_count" class="text-link" :to="{name:'fees',query:{view:'invoices',year,month}}">Open existing challans</RouterLink>
      <div v-if="quote.preview_token && !quote.missing_plan_count"><button class="btn btn-primary" type="button" @click="reviewing=true">Review issuance</button></div>
    </section>
    <RegistryDialog :open="reviewing" title="Issue monthly invoices" :busy="issue.busy.value" @close="reviewing=false">
      <div class="fee-stack">
        <FeeFeedback :error="issue.error.value" />
        <p>Confirm billing month <strong>{{ month }}</strong>, cutoff <strong>{{ cutoff }}</strong> and due date <strong>{{ due }}</strong>. Issued invoices preserve these dates and prices.</p>
        <p v-if="quote" class="fee-note">{{ quote.eligible_count }} eligible · {{ pkr(quote.total_paisa) }}</p>
        <p v-if="quote?.transport" class="fee-note">{{ quote.transport.fee_head }} set from cutoff allocations: {{ pkr(quote.transport.total_paisa) }} before concessions.</p>
        <div><button type="button" class="btn btn-primary" :disabled="issue.busy.value" @click="confirm">{{ issue.busy.value?'Issuing…':'Confirm and issue invoices' }}</button></div>
      </div>
    </RegistryDialog>
  </section>
</template>
