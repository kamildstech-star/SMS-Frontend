<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useSession } from '../../stores/session'
import RegistryField from '../registry/RegistryField.vue'
import RegistryDialog from '../registry/RegistryDialog.vue'
import FeeFeedback from './FeeFeedback.vue'
import FeePager from './FeePager.vue'
import FeeSelect from './FeeSelect.vue'
import { feeGet, feeList, feeWrite, type FeeHead, type FeeOptions, type FeePlan } from './api'
import { pkr, positivePaisa, validId } from './model'
import { useFeeList, useRead, useWrite } from './state'

const session = useSession()
const canConfigure = computed(() => session.can('fees.configure'))
const catalog = useFeeList<FeeHead>('/fee-heads')
const allHeads = useRead<FeeHead[]>(async signal => {
  const result:FeeHead[]=[]
  let page=1
  let last=1
  do {
    const next=await feeList<FeeHead>('/fee-heads',{page,per_page:100},signal)
    result.push(...next.data)
    last=next.meta.last_page
  } while (++page<=last)
  return result
}, false)
const headOptions = computed(() => (allHeads.value.value || []).filter(row => row.is_active).map(row => ({value:String(row.id),label:row.name+' · '+row.code})))
const code=ref('')
const headName=ref('')
const headsWrite=useWrite()
async function createHead() {
  await headsWrite.run(async () => {
    await feeWrite<FeeHead>('/fee-heads',{code:code.value.trim().toUpperCase(),name:headName.value.trim()})
    code.value=''; headName.value=''
    void catalog.load()
    if (canConfigure.value) void allHeads.load()
    return 'Fee head added.'
  })
}
function setHead(row:FeeHead) {
  void headsWrite.run(async () => {
    await feeWrite<FeeHead>('/fee-heads/'+row.id,{is_active:!row.is_active},'PATCH')
    void catalog.load()
    if (canConfigure.value) void allHeads.load()
    return row.is_active ? 'Fee head deactivated for new use.' : 'Fee head activated.'
  })
}
if (canConfigure.value) void allHeads.load()

const yearId=ref('')
const yearContext=useRead<FeeOptions>(signal=>feeGet('/fees/options',{year_id:yearId.value},signal))
const yearOptions=computed(()=>(yearContext.value.value?.years||[]).map(y=>({value:String(y.id),label:y.name+(y.status==='closed'?' · Closed':'')})))
const offerings=computed(()=>(yearContext.value.value?.year_classes||[]).filter(offering=>!yearId.value||String(offering.year_id)===yearId.value))
const offeringOptions=computed(() => offerings.value.filter(row=>row.is_active!==false).map(row=>({value:String(row.id),label:(row.name||row.class_name||'Class')+(row.code?' · '+row.code:'')})))
const plans=useFeeList<FeePlan>('/fee-structures',()=>({year_id:yearId.value}),()=>validId(yearId.value))
const offeringId=ref('')
const planName=ref('')
const planStarts=ref('')
const planLate=ref('0')
let entry=0
const makeLine=()=>({key:++entry,head:'',amount:''})
const planLines=ref([makeLine()])
const plansWrite=useWrite()
watch(yearId,() => {
  offeringId.value=''
  plansWrite.clear()
  void yearContext.load()
  plans.first()
})
async function createPlan() {
  await plansWrite.run(async()=>{
    if (!validId(yearId.value)||!validId(offeringId.value)) throw new Error('Choose an academic year and class.')
    if (planLines.value.some(row=>!validId(row.head))) throw new Error('Choose a fee head for every line.')
    if (new Set(planLines.value.map(row=>row.head)).size!==planLines.value.length) throw new Error('Choose each fee head only once.')
    const items=planLines.value.map(row=>({fee_head_id:Number(row.head),amount_paisa:positivePaisa(row.amount,'Fee line amount')}))
    await feeWrite<FeePlan>('/fee-structures',{year_id:Number(yearId.value),year_class_id:Number(offeringId.value),name:planName.value.trim(),starts_on:planStarts.value,late_fee_paisa:positivePaisa(planLate.value||'0','Late fee',true),items})
    planName.value=''; planStarts.value=''; planLate.value='0'; planLines.value=[makeLine()]
    void plans.load()
    return 'Fee structure revision created.'
  })
}
const detailId=ref<number>()
const selected=useRead<FeePlan>(signal=>feeGet('/fee-structures/'+detailId.value,{},signal),false)
function show(id:number) { detailId.value=id; void selected.load() }
function planClass(row:FeePlan) {
  const option=offerings.value.find(o=>o.id===row.year_class_id)
  return row.class_name || option?.name || option?.class_name || 'Class offering #'+row.year_class_id
}
</script>

<template>
  <div class="fee-stack">
    <section class="panel fee-panel fee-stack" aria-labelledby="fee-heads-label">
      <header>
        <h2 id="fee-heads-label">Fee heads</h2>
        <p class="fee-note">Name the charges the school bills, such as tuition. Deactivating a head does not alter issued invoices.</p>
      </header>
      <FeeFeedback :error="headsWrite.error.value" :success="headsWrite.success.value" />
      <form v-if="canConfigure" class="fee-fields" @submit.prevent="createHead">
        <RegistryField id="fee-head-code" v-model="code" field="code" label="Code" :max="40" required :error="headsWrite.error.value" :readonly="headsWrite.busy.value" />
        <RegistryField id="fee-head-name" v-model="headName" field="name" label="Fee head name" :max="120" required :error="headsWrite.error.value" :readonly="headsWrite.busy.value" />
        <div class="fee-wide"><button class="btn btn-primary" :disabled="headsWrite.busy.value" type="submit">Add fee head</button></div>
      </form>
      <FeeFeedback :error="catalog.error.value" retry @retry="catalog.load" />
      <p v-if="catalog.busy.value" class="fee-note" role="status">Loading fee heads…</p>
      <p v-else-if="catalog.value.value && !catalog.value.value.data.length" class="fee-empty">No fee heads yet.</p>
      <div v-else-if="catalog.value.value" class="fee-scroll" tabindex="0" role="region" aria-label="Fee heads table">
        <table class="fee-table">
          <thead><tr><th scope="col">Code</th><th scope="col">Head</th><th scope="col">Status</th><th v-if="canConfigure" scope="col">Action</th></tr></thead>
          <tbody><tr v-for="row in catalog.value.value.data" :key="row.id"><td>{{ row.code }}</td><td>{{ row.name }}</td><td>{{ row.is_active ? 'Active':'Inactive' }}</td><td v-if="canConfigure"><button class="btn btn-secondary btn-small" type="button" :disabled="headsWrite.busy.value" :aria-label="(row.is_active?'Deactivate ':'Activate ')+row.name" @click="setHead(row)">{{ row.is_active ? 'Deactivate':'Activate' }}</button></td></tr></tbody>
        </table>
      </div>
      <FeePager v-model="catalog.page.value" :meta="catalog.value.value?.meta" />
    </section>

    <section class="panel fee-panel fee-stack" aria-labelledby="fee-plans-label">
      <header><h2 id="fee-plans-label">Class fee structures</h2><p class="fee-note">A structure revision applies from its start date. Issue a new revision to change rates; old invoices keep their issued prices.</p></header>
      <FeeFeedback :error="yearContext.error.value" retry @retry="yearContext.load" />
      <FeeSelect id="fee-setup-year" v-model="yearId" label="Academic year" :options="yearOptions" blank="Select a year" :disabled="plansWrite.busy.value" />
      <FeeFeedback :error="plansWrite.error.value" :success="plansWrite.success.value" />
      <template v-if="yearId">
        <form v-if="canConfigure && yearContext.value.value?.years.find(y=>String(y.id)===yearId)?.status!=='closed'" class="fee-fields" @submit.prevent="createPlan">
          <FeeSelect id="fee-plan-class" v-model="offeringId" label="Class offering" field="year_class_id" required :options="offeringOptions" :disabled="plansWrite.busy.value" :error="plansWrite.error.value" />
          <RegistryField id="fee-plan-name" v-model="planName" label="Structure name" field="name" required :max="120" :error="plansWrite.error.value" :readonly="plansWrite.busy.value" />
          <RegistryField id="fee-plan-start" v-model="planStarts" label="Effective from" field="starts_on" type="date" required :error="plansWrite.error.value" :readonly="plansWrite.busy.value" />
          <RegistryField id="fee-plan-late" v-model="planLate" label="Late fee (PKR)" field="late_fee_paisa" :max="14" hint="Enter 0 if there is no late fee." :error="plansWrite.error.value" :readonly="plansWrite.busy.value" />
          <fieldset class="registry-fieldset fee-wide fee-stack" :disabled="plansWrite.busy.value">
            <legend>Monthly charges</legend>
            <FeeFeedback :error="allHeads.error.value" retry @retry="allHeads.load" />
            <p v-if="!headOptions.length" class="fee-note">Add an active fee head before creating a fee structure.</p>
            <div v-for="(line,index) in planLines" :key="line.key" class="fee-fields fee-three">
              <FeeSelect :id="'fee-line-head-'+line.key" v-model="line.head" :label="'Fee head '+(index+1)" :field="'items.'+index+'.fee_head_id'" :options="headOptions" required :error="plansWrite.error.value" />
              <RegistryField :id="'fee-line-amount-'+line.key" v-model="line.amount" :label="'Amount '+(index+1)+' (PKR)'" :field="'items.'+index+'.amount_paisa'" :max="14" required :error="plansWrite.error.value" />
              <div class="fee-actions"><button v-if="planLines.length>1" class="btn btn-secondary btn-small" type="button" :aria-label="'Remove fee line '+(index+1)" @click="planLines.splice(index,1)">Remove</button></div>
            </div>
            <div><button type="button" class="btn btn-secondary btn-small" :disabled="planLines.length>=25" @click="planLines.push(makeLine())">Add charge line</button></div>
          </fieldset>
          <div class="fee-wide"><button type="submit" class="btn btn-primary" :disabled="plansWrite.busy.value || !headOptions.length || !offeringOptions.length">Create structure revision</button></div>
        </form>
        <FeeFeedback :error="plans.error.value" retry @retry="plans.load" />
        <p v-if="plans.busy.value" class="fee-note" role="status">Loading fee structures…</p>
        <p v-else-if="plans.value.value && !plans.value.value.data.length" class="fee-empty">No fee structures for this year.</p>
        <div v-else-if="plans.value.value" class="fee-scroll" tabindex="0" role="region" aria-label="Fee structures table">
          <table class="fee-table">
            <thead><tr><th scope="col">Structure</th><th scope="col">Class</th><th scope="col">Effective from</th><th scope="col">Late fee</th><th scope="col">Details</th></tr></thead>
            <tbody><tr v-for="row in plans.value.value.data" :key="row.id"><td>{{ row.name }}</td><td>{{ planClass(row) }}</td><td>{{ row.starts_on }}</td><td class="money">{{ pkr(row.late_fee_paisa) }}</td><td><button class="text-link" type="button" :aria-label="'View '+row.name+' revision'" @click="show(row.id)">View</button></td></tr></tbody>
          </table>
        </div>
        <FeePager v-model="plans.page.value" :meta="plans.value.value?.meta" />
      </template>
    </section>

    <RegistryDialog :open="detailId!==undefined" title="Fee structure revision" @close="detailId=undefined;selected.reset()">
      <div class="fee-stack">
        <FeeFeedback :error="selected.error.value" retry @retry="selected.load" />
        <p v-if="selected.busy.value" role="status">Loading structure…</p>
        <template v-if="selected.value.value">
          <p><strong>{{ selected.value.value.name }}</strong> · from {{ selected.value.value.starts_on }}</p>
          <ul><li v-for="line in selected.value.value.items" :key="line.fee_head_id">{{ line.label || line.fee_head_name || 'Head '+line.fee_head_id }} · {{ pkr(line.amount_paisa) }}</li></ul>
          <p class="fee-note">Late fee: {{ pkr(selected.value.value.late_fee_paisa) }}</p>
        </template>
      </div>
    </RegistryDialog>
  </div>
</template>
