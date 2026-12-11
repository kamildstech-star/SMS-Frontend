<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useSession } from '../../stores/session'
import { ApiError, availableError } from '../../services/request'
import Alert from '../../components/Alert.vue'
import PageHeading from '../../components/PageHeading.vue'
import Icon from '../../components/Icon.vue'
import AcademicEditor from './AcademicEditor.vue'
import { academicContext, allAcademic, changeYear, listAcademic } from './api'
import type { AcademicPage } from './api'
import { academicResource, initialYear, lookupLabel, numericId, resourceGroups, resources, rowLabel, statusLabel, statusesFor, text, yearLocked } from './model'
import type { AcademicResource, AcademicRow, Lookups, LookupResource } from './model'

const session = useSession()
const route = useRoute()
const router = useRouter()
const active = computed(() => academicResource(route.query.view))
const spec = computed(() => resources[active.value])
const canManage = computed(() => session.can('academics.manage'))
const canActivate = computed(() => session.user?.is_school_admin === true && session.can('academics.years.activate'))
const canClose = computed(() => session.user?.is_school_admin === true && session.can('academics.years.close'))
const years = ref<AcademicRow[]>([])
const currentId = ref<number|null>(null)
const selectedId = ref<number|null>(null)
const current = computed(() => years.value.find(year => year.id === currentId.value))
const selected = computed(() => years.value.find(year => year.id === selectedId.value))
const canAdd = computed(() => canManage.value && (!spec.value.scoped || (!!selected.value && !yearLocked(selected.value))))
const ready = ref(false)
const contextBusy = ref(false)
const contextError = ref<unknown>(null)
const page = ref(1)
const searchDraft = ref('')
const filterDraft = ref('')
const appliedQuery = ref('')
const appliedStatus = ref('')
const hasFilters = computed(() => !!(appliedQuery.value || appliedStatus.value))
const statuses = computed(() => statusesFor(active.value))
const listing = ref<AcademicPage>()
const lookups = ref<Lookups>({})
const rowsBusy = ref(false)
const rowsError = ref<unknown>(null)
const success = ref('')
const editorDialog = ref<HTMLDialogElement>()
const transitionDialog = ref<HTMLDialogElement>()
const panelHeading = ref<HTMLElement>()
const editor = ref<{resource:AcademicResource; yearId:number|null; year?:AcademicRow; row?:AcademicRow; lookups:Lookups}>()
const review = ref<{action:'activate'|'close'; year:AcademicRow; currentId:number|null; currentName:string}>()
const busy = ref(false)
const transitionError = ref<unknown>(null)
const conflict = ref(false)
let contextRequest: AbortController|undefined
let rowsRequest: AbortController|undefined
let dependencyCache: { key:string; rows:Lookups } | undefined
const pageSize = 15

function chooseYear(value: string) {
  const next = Number(value)
  if (!years.value.some(year => year.id === next) || selectedId.value === next) return
  page.value = 1
  selectedId.value = next
  success.value = ''
}
function applyFilters() {
  page.value = 1
  appliedQuery.value = searchDraft.value.trim()
  searchDraft.value = appliedQuery.value
  appliedStatus.value = filterDraft.value
}
function clearFilters() {
  searchDraft.value = ''
  filterDraft.value = ''
  applyFilters()
}
async function loadContext() {
  contextRequest?.abort()
  const request = new AbortController()
  contextRequest = request
  contextBusy.value = true
  contextError.value = null
  try {
    const [context, result] = await Promise.all([academicContext(request.signal),allAcademic('years',{signal:request.signal})])
    if (request.signal.aborted) return
    currentId.value = context.current_year_id
    years.value = result
    selectedId.value = initialYear(selectedId.value,context.current_year_id,result)
    ready.value = true
  } catch (error) {
    if (!request.signal.aborted) contextError.value = error
  } finally {
    if (!request.signal.aborted) contextBusy.value = false
  }
}
async function loadRows(reuseDependencies = false) {
  rowsRequest?.abort()
  const chosenResource = active.value
  const descriptor = resources[chosenResource]
  const yearId = descriptor.scoped ? selectedId.value : null
  if (!ready.value || (descriptor.scoped && yearId === null)) {
    listing.value = undefined
    rowsBusy.value = false
    return
  }
  if (chosenResource === 'years' && !hasFilters.value) {
    const lastPage = Math.max(1,Math.ceil(years.value.length / pageSize))
    if (page.value > lastPage) { page.value = lastPage; return }
    listing.value = {
      data:years.value.slice((page.value - 1) * pageSize,page.value * pageSize),
      meta:{ current_page:page.value,last_page:lastPage,per_page:pageSize,total:years.value.length },
    }
    lookups.value = {}
    rowsError.value = null
    rowsBusy.value = false
    return
  }
  const request = new AbortController()
  rowsRequest = request
  const cacheKey = chosenResource + ':' + (yearId ?? '')
  listing.value = undefined
  lookups.value = {}
  rowsError.value = null
  rowsBusy.value = true
  try {
    const dependencies = descriptor.dependencies || []
    const referenceRows = reuseDependencies && dependencyCache?.key === cacheKey
      ? Promise.resolve(dependencyCache.rows)
      : Promise.all(dependencies.map(async key => [key, await allAcademic(key, {
        yearId: ['year-classes','sections','class-subjects'].includes(key) ? yearId : null,
        signal:request.signal,
      })] as const)).then(entries => Object.fromEntries(entries) as Lookups)
    const [result, references] = await Promise.all([
      listAcademic(chosenResource,{yearId,page:page.value,query:appliedQuery.value,status:appliedStatus.value,signal:request.signal}),
      referenceRows,
    ])
    if (request.signal.aborted) return
    if (result.meta.last_page < page.value) { page.value = Math.max(1,result.meta.last_page); return }
    dependencyCache = {key:cacheKey,rows:references}
    lookups.value = references
    listing.value = result
  } catch (error) {
    if (!request.signal.aborted) rowsError.value = error
  } finally {
    if (!request.signal.aborted) rowsBusy.value = false
  }
}
watch(active, () => { clearFilters(); success.value = '' },{flush:'sync'})
watch([active,() => spec.value.scoped ? selectedId.value : null,page,ready,appliedQuery,appliedStatus], (values,previous) => {
  const sameScope = values[0] === previous[0] && values[1] === previous[1]
  void loadRows(sameScope)
})
watch(years, () => { if (active.value === 'years') void loadRows() })
void loadContext()
onBeforeUnmount(() => { contextRequest?.abort(); rowsRequest?.abort() })

function display(resource: LookupResource, id: AcademicRow[string]) { return lookupLabel(lookups.value,resource,id) }
function values(row: AcademicRow) {
  const dates = () => text(row.starts_on) + ' to ' + (text(row.ends_on) || 'year end')
  switch (active.value) {
    case 'years':
    case 'terms': return [text(row.code),dates()]
    case 'classes':
    case 'subjects': return [text(row.code)]
    case 'year-classes': return [display('grading-scales',row.grading_scale_id)]
    case 'sections': return [text(row.code),display('year-classes',row.year_class_id),row.capacity == null ? 'Not set' : text(row.capacity)]
    case 'class-subjects': return [display('year-classes',row.year_class_id),row.is_elective ? 'Elective' : 'Required']
    case 'staff': return [text(row.employee_no),row.is_teaching_eligible ? 'Eligible' : 'Not eligible',row.user_id ? 'Linked login' : 'No login']
    case 'teacher-assignments': return [display('sections',row.section_id),row.role === 'subject' ? display('class-subjects',row.class_subject_id) : 'Homeroom',dates()]
    case 'holidays': return [row.kind === 'event' ? 'Event' : 'Holiday',dates()]
    case 'grading-scales': return [text(row.code),'v' + text(row.version),Array.isArray(row.bands) ? String(row.bands.length) : '0']
  }
}
const columns = computed((): string[] => ({
  years:['Code','Date range'], terms:['Code','Date range'], classes:['Code'], subjects:['Code'],
  'year-classes':['Grading scale'], sections:['Code','Class','Capacity'], 'class-subjects':['Class','Requirement'],
  staff:['Employee no.','Teaching','Account'], 'teacher-assignments':['Section','Assignment','Date range'],
  holidays:['Type','Date range'], 'grading-scales':['Code','Version','Bands'],
}[active.value]))
const dependencies = computed((): {label:string;view:AcademicResource}[] => ({
  'year-classes':[{label:'Class catalog',view:'classes'}],
  sections:[{label:'Class offerings',view:'year-classes'}],
  'class-subjects':[{label:'Class offerings',view:'year-classes'},{label:'Subject catalog',view:'subjects'}],
  'teacher-assignments':[{label:'Sections',view:'sections'},{label:'Academic staff',view:'staff'},{label:'Class subjects',view:'class-subjects'}],
} as Partial<Record<AcademicResource,{label:string;view:AcademicResource}[]>>)[active.value] || [])
const hasActions = computed(() => canAdd.value || active.value === 'grading-scales' || (active.value === 'years' && (canActivate.value || canClose.value)))
function canEdit(row: AcademicRow) { return canAdd.value && (active.value !== 'years' || !yearLocked(row)) }
function selectDefault() {
  if (currentId.value !== null) chooseYear(String(currentId.value))
}
async function openEditor(row?: AcademicRow) {
  if ((row && !canEdit(row) && active.value !== 'grading-scales') || (!row && !canAdd.value)) return
  const boundYear = spec.value.scoped ? row ? numericId(row.year_id) : selectedId.value : null
  if (spec.value.scoped && boundYear === null) return
  editor.value = {resource:active.value,yearId:boundYear,year:years.value.find(year => year.id === boundYear),row,lookups:{...lookups.value}}
  await nextTick()
  editorDialog.value?.showModal()
}
function closeEditor() { if (!busy.value) editorDialog.value?.close() }
async function afterSaved(row: AcademicRow) {
  const resource = editor.value?.resource
  const title = resource ? resources[resource].singular : 'record'
  editorDialog.value?.close()
  success.value = title[0]?.toUpperCase() + title.slice(1) + ' saved.'
  if (resource === 'years') {
    if (selectedId.value === null) selectedId.value = row.id
    years.value = [...years.value.filter(year => year.id !== row.id),row]
      .sort((a,b) => text(b.starts_on).localeCompare(text(a.starts_on)) || a.id - b.id)
  } else await loadRows(active.value === resource)
}
async function askTransition(action: 'activate'|'close', year: AcademicRow) {
  if (contextBusy.value || contextError.value || (action === 'activate' ? !canActivate.value : !canClose.value)) return
  review.value = {
    action,year,currentId:currentId.value,
    currentName:current.value ? rowLabel('years',current.value) : 'No current year',
  }
  transitionError.value = null
  conflict.value = false
  await nextTick()
  transitionDialog.value?.showModal()
}
async function transition() {
  const snapshot = review.value
  if (!snapshot || busy.value || conflict.value || (snapshot.action === 'activate' ? !canActivate.value : !canClose.value)) return
  transitionError.value = null
  busy.value = true
  try {
    const record = await changeYear(snapshot.action,snapshot.year.id,snapshot.currentId)
    transitionDialog.value?.close()
    success.value = snapshot.action === 'activate' ? rowLabel('years',record) + ' is now the current academic year.' : rowLabel('years',record) + ' is closed and read-only.'
    await loadContext()
  } catch (failure) {
    transitionError.value = failure
    conflict.value = failure instanceof ApiError && failure.status === 409
  } finally { busy.value = false }
}
async function reloadAfterConflict() {
  transitionDialog.value?.close()
  await loadContext()
}
function preventBusyCancel(event: Event) { if (busy.value) event.preventDefault() }
function showYearList() { void router.push({name:'academics',query:{}}) }
function restoreFocus() {
  void nextTick(() => {
    if (document.activeElement === document.body) panelHeading.value?.focus()
  })
}
</script>

<template>
  <PageHeading section="ACADEMICS" title="Academic setup" description="Configure how your school organizes academic years, classes, staff and grading.">
    <template v-if="session.can('settings.view')" #actions>
      <RouterLink to="/settings" class="btn btn-secondary"><Icon name="settings" :size="17" /> School profile</RouterLink>
    </template>
  </PageHeading>

  <div v-if="!ready && contextBusy" class="panel empty-state compact" role="status">Loading academic setup…</div>
  <div v-else-if="!ready" class="panel panel-content">
    <Alert>{{ availableError(contextError,'Academic setup could not be loaded.') }} <button class="text-link" type="button" @click="loadContext">Try again</button></Alert>
  </div>
  <template v-else>
    <div class="panel academy-context">
      <div>
        <p class="eyebrow">CURRENT ACADEMIC YEAR</p>
        <strong>{{ current ? rowLabel('years',current) : 'No current year yet' }}</strong>
        <p>{{ current ? 'Default for new work. Choosing a year to view does not change this default.' : 'Prepare a year and then activate it when it is ready.' }}</p>
        <button v-if="active === 'years'" class="text-link academy-refresh" type="button" :disabled="contextBusy" @click="loadContext">{{ contextBusy ? 'Refreshing…' : 'Refresh academic years' }}</button>
      </div>
      <div v-if="years.length" class="academy-year-control">
        <label for="academic-context">Academic year to view</label>
        <select id="academic-context" :value="selectedId ?? ''" @change="chooseYear(($event.target as HTMLSelectElement).value)">
          <option v-for="year in years" :key="year.id" :value="year.id">{{ rowLabel('years',year) }} · {{ year.id === currentId ? 'Current' : statusLabel(year) }}</option>
        </select>
        <button v-if="currentId !== null && selectedId !== currentId" type="button" class="text-link" @click="selectDefault">View current year</button>
      </div>
    </div>

    <Alert v-if="contextError" class="mb-4">
      {{ availableError(contextError,'The current-year information could not be refreshed.') }}
      <button class="text-link" type="button" @click="loadContext">Try again</button>
    </Alert>
    <nav class="panel academy-subnav" aria-label="Academic setup sections">
      <div v-for="group in resourceGroups" :key="group.label" class="academy-nav-group">
        <p>{{ group.label }}</p>
        <div>
          <RouterLink v-for="resource in group.entries" :key="resource" :to="{name:'academics',query:resource === 'years' ? {} : {view:resource}}" custom v-slot="{href,navigate}">
            <a :href="href" :aria-current="active === resource ? 'page' : undefined" :class="{ 'academy-link-active':active === resource }" @click="navigate">{{ resources[resource].title }}</a>
          </RouterLink>
        </div>
      </div>
    </nav>

    <Alert v-if="success" kind="success" class="mb-4">{{ success }}</Alert>
    <section class="panel" aria-labelledby="academy-panel-title" :aria-busy="rowsBusy">
      <header class="panel-heading academy-panel-heading">
        <div>
          <h2 id="academy-panel-title" ref="panelHeading" tabindex="-1">{{ spec.title }}</h2>
          <p>{{ spec.description }}</p>
        </div>
        <button v-if="canAdd" type="button" class="btn btn-primary" :disabled="rowsBusy || !!rowsError" @click="openEditor()">
          <Icon name="plus" :size="16" /> Add {{ spec.singular }}
        </button>
      </header>
      <div v-if="spec.scoped && selected" class="academy-scope">
        <strong>{{ rowLabel('years',selected) }}</strong>
        <span v-if="yearLocked(selected)">Closed. Records in this year are read-only.</span>
        <span v-else>{{ selected.id === currentId ? 'Current academic year' : 'Viewing this year does not change the default academic year.' }}</span>
      </div>
      <form v-if="!spec.scoped || selected" class="academy-list-filters" role="search" :aria-label="'Search ' + spec.title.toLowerCase()" @submit.prevent="applyFilters">
        <div class="field">
          <label for="academy-search">Search</label>
          <div class="input-icon"><Icon name="search" :size="18" /><input id="academy-search" v-model="searchDraft" type="search" maxlength="120" placeholder="Name or code" /></div>
        </div>
        <div class="field">
          <label for="academy-status">Status</label>
          <select id="academy-status" v-model="filterDraft">
            <option value="">All statuses</option>
            <option v-for="status in statuses" :key="status.value" :value="status.value">{{ status.label }}</option>
          </select>
        </div>
        <div class="academy-filter-actions">
          <button class="btn btn-secondary" type="submit">Apply filters</button>
          <button v-if="hasFilters || searchDraft || filterDraft" class="btn btn-ghost" type="button" @click="clearFilters">Clear filters</button>
        </div>
      </form>
      <div v-if="spec.scoped && !selected" class="empty-state compact">
        <h3>No academic year selected</h3>
        <p>Create an academic year before configuring this list.</p>
        <button class="btn btn-secondary" type="button" @click="showYearList">Go to academic years</button>
      </div>
      <div v-else-if="rowsBusy" class="empty-state compact" role="status">Loading {{ spec.title.toLowerCase() }}…</div>
      <div v-else-if="rowsError" class="panel-content"><Alert>
        {{ availableError(rowsError,'This list could not be loaded.') }} <button class="text-link" type="button" @click="loadRows()">Try again</button>
      </Alert></div>
      <div v-else-if="!listing?.data.length" class="empty-state compact">
        <h3>{{ hasFilters ? 'No matching records' : 'No records yet' }}</h3>
        <p>{{ hasFilters ? 'Try a different search or status.' : canAdd ? 'Use Add ' + spec.singular + ' to get started.' : 'There are no records to show in this view.' }}</p>
        <div v-if="!hasFilters && dependencies.length" class="academy-empty-actions">
          <RouterLink v-for="dependency in dependencies" :key="dependency.view" :to="{name:'academics',query:{view:dependency.view}}" class="text-link">{{ dependency.label }}</RouterLink>
        </div>
      </div>
      <template v-else>
        <div class="table-wrap academy-table-wrap" tabindex="0" role="region" :aria-label="spec.title + ' list'">
          <table class="data-table academy-table">
            <thead><tr>
              <th scope="col">Name</th>
              <th v-for="column in columns" :key="column" scope="col">{{ column }}</th>
              <th scope="col">Status</th>
              <th v-if="hasActions" scope="col">Actions</th>
            </tr></thead>
            <tbody>
              <tr v-for="row in listing.data" :key="row.id">
                <td data-label="Name"><strong>{{ rowLabel(active,row,lookups) }}</strong></td>
                <td v-for="(value,index) in values(row)" :key="columns[index]" :data-label="columns[index]">{{ value }}</td>
                <td data-label="Status">
                  <span class="pill" :class="row.id === currentId && active === 'years' || row.is_active ? 'pill-active' : 'pill-muted'">{{ statusLabel(row) }}</span>
                  <span v-if="row.id === currentId && active === 'years'" class="pill pill-active academy-current"><span class="dot"></span> Current</span>
                </td>
                <td v-if="hasActions" data-label="Actions">
                  <div class="academy-actions">
                    <button v-if="canEdit(row) || active === 'grading-scales'" class="btn btn-small btn-secondary" type="button"
                      :aria-label="(canEdit(row) ? 'Edit ' : 'View details for ') + rowLabel(active,row,lookups)" @click="openEditor(row)">{{ canEdit(row) ? 'Edit' : 'View bands' }}</button>
                    <button v-if="active === 'years' && canActivate && !yearLocked(row) && row.id !== currentId"
                      class="btn btn-small btn-secondary" type="button" :disabled="contextBusy || !!contextError"
                      :aria-label="'Activate ' + rowLabel('years',row)" @click="askTransition('activate', row)">Activate</button>
                    <button v-if="active === 'years' && canClose && row.status === 'open' && row.id !== currentId"
                      class="btn btn-small btn-secondary" type="button" :disabled="contextBusy || !!contextError"
                      :aria-label="'Close ' + rowLabel('years',row)" @click="askTransition('close', row)">Close year</button>
                    <span v-if="active === 'years' && yearLocked(row)" class="field-hint">Read-only</span>
                    <span v-else-if="active === 'years' && !canEdit(row) && row.id === currentId" class="field-hint">Current year</span>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div v-if="listing.meta.last_page > 1 || hasFilters" class="pager">
          <p>Page {{ listing.meta.current_page }} of {{ listing.meta.last_page }} · {{ listing.meta.total }} {{ listing.meta.total === 1 ? 'record' : 'records' }}</p>
          <div v-if="listing.meta.last_page > 1" class="pager-actions">
            <button class="btn btn-small btn-secondary" type="button" :disabled="page <= 1" @click="page--">Previous</button>
            <button class="btn btn-small btn-secondary" type="button" :disabled="page >= listing.meta.last_page" @click="page++">Next</button>
          </div>
        </div>
      </template>
    </section>
  </template>

  <dialog ref="editorDialog" class="academy-dialog" aria-labelledby="academics-edit-title" @cancel="preventBusyCancel" @close="editor = undefined; restoreFocus()">
    <template v-if="editor">
      <div class="academy-dialog-title">
        <h2 id="academics-edit-title">{{ editor.row ? canManage ? 'Edit' : 'View' : 'Add' }} {{ resources[editor.resource].singular }}</h2>
        <button class="icon-btn" type="button" :disabled="busy" aria-label="Close editor" @click="closeEditor"><Icon name="close" :size="20"/></button>
      </div>
      <AcademicEditor
        :resource="editor.resource" :year-id="editor.yearId" :year="editor.year" :row="editor.row"
        :lookups="editor.lookups" :can-manage="canManage" @saved="afterSaved" @cancel="closeEditor" @busy="busy = $event" />
    </template>
  </dialog>
  <dialog ref="transitionDialog" class="academy-dialog academy-confirm" aria-labelledby="academics-confirm-title" @cancel="preventBusyCancel" @close="review = undefined; restoreFocus()">
    <template v-if="review">
      <h2 id="academics-confirm-title">{{ review.action === 'activate' ? 'Activate academic year' : 'Close academic year' }}</h2>
      <div v-if="review.action === 'activate'" class="academy-confirm-copy">
        <p><strong>Current:</strong> {{ review.currentName }}<br /><strong>Make current:</strong> {{ rowLabel('years',review.year) }}</p>
        <p>The year needs an active term and an active class section. Making it current won’t close the previous year, move students or change historical records.</p>
      </div>
      <div v-else class="academy-confirm-copy">
        <p><strong>Close {{ rowLabel('years',review.year) }}?</strong></p>
        <p>This year will remain visible but ordinary edits will no longer be allowed. This does not change the current academic year.</p>
      </div>
      <Alert v-if="transitionError">
        {{ availableError(transitionError,'The change could not be saved.') }}
        <template v-if="conflict"> Refresh the year list and review before trying again.</template>
      </Alert>
      <div class="form-actions">
        <button class="btn btn-secondary" type="button" :disabled="busy" autofocus @click="transitionDialog?.close()">Cancel</button>
        <button v-if="conflict" class="btn btn-primary" type="button" @click="reloadAfterConflict">Refresh years</button>
        <button v-else class="btn btn-primary" type="button" :disabled="busy" @click="transition">{{ busy ? 'Saving…' : review.action === 'activate' ? 'Confirm activation' : 'Confirm closing' }}</button>
      </div>
    </template>
  </dialog>
</template>

<style scoped>
.academy-context { display:flex; justify-content:space-between; align-items:start; gap:1rem; margin-bottom:1rem; padding:1rem 1.1rem; }
.academy-refresh { margin-top:.35rem; }
.academy-context strong { display:block; overflow-wrap:anywhere; }
.academy-context p:not(.eyebrow) { color:var(--muted); font-size:.83rem; margin:.35rem 0 0; }
.academy-year-control { flex:0 1 17rem; min-width:0; display:grid; gap:.34rem; }
.academy-year-control label { color:#303c57; font-size:.84rem; font-weight:740; }
.academy-year-control button { justify-self:start; }
.academy-subnav { padding:.75rem 1rem; display:grid; gap:.65rem; margin-bottom:1rem; }
.academy-nav-group > p { margin:0 0 .25rem; color:var(--muted); font-size:.76rem; font-weight:740; }
.academy-nav-group > div { display:flex; flex-wrap:wrap; gap:.3rem; }
.academy-nav-group a { max-width:100%; min-height:40px; display:inline-flex; align-items:center; padding:.4rem .62rem; color:#3d4966; font-size:.81rem; font-weight:690; border:1px solid transparent; border-radius:.5rem; text-decoration:none; }
.academy-nav-group a:hover { background:#f6f3ff; }
.academy-nav-group .academy-link-active { color:var(--brand-dark); background:#f0ebff; border-color:#dcd1f9; }
.academy-panel-heading { display:flex; align-items:start; justify-content:space-between; flex-wrap:wrap; gap:.8rem; }
.academy-scope { display:flex; flex-wrap:wrap; gap:.35rem .7rem; color:#4c5876; background:#f7f8fd; padding:.66rem 1.1rem; font-size:.82rem; }
.academy-scope strong { color:var(--ink); overflow-wrap:anywhere; }
.academy-list-filters { padding:.8rem 1.1rem; border-bottom:1px solid var(--line); display:flex; flex-wrap:wrap; align-items:end; gap:.6rem; }
.academy-list-filters .field { min-width:0; flex:0 1 15rem; }
.academy-filter-actions { display:flex; flex-wrap:wrap; gap:.4rem; }
.academy-empty-actions { display:flex; justify-content:center; flex-wrap:wrap; gap:.55rem .85rem; }
.academy-table-wrap { overflow:auto; }
.academy-table { min-width:510px; }
.academy-table th:last-child { text-align:left; }
.academy-table td:last-child { text-align:left; }
.academy-actions { display:flex; flex-wrap:wrap; gap:.34rem; }
.academy-current { margin-left:.25rem; }
.academy-dialog { background:#fff; color:var(--ink); margin:auto; padding:clamp(.85rem,3vw,1.3rem); width:min(42rem,calc(100% - 1.15rem)); max-height:calc(100dvh - 1.15rem); overflow:auto; border:1px solid var(--line); border-radius:.82rem; box-shadow:0 16px 60px #17223a45; }
.academy-dialog::backdrop { background:#17223a79; }
.academy-confirm { width:min(35rem,calc(100% - 1.15rem)); }
.academy-dialog-title { display:flex; justify-content:space-between; align-items:center; gap:.65rem; margin-bottom:.7rem; }
.academy-dialog h2 { font-size:1.2rem; line-height:1.25; font-weight:800; margin:0; }
.academy-confirm h2,.academy-confirm-copy { margin-bottom:.72rem; }
.academy-confirm-copy p { font-size:.91rem; line-height:1.55; margin:0 0 .55rem; }
@media (max-width:680px) {
  .academy-context { display:grid; }
  .academy-list-filters .field { flex:1 1 11rem; }
  .academy-year-control { width:min(100%,28rem); }
  .academy-table,.academy-table tbody,.academy-table tr,.academy-table td { display:block; min-width:0; }
  .academy-table thead { position:absolute; width:1px; height:1px; overflow:hidden; clip:rect(0,0,0,0); }
  .academy-table tr { border-top:1px solid var(--line); padding:.45rem .6rem; }
  .academy-table td { display:grid; grid-template-columns:5.2rem minmax(0,1fr); gap:.35rem; border:0; padding:.34rem .25rem; }
  .academy-table td::before { content:attr(data-label); color:var(--muted); font-weight:700; font-size:.74rem; }
  .academy-table td>* { max-width:100%; }
  .academy-actions button { min-height:44px; text-align:start; }
  .academy-current { margin:0; grid-column:2; }
}
</style>
