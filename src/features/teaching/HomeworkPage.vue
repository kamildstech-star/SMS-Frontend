<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, shallowRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Alert from '../../components/Alert.vue'
import Field from '../../components/Field.vue'
import PageHeading from '../../components/PageHeading.vue'
import PortalStaffSubmissions from '../portal/PortalStaffSubmissions.vue'
import RegistryDialog from '../registry/RegistryDialog.vue'
import { useAttendanceRead, useEditGuard } from '../attendance/state'
import { useSession } from '../../stores/session'
import { homeworkCompletionPercent, inYear, parseId } from './model'
import { attachHomework, downloadAttachment, getAssignment, getHomework, getOptions, getSubmissions, homeworkStatus, recordSubmission, removeAttachment, saveHomework, teachingError, useTeachingMutation } from './api'
import type { Attachment, Homework, HomeworkInput, HomeworkStatus, Submission, TeachingOptions } from './contracts'
import '../registry/registry.css'
import './teaching.css'

const session = useSession()
const route = useRoute()
const router = useRouter()
const canManage = computed(()=>session.can('homework.manage'))
const options = useAttendanceRead<TeachingOptions>()
const draftOptions = useAttendanceRead<TeachingOptions>()
const list = useAttendanceRead<Homework[]>()
const detail = useAttendanceRead<Homework>()
const submissions = useAttendanceRead<Submission[]>()
const basis = shallowRef<TeachingOptions>()
const filter = reactive({year_id:undefined as number|undefined,section_id:undefined as number|undefined,status:'' as HomeworkStatus|'',q:''})
const context=reactive({...filter})
const assignmentId = computed(()=>parseId(route.query.assignment))
const view = computed(()=>detail.value.value)
const viewYear = computed(()=>basis.value?.years.find(y=>y.id===view.value?.year_id))
const canChangeAssignment = computed(()=>canManage.value && viewYear.value?.status==='open')
const canCreate = computed(()=>canManage.value && basis.value?.years.some(y=>y.id===context.year_id && y.status==='open'))
const now = computed(()=>basis.value?.today ?? '')
const edit = reactive<HomeworkInput>({year_id:0,section_id:0,class_subject_id:0,title:'',instructions:'',due_on:''})
const editor = ref<'create'|'edit'|'publish'|'close'|'remove-file'|'review'|null>(null)
const prior = shallowRef<Homework>()
const attachment = shallowRef<Attachment>()
const pupil = shallowRef<Submission>()
const showSubmissions = ref(false)
const review = reactive({received_on:'',feedback:'',score:''})
const chosenFile = shallowRef<File>()
const fileInput = ref<HTMLInputElement>()
const downloadBusy = ref<number>()
const downloadError = ref('')
let downloadRequest:AbortController|undefined
const operation = useTeachingMutation(reload, ()=>{editor.value=null})
const {busy,error,success} = operation
useEditGuard(()=>busy.value,'A homework update is still in progress. Leave and check the saved state before retrying?')

const editorTitle = computed(()=>({
  create:'Create homework draft',edit:'Edit homework draft',publish:'Publish homework',close:'Close homework',
  'remove-file':'Remove attachment',review:prior.value?.status==='closed'?'Update offline homework feedback':'Record offline homework receipt',
}[editor.value ?? 'create']))
const editorCatalog = computed(()=>draftOptions.value.value?.year_id===edit.year_id?draftOptions.value.value:basis.value)
const editorCourses = computed(()=>{
  const section = editorCatalog.value?.sections.find(s=>s.id===edit.section_id)
  return editorCatalog.value?.courses.filter(c=>c.year_class_id===section?.year_class_id) ?? []
})

async function loadOptions(yearId?:number) {
  const year=basis.value?.years.find(x=>x.id===yearId)
  const on=year && !inYear(now.value,year) ? year.starts_on : undefined
  await options.load(signal=>getOptions({year_id:yearId,on},signal))
  if (options.value.value) basis.value=options.value.value
}
async function init() {
  await loadOptions()
  if (!basis.value) return
  filter.year_id=basis.value.year_id ?? basis.value.current_year_id ?? basis.value.years[0]?.id
  if (filter.year_id) await apply()
}
async function changeYear() {
  filter.section_id=undefined
  list.reset()
  await loadOptions(filter.year_id)
  if (options.value.value) await apply()
}
async function apply() {
  if (!filter.year_id) {list.reset();return}
  Object.assign(context,filter)
  await list.load(signal=>getHomework(context,signal))
}
async function reload() {
  await Promise.all([
    context.year_id ? list.load(signal=>getHomework(context,signal)) : Promise.resolve(),
    assignmentId.value ? loadDetail(assignmentId.value) : Promise.resolve(),
  ])
  if (showSubmissions.value && assignmentId.value) await loadSubmissions()
}
function cancelReadDownload() {
  downloadRequest?.abort()
  downloadRequest=undefined
  downloadBusy.value=undefined
  downloadError.value=''
}
watch(assignmentId,(id)=>{
  editor.value=null
  showSubmissions.value=false
  submissions.reset()
  chosenFile.value=undefined
  cancelReadDownload()
  operation.clear()
  if (id) void loadDetail(id)
  else detail.reset()
},{immediate:true})
onBeforeUnmount(cancelReadDownload)
function loadDetail(id:number) { return detail.load(signal=>getAssignment(id,signal)) }
function loadSubmissions() {
  const id=assignmentId.value
  return id ? submissions.load(signal=>getSubmissions(id,signal)) : Promise.resolve()
}
async function openAssignment(id?:number) {
  await router.push({name:'homework',query:id?{assignment:String(id)}:{}})
}
function openDraft(row?:Homework) {
  operation.clear()
  prior.value=row
  if (row) Object.assign(edit,{year_id:row.year_id,section_id:row.section_id,class_subject_id:row.class_subject_id,title:row.title,instructions:row.instructions,due_on:row.due_on})
  else Object.assign(edit,{year_id:context.year_id??0,section_id:context.section_id??0,class_subject_id:0,title:'',instructions:'',due_on:''})
  editor.value=row?'edit':'create'
}
async function ensureDraftCatalog() {
  const row=view.value
  if (!row) return
  if (basis.value?.year_id !== row.year_id) {
    const related=basis.value?.years.find(y=>y.id===row.year_id)
    const on=related && !inYear(now.value,related) ? related.starts_on : undefined
    await draftOptions.load(signal=>getOptions({year_id:row.year_id,on},signal))
    if (draftOptions.error.value) {error.value=teachingError(draftOptions.error.value);return}
  }
  if (view.value?.id===row.id) openDraft(row)
}
function confirmHomework(row:Homework, action:'publish'|'close'|'remove-file', item?:Attachment) {
  operation.clear()
  prior.value=row
  attachment.value=item
  editor.value=action
}
function openReview(row:Homework, item:Submission) {
  operation.clear()
  prior.value=row
  pupil.value=item
  Object.assign(review,{received_on:item.received_on ?? now.value,feedback:item.feedback??'',score:item.score?.toString()??''})
  editor.value='review'
}
async function submit() {
  const mode=editor.value
  const row=prior.value
  if ((mode==='create'||mode==='edit') && (!edit.section_id || !edit.class_subject_id)) {error.value='Select the class section and its subject.';return}
  const score = review.score==='' ? null : Number(review.score)
  if (mode==='review' && score!==null && (!Number.isInteger(score)||score<0||score>100)) {error.value='Enter an optional whole-number score from 0 to 100.';return}
  let created: Homework|undefined
  const ok=await operation.run(async()=>{
    if (mode==='create'||mode==='edit') created=await saveHomework({...edit},row)
    if ((mode==='publish'||mode==='close') && row) await homeworkStatus(row,mode)
    if (mode==='remove-file' && row && attachment.value) await removeAttachment(row,attachment.value.id)
    if (mode==='review' && row && pupil.value) await recordSubmission(row,pupil.value.student_id,{received_on:review.received_on,feedback:review.feedback,score})
  },mode==='publish'?'Homework published.':mode==='close'?'Homework closed.':mode==='remove-file'?'Attachment removed.':mode==='review'?'Offline receipt saved.':'Homework draft saved.')
  if (ok) {
    editor.value=null
    if (mode==='create' && created?.id) await openAssignment(created.id)
  }
}
function pickFile(event:Event) { chosenFile.value=(event.target as HTMLInputElement).files?.[0] }
async function upload() {
  const row=view.value,file=chosenFile.value
  if (!row||!file) return
  if (file.size>5*1024*1024) {error.value='Choose a PDF or image no larger than 5 MiB.';return}
  if (await operation.run(()=>attachHomework(row,file),'Attachment uploaded.')) {
    chosenFile.value=undefined
    if (fileInput.value) fileInput.value.value=''
  }
}
async function download(item:Attachment) {
  if (!view.value || downloadBusy.value) return
  downloadError.value=''
  downloadBusy.value=item.id
  const request=new AbortController()
  downloadRequest=request
  try { await downloadAttachment(view.value.id,item.id,item.name,request.signal) }
  catch (failure) { if (!request.signal.aborted) downloadError.value=teachingError(failure) }
  finally { if (!request.signal.aborted) downloadBusy.value=undefined }
}
async function refreshPortalReview() {
  const id=assignmentId.value
  if (!id) return
  try {
    const updated=await getAssignment(id)
    if (assignmentId.value!==id) return
    detail.value.value=updated
    if (showSubmissions.value) await loadSubmissions()
  } catch (failure) {
    if (assignmentId.value===id) error.value=teachingError(failure)
  }
}
function toggleSubmissions() {
  showSubmissions.value=!showSubmissions.value
  if (showSubmissions.value) void loadSubmissions()
  else submissions.reset()
}
function statusLabel(status:string) {return ({draft:'Draft',published:'Published',closed:'Closed',not_received:'Not received',received:'Received',reviewed:'Reviewed'}[status] ?? status)}
onMounted(init)
</script>
<template>
  <div class="teach-stack">
    <PageHeading section="ACADEMICS" title="Homework" description="Manage class assignments, online submissions and work received offline." />
    <Alert v-if="error && !editor">{{ error }}</Alert>
    <Alert v-if="success" kind="success">{{ success }}</Alert>
    <section v-if="assignmentId" class="panel teach-panel" aria-label="Homework detail">
      <div class="teach-toolbar teach-between">
        <h2>{{ view?.title || 'Assignment details' }}</h2>
        <button type="button" class="btn btn-secondary btn-small" :disabled="busy" @click="openAssignment()">All homework</button>
      </div>
      <p v-if="detail.busy.value" role="status">Loading homework…</p>
      <Alert v-if="detail.error.value">{{ teachingError(detail.error.value) }} <button type="button" class="text-link" @click="loadDetail(assignmentId)">Retry details</button></Alert>
      <template v-if="view">
        <div><p class="teach-muted">{{ view.class_name }} · {{ view.section_name }} · {{ view.subject_name }} · Due {{ view.due_on }}</p><span class="teach-badge">{{ statusLabel(view.status) }}</span></div>
        <h3>Instructions</h3><p class="teach-instructions">{{ view.instructions }}</p>
        <div v-if="canChangeAssignment" class="teach-toolbar">
          <button v-if="view.status==='draft'" type="button" class="btn btn-secondary" :disabled="busy || options.busy.value || draftOptions.busy.value" @click="ensureDraftCatalog">Edit draft</button>
          <button v-if="view.status==='draft'" type="button" class="btn btn-primary" :disabled="busy" @click="confirmHomework(view,'publish')">Publish assignment</button>
          <button v-if="view.status==='published'" type="button" class="btn btn-secondary" :disabled="busy" @click="confirmHomework(view,'close')">Close assignment</button>
        </div>
        <div class="teach-stack">
          <h3>Assignment attachments</h3>
          <p v-if="!view.attachments.length" class="teach-muted">No attachments.</p>
          <Alert v-if="downloadError">{{ downloadError }}</Alert>
          <ul v-if="view.attachments.length" class="teach-list"><li v-for="file in view.attachments" :key="file.id" class="teach-toolbar teach-between">
            <span>{{ file.name }} <small class="teach-muted">({{ Math.ceil(file.size / 1024) }} KiB)</small></span>
            <div class="teach-toolbar">
              <button type="button" class="btn btn-secondary btn-small" :disabled="!!downloadBusy" :aria-label="'Download '+file.name" @click="download(file)">Download</button>
              <button v-if="view.status==='draft' && canChangeAssignment" type="button" class="btn btn-ghost btn-small" :disabled="busy" :aria-label="'Remove attachment '+file.name" @click="confirmHomework(view,'remove-file',file)">Remove</button>
            </div>
          </li></ul>
          <form v-if="view.status==='draft' && canChangeAssignment && view.attachments.length<5" class="teach-toolbar" @submit.prevent="upload">
            <Field label="Attach PDF, JPEG or PNG" for-id="hw-file" hint="Maximum 5 MiB per file; up to five files." v-slot="{description}"><input id="hw-file" ref="fileInput" type="file" accept="application/pdf,image/jpeg,image/png" required :disabled="busy" :aria-describedby="description" @change="pickFile" /></Field>
            <button class="btn btn-secondary btn-small" :disabled="!chosenFile||busy">Upload attachment</button>
          </form>
        </div>
        <div v-if="view.completion" class="teach-stack">
          <h3>Assignment completion</h3>
          <dl class="teach-grid teach-completion" aria-label="Assignment completion">
            <div><dt>Work received</dt><dd>{{ view.completion.received }} / {{ view.completion.total }} ({{ homeworkCompletionPercent(view.completion.received,view.completion.total) }})</dd></div>
            <div><dt>Not received</dt><dd>{{ view.completion.not_received }}</dd></div>
            <div><dt>Reviewed</dt><dd>{{ view.completion.reviewed }}</dd></div>
            <div><dt>Received late</dt><dd>{{ view.completion.late }}</dd></div>
          </dl>
        </div>
        <PortalStaffSubmissions v-if="view.status!=='draft'" :key="'online-'+view.id" :assignment="view.id" :can-review="canChangeAssignment" @reviewed="refreshPortalReview" />
        <div v-if="view.status!=='draft'" class="teach-stack" aria-label="Offline homework tracking">
          <div class="teach-toolbar teach-between"><h3>Offline receipts and feedback</h3><button type="button" class="btn btn-secondary btn-small" :disabled="busy" :aria-expanded="showSubmissions" @click="toggleSubmissions">{{ showSubmissions?'Hide roster':'Show roster' }}</button></div>
          <template v-if="showSubmissions">
            <p class="teach-muted">Entries are recorded by staff for work received outside the portal.</p>
            <p v-if="submissions.busy.value" role="status">Loading assignment roster…</p>
            <Alert v-if="submissions.error.value">{{ teachingError(submissions.error.value) }} <button type="button" class="text-link" @click="loadSubmissions">Retry roster</button></Alert>
            <p v-if="submissions.value.value && !submissions.value.value.length" class="teach-muted">No students in the assignment roster.</p>
            <div v-if="submissions.value.value?.length" class="teach-scroll" role="region" aria-label="Homework receipt roster" tabindex="0">
              <table class="teach-table"><thead><tr><th scope="col">Student</th><th scope="col">Status</th><th scope="col">Feedback</th><th v-if="canChangeAssignment" scope="col">Action</th></tr></thead>
                <tbody>
                  <tr v-for="student in submissions.value.value" :key="student.student_id">
                    <th scope="row">{{ student.student_name }}<small>{{ student.admission_no }}</small></th>
                    <td>{{ statusLabel(student.status) }}<template v-if="student.source==='online'"> · Online</template><template v-if="student.late"> · Late</template><small v-if="student.received_on">{{ student.received_on }}</small></td>
                    <td class="teach-instructions">{{ student.feedback || '—' }}<small v-if="student.score!==null">Score: {{ student.score }} / 100</small></td>
                    <td v-if="canChangeAssignment"><button v-if="student.source!=='online' && (view.status==='published' || student.received_on)" type="button" class="btn btn-secondary btn-small" :disabled="busy" :aria-label="(view.status==='closed'?'Update feedback for ':'Record receipt for ')+student.admission_no" @click="openReview(view,student)">{{ view.status==='closed'?'Update feedback':'Record receipt' }}</button><template v-else>—</template></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </template>
        </div>
      </template>
    </section>

    <template v-else>
      <section class="panel teach-panel" aria-label="Homework filters">
        <form class="teach-grid" @submit.prevent="apply">
          <Field label="Academic year" for-id="hw-year" required><select id="hw-year" v-model.number="filter.year_id" :disabled="options.busy.value" @change="changeYear"><option :value="undefined" disabled>Select year</option><option v-for="y in basis?.years" :key="y.id" :value="y.id">{{ y.name }}</option></select></Field>
          <Field label="Class and section" for-id="hw-section"><select id="hw-section" v-model.number="filter.section_id" :disabled="options.busy.value"><option :value="undefined">All permitted classes</option><option v-for="s in basis?.sections" :key="s.id" :value="s.id">{{ s.class_name }} · {{ s.name }}</option></select></Field>
          <Field label="Status" for-id="hw-status"><select id="hw-status" v-model="filter.status"><option value="">All statuses</option><option value="draft">Draft</option><option value="published">Published</option><option value="closed">Closed</option></select></Field>
          <Field label="Search homework" for-id="hw-search"><input id="hw-search" v-model.trim="filter.q" type="search" maxlength="100" placeholder="Assignment title" /></Field>
          <button class="btn btn-secondary" :disabled="!filter.year_id || options.busy.value || list.busy.value || busy">Filter homework</button>
        </form>
        <Alert v-if="options.error.value">{{ teachingError(options.error.value) }} <button type="button" class="text-link" @click="init">Retry settings</button></Alert>
      </section>
      <section class="panel teach-panel" aria-labelledby="hw-list-title">
        <div class="teach-toolbar teach-between">
          <h2 id="hw-list-title">Assignments</h2>
          <button v-if="canManage" type="button" class="btn btn-primary" :disabled="!canCreate || !basis?.sections.length || busy || options.busy.value" @click="openDraft()">New assignment</button>
        </div>
        <p v-if="options.busy.value || list.busy.value" role="status">Loading homework…</p>
        <Alert v-if="list.error.value">{{ teachingError(list.error.value) }} <button type="button" class="text-link" @click="apply">Retry list</button></Alert>
        <p v-if="filter.year_id && basis?.years.find(y=>y.id===filter.year_id)?.status!=='open'" class="teach-muted">This academic year is not open for new homework.</p>
        <p v-if="basis && !basis.years.length" class="teach-muted">Configure an academic year and class subjects before creating homework.</p>
        <p v-if="list.value.value && !list.value.value.length" class="teach-muted">No assignments match these filters.</p>
        <p v-if="(list.value.value?.length??0)>=100" class="teach-muted">Showing up to 100 assignments. Narrow the filters to find older work.</p>
        <ul v-if="list.value.value?.length" class="teach-list">
          <li v-for="item in list.value.value" :key="item.id" class="teach-toolbar teach-between">
            <div><h3>{{ item.title }}</h3><p class="teach-muted">{{ item.class_name }} · {{ item.section_name }} · {{ item.subject_name }} · Due {{ item.due_on }}</p><span class="teach-badge">{{ statusLabel(item.status) }}</span><p v-if="item.completion" class="teach-muted">{{ item.completion.received }} / {{ item.completion.total }} received</p></div>
            <RouterLink class="btn btn-secondary btn-small" :aria-label="'Open assignment '+item.title" :to="{name:'homework',query:{assignment:String(item.id)}}">Open assignment</RouterLink>
          </li>
        </ul>
      </section>
    </template>

    <RegistryDialog :open="!!editor" :title="editorTitle" :busy="busy" @close="editor=null">
      <form class="teach-dialog-body" @submit.prevent="submit">
        <Alert v-if="error">{{ error }}</Alert>
        <template v-if="editor==='create' || editor==='edit'">
          <div class="teach-grid">
            <Field label="Class and section" for-id="he-section" required><select id="he-section" v-model.number="edit.section_id" required @change="edit.class_subject_id=0"><option :value="0" disabled>Select section</option><option v-for="s in editorCatalog?.sections" :key="s.id" :value="s.id">{{ s.class_name }} · {{ s.name }}</option></select></Field>
            <Field label="Subject" for-id="he-subject" required><select id="he-subject" v-model.number="edit.class_subject_id" required><option :value="0" disabled>Select subject</option><option v-for="c in editorCourses" :key="c.id" :value="c.id">{{ c.name }}</option></select></Field>
            <Field label="Due date" for-id="he-due" required><input id="he-due" v-model="edit.due_on" type="date" required /></Field>
          </div>
          <Field label="Assignment title" for-id="he-title" required><input id="he-title" v-model.trim="edit.title" maxlength="140" required /></Field>
          <Field label="Instructions" for-id="he-instructions" required><textarea id="he-instructions" v-model.trim="edit.instructions" rows="5" maxlength="4000" required /></Field>
        </template>
        <template v-else-if="editor==='review'">
          <p>{{ pupil?.student_name }} · {{ pupil?.admission_no }}. Record when staff received the work; this does not create a student-portal submission.</p>
          <div class="teach-grid">
            <Field label="Date received" for-id="hr-on" required><input id="hr-on" v-model="review.received_on" type="date" :min="prior?.published_on ?? undefined" :max="now" :readonly="prior?.status==='closed'" required /></Field>
            <Field label="Score out of 100 (optional)" for-id="hr-score"><input id="hr-score" v-model="review.score" type="number" min="0" max="100" step="1" /></Field>
          </div>
          <Field label="Feedback (optional)" for-id="hr-feedback"><textarea id="hr-feedback" v-model.trim="review.feedback" maxlength="1500" rows="4" /></Field>
        </template>
        <p v-else-if="editor==='publish'">Publish {{ prior?.title }} for this class? Confirm that the instructions, due date and attachments are final.</p>
        <p v-else-if="editor==='close'">Close {{ prior?.title }}? Previously recorded receipts and feedback remain available.</p>
        <p v-else-if="editor==='remove-file'">Remove {{ attachment?.name }} from this draft?</p>
        <button type="submit" class="btn btn-primary" :disabled="busy">{{ busy?'Saving…':editor==='publish'?'Confirm publish':editor==='close'?'Confirm close':editor==='remove-file'?'Confirm remove':editor==='review'?(prior?.status==='closed'?'Save feedback':'Save receipt'):'Save draft' }}</button>
      </form>
    </RegistryDialog>
  </div>
</template>
