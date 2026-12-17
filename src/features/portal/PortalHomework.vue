<script setup lang="ts">
import {computed,onBeforeUnmount,onMounted,ref} from 'vue'
import Alert from '../../components/Alert.vue'
import Field from '../../components/Field.vue'
import {useAttendanceRead} from '../attendance/state'
import {assignmentAttachment,familyHomework,ownSubmission,portalError,submitHomework} from './api'
import {fileProblem} from './model'
import type {PortalWork} from './contracts'
const props=defineProps<{child:number;learner:boolean}>()
const read=useAttendanceRead<PortalWork[]>()
const list=computed(()=>read.value.value)
const chosen=ref<number>(), file=ref<File>(), busy=ref(false), downloadBusy=ref(false), error=ref(''), success=ref('')
let controller:AbortController|undefined, alive=true
function load(){return read.load(signal=>familyHomework(props.child,signal))}
onMounted(load)
onBeforeUnmount(()=>{alive=false;controller?.abort()})
function pick(event:Event){file.value=(event.target as HTMLInputElement).files?.[0]}
function open(row:number){chosen.value=row;file.value=undefined;error.value='';success.value=''}
async function submit(row:PortalWork){
 if (busy.value || !props.learner || !row.can_submit || chosen.value!==row.id) return
 const problem=fileProblem(file.value);if(problem||!file.value){error.value=problem;return}
 busy.value=true;error.value='';success.value=''
 try{
   await submitHomework(props.child,row.id,file.value)
   if(alive){success.value='Homework submitted.';chosen.value=undefined;await load()}
 }catch(failure){if(alive){error.value=portalError(failure);await load()}}
 finally{if(alive)busy.value=false}
}
async function dl(row:number,name:string,attach?:number){
 if(downloadBusy.value)return
 controller=new AbortController();const ctrl=controller;downloadBusy.value=true;error.value=''
 try {if(attach)await assignmentAttachment(props.child,row,attach,name,ctrl.signal);else await ownSubmission(props.child,row,name,ctrl.signal)}
 catch(failure){if(alive)error.value=portalError(failure)}
 finally{if(alive)downloadBusy.value=false}
}
function state(text:string){return text.replaceAll('_',' ')}
</script>
<template>
  <section class="panel portal-panel" aria-labelledby="portal-hw-heading">
    <h2 id="portal-hw-heading">Homework</h2>
    <p v-if="!learner" class="portal-muted">Parents can view assignment status. Only a verified student account can submit work.</p>
    <p v-if="read.busy.value" role="status">Loading homework…</p>
    <Alert v-if="read.error.value">{{ portalError(read.error.value) }} <button type="button" class="text-link" @click="load">Retry homework</button></Alert>
    <Alert v-if="error">{{ error }}</Alert><Alert v-if="success" kind="success">{{ success }}</Alert>
    <p v-if="list && !list.length" class="portal-empty">No published assignments are available.</p>
    <ul v-if="list" class="portal-list">
      <li v-for="row in list" :key="row.id">
        <div class="portal-flex portal-between"><h3>{{ row.title }}</h3><span class="portal-state">{{ state(row.work.status) }}<template v-if="row.work.late"> · Late</template></span></div>
        <p class="portal-muted">{{ row.subject_name }} · Due {{ row.due_on }}<template v-if="row.status==='closed'"> · Closed</template></p>
        <p class="portal-prose">{{ row.instructions }}</p>
        <div v-if="row.attachments.length" class="portal-flex"><button v-for="item in row.attachments" :key="item.id" type="button" class="btn btn-secondary btn-small" :disabled="downloadBusy" @click="dl(row.id,item.name,item.id)">Download {{ item.name }}</button></div>
        <p v-if="row.work.online">Online submission · {{ row.work.online.submitted_at.slice(0,10) }} <button type="button" class="text-link" :disabled="downloadBusy" @click="dl(row.id,row.work.online.name)">Download submitted work</button></p>
        <p v-else-if="row.work.received_on">Received offline on {{ row.work.received_on }}</p>
        <p v-if="row.work.score!==null">Score: {{ row.work.score }} / 100</p><p v-if="row.work.feedback" class="portal-prose">Teacher feedback: {{ row.work.feedback }}</p>
        <div v-if="learner && row.can_submit">
          <button v-if="chosen!==row.id" type="button" class="btn btn-primary btn-small" :disabled="busy" @click="open(row.id)">Submit homework</button>
          <form v-else class="portal-form" @submit.prevent="submit(row)">
            <Field label="Your homework file" :for-id="'portal-submit-'+row.id" hint="PDF, JPEG or PNG, up to 5 MiB." required>
              <input :id="'portal-submit-'+row.id" type="file" accept="application/pdf,image/jpeg,image/png" :disabled="busy" required @change="pick" />
            </Field>
            <div class="portal-flex"><button type="submit" class="btn btn-primary" :disabled="busy||!file">{{ busy?'Submitting…':'Confirm submission' }}</button><button type="button" class="btn btn-secondary" :disabled="busy" @click="chosen=undefined">Cancel</button></div>
          </form>
        </div>
      </li>
    </ul>
  </section>
</template>
