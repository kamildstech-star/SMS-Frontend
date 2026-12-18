<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import Alert from '../../components/Alert.vue'
import Field from '../../components/Field.vue'
import RecordPages from '../hr/RecordPages.vue'
import RecordState from '../hr/RecordState.vue'
import { fetchOptions, sendData, useAction, useQuery, useTable } from '../hr/shared'
import type { CatalogRow, Direction, Kind, Option } from './contracts'

const props=defineProps<{kind:Kind; manage:boolean}>()
const headings={vehicles:'Vehicles',drivers:'Drivers',routes:'Routes',stops:'Route stops'}
const labels={vehicles:'vehicle',drivers:'driver',routes:'route',stops:'stop'}
const formId=computed(()=> 'transport-'+props.kind)
const path='/transport/'+props.kind
const routeId=ref<number>()
const routes=useQuery(signal=>fetchOptions<CatalogRow>('/transport/routes',{},signal),props.kind==='stops')
const people=useQuery(signal=>fetchOptions<Option>('/transport/staff',{},signal),props.kind==='drivers' && props.manage)
const search=ref('')
const filter=ref('')
const table=useTable<CatalogRow>(path,()=>({q:filter.value,route_id:props.kind==='stops'?routeId.value:undefined}),props.kind!=='stops')
const action=useAction()
const editId=ref<number>()
const opened=ref(false)
const blank=()=>({code:'',name:'',seats:1,safety:'',license:'',staff:undefined as number|undefined,active:true,direction:'inbound' as Direction,position:1})
const draft=ref(blank())
watch(routeId,async id=>{
  editId.value=undefined
  opened.value=false
  table.reset()
  if(id) await table.first()
})
function open(row?:CatalogRow) {
  action.clear()
  editId.value=row?.id
  draft.value=row?{code:row.code??row.registration_no??'',name:row.name,seats:row.seats??1,safety:row.safety_valid_until??'',
    license:row.license_valid_until??'',staff:row.staff_id??undefined,active:row.is_active??true,direction:row.direction??'inbound',position:row.position??1}:blank()
  opened.value=true
}
const routeReady=computed(()=>props.kind!=='stops'||!!routeId.value)
async function save(){
  if(!props.manage||!routeReady.value)return
  const v=draft.value, id=editId.value
  const code=props.kind==='vehicles'?'registration_no':'code'
  const body:Record<string,unknown>={[code]:v.code.trim(),name:v.name.trim()}
  if(props.kind!=='stops') body.is_active=v.active
  if(props.kind==='vehicles') Object.assign(body,{seats:v.seats,safety_valid_until:v.safety||null})
  if(props.kind==='drivers') Object.assign(body,{staff_id:v.staff??null,license_valid_until:v.license})
  if(props.kind==='routes') body.direction=v.direction
  if(props.kind==='stops') Object.assign(body,{position:v.position,...(!id?{route_id:routeId.value}:{})})
  await action.run(async()=>{
    await sendData(path+(id?'/'+id:''),id?'PATCH':'POST',body)
    opened.value=false
    await table.first()
  },id?'Changes saved.':'Transport record added.')
}
function apply(){filter.value=search.value.trim();void table.first()}
</script>
<template>
 <section class="panel hr-card hr-stack" :aria-label="headings[kind]">
  <h2>{{headings[kind]}}</h2>
  <Field v-if="kind==='stops'" label="Route" for-id="tr-stops-route">
   <select id="tr-stops-route" v-model.number="routeId">
    <option :value="undefined">Choose a route</option><option v-for="route in routes.value.value ?? []" :key="route.id" :value="route.id">{{route.code}} · {{route.name}}</option>
   </select>
  </Field>
  <Alert v-if="routes.error.value">{{routes.error.value}} <button type="button" class="btn btn-secondary" @click="routes.load">Reload routes</button></Alert>
  <Alert v-if="action.error.value">{{action.error.value}}</Alert><Alert v-if="action.notice.value" kind="success">{{action.notice.value}}</Alert>
  <template v-if="routeReady">
   <div class="transport-toolbar">
    <form class="hr-row" @submit.prevent="apply">
     <Field label="Find by name or code" :for-id="formId+'-search'"><input :id="formId+'-search'" v-model="search" maxlength="160" /></Field>
     <button type="submit" class="btn btn-secondary hr-form-actions">Search</button>
    </form>
    <button v-if="manage" type="button" class="btn btn-primary" :disabled="action.busy.value" @click="open()">Add {{labels[kind]}}</button>
   </div>
   <form v-if="opened && manage" class="hr-stack" @submit.prevent="save">
    <fieldset class="hr-stack" :disabled="action.busy.value">
     <legend>{{editId?'Edit':'Add'}} {{labels[kind]}}</legend>
     <div class="hr-row transport-fields">
      <Field :label="kind==='vehicles'?'Registration number':'Code'" :for-id="formId+'-code'" required><input :id="formId+'-code'" v-model.trim="draft.code" maxlength="30" pattern="[A-Za-z0-9][A-Za-z0-9_\-]*" required /></Field>
      <Field label="Name" :for-id="formId+'-name'" required><input :id="formId+'-name'" v-model.trim="draft.name" maxlength="100" required /></Field>
      <Field v-if="kind==='vehicles'" label="Passenger seats" :for-id="formId+'-seats'" required><input :id="formId+'-seats'" v-model.number="draft.seats" type="number" min="1" max="250" required /></Field>
      <Field v-if="kind==='vehicles'" label="Safety validity date (optional)" :for-id="formId+'-safety'"><input :id="formId+'-safety'" v-model="draft.safety" type="date" /></Field>
      <Field v-if="kind==='drivers'" label="License validity date" :for-id="formId+'-license'" required><input :id="formId+'-license'" v-model="draft.license" type="date" required /></Field>
      <Field v-if="kind==='drivers'" label="Linked staff member (optional)" :for-id="formId+'-staff'">
       <select :id="formId+'-staff'" v-model.number="draft.staff"><option :value="undefined">No staff link</option><option v-for="person in people.value.value ?? []" :key="person.id" :value="person.id">{{person.name}}</option></select>
      </Field>
      <Field v-if="kind==='routes'" label="Direction" :for-id="formId+'-direction'">
       <select :id="formId+'-direction'" v-model="draft.direction"><option value="inbound">Inbound to school</option><option value="outbound">Outbound from school</option></select>
      </Field>
      <Field v-if="kind==='stops'" label="Stop position" :for-id="formId+'-position'" required><input :id="formId+'-position'" v-model.number="draft.position" type="number" min="1" max="100" required /></Field>
     </div>
     <p v-if="people.error.value" class="hr-muted">Staff choices are unavailable. <button type="button" class="btn btn-secondary" @click="people.load">Retry</button></p>
     <label v-if="kind!=='stops'" class="transport-check"><input v-model="draft.active" type="checkbox" /> Available for new runs</label>
     <div class="hr-row"><button class="btn btn-primary" type="submit">Save {{labels[kind]}}</button><button class="btn btn-secondary" type="button" @click="opened=false">Cancel</button></div>
    </fieldset>
   </form>
   <RecordState :loading="table.loading.value" :error="table.error.value" :empty="!table.rows.value.length" empty-label="No transport records match." @retry="table.load" />
   <div v-if="table.rows.value.length" class="transport-list">
    <article v-for="row in table.rows.value" :key="row.id" class="transport-list-row">
     <div><h3>{{row.name}}</h3><p class="hr-muted">{{row.code??row.registration_no}}<template v-if="kind==='vehicles'"> · {{row.seats}} seats<template v-if="row.safety_valid_until"> · Safety valid through {{row.safety_valid_until}}</template></template><template v-else-if="kind==='drivers'"> · License valid through {{row.license_valid_until}}</template><template v-else-if="kind==='routes'"> · {{row.direction}}</template><template v-else> · Stop {{row.position}}</template><template v-if="row.is_active===false"> · Retired</template></p></div>
     <button v-if="manage" type="button" class="btn btn-secondary" :aria-label="'Edit '+row.name" :disabled="action.busy.value" @click="open(row)">Edit</button>
    </article>
   </div>
   <RecordPages :meta="table.meta.value" :busy="table.loading.value" @move="table.move" />
  </template>
 </section>
</template>
