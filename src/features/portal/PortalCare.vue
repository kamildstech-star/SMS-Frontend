<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, reactive, ref, watch } from 'vue'
import Alert from '../../components/Alert.vue'
import Field from '../../components/Field.vue'
import {useAttendanceRead} from '../attendance/state'
import {careCreate,careList,portalError} from './api'
import type { Care, RequestKind } from './contracts'
const props=defineProps<{child:number;parent:boolean}>()
const list=useAttendanceRead<Care[]>()
const form=reactive({kind:'message' as RequestKind,subject:'',message:'',starts_on:'',ends_on:''})
const busy=ref(false),note=ref(''),error=ref('')
const heading=computed(()=>({leave:'Leave request',message:'Message to school',meeting:'Meeting request'}[form.kind]))
let alive=true
watch(()=>form.kind,()=>{form.starts_on='';form.ends_on=''})
function load(){return list.load(signal=>careList(props.child,signal))}
onMounted(load);onBeforeUnmount(()=>{alive=false})
async function submit(){
 if (busy.value || (form.kind==='meeting' && !props.parent)) return
 busy.value=true;error.value='';note.value=''
 try {
  await careCreate(props.child,{kind:form.kind,subject:form.subject.trim(),message:form.message.trim(),...(form.starts_on?{starts_on:form.starts_on}:{}),...(form.ends_on?{ends_on:form.ends_on}:{})})
  if(alive){form.subject='';form.message='';form.starts_on='';form.ends_on='';note.value='Request sent to your school portal inbox.';await load()}
 }catch(e){if(alive){error.value=portalError(e);await load()}}
 finally{if(alive)busy.value=false}
}
</script>
<template>
  <section class="panel portal-panel" aria-labelledby="care-title">
    <h2 id="care-title">Requests and messages</h2>
    <p class="portal-muted">Send a school message or request. Leave and meetings are not approved until the school responds.</p>
    <Alert v-if="error">{{ error }}</Alert><Alert v-if="note" kind="success">{{ note }}</Alert>
    <form class="portal-form" @submit.prevent="submit">
      <div class="portal-grid">
        <Field label="Request type" for-id="care-type"><select id="care-type" v-model="form.kind" :disabled="busy"><option value="message">Message</option><option value="leave">Leave request</option><option v-if="parent" value="meeting">Parent-teacher meeting</option></select></Field>
        <Field label="Subject" for-id="care-subject" required><input id="care-subject" v-model="form.subject" maxlength="140" :disabled="busy" required/></Field>
      </div>
      <div v-if="form.kind==='leave'" class="portal-grid">
        <Field label="Leave starts on" for-id="care-from" required><input id="care-from" v-model="form.starts_on" type="date" :disabled="busy" required /></Field>
        <Field label="Leave ends on" for-id="care-to" required><input id="care-to" v-model="form.ends_on" type="date" :min="form.starts_on" :disabled="busy" required /></Field>
      </div>
      <Field v-if="form.kind==='meeting'" label="Requested meeting date" for-id="care-meeting" required><input id="care-meeting" v-model="form.starts_on" type="date" :disabled="busy" required /></Field>
      <Field label="Details" for-id="care-body" required><textarea id="care-body" v-model="form.message" rows="4" maxlength="1500" :disabled="busy" required /></Field>
      <div><button type="submit" class="btn btn-primary" :disabled="busy">{{ busy?'Sending…':'Send '+heading.toLowerCase() }}</button></div>
    </form>
    <h3>Request history</h3>
    <p v-if="list.busy.value" role="status">Loading request history…</p>
    <Alert v-if="list.error.value">{{ portalError(list.error.value) }} <button type="button" class="text-link" @click="load">Retry history</button></Alert>
    <p v-if="list.value.value && !list.value.value.length" class="portal-empty">No requests yet.</p>
    <ul v-if="list.value.value" class="portal-list"><li v-for="row in list.value.value" :key="row.id"><div class="portal-flex portal-between"><strong>{{ row.subject }}</strong><span class="portal-state">{{ row.kind }} · {{ row.status }}</span></div>
      <p class="portal-muted">{{ row.created_at?.slice(0,10) }}<template v-if="row.starts_on"> · {{ row.starts_on }}<template v-if="row.ends_on"> to {{ row.ends_on }}</template></template></p>
      <p class="portal-prose">{{ row.message }}</p><p v-if="row.staff_response" class="portal-prose"><strong>School reply:</strong> {{ row.staff_response }}</p>
    </li></ul>
  </section>
</template>
