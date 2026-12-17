<script setup lang="ts">
import {computed,onMounted,ref,watch} from 'vue'
import Alert from '../../components/Alert.vue'
import Field from '../../components/Field.vue'
import {useAttendanceRead} from '../attendance/state'
import {portalError,read,write} from './api'

type Template={type:'announcement.published';channel:'in_app';heading:string;body:string}
type Delivery={id:number;type:string;status:'pending'|'ready'|'blocked'|'failed';attempts:number;last_failure_code:string|null;available_at:string;completed_at:string|null;history:Array<{event_id:number;sequence:number;status:string;failure_code:string|null;created_at:string}>}
const templates=useAttendanceRead<Template[]>(),events=useAttendanceRead<Delivery[]>()
const current=computed(()=>templates.value.value?.find(x=>x.type==='announcement.published' && x.channel==='in_app'))
const heading=ref(''),body=ref(''),busy=ref(false),error=ref(''),success=ref('')
watch(current,item=>{if(item){heading.value=item.heading;body.value=item.body}})
const templatePath='/portal-office/notification-templates'
const templateTip='Use {{title}} and {{body}} for the announcement title and text.'
function loadTemplates(){return templates.load(s=>read<Template[]>(templatePath,s))}
function loadEvents(){return events.load(s=>read<Delivery[]>('/portal-office/notification-events',s))}
onMounted(()=>Promise.all([loadTemplates(),loadEvents()]))
async function save(){
 if(busy.value||!current.value)return
 busy.value=true;error.value='';success.value=''
 try{
  await write<Template>(templatePath+'/announcement.published','PATCH',{heading:heading.value.trim(),body:body.value.trim()})
  success.value='In-app announcement template saved.';await loadTemplates()
 }catch(e){error.value=portalError(e)}
 finally{busy.value=false}
}
</script>
<template>
 <section class="panel portal-panel" aria-label="In-app notification settings">
   <h2>In-app notification template</h2>
   <p class="portal-muted">{{ templateTip }} External providers are disabled.</p>
   <Alert v-if="error">{{ error }}</Alert><Alert v-if="success" kind="success">{{ success }}</Alert>
   <Alert v-if="templates.error.value">{{ portalError(templates.error.value) }} <button class="text-link" type="button" @click="loadTemplates">Retry template</button></Alert>
   <form v-if="current" class="portal-form" @submit.prevent="save">
     <Field label="Notification title" for-id="event-heading" required><input id="event-heading" v-model="heading" maxlength="160" :disabled="busy" required /></Field>
     <Field label="Notification text" for-id="event-body" required><textarea id="event-body" v-model="body" maxlength="800" rows="4" :disabled="busy" required /></Field>
     <div><button class="btn btn-primary" type="submit" :disabled="busy">Save notification template</button></div>
   </form>
   <p v-else-if="templates.value.value" class="portal-empty">No template configured.</p>
 </section>
 <section class="panel portal-panel" aria-label="Notification delivery history">
   <div class="portal-flex portal-between"><h2>In-app delivery history</h2><button type="button" class="btn btn-secondary btn-small" :disabled="events.busy.value" @click="loadEvents">Refresh delivery history</button></div>
   <Alert v-if="events.error.value">{{ portalError(events.error.value) }}</Alert>
   <p v-if="events.busy.value" role="status">Loading delivery history…</p>
   <p v-if="events.value.value && !events.value.value.length" class="portal-empty">No in-app delivery events yet.</p>
   <ul v-if="events.value.value" class="portal-list"><li v-for="row in events.value.value" :key="row.id">
     <div class="portal-flex portal-between"><strong>Event #{{ row.id }} · {{ row.type }}</strong><span class="portal-state">{{ row.status }}</span></div>
     <p class="portal-muted">Attempts: {{ row.attempts }}<template v-if="row.last_failure_code"> · Failure: {{ row.last_failure_code }}</template></p>
     <details v-if="row.history.length"><summary>Attempt history</summary><ul><li v-for="step in row.history" :key="step.sequence">Attempt {{ step.sequence }} · {{ step.status }}<template v-if="step.failure_code"> · {{ step.failure_code }}</template></li></ul></details>
   </li></ul>
 </section>
</template>
