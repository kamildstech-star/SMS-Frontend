<script setup lang="ts">
import { computed, ref } from 'vue'
import Alert from '../../components/Alert.vue'
import Field from '../../components/Field.vue'
import PageHeading from '../../components/PageHeading.vue'
import { useSession } from '../../stores/session'
import { api, ApiError } from '../../services/request'
import type { Page } from '../../services/contracts'
import RecordPages from '../hr/RecordPages.vue'
import RecordState from '../hr/RecordState.vue'
import { displayError, query, sendData, useQuery } from '../hr/shared'
import InventoryPicker from './InventoryPicker.vue'
import InventoryStockReport from './InventoryStockReport.vue'
import '../hr/hr.css'

type Kind='items'|'vendors'|'assets'|'categories'
type Status='available'|'assigned'|'maintenance'|'retired'
type Action='assign'|'release'|'maintenance'|'make_available'|'retire'|'damage'
type Row={id:number;code:string;name:string;version:number;email?:string|null;phone?:string|null;unit?:string;
  stock?:number;reorder_level?:number;category_id?:number|null;category_name?:string|null;is_active?:boolean;vendor_id?:number|null;vendor_name?:string|null;serial_number?:string|null;
  status?:Status;staff_id?:number|null;staff_name?:string|null}
type Detail={id:number;kind?:'receipt'|'issue'|'reversal';delta?:number;reversal_of_id?:number|null;reversed_by_id?:number|null;reason?:string|null;recorded_on:string;
  action?:Action|'created';from_status?:Status|null;to_status?:Status;from_staff_name?:string|null;to_staff_name?:string|null;actor_name?:string|null;vendor_name?:string|null}
type Edit={id?:number;name:string;code:string;version?:number;email:string;phone:string;unit:string;reorder_level:number;
  is_active:boolean;vendor_id:number|null;vendor_name:string|null;serial_number:string;category_id:number|null;category_name:string|null}
type Draft={kind:'receipt'|'issue'|'reversal';quantity:number;reason:string;vendor_id:number|null;reversal_of_id?:number}
type Transition={action:Action;reason:string;staff_id:number|null}
type Retry={path:string;payload:Record<string,unknown>}
const session=useSession()
const canManage=computed(()=>session.can('inventory.manage'))
const kinds:Kind[]=['items','categories','assets','vendors']
const showReport=ref(false)
const labels:Record<Kind,string>={items:'Stock items',categories:'Item categories',assets:'Assets',vendors:'Vendors'}
const singular:Record<Kind,string>={items:'stock item',categories:'category',assets:'asset',vendors:'vendor'}
const actions:Record<Action,string>={assign:'Assign to staff',release:'Release assignment',maintenance:'Send to maintenance',
  make_available:'Return to service',retire:'Retire asset',damage:'Record damage'}
const allowed:Record<Status,Action[]>={available:['assign','maintenance','retire','damage'],assigned:['release','damage'],
  maintenance:['make_available','retire','damage'],retired:[]}
const kind=ref<Kind>('items'), page=ref(1), term=ref(''), search=ref(''), filter=ref(''), appliedFilter=ref('')
const category=ref<number|null>(null), appliedCategory=ref<number|null>(null), detailTerm=ref(''), detailSearch=ref('')
const editor=ref<Edit>(), selected=ref<Row>(), detailPage=ref(1), stockDraft=ref<Draft>(), transition=ref<Transition>()
const pending=ref<Retry>(), busy=ref(false), error=ref(''), notice=ref('')
const locked=computed(()=>busy.value||Boolean(pending.value))
const catalog=useQuery(signal=>api<Page<Row>>(query('/api/v1/inventory/'+kind.value,{
  q:term.value,status:appliedFilter.value,category_id:kind.value==='items'?appliedCategory.value:undefined,page:page.value,per_page:20
}),'GET',undefined,{signal}))
const currentPath=computed(()=>selected.value?'/api/v1/inventory/'+kind.value+'/'+selected.value.id:'')
const history=useQuery(signal=>api<Page<Detail>&{stock?:number}>(query(currentPath.value+(kind.value==='items'?'/movements':'/history'),{
  q:detailTerm.value,page:detailPage.value,per_page:20
}),'GET',undefined,{signal}),false)

function clearMessage(){ error.value='';notice.value='' }
function closeDetails(){
  selected.value=undefined; stockDraft.value=undefined; transition.value=undefined; detailTerm.value='';detailSearch.value='';history.reset()
}
function selectKind(next:Kind){
  if(locked.value||(!showReport.value&&kind.value===next))return
  showReport.value=false
  closeDetails(); editor.value=undefined; clearMessage()
  kind.value=next; page.value=1; term.value=''; search.value=''; filter.value=''; appliedFilter.value='';category.value=null;appliedCategory.value=null
  void catalog.load()
}
function find(){
  if(locked.value)return
  term.value=search.value.trim(); appliedFilter.value=filter.value;appliedCategory.value=category.value;page.value=1
  closeDetails(); editor.value=undefined; clearMessage()
  void catalog.load()
}
function loadPage(next:number){
  if(locked.value)return
  page.value=next;closeDetails();editor.value=undefined;clearMessage();void catalog.load()
}
function edit(row?:Row){
  if(locked.value)return
  closeDetails();clearMessage()
  editor.value={id:row?.id,version:row?.version,name:row?.name||'',code:row?.code||'',email:row?.email||'',phone:row?.phone||'',
    unit:row?.unit||'',reorder_level:row?.reorder_level??0,is_active:row?.is_active??true,
    vendor_id:row?.vendor_id??null,vendor_name:row?.vendor_name??null,serial_number:row?.serial_number||'',
    category_id:row?.category_id??null,category_name:row?.category_name??null}
}
async function save(){
  const form=editor.value
  if(!form||locked.value||!canManage.value)return
  busy.value=true;clearMessage()
  try{
    const fields:Record<string,unknown>={name:form.name.trim(),code:form.code.trim()}
    if(form.id)fields.expected_version=form.version
    if(kind.value==='categories')Object.assign(fields,{is_active:form.is_active})
    if(kind.value==='vendors')Object.assign(fields,{email:form.email.trim()||null,phone:form.phone.trim()||null,is_active:form.is_active})
    if(kind.value==='items')Object.assign(fields,{unit:form.unit.trim(),reorder_level:Number(form.reorder_level),vendor_id:form.vendor_id,category_id:form.category_id,is_active:form.is_active})
    if(kind.value==='assets')Object.assign(fields,{vendor_id:form.vendor_id,serial_number:form.serial_number.trim()||null})
    await sendData('/inventory/'+kind.value+(form.id?'/'+form.id:''),form.id?'PATCH':'POST',fields)
    editor.value=undefined;notice.value='Record saved.'
    await catalog.load()
  }catch(failure){error.value=displayError(failure)}
  finally{busy.value=false}
}
function show(row:Row){
  if(locked.value)return
  editor.value=undefined;clearMessage()
  selected.value=row;detailPage.value=1;stockDraft.value=undefined;transition.value=undefined
  void history.load()
}
function openReport(){ if(locked.value)return;closeDetails();editor.value=undefined;clearMessage();showReport.value=true }
function findHistory(){ if(locked.value)return; detailPage.value=1;detailTerm.value=detailSearch.value.trim();void history.load() }
function changeDetailPage(next:number){detailPage.value=next;void history.load()}
function recordMove(reverses?:number){
  if(!canManage.value||locked.value)return
  clearMessage();stockDraft.value={kind:reverses?'reversal':'receipt',quantity:1,reason:'',vendor_id:null,reversal_of_id:reverses}
}
function recordAction(action:Action){
  if(!canManage.value||locked.value)return
  clearMessage();transition.value={action,reason:'',staff_id:null}
}
function submitMove(){
  const draft=stockDraft.value
  if(!draft||!selected.value||locked.value||!canManage.value)return
  const payload:Record<string,unknown>={kind:draft.kind,reason:draft.reason.trim(),request_key:crypto.randomUUID()}
  if(draft.reversal_of_id)payload.reversal_of_id=draft.reversal_of_id
  else{
    payload.quantity=Number(draft.quantity)
    if(draft.kind==='receipt')payload.vendor_id=draft.vendor_id
  }
  void submit({path:currentPath.value+'/movements',payload})
}
function submitAction(){
  const form=transition.value
  if(!selected.value||!form||locked.value||!canManage.value)return
  const payload:Record<string,unknown>={action:form.action,reason:form.reason.trim(),expected_version:selected.value.version,request_key:crypto.randomUUID()}
  if(form.action==='assign')payload.staff_id=form.staff_id
  void submit({path:currentPath.value+'/actions',payload})
}
async function submit(request:Retry){
  if(busy.value)return
  busy.value=true;clearMessage()
  try{
    await api(request.path,'POST',request.payload)
    pending.value=undefined;stockDraft.value=undefined;transition.value=undefined
    const previous=selected.value
    detailPage.value=1
    await Promise.all([catalog.load(),history.load()])
    const fresh=catalog.value.value?.data.find(r=>r.id===previous?.id)
    if(fresh) selected.value=fresh
    else if(kind.value==='assets')closeDetails()
    notice.value='Inventory action recorded.'
  }catch(e){
    const uncertain=!(e instanceof ApiError)||e.status>=500
    pending.value=uncertain?request:undefined
    error.value=uncertain?'The server did not confirm this action. Review history or retry this exact request with its original key.':displayError(e)
  }finally{busy.value=false}
}
function displayStatus(row:Row){return row.status ?? (row.is_active?'active':'inactive')}
function detailLabel(row:Detail){
  return row.kind ?? (row.action==='created'?'Created':row.action?actions[row.action]:'')
}
</script>

<template>
  <PageHeading section="SCHOOL OPERATIONS" title="Inventory" description="Track supplies from stock movements and keep a dated record of who holds each asset." />
  <div class="hr-stack">
    <nav class="hr-nav" aria-label="Inventory views">
      <button v-for="key in kinds" :key="key" class="btn btn-secondary" type="button" :aria-pressed="!showReport&&kind===key" :disabled="locked" @click="selectKind(key)">{{ labels[key] }}</button>
      <button type="button" class="btn btn-secondary" :aria-pressed="showReport" :disabled="locked" @click="openReport">Stock report</button>
    </nav>
    <InventoryStockReport v-if="showReport" />
    <template v-else>
    <Alert v-if="error">{{ error }}</Alert><Alert v-if="notice" kind="success">{{ notice }}</Alert>
    <div v-if="pending" class="hr-row">
      <button class="btn btn-primary" type="button" :disabled="busy" @click="submit(pending)">Retry same action</button>
      <button class="btn btn-secondary" type="button" :disabled="busy||history.loading.value" @click="history.load">Refresh history</button>
    </div>

    <section class="panel hr-card hr-stack" aria-labelledby="inventory-list">
      <div class="hr-row hr-row-spread"><h2 id="inventory-list">{{ labels[kind] }}</h2>
        <button v-if="canManage" type="button" class="btn btn-primary" :disabled="locked" @click="edit()">Add {{ singular[kind] }}</button>
      </div>
      <form class="hr-row" @submit.prevent="find">
        <Field label="Name or code" for-id="inventory-search"><input id="inventory-search" v-model="search" maxlength="160" :disabled="locked" /></Field>
        <Field label="Status" for-id="inventory-filter">
          <select id="inventory-filter" v-model="filter" :disabled="locked">
            <option value="">All statuses</option>
            <template v-if="kind==='assets'"><option>available</option><option>assigned</option><option>maintenance</option><option>retired</option></template>
            <template v-else><option>active</option><option>inactive</option></template>
          </select>
        </Field>
        <InventoryPicker v-if="kind==='items'" id="inventory-category-filter" v-model="category" kind="category" label="Category filter" />
        <button class="btn btn-secondary hr-form-actions" type="submit" :disabled="locked||catalog.loading.value">Search {{ labels[kind].toLowerCase() }}</button>
      </form>
      <RecordState :loading="catalog.loading.value" :error="catalog.error.value" :empty="!catalog.value.value?.data.length" @retry="catalog.load">
        <div class="hr-scroll" tabindex="0" role="region" :aria-label="labels[kind]+' records'">
          <table class="hr-table">
            <thead><tr><th scope="col">Name / code</th><th scope="col">Status</th><th scope="col">{{ kind==='items'?'Stock on hand':kind==='assets'?'Current holder':kind==='vendors'?'Contact':'Category code' }}</th><th scope="col">Actions</th></tr></thead>
            <tbody><tr v-for="row in catalog.value.value?.data" :key="row.id">
              <th scope="row">{{ row.name }} <span class="hr-muted">{{ row.code }}</span></th>
              <td><span class="hr-chip" :data-status="displayStatus(row)">{{ displayStatus(row) }}</span></td>
              <td><template v-if="kind==='items'">{{ row.stock }} {{ row.unit }}<p class="hr-meta">{{row.category_name||'Uncategorized'}}</p>
                <p v-if="row.is_active && (row.stock??0)<=(row.reorder_level??0)" class="hr-meta">At or below reorder level ({{ row.reorder_level }})</p>
                </template><template v-else-if="kind==='assets'">{{ row.staff_name || 'Not assigned' }}</template>
                <template v-else-if="kind==='vendors'">{{ row.email || row.phone || 'Not recorded' }}</template><template v-else>{{row.code}}</template></td>
              <td><div class="hr-row">
                <button v-if="kind==='items'||kind==='assets'" class="btn btn-secondary btn-small" type="button" :disabled="locked" :aria-label="'View history for '+row.name" @click="show(row)">History</button>
                <button v-if="canManage && row.status!=='retired'" class="btn btn-secondary btn-small" type="button" :disabled="locked" :aria-label="'Edit '+row.name" @click="edit(row)">Edit</button>
                <span v-if="kind==='vendors'&&!canManage" class="hr-muted">Read only</span>
              </div></td>
            </tr></tbody>
          </table>
        </div>
      </RecordState>
      <RecordPages :meta="catalog.value.value?.meta" :busy="locked||catalog.loading.value" @move="loadPage" />
    </section>

    <section v-if="editor" class="panel hr-card hr-stack" aria-labelledby="inventory-editor">
      <h2 id="inventory-editor">{{ editor.id?'Edit':'Add' }} {{ singular[kind] }}</h2>
      <form class="hr-stack" @submit.prevent="save">
        <fieldset class="hr-stack" :disabled="busy">
          <legend class="sr-only">{{ singular[kind] }} details</legend>
          <div class="hr-grid">
            <Field label="Name" for-id="inventory-name" required><input id="inventory-name" v-model="editor.name" maxlength="160" required /></Field>
            <Field label="Code" for-id="inventory-code" required><input id="inventory-code" v-model="editor.code" pattern="[A-Za-z0-9][A-Za-z0-9.\-_]*" maxlength="40" required /></Field>
            <template v-if="kind==='vendors'">
              <Field label="Email" for-id="inventory-email"><input id="inventory-email" v-model="editor.email" type="email" maxlength="254" /></Field>
              <Field label="Phone" for-id="inventory-phone"><input id="inventory-phone" v-model="editor.phone" type="tel" maxlength="32" /></Field>
            </template>
            <template v-if="kind==='items'">
              <Field label="Unit (e.g., box or piece)" for-id="inventory-unit" required><input id="inventory-unit" v-model="editor.unit" maxlength="24" required /></Field>
              <Field label="Reorder level" for-id="inventory-reorder" required><input id="inventory-reorder" v-model.number="editor.reorder_level" type="number" min="0" max="1000000" step="1" required /></Field>
            </template>
            <Field v-if="kind==='assets'" label="Serial number" for-id="inventory-serial"><input id="inventory-serial" v-model="editor.serial_number" maxlength="100" /></Field>
          </div>
          <InventoryPicker v-if="kind==='items'||kind==='assets'" :key="editor.id||'new'" id="inventory-vendor" v-model="editor.vendor_id" kind="vendor" label="Preferred vendor" :initial-name="editor.vendor_name" />
          <InventoryPicker v-if="kind==='items'" :key="'category-'+(editor.id||'new')" id="inventory-category" v-model="editor.category_id" kind="category" label="Item category" :initial-name="editor.category_name" />
          <label v-if="kind!=='assets'" class="field-checkbox"><input type="checkbox" v-model="editor.is_active" /> Active</label>
          <div class="hr-row"><button type="submit" class="btn btn-primary">Save {{ singular[kind] }}</button>
            <button type="button" class="btn btn-secondary" @click="editor=undefined; clearMessage()">Cancel</button></div>
        </fieldset>
      </form>
    </section>

    <section v-if="selected" class="panel hr-card hr-stack" aria-labelledby="inventory-detail">
      <div class="hr-row hr-row-spread"><h2 id="inventory-detail">{{ selected.name }} history</h2>
        <button class="btn btn-secondary btn-small" type="button" :disabled="locked" @click="closeDetails">Close history</button></div>
      <p v-if="kind==='items' && history.value.value" class="hr-muted">Current stock: {{ history.value.value.stock }} {{ selected.unit }}.</p>
      <div v-if="canManage" class="hr-row">
        <button v-if="kind==='items' && selected.is_active" class="btn btn-primary" type="button" :disabled="locked" @click="recordMove()">Record movement</button>
        <button v-for="action in selected.status?allowed[selected.status]:[]" :key="action" class="btn btn-secondary btn-small" :disabled="locked"
          type="button" @click="recordAction(action)">{{ actions[action] }}</button>
      </div>

      <form v-if="stockDraft" class="hr-stack" @submit.prevent="submitMove">
        <fieldset class="hr-stack" :disabled="locked">
          <legend>{{ stockDraft.reversal_of_id?'Reverse movement #'+stockDraft.reversal_of_id:'Record stock movement' }}</legend>
          <div v-if="!stockDraft.reversal_of_id" class="hr-grid">
            <Field label="Movement" for-id="inventory-move-kind" required><select id="inventory-move-kind" v-model="stockDraft.kind"><option value="receipt">Receive stock</option><option value="issue">Issue stock</option></select></Field>
            <Field label="Whole-unit quantity" for-id="inventory-quantity" required>
              <input id="inventory-quantity" v-model.number="stockDraft.quantity" type="number" min="1" max="1000000" step="1" required />
            </Field>
          </div>
          <InventoryPicker v-if="stockDraft.kind==='receipt'" id="inventory-from-vendor" v-model="stockDraft.vendor_id" kind="vendor" label="Vendor for this receipt" />
          <Field label="Reason or document reference" for-id="inventory-move-reason" required><input id="inventory-move-reason" v-model="stockDraft.reason" maxlength="500" required /></Field>
          <p v-if="stockDraft.reversal_of_id" class="hr-muted">This records the opposite quantity without deleting the original movement.</p>
          <div class="hr-row"><button type="submit" class="btn btn-primary">Confirm {{ stockDraft.reversal_of_id?'reversal':'movement' }}</button>
            <button type="button" class="btn btn-secondary" @click="stockDraft=undefined; clearMessage()">Cancel</button></div>
        </fieldset>
      </form>

      <form v-if="transition" class="hr-stack" @submit.prevent="submitAction">
        <fieldset class="hr-stack" :disabled="locked">
          <legend>{{ actions[transition.action] }}</legend>
          <InventoryPicker v-if="transition.action==='assign'" id="inventory-holder" v-model="transition.staff_id" kind="staff" label="New holder" required />
          <Field label="Reason" for-id="inventory-action-reason" required><input id="inventory-action-reason" v-model="transition.reason" maxlength="500" required /></Field>
          <p v-if="transition.action==='damage'" class="hr-muted">This records the observed damage without changing custody or availability. Use a separate authorized action to release or send the asset to maintenance.</p>
          <p v-if="transition.action==='retire'"  class="hr-muted">A retired asset cannot be reissued or edited. Its history is kept.</p>
          <div class="hr-row"><button type="submit" class="btn btn-primary">Confirm asset action</button>
            <button type="button" class="btn btn-secondary" @click="transition=undefined; clearMessage()">Cancel</button></div>
        </fieldset>
      </form>

      <form class="hr-row" @submit.prevent="findHistory">
        <Field label="Search history" for-id="inventory-history-search"><input id="inventory-history-search" v-model="detailSearch" maxlength="160" :disabled="locked" /></Field>
        <button class="btn btn-secondary hr-form-actions" type="submit" :disabled="locked||history.loading.value">Search history</button>
      </form>
      <RecordState :loading="history.loading.value"  :error="history.error.value" :empty="!history.value.value?.data.length" @retry="history.load">
        <div class="hr-scroll" tabindex="0" role="region" aria-label="Inventory history records">
          <table class="hr-table"><thead><tr><th scope="col">Date</th><th scope="col">Action</th><th scope="col">Change</th><th scope="col">Reason</th>
            <th v-if="kind==='items' && canManage" scope="col">Correction</th></tr></thead>
            <tbody><tr v-for="row in history.value.value?.data" :key="row.id">
              <td>{{ row.recorded_on }}</td>
              <th scope="row">{{ detailLabel(row) }} <span class="hr-muted">#{{ row.id }}</span></th>
              <td v-if="kind==='items'">{{ (row.delta??0) > 0 ? '+' : '' }}{{ row.delta }}<p v-if="row.reversal_of_id" class="hr-meta">Reverses #{{ row.reversal_of_id }}</p><p v-if="row.reversed_by_id" class="hr-meta">Reversed by #{{ row.reversed_by_id }}</p></td>
              <td v-else>{{ row.from_status ? row.from_status+' → ':'' }}{{ row.to_status }}<p v-if="row.to_staff_name || row.from_staff_name" class="hr-meta">{{ row.from_staff_name || 'No holder' }} → {{ row.to_staff_name || 'No holder' }}</p></td>
              <td>{{ row.reason || '—' }}
                <p v-if="row.vendor_name" class="hr-meta">Vendor: {{ row.vendor_name }}</p>
                <p v-if="row.actor_name" class="hr-meta">Recorded by {{ row.actor_name }}</p>
              </td>
              <td v-if="kind==='items' && canManage">
                <button v-if="row.kind!=='reversal' && selected.is_active && !row.reversed_by_id"
                  class="btn btn-secondary btn-small" type="button" :disabled="locked" :aria-label="'Reverse movement '+row.id" @click="recordMove(row.id)">Reverse</button>
              </td>
            </tr></tbody>
          </table>
        </div>
      </RecordState>
      <RecordPages :meta="history.value.value?.meta" :busy="locked||history.loading.value" @move="changeDetailPage" />
    </section>
    </template>
  </div>
</template>
