<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import PageHeading from '../../components/PageHeading.vue'
import Alert from '../../components/Alert.vue'
import { ApiError, availableError } from '../../services/request'
import { reporting, type Card, type Dimensions, type Export, type Filters, type Format, type Options, type Report } from './api'
import StudentDocuments from './StudentDocuments.vue'
import { reportingFilters, reportLabel as label, displayReportValue as display } from './model'

const options = ref<Options>()
const tab = ref<'overview' | 'reports' | 'exports' | 'documents'>('overview')
const year = ref<number | ''>('')
const month = ref('')
const selected = ref('')
const scopeClass = ref<number | ''>('')
const scopeSection = ref<number | ''>('')
const scopeStatus = ref('')
const scopeOn = ref('')
const useRange = ref(false)
const from = ref('')
const to = ref('')
const dims = ref<Dimensions>()
const dimsError = ref('')
const dimsLoading = ref(false)
let dimsVersion = 0
const reportOption = computed(() => options.value?.reports.find(item => item.key === selected.value))
const anyAcademic = computed(() => options.value?.reports.some(item => item.class_section))
const showAcademic = computed(() => (tab.value === 'overview' ? anyAcademic.value : reportOption.value?.class_section) && year.value !== '')
const showRange = computed(() => tab.value === 'overview' ? options.value?.reports.some(item => item.date_range) : reportOption.value?.date_range)
const sections = computed(() => dims.value?.sections.filter(row => !scopeClass.value || row.year_class_id === scopeClass.value) || [])
const dateFilter = computed((): Filters => useRange.value && from.value && to.value ? {from:from.value, to:to.value} : {})
const academicFilter = computed((): Filters => ({
  ...(scopeClass.value ? { year_class_id: scopeClass.value } : {}),
  ...(scopeSection.value ? { section_id: scopeSection.value } : {}),
}))

const includeFeeMonth = ref(false)
const format = ref<Format>('csv')
const report = ref<Report>()
const cards = ref<Card[]>([])
const exports = ref<Export[]>([])
const recentExports = ref<Export[]>([])
const recentExportsError = ref(false)
const attendanceCard = computed(() => cards.value.find(card => card.key === 'attendance'))
const attendanceBars = computed(() => {
  const totals = attendanceCard.value?.totals
  if (!totals || !Number(totals.total)) return []
  return ['present', 'late', 'absent', 'leave'].map(key => ({
    label: label(key), count: Number(totals[key] || 0), maximum: Number(totals.total),
  }))
})
const loading = ref(false)
const working = ref(false)
const error = ref('')
const message = ref('')
let revision = 0
const yearName = (id?: number) => options.value?.years.find(item => item.id === id)?.name || 'No academic year'

function start() {
  const current = ++revision
  error.value = ''
  loading.value = true
  return current
}

function resetReport() {
  report.value = undefined
  cards.value = []
  recentExports.value = []
  recentExportsError.value = false
  error.value = ''
  message.value = ''
  loading.value = false
  revision++
}
watch([year, month, selected, includeFeeMonth, scopeClass, scopeSection, scopeStatus, scopeOn, useRange, from, to], resetReport, {flush:'sync'})
watch(scopeClass, () => {
  if (!sections.value.some(item => item.id === scopeSection.value)) scopeSection.value = ''
}, {flush:'sync'})
watch(year, () => {
  scopeClass.value = ''
  scopeSection.value = ''
  void loadDimensions()
})
watch(selected, () => {
  scopeStatus.value = ''
  scopeOn.value = ''
}, {flush:'sync'})
onBeforeUnmount(() => { revision++; dimsVersion++ })

async function loadDimensions() {
  const mark = ++dimsVersion
  dims.value = undefined
  dimsError.value = ''
  dimsLoading.value = false
  if (!year.value || !anyAcademic.value) return
  dimsLoading.value = true
  try {
    const result = await reporting.dimensions(year.value)
    if (mark === dimsVersion) dims.value = result
  } catch (e) {
    if (mark === dimsVersion) dimsError.value = availableError(e, 'Class and section choices could not be loaded.')
  } finally { if (mark === dimsVersion) dimsLoading.value = false }
}


async function init() {
  loading.value = true
  error.value = ''
  try {
    const data = await reporting.options()
    options.value = data
    year.value = data.current_year ?? data.years[0]?.id ?? ''
    month.value = data.month
    selected.value = data.reports[0]?.key || ''
    await overview()
  } catch (e) {
    error.value = availableError(e, 'Unable to open the reporting workspace.')
  } finally { loading.value = false }
}
onMounted(init)

async function overview() {
  const r = start()
  cards.value = []
  recentExports.value = []
  recentExportsError.value = false
  if (options.value?.can_export) {
    void reporting.exports().then(rows => {
      if (revision === r) recentExports.value = rows.slice(0, 5)
    }).catch(() => { if (revision === r) recentExportsError.value = true })
  }
  try {
    const result = await reporting.dashboard({
      ...(year.value !== '' ? { year_id: year.value } : {}), month: month.value, ...academicFilter.value, ...dateFilter.value,
    })
    if (revision === r) cards.value = result
  } catch (e) {
    if (revision === r) error.value = availableError(e, 'Unable to load dashboard totals.')
  } finally { if (revision === r) loading.value = false }
}

async function loadReport(page = 1) {
  const item = options.value?.reports.find(x => x.key === selected.value)
  if (!item) return
  if (item.needs_year && year.value === '') {
    error.value = 'Select an academic year before running this report.'
    return
  }
  const r = start()
  report.value = undefined
  try {
    const result = await reporting.report(item.key, reportingFilters(item, year.value, month.value, includeFeeMonth.value, { ...academicFilter.value, ...dateFilter.value, status: scopeStatus.value, on: scopeOn.value }), page)
    if (revision === r) report.value = result
  } catch (e) {
    if (revision === r) error.value = availableError(e, 'Unable to load this report.')
  } finally { if (revision === r) loading.value = false }
}

async function openReport(card: Card) {
  show('reports')
  selected.value = card.key
  scopeClass.value = card.filters.year_class_id ?? ''
  scopeSection.value = card.filters.section_id ?? ''
  scopeOn.value = card.filters.on || ''
  useRange.value = Boolean(card.filters.from && card.filters.to)
  from.value = card.filters.from || ''
  to.value = card.filters.to || ''
  includeFeeMonth.value = Boolean(card.filters.month && card.key === 'fees')
  await loadReport()
}

async function refreshExports() {
  const r = start()
  exports.value = []
  try {
    const data = await reporting.exports()
    if (revision === r) exports.value = data
  } catch (e) {
    if (revision === r) error.value = availableError(e, 'Unable to load private exports.')
  } finally { if (revision === r) loading.value = false }
}

function show(next: typeof tab.value) {
  if (working.value) return
  resetReport()
  tab.value = next
  if (next === 'overview') void overview()
  if (next === 'exports') void refreshExports()
}

async function queueExport() {
  const current = report.value
  if (!current || working.value) return
  working.value = true
  error.value = ''
  message.value = ''
  try {
    await reporting.queueExport(current.key, format.value, current.filters)
    working.value = false
    show('exports')
    message.value = 'Export requested with the filters used in the preview. Refresh to check its status.'
  } catch (e) {
    error.value = availableError(e, 'The export could not be queued.')
  } finally { working.value = false }
}

async function download(item: Export) {
  working.value = true
  error.value = ''
  try {
    save(await reporting.download('exports', item.id), item.report + '-report.' + item.format)
  } catch (e) {
    if (e instanceof ApiError && [403, 404].includes(e.status)) exports.value = []
    error.value = availableError(e, 'Unable to download this export.')
  } finally { working.value = false }
}

function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const link = Object.assign(document.createElement('a'), {href: url, download: name})
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const failure: Record<string, string> = {
  row_limit: 'Too many rows for this format. Narrow the period or use CSV/Excel.',
  access_revoked: 'Access changed before this export was generated.',
  queue_unavailable: 'The queue is unavailable. Try again later.',
  storage_failed: 'Private storage is unavailable. Try again later.',
}
</script>

<template>
  <PageHeading section="REPORTING" title="Reports & documents" description="School activity, source-ledger figures and private school documents." />
  <Alert v-if="error" class="mb-4">{{ error }}</Alert>
  <Alert v-if="message" kind="success" class="mb-4">{{ message }}</Alert>
  <Alert v-if="showAcademic && dimsError" class="mb-4">{{ dimsError }} <button type="button" class="btn btn-secondary" @click="loadDimensions">Retry filter choices</button></Alert>
  <button v-if="!options && !loading" class="btn btn-secondary" @click="init">Retry</button>
  <div v-if="options">
    <nav class="report-nav" aria-label="Reporting workspace">
      <button class="btn" :class="tab === 'overview' ? 'btn-primary' : 'btn-secondary'" :aria-pressed="tab === 'overview'" :disabled="working" @click="show('overview')">Dashboard</button>
      <button class="btn" :class="tab === 'reports' ? 'btn-primary' : 'btn-secondary'" :aria-pressed="tab === 'reports'" :disabled="working" @click="show('reports')">Reports</button>
      <button v-if="options.can_export" class="btn" :class="tab === 'exports' ? 'btn-primary' : 'btn-secondary'" :aria-pressed="tab === 'exports'" :disabled="working" @click="show('exports')">Private exports</button>
      <button v-if="options.can_view_documents" class="btn" :class="tab === 'documents' ? 'btn-primary' : 'btn-secondary'" :aria-pressed="tab === 'documents'" :disabled="working" @click="show('documents')">Student documents</button>
    </nav>
    <form v-if="tab === 'overview' || tab === 'reports'" class="panel report-filters" @submit.prevent="tab === 'overview' ? overview() : loadReport()">
      <label class="field"><span>Academic year</span><select v-model="year" :disabled="working"><option value="">No year selected</option><option v-for="item in options.years" :key="item.id" :value="item.id">{{ item.name }}</option></select></label>
      <label v-if="tab === 'overview' || (reportOption?.needs_month && !(useRange && showRange))" class="field"><span>{{ tab === 'overview' && useRange ? 'Month for monthly reports' : 'Month' }}</span><input v-model="month" type="month" required :disabled="working" /></label>
      <label v-if="tab === 'reports'" class="field"><span>Report</span><select v-model="selected" :disabled="working"><option v-for="item in options.reports" :key="item.key" :value="item.key">{{ item.label }}</option></select></label>
      <div v-if="showAcademic" class="field"><label for="report-class">Class</label><select id="report-class" v-model="scopeClass" :disabled="working || dimsLoading || !dims"><option value="">All classes</option><option v-for="item in dims?.classes" :key="item.id" :value="item.id">{{ item.name }} ({{ item.code }})</option></select></div>
      <div v-if="showAcademic" class="field"><label for="report-section">Section</label><select id="report-section" v-model="scopeSection" :disabled="working || dimsLoading || !dims"><option value="">All sections</option><option v-for="item in sections" :key="item.id" :value="item.id">{{ item.name }} ({{ item.code }}) · {{ dims?.classes.find(grade => grade.id === item.year_class_id)?.name }}</option></select></div>
      <label v-if="showRange" class="month-toggle"><input v-model="useRange" type="checkbox" :disabled="working" /> Custom date range</label>
      <template v-if="showRange && useRange">
        <label class="field"><span>From date</span><input v-model="from" type="date" :max="to || undefined" required :disabled="working" /></label>
        <label class="field"><span>Through date</span><input v-model="to" type="date" :min="from || undefined" required :disabled="working" /></label>
      </template>
      <label v-if="tab === 'reports' && reportOption?.statuses?.length" class="field"><span>{{ selected === 'students' ? 'Enrollment status' : 'Application status' }}</span><select v-model="scopeStatus" :disabled="working"><option value="">All statuses</option><option v-for="status in reportOption.statuses" :key="status" :value="status">{{ label(status) }}</option></select></label>
      <label v-if="tab === 'reports' && reportOption?.report_on" class="field"><span>As-of date (optional)</span><input v-model="scopeOn" type="date" :disabled="working" /></label>
      <label v-if="tab === 'reports' && selected === 'fees'" class="month-toggle"><input v-model="includeFeeMonth" type="checkbox" :disabled="working" /> Only invoices for this month</label>
      <button class="btn btn-primary" type="submit" :disabled="loading || working || (tab === 'reports' && !selected)">{{ tab === 'overview' ? 'Refresh totals' : 'Run report' }}</button>
    </form>
    <section v-if="tab === 'overview' && !loading" aria-label="Dashboard totals">
      <p v-if="!cards.length && !error" class="muted">No reporting totals are available for this account and selection. Choose a year or request the appropriate report access.</p>
      <div v-if="attendanceBars.length" class="panel report-card report-distribution">
        <h2>Official attendance breakdown</h2>
        <p class="muted">Counts in the selected period, including leave. The attendance rate excludes leave.</p>
        <ul aria-label="Attendance status distribution">
          <li v-for="bar in attendanceBars" :key="bar.label">
            <span>{{ bar.label }}</span><meter :aria-label="bar.label + ' records'" :value="bar.count" :max="bar.maximum"></meter><strong>{{ bar.count }}</strong>
          </li>
        </ul>
      </div>
      <section v-if="options.can_export" class="panel report-card report-distribution" aria-label="Your recent export activity">
        <h2>Your recent export activity</h2>
        <p v-if="recentExportsError">Recent exports could not be loaded.</p>
        <ul v-else-if="recentExports.length">
          <li v-for="item in recentExports" :key="item.id">
            <span>{{ options.reports.find(x => x.key === item.report)?.label || label(item.report) }}</span>
            <small>{{ item.format.toUpperCase() }} · {{ label(item.status) }}</small>
          </li>
        </ul>
        <p v-else>No available export requests to show.</p>
        <button class="btn btn-secondary" @click="show('exports')">View all private exports</button>
      </section>
      <div class="report-grid">
        <article v-for="card in cards" :key="card.key" class="panel report-card">
          <h2>{{ card.title }}</h2>
          <small class="muted">{{ [card.filters.year_id && yearName(card.filters.year_id), card.filters.month, card.filters.from && card.filters.from + ' to ' + card.filters.to, card.filters.on].filter(Boolean).join(' · ') || 'School-wide' }}</small>
          <dl><div v-for="(value, key) in card.totals" :key="key"><dt>{{ label(key) }}</dt><dd>{{ display(key, value) }}</dd></div></dl>
          <button class="btn btn-secondary" :aria-label="'Open ' + card.title" @click="openReport(card)">Open report</button>
        </article>
      </div>
    </section>
    <section v-if="tab === 'reports' && report" class="panel report-card">
      <h2>{{ report.title }}</h2>
      <p class="muted">{{ [report.filters.year_id && yearName(report.filters.year_id),
        report.filters.year_class_id && dims?.classes.find(x => x.id === report?.filters.year_class_id)?.name,
        report.filters.section_id && dims?.sections.find(x => x.id === report?.filters.section_id)?.name,
        report.filters.month, report.filters.from && report.filters.from + ' to ' + report.filters.to,
        report.filters.on, report.filters.status && label(report.filters.status)].filter(Boolean).join(' · ') || 'School-wide' }}</p>
      <p v-if="report.notes" class="muted">{{ report.notes }}</p>
      <dl class="report-totals"><div v-for="(value, key) in report.totals" :key="key"><dt>{{ label(key) }}</dt><dd>{{ display(key, value) }}</dd></div></dl>
      <div v-if="options.can_export" class="report-nav">
        <label class="field"><span>Export format</span><select v-model="format" :disabled="working"><option value="csv">CSV</option><option value="xlsx">Excel (.xlsx)</option><option value="pdf">PDF</option></select></label>
        <button class="btn btn-secondary" :disabled="working" @click="queueExport">Queue export</button>
      </div>
      <p v-if="!report.rows.length">No rows for this selection.</p>
      <div v-else class="table-scroll" tabindex="0" role="region" :aria-label="report.title + ' table'">
        <table><thead><tr><th v-for="column in report.columns" :key="column" scope="col">{{ label(column) }}</th></tr></thead>
        <tbody><tr v-for="(row, index) in report.rows" :key="index"><td v-for="column in report.columns" :key="column">{{ display(column, row[column], row) }}</td></tr></tbody></table>
      </div>
      <div class="report-nav" v-if="report.total_rows > report.per_page">
        <button class="btn btn-secondary" :disabled="report.page === 1" @click="loadReport(report.page - 1)">Previous</button>
        <small>Page {{ report.page }} of {{ Math.ceil(report.total_rows / report.per_page) }}</small>
        <button class="btn btn-secondary" :disabled="report.page * report.per_page >= report.total_rows" @click="loadReport(report.page + 1)">Next</button>
      </div>
    </section>
    <section v-if="tab === 'exports'" class="panel report-card">
      <h2>Private exports</h2>
      <p>Exports are generated in the background and expire after 24 hours. Only the requesting account can download them while it still has reporting access.</p>
      <button class="btn btn-secondary" :disabled="loading || working" @click="refreshExports">Refresh export status</button>
      <p v-if="!exports.length && !loading">No available exports.</p>
      <ul v-else class="export-list">
        <li v-for="item in exports" :key="item.id">
          <div><strong>{{ options.reports.find(x => x.key === item.report)?.label || label(item.report) }} · {{ item.format.toUpperCase() }}</strong>
            <div class="muted">{{ [item.filters.year_id && yearName(item.filters.year_id), item.filters.month, item.filters.from && item.filters.from + ' to ' + item.filters.to, item.filters.on, item.filters.year_class_id && 'Class #' + item.filters.year_class_id, item.filters.section_id && 'Section #' + item.filters.section_id, item.filters.status && label(item.filters.status)].filter(Boolean).join(' · ') || 'School-wide' }}</div>
            <span v-if="item.status === 'queued'">Queued</span>
            <span v-else-if="item.status === 'failed'">{{ failure[item.failure_code || ''] || 'Export generation failed. Run the report and try again.' }}</span>
            <span v-else>{{ item.row_count }} report rows · expires {{ item.expires_at }} UTC</span>
          </div>
          <button v-if="item.status === 'ready'" class="btn btn-secondary" :disabled="working" @click="download(item)">Download</button>
        </li>
      </ul>
    </section>
    <StudentDocuments v-if="tab === 'documents'" :options="options" :initial-year="year" />
  </div>
  <p v-if="loading" role="status">Loading reporting data…</p>
</template>

<style scoped>
.report-nav,.report-filters { display:flex; flex-wrap:wrap; align-items:end; gap:.8rem; margin-bottom:1rem; }
.report-filters,.report-card { padding:1rem; }
.report-filters .field { flex:1 1 11rem; min-width:0; } .field span { display:block; margin-bottom:.35rem; }
.month-toggle { align-self:center; }
.report-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,19rem),1fr)); gap:1rem; }
.report-card h2 { font-size:1.1rem; } .report-card dl { margin:.75rem 0; }
.report-card dl div { display:flex; justify-content:space-between; gap:.7rem; padding:.28rem 0; }
.report-card dd { font-weight:600; text-align:right; }
.report-totals { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,15rem),1fr)); gap:.2rem 1.2rem; }
.report-card table { width:100%; border-collapse:collapse; } .report-card th,.report-card td { text-align:left; border-bottom:1px solid #dce3ec; padding:.6rem; }
.report-distribution { margin:0 0 1rem; }
.report-distribution ul { margin:.5rem 0; padding:0; list-style:none; }
.report-distribution li { display:grid; grid-template-columns:minmax(5.3rem,10rem) 1fr auto; gap:.7rem; align-items:center; padding:.25rem 0; }
.report-distribution meter { width:100%; }
.table-scroll { overflow:auto; margin:.75rem 0; }
.export-list { list-style:none; padding:0; } .export-list li { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:1rem; border-bottom:1px solid #dce3ec; padding:.75rem 0; }
</style>
