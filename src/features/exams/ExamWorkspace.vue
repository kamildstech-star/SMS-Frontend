<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import Field from '../../components/Field.vue'
import Alert from '../../components/Alert.vue'
import RegistryDialog from '../registry/RegistryDialog.vue'
import ExamResults from './ExamResults.vue'
import { useSession } from '../../stores/session'
import { useAttendanceRead, useEditGuard } from '../attendance/state'
import { get, message, write } from './common'
import { displayHundredths, markHundredths } from './model'
import type { Exam, ExamOptions, ExamSubject, MarkStatus } from './contracts'

const props=defineProps<{examId:number;options?:ExamOptions}>()
const emit=defineEmits<{changed:[]}>()
const session=useSession()
const exam=useAttendanceRead<Exam>()
const row=exam.value
const chosen=ref(0)
const pending=ref(false)
const feedback=ref('')
const error=ref('')
const uncertain=ref(false)
const action=ref<'submit'|'approve'|'publish'|'reopen'|'revise'|'refresh-roster'|''>('')
const reason=ref('')
const dirty=ref(false)
const canManage=computed(()=>session.can('exams.all')&&session.can('exams.manage'))
const canResults=computed(()=>session.can('exams.all')&&session.can('exams.results'))
const allowMarks=computed(()=>row.value?.status==='draft'&&session.can('exams.mark')&&!pending.value&&!uncertain.value)
const selected=computed(()=>row.value?.subjects?.find(x=>x.id===chosen.value))
const availableSubjects=computed(()=>props.options?.class_subjects.filter(x=>x.year_id===row.value?.year_id&&x.year_class_id===row.value?.year_class_id&&!row.value?.subjects?.some(y=>y.class_subject_id===x.id&&y.id!==setup.editId))??[])
const marks=ref<Record<number,{status:MarkStatus|'';score:string}>>({})
const blankSetup={editId:0,subject:0,max:'',scheduled_on:'',starts_at:'',ends_at:''}
const setup=reactive({...blankSetup})
const removeSubject=ref<ExamSubject>()
const canConfigure=computed(()=>canManage.value&&row.value?.status==='draft'&&!row.value.published_revision&&!row.value.marks?.length)
const markFilter=ref('')
const visiblePupils=computed(()=>row.value?.roster?.filter(x=>[x.name,x.admission_no].some(y=>y.toLowerCase().includes(markFilter.value.trim().toLowerCase())))??[])
const confirmLeaving=useEditGuard(()=>dirty.value||pending.value,'Discard unsaved marks for this subject?')
function apply(next?:Exam){
  marks.value={}
  if(next&&!next.subjects?.some(x=>x.id===chosen.value))chosen.value=next.subjects?.[0]?.id??0
  for(const pupil of next?.roster??[]) {
    const mark=next?.marks?.find(x=>x.exam_subject_id===chosen.value&&x.student_id===pupil.student_id)
    marks.value[pupil.student_id]={status:mark?.status??'',score:mark?.score_hundredths==null?'':displayHundredths(mark.score_hundredths)}
  }
  dirty.value=false
}
watch(()=>props.examId,load,{immediate:true})
watch(row,apply)
async function load(){
  error.value='';feedback.value=''
  const id=props.examId
  await exam.load(signal=>get('/exams/'+id,{},signal))
  if(row.value?.id===id)uncertain.value=false
}
function choose(event:Event){
  const target=event.target as HTMLSelectElement
  if(!confirmLeaving()){target.value=String(chosen.value);return}
  chosen.value=Number(target.value);markFilter.value='';apply(row.value)
}
function markStatus(id:number,event:Event){
  const x=marks.value[id]
  if(!x)return
  x.status=(event.target as HTMLSelectElement).value as MarkStatus|''
  if(x.status!=='scored')x.score=''
  dirty.value=true
}
async function mutate(path:string, data:unknown, method:'POST'|'PUT'|'PATCH'|'DELETE', success:string){
  if(!row.value||pending.value||uncertain.value)return
  pending.value=true;error.value='';feedback.value=''
  const id=row.value.id
  try{
    const next=await write<Exam>('/exams/'+id+path,data,method)
    if(!next||next.id!==id)throw new Error('The server did not confirm this exam.')
    row.value=next;feedback.value=success;action.value='';reason.value='';emit('changed')
  }catch(e){
    error.value=message(e)
    const status=(e as {status?:number})?.status
    if(!status||status===409||status>=500){action.value='';uncertain.value=true}
  }finally{pending.value=false}
}
function editSubject(subject:ExamSubject){
  Object.assign(setup,{editId:subject.id,subject:subject.class_subject_id,max:displayHundredths(subject.max_hundredths),scheduled_on:subject.scheduled_on,starts_at:subject.starts_at.slice(0,5),ends_at:subject.ends_at.slice(0,5)})
}
async function deleteSubject(){
  if(!row.value||!removeSubject.value)return
  await mutate('/subjects/'+removeSubject.value.id,{expected_version:row.value.version},'DELETE','Scheduled subject removed.')
  if(!error.value){removeSubject.value=undefined;Object.assign(setup,blankSetup)}
  else if(uncertain.value)removeSubject.value=undefined
}
async function saveSubject(){
  const max=markHundredths(setup.max)
  if(max===null||max===0){error.value='Enter a positive maximum with up to two decimal places.';return}
  if(setup.starts_at>=setup.ends_at){error.value='The end time must be after the start time.';return}
  if(!row.value)return
  await mutate('/subjects'+(setup.editId?'/'+setup.editId:''),{expected_version:row.value.version,class_subject_id:setup.subject,max_hundredths:max,scheduled_on:setup.scheduled_on,starts_at:setup.starts_at,ends_at:setup.ends_at},setup.editId?'PATCH':'POST','Subject and schedule saved.')
  if(!error.value)Object.assign(setup,blankSetup)
}
async function saveMarks(){
  if(!row.value||!selected.value)return
  const records=[]
  for(const pupil of row.value.roster??[]){
    const m=marks.value[pupil.student_id]
    if(!m?.status)continue
    if(m.status==='scored'){
      const score=markHundredths(m.score)
      if(score===null||score>selected.value.max_hundredths){error.value='Enter marks within the maximum for '+pupil.name+' ('+pupil.admission_no+').';return}
      records.push({student_id:pupil.student_id,status:m.status,score_hundredths:score})
    }else records.push({student_id:pupil.student_id,status:m.status})
  }
  if(!records.length){error.value='Mark at least one pupil before saving.';return}
  await mutate('/marks',{expected_version:row.value.version,exam_subject_id:selected.value.id,records},'PUT','Marks saved.')
}
function confirmAction(){
  if(!row.value||!action.value)return
  const type=action.value
  void mutate('/'+type,{expected_version:row.value.version,...(type==='reopen'||type==='revise'||type==='refresh-roster'?{reason:reason.value}: {})},'POST','Exam workflow updated.')
}
</script>

<template>
  <div class="exam-stack">
    <section v-if="exam.busy.value" class="panel exam-panel" role="status">Loading exam…</section>
    <section v-else-if="exam.error.value" class="panel exam-panel"><Alert>{{ message(exam.error.value) }}</Alert><button type="button" class="btn btn-secondary" @click="load">Retry</button></section>
    <template v-else-if="row">
      <section class="panel exam-panel">
        <div class="exam-flex exam-head"><div><h2 class="exam-break">{{ row.name }}</h2><p class="exam-muted">{{ row.year_name }} · {{ row.term_name }} · {{ row.class_name }} · {{ row.section_name }}</p></div><span class="exam-badge">{{ row.status[0]?.toUpperCase()+row.status.slice(1) }}</span></div>
        <p class="exam-muted">Roster {{ row.roster_on }} · {{ row.roster?.length??0 }} pupils · Pass threshold {{ displayHundredths(row.pass_basis_points) }}%<template v-if="row.published_revision"> · Published revision {{ row.published_revision }}</template></p>
        <Alert v-if="error&&!action">{{ error }}</Alert><Alert v-if="feedback" kind="success">{{ feedback }}</Alert>
        <div class="exam-flex">
          <button v-if="uncertain" type="button" class="btn btn-secondary" @click="load">Reload exam before editing</button>
          <template v-if="session.can('exams.all')">
            <button v-if="row.status==='draft'&&session.can('exams.submit')" type="button" class="btn btn-primary" :disabled="pending||uncertain||dirty" @click="action='submit'">Submit marks</button>
            <button v-if="row.status==='draft'&&canManage&&!row.published_revision" type="button" class="btn btn-secondary" :disabled="pending||uncertain||dirty" @click="action='refresh-roster'">Refresh roster</button>
            <button v-if="row.status==='submitted'&&session.can('exams.approve')" type="button" class="btn btn-primary" :disabled="pending||uncertain" @click="action='approve'">Approve marks</button>
            <button v-if="row.status==='approved'&&session.can('exams.publish')" type="button" class="btn btn-primary" :disabled="pending||uncertain" @click="action='publish'">Publish results</button>
            <button v-if="(row.status==='submitted'||row.status==='approved')&&canManage" type="button" class="btn btn-secondary" :disabled="pending||uncertain" @click="action='reopen'">Return to draft</button>
            <button v-if="row.status==='published'&&canManage" type="button" class="btn btn-secondary" :disabled="pending||uncertain" @click="action='revise'">Start revision</button>
          </template>
        </div>
      </section>
      <section class="panel exam-panel">
        <h2>Exam schedule</h2>
        <p v-if="!row.subjects?.length" class="exam-muted">No subjects are configured for this exam or available to your account.</p>
        <ul v-else class="exam-list">
          <li v-for="subject in row.subjects" :key="subject.id" class="exam-item">
            <div class="exam-flex exam-head"><span><strong>{{ subject.name }}</strong> · {{ subject.scheduled_on }} · {{ subject.starts_at?.slice(0,5) }}–{{ subject.ends_at?.slice(0,5) }} · Maximum {{ displayHundredths(subject.max_hundredths) }}</span><div v-if="canConfigure" class="exam-flex"><button class="btn btn-secondary btn-small" type="button" :disabled="pending||uncertain||dirty" :aria-label="'Edit schedule for '+subject.name" @click="editSubject(subject)">Edit</button><button class="btn btn-ghost btn-small" type="button" :disabled="pending||uncertain||dirty" :aria-label="'Remove schedule for '+subject.name" @click="removeSubject=subject">Remove</button></div></div>
          </li>
        </ul>
        <form v-if="canConfigure&&availableSubjects.length" class="exam-stack" @submit.prevent="saveSubject">
          <div class="exam-grid">
            <Field label="Class subject" for-id="ex-subject" required><select id="ex-subject" v-model.number="setup.subject" required><option :value="0" disabled>Select subject</option><option v-for="item in availableSubjects" :key="item.id" :value="item.id">{{ item.name }}</option></select></Field>
            <Field label="Maximum marks" for-id="ex-max" required><input id="ex-max" v-model="setup.max" inputmode="decimal" required /></Field>
            <Field label="Exam date" for-id="ex-day" required><input id="ex-day" v-model="setup.scheduled_on" type="date" required /></Field>
            <Field label="Starts at" for-id="ex-start" required><input id="ex-start" v-model="setup.starts_at" type="time" required /></Field>
            <Field label="Ends at" for-id="ex-end" required><input id="ex-end" v-model="setup.ends_at" type="time" required /></Field>
          </div>
          <div><button class="btn btn-primary" :disabled="pending||uncertain||dirty||!setup.subject" >{{ setup.editId?'Save schedule changes':'Add subject and schedule' }}</button> <button v-if="setup.editId" type="button" class="btn btn-secondary" :disabled="pending" @click="Object.assign(setup,blankSetup)">Cancel edit</button></div>
        </form>
      </section>
      <section v-if="row.subjects?.length" class="panel exam-panel">
        <h2>Subject marks</h2>
        <div class="exam-grid">
          <Field label="Subject for marks" for-id="ex-marks-subject"><select id="ex-marks-subject" :value="chosen" :disabled="pending" @change="choose"><option v-for="item in row.subjects" :key="item.id" :value="item.id">{{ item.name }}</option></select></Field>
          <Field label="Filter pupils" for-id="ex-pupil-filter"><input id="ex-pupil-filter" v-model="markFilter" type="search" placeholder="Name or admission number" /></Field>
        </div>
        <p v-if="!visiblePupils.length" class="exam-muted">No pupils match the current filter.</p>
        <form v-else @submit.prevent="saveMarks" class="exam-stack">
          <div class="exam-scroll" role="region" aria-label="Marks table" tabindex="0">
            <table class="exam-table">
              <thead><tr><th scope="col">Pupil</th><th scope="col">Status</th><th scope="col">Marks / {{ displayHundredths(selected?.max_hundredths) }}</th></tr></thead>
              <tbody><tr v-for="pupil in visiblePupils" :key="pupil.student_id">
                <th scope="row">{{ pupil.name }}<br/><small>{{ pupil.admission_no }}</small></th>
                <template v-if="marks[pupil.student_id]">
                  <td v-if="allowMarks"><select :aria-label="'Status for '+pupil.admission_no" :value="marks[pupil.student_id]?.status" @change="markStatus(pupil.student_id,$event)"><option value="" :disabled="!!row.marks?.find(x=>x.exam_subject_id===chosen&&x.student_id===pupil.student_id)">Not entered</option><option value="scored">Scored</option><option value="absent">Absent</option><option value="exempt">Exempt</option></select></td>
                  <td v-else>{{ marks[pupil.student_id]?.status || 'Not entered' }}</td>
                  <td v-if="allowMarks && marks[pupil.student_id]?.status==='scored'"><input v-model="marks[pupil.student_id]!.score" :aria-label="'Marks for '+pupil.admission_no" inputmode="decimal" @input="dirty=true" /></td>
                  <td v-else>{{ marks[pupil.student_id]?.score || '—' }}</td>
                </template>
              </tr></tbody>
            </table>
          </div>
          <div v-if="allowMarks"><button class="btn btn-primary" :disabled="!dirty">Save marks</button></div>
        </form>
      </section>
      <ExamResults v-if="canResults&&row.published_revision>0" :key="row.id+':'+row.published_revision" :exam-id="row.id" />
      <RegistryDialog title="Remove scheduled subject" :open="!!removeSubject" :busy="pending" @close="removeSubject=undefined">
        <form class="exam-dialog-body exam-stack" @submit.prevent="deleteSubject">
          <p>Remove {{ removeSubject?.name }} from this draft exam?</p>
          <Alert v-if="error">{{ error }}</Alert>
          <div><button class="btn btn-primary" :disabled="pending">Remove scheduled subject</button></div>
        </form>
      </RegistryDialog>
      <RegistryDialog :title="action==='reopen'?'Return exam to draft':action==='revise'?'Start a new revision':action==='refresh-roster'?'Refresh dated roster':'Confirm '+action" :open="!!action" :busy="pending" @close="action='';reason=''">
        <form class="exam-dialog-body exam-stack" @submit.prevent="confirmAction">
          <p v-if="action==='publish'">Publish the approved results to authorized staff. This does not contact families or open a portal.</p>
          <p v-else-if="action==='submit'">Submit the complete set of marks for independent review.</p>
          <p v-else-if="action==='approve'">Approve the submitted marks for publication.</p>
          <p v-else-if="action==='refresh-roster'">Recheck enrollments on the roster date. Draft marks for removed pupils or changed placements will be cleared.</p>
          <Field v-if="action==='reopen'||action==='revise'||action==='refresh-roster'" label="Reason" for-id="exam-revision-reason" required><textarea id="exam-revision-reason" v-model.trim="reason" required minlength="3" maxlength="500"></textarea></Field>
          <Alert v-if="error">{{ error }}</Alert><div class="exam-flex"><button class="btn btn-primary" :disabled="pending||((action==='reopen'||action==='revise'||action==='refresh-roster')&&!reason)">Confirm</button></div>
        </form>
      </RegistryDialog>
    </template>
  </div>
</template>
