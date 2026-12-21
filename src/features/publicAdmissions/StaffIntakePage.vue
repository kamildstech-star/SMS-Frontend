<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, shallowRef } from 'vue'
import Alert from '../../components/Alert.vue'
import Field from '../../components/Field.vue'
import PageHeading from '../../components/PageHeading.vue'
import { useSession } from '../../stores/session'
import { availableError, fieldError } from '../../services/request'
import { dismissIntake, downloadIntakeDocument, handoffIntake, intakeSections, staffIntake, type IntakePage, type IntakeSection, type StaffIntake } from './api'
import { documentLabel, statusLabel } from './model'

const session = useSession()
const documentsView = computed(() => session.can('documents.view'))
const documentsManage = computed(() => documentsView.value && session.can('documents.manage'))
const result = shallowRef<IntakePage>()
const loading = ref(false)
const optionsLoading = ref(false)
const busy = ref(false)
const downloadBusy = ref(false)
const pageError = ref('')
const optionsError = ref('')
const actionError = shallowRef<unknown>()
const notice = ref('')
const selected = shallowRef<StaffIntake>()
const selectionHeading = ref<HTMLElement>()
const rowButton = ref<HTMLElement>()
const sections = ref<IntakeSection[]>([])
const sectionId = ref<number | ''>('')
const startDate = ref('')
const reason = ref('')
let listController: AbortController | undefined
let sectionController: AbortController | undefined
let operation: AbortController | undefined
let privateDownload: AbortController | undefined
let unmounted = false

function clearSelection(focus = false) {
  sectionController?.abort()
  privateDownload?.abort()
  downloadBusy.value = false
  selected.value = undefined
  sections.value = []
  optionsError.value = ''
  optionsLoading.value = false
  sectionId.value = ''
  startDate.value = ''
  reason.value = ''
  actionError.value = undefined
  if (focus) rowButton.value?.focus()
}

async function load(page = 1) {
  listController?.abort()
  clearSelection()
  const controller = new AbortController()
  listController = controller
  loading.value = true
  pageError.value = ''
  result.value = undefined
  try {
    const next = await staffIntake(page, controller.signal)
    if (!controller.signal.aborted) result.value = next
  } catch (failure) {
    if (!controller.signal.aborted) pageError.value = availableError(failure, 'Public applications could not be loaded.')
  } finally { if (!controller.signal.aborted) loading.value = false }
}

async function loadSections(item: StaffIntake) {
  sectionController?.abort()
  const controller = new AbortController()
  sectionController = controller
  optionsError.value = ''
  optionsLoading.value = true
  try {
    const next = await intakeSections(item.id, controller.signal)
    if (!controller.signal.aborted) sections.value = next.data
  } catch (failure) {
    if (!controller.signal.aborted) optionsError.value = availableError(failure, 'Placement choices could not be loaded.')
  } finally { if (!controller.signal.aborted) optionsLoading.value = false }
}
async function choose(item: StaffIntake, event: MouseEvent) {
  if (busy.value) return
  clearSelection()
  rowButton.value = event.currentTarget as HTMLElement
  selected.value = item
  notice.value = ''
  void nextTick(() => selectionHeading.value?.focus())
  if (item.status === 'received') await loadSections(item)
}
function hasDocuments(item: StaffIntake) {
  return item.has_documents ?? item.documents.length > 0
}
function fileExtension(mime: string) {
  return mime === 'application/pdf' ? '.pdf' : mime === 'image/jpeg' ? '.jpg' : mime === 'image/png' ? '.png' : ''
}
async function download(item: StaffIntake, kind: string, mime: string) {
  if (!documentsView.value || downloadBusy.value) return
  const controller = new AbortController()
  privateDownload = controller
  downloadBusy.value = true
  actionError.value = undefined
  try {
    const file = await downloadIntakeDocument(item.id, kind, controller.signal)
    if (controller.signal.aborted) return
    const url = URL.createObjectURL(file)
    try {
      const link = document.createElement('a')
      link.href = url
      link.download = 'application-document' + fileExtension(mime)
      link.rel = 'noopener noreferrer'
      link.click()
    } finally { setTimeout(() => URL.revokeObjectURL(url), 1000) }
  } catch (failure) {
    if (!controller.signal.aborted) actionError.value = failure
  } finally { if (!controller.signal.aborted) downloadBusy.value = false }
}
async function finish(action: 'handoff'|'dismiss') {
  const item = selected.value
  if (!item || item.status !== 'received' || busy.value) return
  if (action === 'handoff' && (typeof sectionId.value !== 'number' || !startDate.value || (hasDocuments(item) && !documentsManage.value))) return
  if (action === 'dismiss' && !reason.value.trim()) return
  const controller = new AbortController()
  operation = controller
  busy.value = true
  actionError.value = undefined
  notice.value = ''
  const page = result.value?.meta.current_page ?? 1
  try {
    if (action === 'handoff' && typeof sectionId.value === 'number') {
      await handoffIntake(item.id, sectionId.value, startDate.value, controller.signal)
      notice.value = 'Application sent to admissions review. No place has been reserved.'
    } else {
      await dismissIntake(item.id, reason.value.trim(), controller.signal)
      notice.value = 'Public application closed.'
    }
    if (!controller.signal.aborted && !unmounted) await load(page)
  } catch (failure) {
    if (!controller.signal.aborted) actionError.value = failure
  } finally { if (!controller.signal.aborted) busy.value = false }
}
void load()
onBeforeUnmount(() => { unmounted = true; listController?.abort(); operation?.abort(); clearSelection() })
</script>

<template>
  <PageHeading section="STUDENT SERVICES" title="Online applications" description="Review public applications before transitioning them to the existing admission approval workflow.">
    <template #actions><RouterLink class="btn btn-secondary" :to="{name:'admissions'}">Staff admissions</RouterLink></template>
  </PageHeading>
  <Alert v-if="notice" kind="success" class="mb-4">{{ notice }}</Alert>
  <section class="panel panel-content mb-4" aria-labelledby="intake-list-heading" :aria-busy="loading">
    <h2 id="intake-list-heading">Applications received online</h2>
    <p v-if="loading" role="status">Loading applications…</p>
    <div v-else-if="pageError">
      <Alert>{{ pageError }}</Alert>
      <button type="button" class="btn btn-secondary mt-3" @click="load()">Retry</button>
    </div>
    <p v-else-if="!result?.data.length">No online applications to review.</p>
    <template v-else>
      <ul class="staff-intake-list">
        <li v-for="item in result.data" :key="item.id">
          <div><strong>{{ item.student_name }}</strong><span>{{ item.reference }} · {{ item.academic_year_name }} · {{ item.grade_name }}</span></div>
          <div class="staff-intake-row-right">
            <span>{{ statusLabel(item.status) }}</span>
            <button type="button" class="btn btn-secondary" :disabled="busy" :aria-label="'Review ' + item.reference" @click="choose(item,$event)">Review</button>
          </div>
        </li>
      </ul>
      <nav v-if="result.meta.last_page > 1" aria-label="Online application pages" class="staff-intake-pager">
        <button class="btn btn-secondary" :disabled="busy || result.meta.current_page <= 1" type="button" @click="load(result.meta.current_page-1)">Previous</button>
        <span>Page {{ result.meta.current_page }} of {{ result.meta.last_page }}</span>
        <button class="btn btn-secondary" :disabled="busy || result.meta.current_page >= result.meta.last_page" type="button" @click="load(result.meta.current_page+1)">Next</button>
      </nav>
    </template>
  </section>

  <section v-if="selected" class="panel panel-content" aria-labelledby="intake-detail">
    <h2 id="intake-detail" ref="selectionHeading" tabindex="-1">{{ selected.reference }} · {{ statusLabel(selected.status) }}</h2>
    <dl class="staff-intake-facts">
      <div><dt>Student</dt><dd>{{ selected.student_name }}</dd></div>
      <div><dt>Birth date</dt><dd>{{ selected.birth_date }}</dd></div>
      <div><dt>Requested year and grade</dt><dd>{{ selected.academic_year_name }} · {{ selected.grade_name }}</dd></div>
      <div><dt>Guardian</dt><dd>{{ selected.guardian_name }}</dd></div>
      <div><dt>Guardian email</dt><dd>{{ selected.guardian_email }}</dd></div>
      <div><dt>Guardian phone</dt><dd>{{ selected.guardian_phone }}</dd></div>
    </dl>
    <Alert v-if="selected.duplicate_candidate" kind="info" class="my-3">A matching application may already exist. Review the records before choosing the next step.</Alert>
    <div v-if="hasDocuments(selected)" class="staff-intake-block">
      <h3>Supplied documents</h3>
      <p v-if="!documentsView">Your account cannot download these documents.</p>
      <ul v-else class="staff-intake-docs">
        <li v-for="file in selected.documents" :key="file.kind">
          <button type="button" class="btn btn-secondary" :disabled="downloadBusy || busy" @click="download(selected,file.kind,file.mime_type)">Download {{ documentLabel(file.kind) }}</button>
        </li>
      </ul>
    </div>
    <Alert v-if="actionError" class="my-3">{{ availableError(actionError,'The requested action could not be completed.') }}</Alert>
    <div v-if="selected.application_id" class="staff-intake-block">
      <RouterLink class="btn btn-primary" :to="{name:'admission-detail', params:{id:selected.application_id}}">Open staff application</RouterLink>
    </div>
    <template v-if="selected.status === 'received'">
      <div class="staff-intake-block">
        <h3>Send to staff review</h3>
        <p>Choose a section in the requested grade and the intended start date. This does not enroll the applicant or reserve a seat.</p>
        <p v-if="optionsLoading" role="status">Loading placement options…</p>
        <div v-else-if="optionsError"><Alert>{{ optionsError }}</Alert><button class="btn btn-secondary mt-3" type="button" @click="loadSections(selected)">Retry placement options</button></div>
        <Alert v-else-if="!sections.length" kind="info">No placement options are available for this grade and year.</Alert>
        <Alert v-else-if="hasDocuments(selected) && !documentsManage" kind="info">Document view and management permissions are needed to transfer the files to staff review.</Alert>
        <form v-else class="form-stack staff-intake-form" @submit.prevent="finish('handoff')">
          <Field label="Section" for-id="staff-intake-section" :error="fieldError(actionError,'section_id')" required v-slot="{description}">
            <select id="staff-intake-section" v-model="sectionId" required :disabled="busy" :aria-describedby="description">
              <option value="">Choose section</option>
              <option v-for="item in sections" :key="item.id" :value="item.id">{{ item.name }} · {{ item.code }}</option>
            </select>
          </Field>
          <Field label="Intended start date" for-id="staff-intake-start" :error="fieldError(actionError,'starts_on')" required v-slot="{description}">
            <input id="staff-intake-start" v-model="startDate" type="date" required :disabled="busy" :aria-describedby="description" />
          </Field>
          <button class="btn btn-primary" type="submit" :disabled="busy">Send to staff review</button>
        </form>
      </div>
      <form class="form-stack staff-intake-block staff-intake-form" @submit.prevent="finish('dismiss')">
        <h3>Close without transferring</h3>
        <p>The family will see “Closed”. The office reason is not shown in public tracking.</p>
        <Field label="Office reason" for-id="staff-intake-reason" :error="fieldError(actionError,'reason')" required v-slot="{description}">
          <textarea id="staff-intake-reason" v-model="reason" :disabled="busy" required rows="3" minlength="3" maxlength="500" :aria-describedby="description" />
        </Field>
        <button type="submit" class="btn btn-secondary" :disabled="busy">Close application</button>
      </form>
    </template>
    <button type="button" class="btn btn-secondary mt-4" :disabled="busy" @click="clearSelection(true)">Close details</button>
  </section>
</template>

<style scoped>
.staff-intake-list{padding:0;list-style:none;margin:1rem 0}
.staff-intake-list li{display:flex;justify-content:space-between;gap:1rem;padding:.75rem 0;border-top:1px solid #dbe3ed;overflow-wrap:anywhere}
.staff-intake-list li div:first-child span{display:block;color:#46566c}
.staff-intake-row-right,.staff-intake-pager,.staff-intake-docs{display:flex;align-items:center;gap:.6rem;flex-wrap:wrap}
.staff-intake-facts{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,12rem),1fr));gap:.8rem;padding-top:.75rem}
.staff-intake-facts dt,.staff-intake-block h3{font-weight:650}
.staff-intake-facts dd{margin:0;overflow-wrap:anywhere}
.staff-intake-block{margin-top:1.25rem;padding-top:1rem;border-top:1px solid #dbe3ed}
.staff-intake-block p{margin:.3rem 0 .65rem}
.staff-intake-form{max-width:32rem}
.staff-intake-docs{padding:0;list-style:none}
@media(max-width:550px){.staff-intake-list li{flex-direction:column;gap:.4rem}}
</style>
