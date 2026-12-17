<script setup lang="ts">
import {computed,onBeforeUnmount,ref,watch} from 'vue'
import Alert from '../../components/Alert.vue'
import Field from '../../components/Field.vue'
import RegistryDialog from '../registry/RegistryDialog.vue'
import {useAttendanceRead} from '../attendance/state'
import {portalError,staffReview,staffSubmissionFile,staffSubmissions} from './api'
import type {StaffWork} from './contracts'
import './portal.css'

const props=defineProps<{assignment:number;canReview:boolean}>()
const emit=defineEmits<{reviewed:[]}>()
const list=useAttendanceRead<StaffWork[]>()
const show=ref(false), row=ref<StaffWork>(), score=ref<string|number>(''), feedback=ref('')
const busy=ref(false), downloading=ref(false), error=ref(''),success=ref('')
const active=computed(()=>row.value!==undefined)
let alive=true, fileAbort:AbortController|undefined
onBeforeUnmount(()=>{alive=false;fileAbort?.abort()})
function load(){return list.load(s=>staffSubmissions(props.assignment,s))}
function toggle(){if(busy.value)return;show.value=!show.value;if(show.value)void load();else list.reset()}
watch(()=>props.assignment,()=>{show.value=false;row.value=undefined;list.reset();fileAbort?.abort()})
function edit(item:StaffWork){row.value=item;score.value=item.score??'';feedback.value=item.feedback??'';error.value='';success.value=''}
async function submit(){
 if(!row.value||!props.canReview||busy.value)return
 const input=score.value===''?null:Number(score.value)
 if(input!==null&&(!Number.isInteger(input)||input<0||input>100)){error.value='Use an optional whole number from 0 to 100.';return}
 busy.value=true;error.value='';success.value=''
 try{
  await staffReview(props.assignment,row.value.student_id,{expected_version:row.value.assignment_version,score:input,feedback:feedback.value.trim()||null})
  if(alive){row.value=undefined;success.value='Online submission reviewed.';await load();emit('reviewed')}
 }catch(e){if(alive){error.value=portalError(e);row.value=undefined;await load()}}
 finally{if(alive)busy.value=false}
}
async function download(item:StaffWork){
 if(downloading.value)return
 const req=new AbortController();fileAbort=req;downloading.value=true;error.value=''
 try{await staffSubmissionFile(props.assignment,item.student_id,item.filename,req.signal)}
 catch(e){if(!req.signal.aborted)error.value=portalError(e)}
 finally{if(!req.signal.aborted)downloading.value=false}
}
</script>
<template>
 <section class="portal-stack" aria-label="Student portal submissions">
   <div class="portal-flex portal-between"><h3>Student portal submissions</h3><button type="button" class="btn btn-secondary btn-small" :aria-expanded="show" :disabled="busy" @click="toggle">{{ show?'Hide online work':'Show online work' }}</button></div>
   <template v-if="show">
     <p class="portal-muted">Files submitted by verified student accounts. Online and offline work share one completion entry per pupil.</p>
     <Alert v-if="error && !row">{{ error }}</Alert><Alert v-if="success" kind="success">{{ success }}</Alert>
     <p v-if="list.busy.value" role="status">Loading online submissions…</p>
     <Alert v-if="list.error.value">{{ portalError(list.error.value) }} <button type="button" class="text-link" @click="load">Retry online list</button></Alert>
     <p v-if="list.value.value && !list.value.value.length" class="portal-empty">No online submissions to show.</p>
     <ul v-if="list.value.value" class="portal-list"><li v-for="item in list.value.value" :key="item.student_id">
       <div class="portal-flex portal-between"><strong>{{ item.student_name }} · {{ item.admission_no }}</strong><span class="portal-state">{{ item.late?'Received late':'Received online' }}</span></div>
       <p class="portal-muted">{{ item.received_on }} · {{ item.filename }}<template v-if="item.score!==null"> · Score {{ item.score }} / 100</template></p><p v-if="item.feedback" class="portal-prose">{{ item.feedback }}</p>
       <div class="portal-flex"><button type="button" class="btn btn-secondary btn-small" :disabled="downloading||busy" @click="download(item)">Download online work</button><button v-if="canReview" type="button" class="btn btn-secondary btn-small" :disabled="busy" @click="edit(item)">Review online work</button></div>
     </li></ul>
   </template>
   <RegistryDialog :open="active" title="Review online submission" :busy="busy" @close="row=undefined">
     <form class="portal-panel portal-form" @submit.prevent="submit">
       <p>{{ row?.student_name }} · {{ row?.admission_no }}</p>
       <Alert v-if="error">{{ error }}</Alert>
       <Field label="Score out of 100 (optional)" for-id="online-score"><input id="online-score" v-model="score" type="number" min="0" max="100" step="1" :disabled="busy" /></Field>
       <Field label="Feedback (optional)" for-id="online-feedback"><textarea id="online-feedback" v-model="feedback" maxlength="1500" rows="4" :disabled="busy" /></Field>
       <button type="submit" class="btn btn-primary" :disabled="busy">{{ busy?'Saving…':'Save online review' }}</button>
     </form>
   </RegistryDialog>
 </section>
</template>
