<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, reactive, ref, shallowRef, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useSession } from '../../stores/session'
import PageHeading from '../../components/PageHeading.vue'
import Alert from '../../components/Alert.vue'
import Field from '../../components/Field.vue'
import { admissionSummary, applications, enquiries, saveEnquiry } from './api'
import type { RegistryPage } from './api'
import { statusName } from './model'
import type { AdmissionSummary, Application, Enquiry } from './model'
import RegistryError from './RegistryError.vue'
import RegistryField from './RegistryField.vue'
import RegistryDialog from './RegistryDialog.vue'
import RegistryPager from './RegistryPager.vue'
import { usePage } from './usePage'
const route = useRoute()
const session = useSession()
const view = computed(() => route.query.view === 'enquiries' || route.query.view === 'pending' ? route.query.view : 'applications')
const canManage = computed(() => session.can('admissions.manage'))
const query = ref('')
const applied = ref('')
const statuses = computed(() => view.value === 'enquiries' ? ['open','closed'] : view.value === 'pending' ? ['submitted','in_review'] : ['draft','submitted','in_review','approved','rejected'])
function stateFromRoute() {
  const supplied = typeof route.query.status === 'string' ? route.query.status : ''
  return statuses.value.includes(supplied) ? supplied : view.value === 'pending' ? 'submitted' : ''
}
const state = ref(stateFromRoute())
const appliedStatus = ref(state.value)
const summary = shallowRef<AdmissionSummary>()
const summaryError = shallowRef<unknown>()
const summaryLoading = ref(false)
let summaryRequest:AbortController|undefined
const rows = usePage<Application|Enquiry>(async (page,signal):Promise<RegistryPage<Application|Enquiry>> => {
  const filters = {q:applied.value.trim() || undefined,status:appliedStatus.value || undefined,page,per_page:15}
  return view.value === 'enquiries' ? enquiries(filters,signal) : applications(filters,signal)
})
const { data, busy, error, page, first, reload } = rows
const cards = [
  {key:'open_enquiries',label:'Open enquiries',view:'enquiries',status:'open'},
  {key:'submitted',label:'Awaiting review',view:'pending',status:'submitted'},
  {key:'in_review',label:'In review',view:'pending',status:'in_review'},
  {key:'draft',label:'Draft applications',view:'applications',status:'draft'},
  {key:'approved',label:'Approved',view:'applications',status:'approved'},
  {key:'rejected',label:'Rejected',view:'applications',status:'rejected'},
] as const
watch([view,() => route.query.status], () => { state.value = stateFromRoute(); query.value = ''; search() })
function search() { applied.value = query.value; appliedStatus.value = state.value; first() }
function reset() { state.value = view.value === 'pending' ? 'submitted' : ''; query.value = ''; search() }
async function loadSummary() {
  summaryRequest?.abort()
  const request = new AbortController()
  summaryRequest = request; summaryLoading.value = true; summaryError.value = undefined
  try {
    const next = await admissionSummary(request.signal)
    if (!request.signal.aborted) summary.value = next
  } catch (failure) {
    if (!request.signal.aborted) { summary.value = undefined; summaryError.value = failure }
  } finally { if (!request.signal.aborted) summaryLoading.value = false }
}
void loadSummary()
onBeforeUnmount(() => summaryRequest?.abort())

const editing = ref<number|null>(null)
const modal = ref(false)
const saving = ref(false)
const formError = shallowRef<unknown>()
const formNotice = ref('')
const draft = reactive({student_name:'',contact_name:'',contact_phone:'',notes:'',status:'open' as Enquiry['status']})
function edit(row?:Enquiry) {
  if (!canManage.value) return
  formError.value = undefined
  editing.value = row?.id ?? null
  Object.assign(draft,{student_name:row?.student_name || '',contact_name:row?.contact_name || '',contact_phone:row?.contact_phone || '',notes:row?.notes || '',status:row?.status || 'open'})
  modal.value = true
}
async function save(event:SubmitEvent) {
  if (!canManage.value || saving.value) return
  const form = event.currentTarget as HTMLFormElement
  saving.value = true
  formError.value = undefined
  try {
    await saveEnquiry({
      student_name:draft.student_name.trim(),contact_name:draft.contact_name.trim(),contact_phone:draft.contact_phone.trim(),notes:draft.notes.trim() || null,
      ...(editing.value === null ? {} : {status:draft.status}),
    },editing.value ?? undefined)
    modal.value = false
    formNotice.value = 'Enquiry saved.'
    await Promise.all([reload(),loadSummary()])
  } catch (failure) {
    formError.value = failure
    await nextTick()
    form.querySelector<HTMLElement>('[aria-invalid="true"], [role="alert"]')?.focus()
  } finally { saving.value = false }
}
</script>

<template>
  <PageHeading section="STUDENT SERVICES" title="Admissions" description="Follow enquiries, applications and decisions in one staff workspace.">
    <template #actions>
      <div v-if="canManage" class="registry-actions">
        <RouterLink class="btn btn-secondary" :to="{name:'staff-online-admissions'}">Online applications</RouterLink>
        <button v-if="view === 'enquiries'" type="button" class="btn btn-secondary" @click="edit()">Add enquiry</button>
        <RouterLink class="btn btn-primary" :to="{name:'admission-create'}">New application</RouterLink>
      </div>
    </template>
  </PageHeading>

  <div v-if="summaryLoading && !summary" class="panel panel-content mb-4" role="status">Loading admissions counts…</div>
  <RegistryError v-else-if="summaryError" :error="summaryError" fallback="Admissions counts could not be loaded." retry @retry="loadSummary" />
  <section v-else-if="summary" class="registry-summary" aria-label="Admissions counts">
    <RouterLink v-for="card in cards" :key="card.key" class="panel" :to="{name:'admissions',query:{view:card.view,status:card.status}}">
      <strong>{{ summary[card.key] }}</strong><span>{{ card.label }}</span>
    </RouterLink>
  </section>
  <nav class="panel registry-tabs" aria-label="Admission sections">
    <RouterLink :to="{name:'admissions'}" :aria-current="view === 'applications' ? 'page' : undefined" exact-active-class="">Applications</RouterLink>
    <RouterLink :to="{name:'admissions',query:{view:'pending'}}" :aria-current="view === 'pending' ? 'page' : undefined" exact-active-class="">Pending applications</RouterLink>
    <RouterLink :to="{name:'admissions',query:{view:'enquiries'}}" :aria-current="view === 'enquiries' ? 'page' : undefined" exact-active-class="">Enquiries</RouterLink>
  </nav>
  <Alert v-if="formNotice" kind="success" class="mb-4">{{ formNotice }}</Alert>
  <section class="panel" aria-labelledby="admissions-results" :aria-busy="busy">
    <div class="panel-heading">
      <h2 id="admissions-results">{{ view === 'enquiries' ? 'Admission enquiries' : view === 'pending' ? 'Pending applications' : 'All applications' }}</h2>
      <p>{{ view === 'enquiries' ? 'Record contact and follow-up details before opening an application.' : 'Open an application to see its details and permitted next steps.' }}</p>
    </div>
    <form class="registry-toolbar" @submit.prevent="search">
      <Field label="Search" for-id="admissions-search"><input id="admissions-search" v-model="query" type="search" maxlength="120" placeholder="Name or reference" /></Field>
      <Field label="Status" for-id="admissions-status">
        <select id="admissions-status" v-model="state">
          <option v-if="view !== 'pending'" value="">Any status</option>
          <option v-for="s in statuses" :key="s" :value="s">{{ statusName(s) }}</option>
        </select>
      </Field>
      <button type="submit" class="btn btn-primary">Search</button><button type="button" class="btn btn-secondary" @click="reset">Clear filters</button>
    </form>
    <div v-if="busy" class="empty-state compact" role="status">Loading results…</div>
    <div v-else-if="error" class="panel-content"><RegistryError :error="error" fallback="Admissions results could not be loaded." retry @retry="reload" /></div>
    <div v-else-if="!data?.data.length" class="empty-state compact"><h3>No matching records</h3><p>Try different filters or add a record if your role allows it.</p></div>
    <template v-else>
      <div class="table-wrap" tabindex="0" role="region" aria-label="Admissions results">
        <table class="data-table registry-table">
          <thead><tr><th scope="col">Reference</th><th scope="col">Name</th><th v-if="view === 'enquiries'" scope="col">Contact</th><th scope="col">Status</th><th v-if="view !== 'enquiries' || canManage" scope="col">Actions</th></tr></thead>
          <tbody>
            <tr v-for="row in data.data" :key="row.id">
              <td>{{ row.reference }}</td>
              <td><strong>{{ 'student_name' in row ? row.student_name : row.name }}</strong></td>
              <td v-if="'student_name' in row">{{ row.contact_name }}<br/><span class="registry-muted">{{ row.contact_phone }}</span></td>
              <td><span class="pill registry-state" :class="['approved','open'].includes(row.status) ? 'pill-active':'pill-muted'">{{ statusName(row.status) }}</span></td>
              <td v-if="!('student_name' in row) || canManage">
                <div class="registry-actions" v-if="'student_name' in row">
                  <button class="btn btn-secondary btn-small" type="button" :aria-label="'Edit enquiry for '+row.student_name" @click="edit(row)">Edit</button>
                  <RouterLink v-if="row.status === 'open'" class="text-link" :to="{name:'admission-create',query:{enquiry:String(row.id)}}">Start application</RouterLink>
                </div>
                <RouterLink v-else :to="{name:'admission-detail',params:{id:row.id}}" class="text-link" :aria-label="'Open application '+row.reference">Open application</RouterLink>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <RegistryPager :page="page" :last="data.meta.last_page" :total="data.meta.total" @page="page=$event" />
    </template>
  </section>
  <RegistryDialog :open="modal" :title="editing === null ? 'Add enquiry' : 'Edit enquiry'" :busy="saving" @close="modal=false">
    <RegistryError :error="formError" fallback="The enquiry could not be saved. Your entries are still here." />
    <form class="form-stack" @submit.prevent="save">
      <RegistryField v-model="draft.student_name" id="enquiry-student" field="student_name" label="Prospective student’s name" required :max="160" :error="formError" />
      <div class="registry-fields">
        <RegistryField v-model="draft.contact_name" id="enquiry-contact" field="contact_name" label="Contact name" required :max="160" :error="formError" />
        <RegistryField v-model="draft.contact_phone" id="enquiry-phone" field="contact_phone" label="Contact phone" type="tel" required :max="32" :error="formError"/>
      </div>
      <RegistryField v-model="draft.notes" id="enquiry-notes" field="notes" label="Notes" type="textarea" :max="1000" :error="formError" />
      <Field v-if="editing !== null" label="Status" for-id="enquiry-state"><select id="enquiry-state" v-model="draft.status"><option value="open">Open</option><option value="closed">Closed</option></select></Field>
      <div class="form-actions"><button class="btn btn-secondary" type="button" :disabled="saving" @click="modal=false">Cancel</button><button class="btn btn-primary" type="submit" :disabled="saving">{{ saving ? 'Saving…' : 'Save enquiry' }}</button></div>
    </form>
  </RegistryDialog>
</template>
