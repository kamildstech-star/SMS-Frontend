<script setup lang="ts">
import { computed, ref } from 'vue'
import Alert from '../../components/Alert.vue'
import Field from '../../components/Field.vue'
import RecordPages from '../hr/RecordPages.vue'
import RecordState from '../hr/RecordState.vue'
import { fetchOptions, sendData, useAction, useQuery, useTable } from '../hr/shared'
import EndTransportForm from './EndTransportForm.vue'
import { pkr, toPaisa, type CatalogRow, type Run } from './contracts'
const props=defineProps<{manage:boolean}>()
const path='/transport/runs'
const q=ref(''), on=ref('')
const applied=ref({q:'',on:''})
const table=useTable<Run>(path,()=>applied.value)
const fields=['routes','vehicles','drivers'] as const
const options=useQuery(async signal=>{
 const values=await Promise.all(fields.map(kind=>fetchOptions<CatalogRow>('/transport/'+kind,{active:'yes'},signal)))
 return {routes:values[0]??[],vehicles:values[1]??[],drivers:values[2]??[]}
},props.manage)
const action=useAction()
const closed=ref<Run>()
const create=ref(false)
const blank=()=>({route:undefined as number|undefined,vehicle:undefined as number|undefined,driver:undefined as number|undefined,code:'',from:'',until:'',start:'',end:'',fee:'0'})
const form=ref(blank())
const price=computed(()=>toPaisa(form.value.fee))
function refresh(){applied.value={q:q.value.trim(),on:on.value};void table.first()}
function open(){action.clear();closed.value=undefined;form.value=blank();create.value=true}
function end(row:Run){action.clear();create.value=false;closed.value=row}
async function save(){
 const f=form.value
 if(!props.manage||price.value===null||!f.route||!f.vehicle||!f.driver)return
 await action.run(async()=>{
  await sendData(path,'POST',{route_id:f.route,vehicle_id:f.vehicle,driver_id:f.driver,code:f.code.trim(),starts_on:f.from,ends_on:f.until,
    starts_at:f.start,ends_at:f.end,monthly_fee_paisa:price.value})
  create.value=false
  await table.first()
 },'Service run scheduled.')
}
async function endRun(ends_on:string,reason:string){
 const row=closed.value
 if(!props.manage||!row)return
 await action.run(async()=>{
  await sendData(path+'/'+row.id+'/end','POST',{ends_on,reason,expected_version:row.version})
  closed.value=undefined
  await table.load()
 },'Run end recorded. Earlier service history was kept.')
}
</script>
<template>
 <section class="panel hr-card hr-stack" aria-label="Route runs">
  <h2>Route runs</h2><p class="hr-muted">Schedule recurring same-day service. Dates describe an interval: the end is the first day without service.</p>
  <div class="transport-toolbar">
   <form class="hr-row" @submit.prevent="refresh">
    <Field label="Find runs" for-id="transport-runs-q"><input id="transport-runs-q" v-model="q" maxlength="160" /></Field>
    <Field label="Service on (optional)" for-id="transport-runs-on"><input id="transport-runs-on" v-model="on" type="date" /></Field>
    <button type="submit" class="btn btn-secondary hr-form-actions">Filter</button>
   </form>
   <button v-if="manage" type="button" class="btn btn-primary" :disabled="action.busy.value" @click="open">Schedule run</button>
  </div>
  <Alert v-if="action.error.value">{{action.error.value}}</Alert><Alert v-if="action.notice.value" kind="success">{{action.notice.value}}</Alert>
  <form v-if="create" class="hr-stack" @submit.prevent="save">
   <fieldset class="hr-stack" :disabled="action.busy.value||options.loading.value">
    <legend>New route run</legend>
    <Alert v-if="options.error.value">{{options.error.value}} <button type="button" class="btn btn-secondary" @click="options.load">Retry options</button></Alert>
    <div class="hr-row transport-fields">
     <Field label="Route" for-id="tr-run-route" required><select id="tr-run-route" v-model.number="form.route" required><option :value="undefined">Choose a route</option><option v-for="r in options.value.value?.routes??[]" :key="r.id" :value="r.id">{{r.code}} · {{r.name}}</option></select></Field>
     <Field label="Vehicle" for-id="tr-run-vehicle" required><select id="tr-run-vehicle" v-model.number="form.vehicle" required><option :value="undefined">Choose a vehicle</option><option v-for="r in options.value.value?.vehicles??[]" :key="r.id" :value="r.id">{{r.registration_no}} · {{r.seats}} seats</option></select></Field>
     <Field label="Driver" for-id="tr-run-driver" required><select id="tr-run-driver" v-model.number="form.driver" required><option :value="undefined">Choose a driver</option><option v-for="r in options.value.value?.drivers??[]" :key="r.id" :value="r.id">{{r.code}} · {{r.name}}</option></select></Field>
     <Field label="Run code" for-id="tr-run-code" required><input id="tr-run-code" v-model.trim="form.code" maxlength="30" required /></Field>
     <Field label="First service day" for-id="tr-run-from" required><input id="tr-run-from" v-model="form.from" type="date" required /></Field>
     <Field label="First day off service" for-id="tr-run-until" required><input id="tr-run-until" v-model="form.until" type="date" required /></Field>
     <Field label="Local start time" for-id="tr-run-start" required><input id="tr-run-start" v-model="form.start" type="time" required /></Field>
     <Field label="Local end time" for-id="tr-run-end" required><input id="tr-run-end" v-model="form.end" type="time" required /></Field>
     <Field label="Monthly fare (PKR)" for-id="tr-run-fee" required><input id="tr-run-fee" v-model.trim="form.fee" inputmode="decimal" maxlength="11" required /></Field>
    </div>
    <p class="hr-muted">The quoted fare is frozen on the allocation. It does not generate an invoice or a payment.</p>
    <div class="hr-row"><button class="btn btn-primary" type="submit" :disabled="price===null||!form.route||!form.vehicle||!form.driver">Save run</button><button type="button" class="btn btn-secondary" @click="create=false">Cancel</button></div>
   </fieldset>
  </form>
  <EndTransportForm v-if="closed" :key="closed.id" :start="closed.starts_on" :end="closed.ends_on" :busy="action.busy.value" @cancel="closed=undefined" @save="endRun" />
  <RecordState :loading="table.loading.value" :error="table.error.value" :empty="!table.rows.value.length" empty-label="No route runs match." @retry="table.load" />
  <div v-if="table.rows.value.length" class="transport-list">
   <article v-for="row in table.rows.value" :key="row.id" class="transport-list-row">
    <div><h3>{{row.code}} · {{row.route_name}}</h3><p class="hr-muted">{{row.starts_on}} to before {{row.ends_on}} · {{row.starts_at}}–{{row.ends_at}}</p><p class="hr-muted">{{row.vehicle_name}} · {{row.driver_name}} · {{row.seat_capacity}} seats · {{pkr(row.monthly_fee_paisa)}}</p><p v-if="row.driver_staff_inactive && row.starts_on<row.ends_on" class="hr-muted">Linked driver is currently inactive. Verify replacement service; new allocations are blocked.</p></div>
    <button v-if="manage && row.starts_on<row.ends_on" class="btn btn-secondary" type="button" :aria-label="'End run '+row.code" :disabled="action.busy.value" @click="end(row)">End run</button>
   </article>
  </div>
  <RecordPages :meta="table.meta.value" :busy="table.loading.value" @move="table.move" />
 </section>
</template>
