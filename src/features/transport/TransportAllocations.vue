<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import Alert from '../../components/Alert.vue'
import Field from '../../components/Field.vue'
import RecordPages from '../hr/RecordPages.vue'
import RecordState from '../hr/RecordState.vue'
import { fetchOptions, sendData, useAction, useQuery, useTable } from '../hr/shared'
import EndTransportForm from './EndTransportForm.vue'
import { pkr, type CatalogRow, type Enrollment, type Run, type Seat } from './contracts'
const props=defineProps<{manage:boolean}>()
const path='/transport/allocations'
const q=ref(''), on=ref('')
const applied=ref({q:'',on:''})
const table=useTable<Seat>(path,()=>applied.value)
const action=useAction()
const closed=ref<Seat>()
const create=ref(false)
const studentSearch=ref('')
const blank=()=>({run:undefined as number|undefined,enrollment:undefined as number|undefined,pickup:undefined as number|undefined,dropoff:undefined as number|undefined,from:'',until:''})
const form=ref(blank())
const runs=useQuery(signal=>fetchOptions<Run>('/transport/runs',{on:form.value.from},signal),false)
const run=computed(()=>runs.value.value?.find(r=>r.id===form.value.run))
const stops=useQuery(signal=>fetchOptions<CatalogRow>('/transport/stops',{route_id:run.value?.route_id},signal),false)
const enrollmentOptions=useQuery(signal=>fetchOptions<Enrollment>('/transport/enrollments',{on:form.value.from,q:studentSearch.value.trim()},signal),false)
const dropOffs=computed(()=>{
 const all=stops.value.value??[]
 const pick=all.find(s=>s.id===form.value.pickup)
 return pick?all.filter(s=>(s.position??0)>(pick.position??0)):[]
})
watch(()=>form.value.from,date=>{
 form.value.run=undefined;form.value.enrollment=undefined
 runs.reset();enrollmentOptions.reset()
 if(date&&create.value)void runs.load()
})
watch(run,value=>{
 form.value.pickup=undefined;form.value.dropoff=undefined
 stops.reset()
 if(value&&create.value)void stops.load()
})
watch(()=>form.value.pickup,()=>{form.value.dropoff=undefined})
function refresh(){applied.value={q:q.value.trim(),on:on.value};void table.first()}
function open(){action.clear();closed.value=undefined;studentSearch.value='';form.value=blank();create.value=true}
function end(row:Seat){action.clear();create.value=false;closed.value=row}
function find(){form.value.enrollment=undefined;if(form.value.from&&studentSearch.value.trim().length>=2)void enrollmentOptions.load()}
async function save(){
 const f=form.value
 if(!props.manage||!f.run||!f.enrollment||!f.pickup||!f.dropoff)return
 await action.run(async()=>{
  await sendData(path,'POST',{run_id:f.run,enrollment_id:f.enrollment,pickup_stop_id:f.pickup,dropoff_stop_id:f.dropoff,starts_on:f.from,ends_on:f.until})
  create.value=false
  await table.first()
 },'Student seat allocated. No fee transaction was posted.')
}
async function endSeat(ends_on:string,reason:string){
 const row=closed.value
 if(!props.manage||!row)return
 await action.run(async()=>{
  await sendData(path+'/'+row.id+'/end','POST',{ends_on,reason,expected_version:row.version})
  closed.value=undefined
  await table.load()
 },'Allocation end recorded. Earlier service history was kept.')
}
</script>
<template>
 <section class="panel hr-card hr-stack" aria-label="Student transport allocations">
  <h2>Student allocations</h2><p class="hr-muted">Assign enrolled students to an ordered pickup and drop-off. Choose a date to view the effective passenger roster.</p>
  <div class="transport-toolbar">
   <form class="hr-row" @submit.prevent="refresh">
    <Field label="Find student or route" for-id="tr-alloc-q"><input id="tr-alloc-q" v-model="q" maxlength="160" /></Field>
    <Field label="Riding on (optional)" for-id="tr-alloc-on"><input id="tr-alloc-on" v-model="on" type="date" /></Field>
    <button type="submit" class="btn btn-secondary hr-form-actions">Filter</button>
   </form>
   <button v-if="manage" type="button" class="btn btn-primary" :disabled="action.busy.value" @click="open">Allocate seat</button>
  </div>
  <Alert v-if="action.error.value">{{action.error.value}}</Alert><Alert v-if="action.notice.value" kind="success">{{action.notice.value}}</Alert>
  <form v-if="create" class="hr-stack" @submit.prevent="save">
   <fieldset class="hr-stack" :disabled="action.busy.value">
    <legend>New student allocation</legend>
    <div class="hr-row transport-fields">
     <Field label="First service day" for-id="tr-alloc-start" required><input id="tr-alloc-start" v-model="form.from" type="date" required /></Field>
     <Field label="First day off service" for-id="tr-alloc-end" required><input id="tr-alloc-end" v-model="form.until" type="date" :min="form.from" :max="run?.ends_on" required /></Field>
     <Field label="Route run" for-id="tr-alloc-run" required>
      <select id="tr-alloc-run" v-model.number="form.run" :disabled="!form.from||runs.loading.value" required>
       <option :value="undefined">Choose a run</option><option v-for="r in runs.value.value??[]" :key="r.id" :value="r.id" :disabled="r.driver_staff_inactive">{{r.route_name}} · {{r.code}} · {{r.starts_at}}{{r.driver_staff_inactive ? ' · driver inactive' : ''}}</option>
      </select>
     </Field>
     <Field label="Pickup stop" for-id="tr-alloc-pick" required>
      <select id="tr-alloc-pick" v-model.number="form.pickup" :disabled="!run||stops.loading.value" required><option :value="undefined">Choose pickup</option><option v-for="s in stops.value.value??[]" :key="s.id" :value="s.id">{{s.position}} · {{s.name}}</option></select>
     </Field>
     <Field label="Drop-off stop" for-id="tr-alloc-drop" required>
      <select id="tr-alloc-drop" v-model.number="form.dropoff" :disabled="!form.pickup" required><option :value="undefined">Choose a later stop</option><option v-for="s in dropOffs" :key="s.id" :value="s.id">{{s.position}} · {{s.name}}</option></select>
     </Field>
    </div>
    <Alert v-if="runs.error.value||stops.error.value">{{runs.error.value||stops.error.value}} <button type="button" class="btn btn-secondary" @click="runs.error.value?runs.load():stops.load()">Retry options</button></Alert>
    <div class="hr-row transport-fields">
     <Field label="Student name or admission number" for-id="tr-alloc-student"><input id="tr-alloc-student" v-model="studentSearch" :disabled="!form.from" maxlength="160" @keydown.enter.prevent="find" /></Field>
     <button type="button" class="btn btn-secondary hr-form-actions" :disabled="!form.from||studentSearch.trim().length<2||enrollmentOptions.loading.value" @click="find">Find active enrollment</button>
     <Field label="Enrollment" for-id="tr-alloc-enrollment" required>
      <select id="tr-alloc-enrollment" v-model.number="form.enrollment" :disabled="enrollmentOptions.loading.value" required>
       <option :value="undefined">Choose a student</option><option v-for="e in enrollmentOptions.value.value??[]" :key="e.id" :value="e.id">{{e.student_name}} · {{e.admission_no}} · {{e.year_name}}</option>
      </select>
     </Field>
    </div>
    <Alert v-if="enrollmentOptions.error.value">{{enrollmentOptions.error.value}}</Alert>
    <p v-if="enrollmentOptions.value.value && !enrollmentOptions.value.value.length" class="hr-muted">No active enrollment matches on that date.</p>
    <div class="hr-row"><button class="btn btn-primary" type="submit" :disabled="!form.run||!form.enrollment||!form.pickup||!form.dropoff">Save allocation</button><button type="button" class="btn btn-secondary" @click="create=false">Cancel</button></div>
   </fieldset>
  </form>
  <EndTransportForm v-if="closed" :key="closed.id" :start="closed.starts_on" :end="closed.ends_on" :busy="action.busy.value" @cancel="closed=undefined" @save="endSeat" />
  <RecordState :loading="table.loading.value" :error="table.error.value" :empty="!table.rows.value.length" empty-label="No seat allocations match." @retry="table.load" />
  <div v-if="table.rows.value.length" class="transport-list">
   <article v-for="row in table.rows.value" :key="row.id" class="transport-list-row">
    <div><h3>{{row.student_name}} · {{row.admission_no}}</h3><p class="hr-muted">{{row.route_name}} · {{row.run_code}} · {{row.pickup_name}} to {{row.dropoff_name}}</p><p class="hr-muted">{{row.starts_on}} to before {{row.ends_on}} · {{pkr(row.monthly_fee_paisa)}} monthly</p><p v-if="row.enrollment_ends_on && row.enrollment_ends_on<row.ends_on" class="hr-muted">Enrollment ends {{row.enrollment_ends_on}}. Service stops on that date.</p></div>
    <button v-if="manage && row.starts_on<row.ends_on" type="button" class="btn btn-secondary" :aria-label="'End allocation for '+row.student_name" :disabled="action.busy.value" @click="end(row)">End allocation</button>
   </article>
  </div>
  <RecordPages :meta="table.meta.value" :busy="table.loading.value" @move="table.move" />
 </section>
</template>
