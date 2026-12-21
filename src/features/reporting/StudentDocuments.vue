<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue'
import Alert from '../../components/Alert.vue'
import { ApiError, availableError } from '../../services/request'
import { useSession } from '../../stores/session'
import { reporting, type DocumentRow, type Options, type Pupil, type Template } from './api'
const props = defineProps<{options: Options; initialYear: number | ''}>()
const session = useSession()
const year = ref<number | ''>(props.initialYear)
const q = ref('')
const pupil = ref<number | ''>('')
const pupils = ref<Pupil[]>([])
const templates = ref<Template[]>([])
const history = ref<DocumentRow[]>([])
const kind = ref('')
const page = ref(1)
const lastPage = ref(1)
const loading = ref(false)
const historyLoaded = ref(false)
const working = ref(false)
const confirming = ref(false)
const searched = ref(false)
const error = ref('')
const notice = ref('')
let version = 0
const retries = new Map<string, string>()

watch([year, q], () => {
  version++
  loading.value = false
  pupil.value = ''
  pupils.value = []
  searched.value = false
  clearHistory()
  confirming.value = false
  error.value = ''
  notice.value = ''
}, {flush:'sync'})
watch([pupil, kind], () => { confirming.value = false; notice.value = '' })
onBeforeUnmount(() => { version++ })

function clearHistory() {
  history.value = []
  historyLoaded.value = false
  page.value = 1
  lastPage.value = 1
}

async function search() {
  if (year.value === '') return
  const rev = ++version
  loading.value = true
  error.value = ''
  pupils.value = []
  pupil.value = ''
  clearHistory()
  searched.value = false
  try {
    const rows = await reporting.pupils(year.value, q.value.trim())
    if (rev !== version) return
    pupils.value = rows.students
    templates.value = rows.templates
    kind.value = rows.templates[0]?.kind || ''
    searched.value = true
  } catch (e) {
    if (rev === version) error.value = availableError(e, 'Student lookup failed.')
  } finally { if (rev === version) loading.value = false }
}

async function loadHistory(nextPage = 1) {
  const rev = ++version
  clearHistory()
  loading.value = false
  error.value = ''
  if (!pupil.value || !year.value) return
  loading.value = true
  try {
    const data = await reporting.documents(pupil.value, year.value, nextPage)
    if (rev === version) {
      history.value = data.data
      historyLoaded.value = true
      page.value = nextPage
      lastPage.value = data.meta.last_page
    }
  } catch (e) {
    if (rev === version) error.value = availableError(e, 'Unable to load document history.')
  } finally { if (rev === version) loading.value = false }
}

async function issue() {
  if (!pupil.value || !year.value || !kind.value || !confirming.value || working.value) return
  error.value = ''
  notice.value = ''
  working.value = true
  const rev = version
  const scope = [pupil.value, year.value, kind.value].join(':')
  try {
    const key = retries.get(scope) ?? crypto.randomUUID()
    retries.set(scope, key)
    const doc = await reporting.issue(pupil.value, year.value, kind.value, key)
    retries.delete(scope)
    if (rev !== version) return
    confirming.value = false
    const pendingHistory = loadHistory()
    const refreshed = version
    await pendingHistory
    if (refreshed === version) notice.value = doc.title + (historyLoaded.value ? ' issued. Download it from the history below.' : ' issued. Reload the history to download it.')
  } catch (e) {
    if (e instanceof ApiError && e.status < 500 && ![419, 429].includes(e.status)) retries.delete(scope)
    if (rev === version) error.value = availableError(e, 'The document could not be issued. Retry the same request if needed.')
  } finally { working.value = false }
}

async function download(doc: DocumentRow) {
  if (working.value) return
  working.value = true
  error.value = ''
  const rev = version
  try {
    const blob = await reporting.download('student-documents', doc.id)
    if (rev !== version) return
    const url = URL.createObjectURL(blob)
    Object.assign(document.createElement('a'), {href:url, download:doc.kind + '-' + doc.reference + '.pdf'}).click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  } catch (e) {
    if (rev !== version) return
    if (e instanceof ApiError && [403, 404].includes(e.status)) clearHistory()
    error.value = availableError(e, 'Unable to download this document.')
  } finally { working.value = false }
}
</script>

<template>
  <section class="panel documents" aria-label="Student document issuing and history">
    <h2>Student identity & certificates</h2>
    <p>Issue controlled templates from verified enrollment records, or reprint the original version in the document history.</p>
    <Alert v-if="error" class="mb-4">{{ error }}</Alert>
    <Alert v-if="notice" kind="success" class="mb-4">{{ notice }}</Alert>
    <form class="doc-actions" @submit.prevent="search">
      <label class="field">Academic year<select v-model="year" required :disabled="working"><option value="">Choose a year</option>
        <option v-for="item in options.years" :key="item.id" :value="item.id">{{ item.name }}</option></select></label>
      <label class="field">Student name or admission no.<input v-model="q" type="search" maxlength="80" :disabled="working" /></label>
      <button class="btn btn-primary" :disabled="loading || working || year === ''" type="submit">Find students</button>
    </form>
    <p v-if="searched && !pupils.length">No matching enrolled students.</p>
    <div v-if="pupils.length" class="field"><label for="report-doc-student">Student</label>
      <select id="report-doc-student" v-model="pupil" :disabled="working" @change="loadHistory()"><option value="">Choose a student</option>
        <option v-for="item in pupils" :key="item.id" :value="item.id">{{ item.name }} · {{ item.admission_no }} ({{ item.status }})</option>
      </select>
    </div>
    <p v-if="pupils.length === 30" class="muted">Showing up to 30 matches. Search by name or admission number to narrow the list.</p>
    <p v-if="loading" role="status">Loading student document records…</p>
    <template v-if="pupil">
      <div v-if="options.can_issue_documents" class="doc-actions">
        <div class="field"><label for="report-doc-template">Document template</label><select id="report-doc-template" v-model="kind" :disabled="working">
          <option v-for="template in templates" :key="template.kind" :value="template.kind">{{ template.title }} (v{{ template.version }})</option>
        </select></div>
        <button class="btn btn-primary" :disabled="working || loading || !kind" @click="confirming = true">Review issuance</button>
      </div>
      <div v-if="confirming" class="confirm">
        <p>Issue <strong>{{ templates.find(item => item.kind === kind)?.title }}</strong> to <strong>{{ pupils.find(item => item.id === pupil)?.name }}</strong>? Issuance saves a frozen record and does not send the document.</p>
        <div class="doc-actions"><button class="btn btn-primary" :disabled="working" @click="issue">Confirm issue</button>
        <button class="btn btn-secondary" :disabled="working" @click="confirming = false">Cancel</button></div>
      </div>
      <h3>Issued document history</h3>
      <p v-if="!history.length && historyLoaded && !loading">No documents have been issued for this student and year.</p>
      <button v-if="!historyLoaded && !loading" class="btn btn-secondary" :disabled="working" @click="loadHistory()">Reload document history</button>
      <ul class="doc-list">
        <li v-for="doc in history" :key="doc.id"><div><strong>{{ doc.title }}</strong><br />
          <small>{{ doc.issued_on }} · Template v{{ doc.template_version }} · {{ doc.reference }}</small></div>
          <button class="btn btn-secondary" :disabled="working" :aria-label="'Download ' + doc.title" @click="download(doc)">Download PDF</button>
        </li>
      </ul>
      <div v-if="lastPage > 1" class="doc-actions">
        <button class="btn btn-secondary" :disabled="page <= 1 || loading || working" @click="loadHistory(page - 1)">Previous</button>
        <small>Page {{ page }} of {{ lastPage }}</small>
        <button class="btn btn-secondary" :disabled="page >= lastPage || loading || working" @click="loadHistory(page + 1)">Next</button>
      </div>
    </template>
  </section>
  <section class="panel documents" aria-label="Existing school documents">
    <h2>Documents from other modules</h2>
    <p>Challans, receipts, report cards and payslips stay with their originating records and permission checks.</p>
    <div class="doc-actions">
      <RouterLink v-if="session.can('fees.view')" class="btn btn-secondary" to="/fees">Challans & receipts</RouterLink>
      <RouterLink v-if="session.can('exams.view') && session.can('exams.results')" class="btn btn-secondary" to="/exams">Published report cards</RouterLink>
      <RouterLink v-if="session.can('payroll.view') && session.can('payroll.payslip.view')" class="btn btn-secondary" to="/payroll">Payslips</RouterLink>
    </div>
  </section>
</template>
<style scoped>
.documents { padding:1rem; margin-bottom:1rem; } .documents h2 { font-size:1.1rem; } .documents p { margin:.4rem 0 1rem; }
.doc-actions { display:flex; flex-wrap:wrap; gap:.8rem; align-items:end; margin:.8rem 0; } .field { display:flex; flex-direction:column; gap:.35rem; min-width:0; }
.doc-actions .field { flex:1 1 13rem; } .confirm { margin:1rem 0; padding:1rem; border:1px solid #cbd8e6; border-radius:.65rem; }
.doc-list { list-style:none; padding:0; } .doc-list li { display:flex; justify-content:space-between; align-items:center; gap:1rem; flex-wrap:wrap; padding:.7rem 0; border-bottom:1px solid #dce3ec; }
.doc-list small { overflow-wrap:anywhere; }
</style>
