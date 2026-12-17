<script setup lang="ts">
import { computed, ref } from 'vue'
import PageHeading from '../../components/PageHeading.vue'
import Alert from '../../components/Alert.vue'
import Field from '../../components/Field.vue'
import RegistryDialog from '../registry/RegistryDialog.vue'
import RegistryPager from '../registry/RegistryPager.vue'
import { useSession } from '../../stores/session'
import { useAttendanceRead, useEditGuard } from '../attendance/state'
import { get, list, message, write, type Envelope } from './common'
import { displayHundredths, positiveId } from './model'
import type { Candidate, Decision, Outcome, PromotionBatch, PromotionOptions, PromotionPreview } from './contracts'
import '../registry/registry.css'
import './exams.css'

type Item = Candidate & {outcome:string;percentage_basis_points:number|null;grade:string|null}
type Plan = {exam_id:number;reason:string;decisions:Decision[]}
type Choice = {outcome:Outcome|'';target:string}
const session=useSession()
const options=useAttendanceRead<PromotionOptions>()
const candidates=useAttendanceRead<Item[]>()
const history=useAttendanceRead<Envelope<PromotionBatch[]>>()
const details=useAttendanceRead<PromotionBatch>()
const detailId=ref(0)
const examId=ref<number>(0)
const reason=ref('')
const choices=ref<Record<number,Choice>>({})
const filter=ref('')
const preview=ref<PromotionPreview>()
const approved=ref<{plan:Plan;key:string}>()
const pending=ref(false)
const uncertain=ref(false)
const error=ref('')
const feedback=ref('')
const confirmOpen=ref(false)
const page=ref(1)
const canManage=computed(()=>session.can('promotions.manage'))
const guard=useEditGuard(()=>pending.value||(!uncertain.value&&Object.values(choices.value).some(x=>!!x.outcome)),'Leave this promotion plan? Unapplied decisions will be lost.')
const source=computed(()=>options.value.value?.exams.find(x=>x.id===examId.value))
const destinations=computed(()=>options.value.value?.destinations.filter(x=>x.year_id===source.value?.next_year_id)??[])
const visible=computed(()=>candidates.value.value?.filter(x=>[x.student_name,x.admission_no].some(y=>y.toLowerCase().includes(filter.value.trim().toLowerCase())))??[])
const selectionCount=computed(()=>Object.values(choices.value).filter(x=>x.outcome).length)
function loadOptions(){return options.load(signal=>get('/promotions/options',{},signal))}
function loadHistory(next=page.value){
  page.value=next;detailId.value=0;details.reset()
  return history.load(signal=>list('/promotions',{page:next},signal))
}
function loadDetail(id:number){
  detailId.value=id
  return details.load(signal=>get('/promotions/'+id,{},signal))
}
function toggleDetail(id:number){
  if(detailId.value===id){detailId.value=0;details.reset();return}
  void loadDetail(id)
}
function clearPreview(){preview.value=undefined;approved.value=undefined;feedback.value='';error.value='';uncertain.value=false}
function readCandidates(id:number){
  return candidates.load(signal=>get('/promotions/candidates',{exam_id:id},signal)).then(()=>{
    if(id===examId.value)choices.value=Object.fromEntries((candidates.value.value??[]).map(x=>[x.student_id,{outcome:'',target:''}]))
  })
}
function changeExam(event:Event){
  const select=event.target as HTMLSelectElement
  if((selectionCount.value||uncertain.value)&&!guard()){select.value=String(examId.value);return}
  examId.value=Number(select.value);choices.value={};reason.value='';filter.value='';clearPreview();candidates.reset()
  if(!examId.value)return
  void readCandidates(examId.value)
}
function changeOutcome(id:number,event:Event){
  const x=choices.value[id]
  if(!x)return
  x.outcome=(event.target as HTMLSelectElement).value as Outcome|''
  if(!x.outcome||x.outcome==='graduate')x.target=''
  clearPreview()
}
async function buildPreview(){
  if(pending.value||!examId.value||!reason.value||!selectionCount.value)return
  clearPreview()
  const decisions:Decision[]=[]
  for(const [id,x] of Object.entries(choices.value)){
    if(!x.outcome)continue
    const target=positiveId(x.target)
    if(x.outcome!=='graduate'&&!target){error.value='Select a destination for each pupil being promoted or repeated.';return}
    decisions.push({student_id:Number(id),outcome:x.outcome,...(x.outcome==='graduate'?{}:{target_section_id:target})})
  }
  const plan={exam_id:examId.value,reason:reason.value,decisions}
  pending.value=true
  try{
    preview.value=await write('/promotions/preview',plan)
    if(preview.value?.can_execute&&preview.value.preview_token)approved.value={plan,key:crypto.randomUUID()}
  }catch(e){error.value=message(e)}finally{pending.value=false}
}
async function execute(){
  if(!approved.value||!preview.value?.preview_token||pending.value)return
  pending.value=true;error.value=''
  try{
    const batch=await write<PromotionBatch>('/promotions',{...approved.value.plan,preview_token:preview.value.preview_token,idempotency_key:approved.value.key})
    if(!batch?.id)throw new Error('The server did not confirm the batch.')
    confirmOpen.value=false;clearPreview()
    choices.value=Object.fromEntries((candidates.value.value??[]).map(x=>[x.student_id,{outcome:'',target:''}]))
    reason.value='';feedback.value='Promotion batch #'+batch.id+' saved.'
    void loadHistory(1)
  }catch(e){
    error.value=message(e)
    const status=(e as {status?:number})?.status
    if(status===409){preview.value=undefined;approved.value=undefined;confirmOpen.value=false}
    if(!status||status>=500){uncertain.value=true;confirmOpen.value=false;void loadHistory(1)}
  }finally{pending.value=false}
}
void loadOptions();void loadHistory()
</script>
<template>
  <div class="exam-stack">
    <PageHeading section="ACADEMICS" title="Promotions" description="Preview and approve next-year placement, repetition, or graduation.">
      <template #actions><RouterLink v-if="session.can('exams.view')" class="btn btn-secondary" :to="{name:'exams'}">Exams and results</RouterLink></template>
    </PageHeading>
    <section v-if="canManage" class="panel exam-panel">
      <h2>Plan a promotion batch</h2>
      <p class="exam-muted">Only published results can be used. A preview does not change enrollments, attendance, fees or the current academic year.</p>
      <Alert v-if="error&&!confirmOpen">{{ error }}</Alert><Alert v-if="feedback" kind="success">{{ feedback }}</Alert>
      <Alert v-if="uncertain" kind="info">The server did not confirm the batch. Check history before retrying this same plan; retries use the original request key.</Alert>
      <Alert v-if="options.error.value">{{ message(options.error.value) }} <button type="button" class="text-link" @click="loadOptions">Retry</button></Alert>
      <form class="exam-stack" @submit.prevent="buildPreview">
        <div class="exam-grid">
          <Field label="Published exam" for-id="pr-exam" required><select id="pr-exam" :value="examId" :disabled="pending||options.busy.value" @change="changeExam" required><option :value="0" disabled>Choose an exam</option><option v-for="e in options.value.value?.exams" :key="e.id" :value="e.id">{{ e.name }} · section #{{ e.section_id }}</option></select></Field>
          <Field label="Filter candidates" for-id="pr-search"><input id="pr-search" v-model="filter" type="search" placeholder="Name or admission number" /></Field>
        </div>
        <p v-if="source && !destinations.length" class="exam-muted">No active sections are available in the next configured academic year. Promotion and repeat need a destination; graduation is separate.</p>
        <p v-if="candidates.busy.value" role="status">Loading published pupils…</p>
        <Alert v-if="candidates.error.value">{{ message(candidates.error.value) }} <button type="button" class="text-link" @click="readCandidates(examId)">Retry</button></Alert>
        <p v-if="!visible.length && candidates.value.value" class="exam-muted">No pupils match this filter.</p>
        <div v-if="visible.length" class="exam-scroll" role="region" aria-label="Promotion decisions" tabindex="0">
          <table class="exam-table">
            <thead><tr><th scope="col">Pupil</th><th scope="col">Published result</th><th scope="col">Decision</th><th scope="col">Next placement</th></tr></thead>
            <tbody><tr v-for="p in visible" :key="p.student_id">
              <th scope="row">{{ p.student_name }}<br/><small>{{ p.admission_no }}</small></th>
              <td>{{ p.outcome.replace('_',' ') }} · {{ p.percentage_basis_points==null?'—':displayHundredths(p.percentage_basis_points)+'%' }}</td>
              <template v-if="choices[p.student_id]">
                <td><select :aria-label="'Decision for '+p.admission_no" :value="choices[p.student_id]?.outcome" :disabled="pending||uncertain" @change="changeOutcome(p.student_id,$event)"><option value="">Leave unchanged</option><option value="promote" :disabled="!destinations.length">Promote</option><option value="repeat" :disabled="!destinations.length">Repeat</option><option value="graduate">Graduate</option></select></td>
                <td v-if="choices[p.student_id]?.outcome==='promote'||choices[p.student_id]?.outcome==='repeat'"><select v-model="choices[p.student_id]!.target" :disabled="pending||uncertain" :aria-label="'Next placement for '+p.admission_no" @change="clearPreview"><option value="">Select destination</option><option v-for="s in destinations" :key="s.id" :value="String(s.id)">{{ s.year_name }} · {{ s.class_name }} · {{ s.name }} ({{ s.starts_on }})</option></select></td>
                <td v-else>—</td>
              </template>
            </tr></tbody>
          </table>
        </div>
        <Field label="Reason for this batch" for-id="pr-reason" required><textarea id="pr-reason" v-model.trim="reason" :disabled="pending||uncertain" maxlength="500" required @input="clearPreview"></textarea></Field>
        <div><button class="btn btn-primary" :disabled="!selectionCount||!reason||pending||uncertain">Preview {{ selectionCount }} decision{{ selectionCount===1?'':'s' }}</button></div>
      </form>
    </section>
    <section v-if="preview" class="panel exam-panel">
      <h2>Preview outcome</h2>
      <ul class="exam-list"><li v-for="row in preview.rows" :key="row.student_id" class="exam-item"><strong>{{ row.student_name }} · {{ row.admission_no }}</strong> <span class="exam-badge">{{ row.disposition }}</span><p>{{ row.outcome }} · {{ row.message }}</p></li></ul>
      <p v-if="!preview.can_execute" class="exam-muted">Resolve the conflicts and preview the batch again. No records were changed.</p>
      <div v-else><button type="button" class="btn btn-primary" :disabled="!approved||pending" @click="confirmOpen=true">{{ uncertain?'Review and retry same batch':'Review and apply batch' }}</button></div>
    </section>
    <section class="panel exam-panel">
      <div class="exam-flex exam-head"><h2>Promotion history</h2><button type="button" class="btn btn-secondary" @click="loadHistory()">Refresh history</button></div>
      <p v-if="history.busy.value" role="status">Loading promotion history…</p>
      <Alert v-if="history.error.value">{{ message(history.error.value) }}</Alert>
      <p v-if="history.value.value&&!history.value.value.data.length" class="exam-muted">No promotion batches have been recorded.</p>
      <ul v-if="history.value.value?.data.length" class="exam-list"><li v-for="batch in history.value.value.data" :key="batch.id" class="exam-item">
        <div class="exam-flex exam-head"><span><strong>#{{ batch.id }} · {{ batch.exam_name }}</strong> · {{ batch.created_at?.slice(0,10) }} · {{ batch.row_count }} pupil(s)</span><button type="button" class="btn btn-secondary btn-small" :aria-expanded="detailId===batch.id" :aria-controls="'pr-batch-'+batch.id" @click="toggleDetail(batch.id)">{{ detailId===batch.id?'Hide details':'View details' }}</button></div>
        <div :id="'pr-batch-'+batch.id" v-show="detailId===batch.id" class="exam-stack mt-3">
          <p>{{ batch.reason }}</p>
          <p v-if="detailId===batch.id&&details.busy.value" role="status">Loading batch details…</p>
          <Alert v-if="detailId===batch.id&&details.error.value">{{ message(details.error.value) }} <button type="button" class="text-link" @click="loadDetail(batch.id)">Retry</button></Alert>
          <ul v-if="details.value.value?.id===batch.id" class="exam-list"><li v-for="row in details.value.value.rows" :key="row.student_id">{{ row.student_name }} ({{ row.admission_no }}) · {{ row.outcome }} · {{ row.disposition }}<template v-if="row.effective_on"> · {{ row.effective_on }}</template></li></ul>
        </div>
      </li></ul>
      <RegistryPager v-if="history.value.value?.meta" :page="page" :last="history.value.value.meta.last_page" :total="history.value.value.meta.total" @page="loadHistory" />
    </section>
    <RegistryDialog title="Apply promotion batch" :open="confirmOpen" :busy="pending" @close="confirmOpen=false">
      <form class="exam-dialog-body exam-stack" @submit.prevent="execute">
        <p>Apply the reviewed placement or graduation decisions for {{ preview?.rows.length }} pupil(s)? This preserves prior academic records and does not activate a school year.</p>
        <Alert v-if="error">{{ error }}</Alert>
        <div><button class="btn btn-primary" :disabled="pending||!approved">Confirm and apply batch</button></div>
      </form>
    </RegistryDialog>
  </div>
</template>
