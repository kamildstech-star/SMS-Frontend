<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, reactive, ref, shallowRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useSession } from '../../stores/session'
import type { Capability } from '../../services/contracts'
import { ApiError, fieldError } from '../../services/request'
import Alert from '../../components/Alert.vue'
import PageHeading from '../../components/PageHeading.vue'
import { application, schoolOptions, saveApplication, writeRecord } from './api'
import { applicationAction, completeScope, dateLabel, documentLabels, positiveInt, scopeDraft, statusName } from './model'
import type { Application, Guardian, Options } from './model'
import RegistryField from './RegistryField.vue'
import ScopeFields from './ScopeFields.vue'
import RegistryError from './RegistryError.vue'
import RegistryDialog from './RegistryDialog.vue'
import PrivateDocumentsPanel from './PrivateDocumentsPanel.vue'
import GuardianPicker from './GuardianPicker.vue'
type Action = 'submit'|'review'|'approve'|'reject'
const copy:Record<Action,{label:string;title:string;detail:string;permission:Capability}> = {
  submit:{label:'Submit for review',title:'Submit application?',detail:'The draft will enter the review queue. It can no longer be edited as a draft.',permission:'admissions.manage'},
  review:{label:'Start review',title:'Start application review?',detail:'The application moves to In review. An authorized reviewer can then record a decision.',permission:'admissions.review'},
  approve:{label:'Approve application',title:'Approve application?',detail:'Approval creates one student record and one enrollment in the academic year, class and section shown. Repeating the approval will not create another student.',permission:'admissions.approve'},
  reject:{label:'Reject application',title:'Reject application?',detail:'The application and reason will be retained. A student record will not be created.',permission:'admissions.reject'},
}
const session = useSession()
const route = useRoute()
const router = useRouter()
const id = computed(() => positiveInt(route.params.id))
const row = shallowRef<Application>()
const options = shallowRef<Options>()
const loadError = shallowRef<unknown>()
const scopeError = shallowRef<unknown>()
const error = shallowRef<unknown>()
const actionError = shallowRef<unknown>()
const loading = ref(true)
const loadingOptions = ref(false)
const saving = ref(false)
const processing = ref(false)
const notice = ref('')
const noticeRecordId = ref<number>()
const dialog = ref<Action>()
const reason = ref('')
const allowed = computed(() => session.can('admissions.manage') && (id.value === null || (row.value?.status === 'draft' && row.value.year_status !== 'closed')))
const canDeclare = computed(() => session.can('guardians.view') && session.can('guardians.links.manage'))
const draft = reactive({name:'',date_of_birth:'',contact_name:'',contact_phone:'',notes:''})
const scope = ref(scopeDraft())
const dirty = ref(false)
const declaration = ref<{guardian_id:number;guardian_name:string;relationship:string}[]>([])
let request:AbortController|undefined
let optionsRequest:AbortController|undefined
let checklistRequest:AbortController|undefined
const checklistError = shallowRef<unknown>()
const requiredKinds = computed(() => row.value?.required_document_kinds ?? [])
const missingKinds = computed(() => row.value?.missing_document_kinds ?? null)
async function reloadChecklist() {
  const original = row.value
  if (!original) return
  checklistRequest?.abort()
  const next = new AbortController()
  checklistRequest = next; checklistError.value = undefined
  try {
    const current = await application(original.id,next.signal)
    if (!next.signal.aborted && row.value?.id === current.id) {
      // Update the checklist without replacing a draft or accepting another staff member's version.
      row.value = {...row.value,required_document_kinds:current.required_document_kinds,missing_document_kinds:current.missing_document_kinds}
    }
  } catch (failure) { if (!next.signal.aborted) checklistError.value = failure }
}

function fill(item?:Application) {
  for (const key of ['name','date_of_birth','contact_name','contact_phone','notes'] as const) draft[key] = item?.[key] || ''
  scope.value = scopeDraft(item)
  dirty.value = false
  declaration.value = (item?.guardians || []).map(g => ({guardian_id:g.guardian_id,guardian_name:g.guardian_name || 'Selected guardian',relationship:g.relationship}))
}
async function loadOptions() {
  if (options.value) return
  optionsRequest?.abort()
  const next = new AbortController()
  optionsRequest = next; loadingOptions.value = true; scopeError.value = undefined
  try { const data = await schoolOptions(next.signal); if (!next.signal.aborted) options.value = data }
  catch (failure) { if (!next.signal.aborted) scopeError.value = failure }
  finally { if (!next.signal.aborted) loadingOptions.value = false }
}
async function load() {
  request?.abort()
  const next = new AbortController()
  request = next
  loading.value = true; loadError.value = undefined
  row.value = undefined; error.value = undefined
  try {
    const item = id.value === null ? undefined : await application(id.value,next.signal)
    if (next.signal.aborted) return
    row.value = item
    fill(item)
    if (allowed.value) void loadOptions()
  } catch (failure) { if (!next.signal.aborted) loadError.value = failure }
  finally { if (!next.signal.aborted) loading.value = false }
}
watch(id,() => {
  checklistRequest?.abort()
  checklistError.value = undefined
  dialog.value = undefined
  actionError.value = undefined
  if (id.value !== noticeRecordId.value) notice.value = ''
  void load()
},{immediate:true})
onBeforeUnmount(() => { request?.abort(); optionsRequest?.abort(); checklistRequest?.abort() })
function addGuardian(g:Guardian) {
  if (!canDeclare.value || declaration.value.some(link => link.guardian_id === g.id)) return
  declaration.value.push({guardian_id:g.id,guardian_name:g.name,relationship:''})
  dirty.value = true
}
async function save(event:SubmitEvent) {
  if (saving.value || !allowed.value || !completeScope(scope.value)) return
  const form = event.currentTarget as HTMLFormElement
  const key = id.value
  const article = row.value
  saving.value = true; error.value = undefined
  try {
    const saved = await saveApplication({
      name:draft.name.trim(),date_of_birth:draft.date_of_birth,contact_name:draft.contact_name.trim() || null,
      contact_phone:draft.contact_phone.trim() || null,notes:draft.notes.trim() || null,...scope.value,
      ...(canDeclare.value ? {guardians:declaration.value.map(({guardian_id,relationship}) => ({guardian_id,relationship:relationship.trim()}))} : {}),
      ...(article ? {expected_version:article.version} : {enquiry_id:positiveInt(route.query.enquiry)}),
    },key ?? undefined)
    if (id.value !== key) return
    row.value = saved; fill(saved); noticeRecordId.value = saved.id; notice.value = 'Application saved.'
    if (key === null) await router.replace({name:'admission-detail',params:{id:saved.id}})
  } catch (failure) {
    if (id.value !== key) return
    error.value = failure
    await nextTick()
    form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  } finally { saving.value = false }
}
const actions = computed(() => (Object.keys(copy) as Action[]).filter(action => !!row.value && applicationAction(row.value.status,action,row.value.year_status) && session.can(copy[action].permission)))
function open(action:Action) {
  if (!actions.value.includes(action) || saving.value || dirty.value) return
  reason.value = ''; actionError.value = undefined; dialog.value = action
}
async function runAction() {
  const action = dialog.value; const original = row.value
  if (!action || !original || processing.value || !actions.value.includes(action)) return
  processing.value = true; actionError.value = undefined
  try {
    const updated = await writeRecord<Application>('/admissions/'+original.id+'/'+action,{
      expected_version:original.version, ...(action === 'reject' ? {reason:reason.value.trim()} : {}),
    })
    if (id.value !== original.id) return
    row.value = updated; fill(updated); dialog.value = undefined; noticeRecordId.value = updated.id; notice.value = 'Application '+statusName(updated.status).toLowerCase()+'.'
  } catch (failure) {
    if (id.value === original.id) {
      actionError.value = failure
      if (fieldError(failure,'documents')) void reloadChecklist()
    }
  }
  finally { processing.value = false }
}
const facts = computed<Array<[string,string|null|undefined]>>(() => row.value ? [
  ['Full name',row.value.name],['Date of birth',dateLabel(row.value.date_of_birth)],['Academic year',row.value.year_name],
  ['Class',row.value.class_name],['Section',row.value.section_name],['Starts on',dateLabel(row.value.starts_on)],
  ['Contact name',row.value.contact_name],['Contact phone',row.value.contact_phone],['Notes',row.value.notes],
] : [])
</script>
<template>
  <RouterLink :to="{name:'admissions'}" class="back-link">Back to admissions</RouterLink>
  <PageHeading section="STUDENT SERVICES" :title="id === null ? 'New application' : 'Admission application'" :description="row ? row.reference+' · '+statusName(row.status) : 'Record the applicant and choose an explicit academic placement.'">
    <template #actions>
      <div v-if="actions.length" class="registry-actions">
        <button v-for="action in actions" :key="action" type="button" :class="action === 'reject' ? 'btn btn-secondary':'btn btn-primary'" :disabled="saving || processing || dirty" @click="open(action)">{{ copy[action].label }}</button>
      </div>
    </template>
  </PageHeading>
  <Alert v-if="notice" kind="success" class="mb-4">{{ notice }}</Alert>
  <div v-if="loading" class="panel panel-content" role="status">Loading application…</div>
  <RegistryError v-else-if="loadError" :error="loadError" fallback="The application could not be loaded." retry @retry="load" />
  <template v-else>
    <Alert v-if="row?.status === 'approved'" kind="info" class="mb-4">
      This application has been converted to a student and an enrollment.
      <RouterLink v-if="row.student_id && session.can('students.view')" class="text-link" :to="{name:'student-detail',params:{id:row.student_id}}">Open student profile</RouterLink>
    </Alert>
    <Alert v-if="row?.status === 'rejected' && row.decision_reason" kind="info" class="mb-4">Decision reason: {{ row.decision_reason }}</Alert>
    <section class="panel narrow-panel">
      <header class="panel-heading"><h2>{{ allowed ? 'Application details' : 'Recorded details' }}</h2><p v-if="allowed">{{ dirty ? "Save your edits before moving the application to review." : "Save before submitting this application to review." }}</p></header>
      <div v-if="allowed" class="panel-content">
        <RegistryError :error="error" fallback="The application could not be saved. Your entries are still here." />
        <Alert v-if="error instanceof ApiError && error.status === 409" kind="info" class="mb-4">Review your draft before refreshing. <button type="button" class="text-link" @click="load">Discard edits and reload</button></Alert>
        <form class="form-stack" @input="dirty=true" @change="dirty=true" @submit.prevent="save">
          <div class="registry-fields">
            <RegistryField v-model="draft.name" id="app-name" field="name" label="Applicant’s full name" required :max="160" :error="error" />
            <RegistryField v-model="draft.date_of_birth" id="app-dob" field="date_of_birth" label="Date of birth" type="date" required :error="error" />
            <RegistryField v-model="draft.contact_name" id="app-contact" field="contact_name" label="Contact name" :max="160" :error="error" />
            <RegistryField v-model="draft.contact_phone" id="app-phone" field="contact_phone" label="Contact phone" type="tel" :max="32" :error="error" />
          </div>
          <p v-if="!row && positiveInt(route.query.enquiry)" class="registry-note">This application will be linked to enquiry #{{ positiveInt(route.query.enquiry) }}.</p>
          <RegistryField v-model="draft.notes" id="app-notes" field="notes" label="Notes" type="textarea" :max="1000" :error="error" />
          <p v-if="loadingOptions" role="status">Loading academic choices…</p>
          <RegistryError v-if="scopeError" :error="scopeError" fallback="Academic choices could not be loaded." retry @retry="loadOptions" />
          <ScopeFields v-if="options" v-model="scope" @update:model-value="dirty=true" :options="options" prefix="app-scope" :disabled="saving" :error="error" />
          <fieldset v-if="canDeclare" class="registry-fieldset">
            <legend>Declared guardians</legend>
            <p class="registry-note mb-2">These contacts are copied as unverified links. Verify relationships separately in the student profile.</p>
            <GuardianPicker :exclude="declaration.map(g => g.guardian_id)" @select="addGuardian" />
            <div v-for="(g,index) in declaration" :key="g.guardian_id" class="panel panel-content mt-3">
              <div class="registry-actions mb-2"><strong>{{ g.guardian_name }}</strong><button class="btn btn-small btn-secondary" type="button" :aria-label="'Remove '+g.guardian_name" @click="declaration.splice(index,1); dirty=true">Remove</button></div>
              <RegistryField v-model="g.relationship" :id="'app-relation-'+g.guardian_id" :field="'guardians.'+index+'.relationship'" label="Relationship" required :max="48" :error="error" />
            </div>
          </fieldset>
          <div class="form-actions"><button class="btn btn-primary" type="submit" :disabled="saving || !options">{{ saving ? 'Saving…' : row ? 'Save changes' : 'Save draft' }}</button></div>
        </form>
      </div>
      <dl v-else class="panel-content registry-facts"><div v-for="([label,value]) in facts" :key="label"><dt>{{ label }}</dt><dd>{{ value || 'Not recorded' }}</dd></div></dl>
    </section>
    <section v-if="row && requiredKinds.length && !['approved','rejected'].includes(row.status)" class="panel mt-4" aria-labelledby="admission-checklist-title">
      <header class="panel-heading"><h2 id="admission-checklist-title">Required admission documents</h2><p>Required attachments must be present before submission and approval.</p></header>
      <div class="panel-content">
        <RegistryError :error="checklistError" fallback="Document checklist could not be refreshed." retry @retry="reloadChecklist" />
        <ul class="registry-tags mt-2" aria-live="polite">
          <li v-for="kind in requiredKinds" :key="kind" class="registry-tag">{{ documentLabels[kind] }}<template v-if="missingKinds">: {{ missingKinds.includes(kind) ? 'Missing' : 'On file' }}</template></li>
        </ul>
        <p v-if="missingKinds?.length && !(session.can('documents.view') && session.can('documents.manage') && session.can('admissions.manage'))" class="registry-note mt-2">Ask an authorized member of staff to upload the missing documents.</p>
      </div>
    </section>
    <PrivateDocumentsPanel v-if="row && session.can('documents.view')" :key="row.id" class="mt-4" owner="admissions" :record-id="row.id" :read-only="row.status === 'approved' || row.status === 'rejected' || row.year_status === 'closed'" @uploaded="reloadChecklist" />
  </template>
  <RegistryDialog :open="!!dialog" :title="dialog ? copy[dialog].title : ''" :busy="processing" @close="dialog=undefined">
    <form v-if="dialog" class="form-stack" @submit.prevent="runAction">
      <p>{{ copy[dialog].detail }}</p>
      <p v-if="row" class="registry-pinned">{{ row.reference }} · {{ row.name }}<template v-if="row.year_name"> · {{ row.year_name }}</template><template v-if="row.class_name"> · {{ row.class_name }}</template><template v-if="row.section_name"> · {{ row.section_name }}</template></p>
      <RegistryField v-if="dialog === 'reject'" v-model="reason" id="reject-reason" field="reason" label="Decision reason" type="textarea" :max="1000" required :error="actionError" />
      <RegistryError :error="actionError" fallback="This action could not be completed. Recheck the application before retrying." />
      <p v-if="fieldError(actionError,'documents')" class="registry-note">Close this dialog to review the document checklist.</p>
      <Alert v-if="actionError instanceof ApiError && actionError.status === 409" kind="info">The application may have changed. <button type="button" class="text-link" @click="dialog=undefined; load()">Reload application</button></Alert>
      <div class="form-actions">
        <button type="button" class="btn btn-secondary" :disabled="processing" @click="dialog=undefined">Cancel</button>
        <button type="submit" class="btn btn-primary" :disabled="processing">{{ processing ? 'Saving…' : copy[dialog].label }}</button>
      </div>
    </form>
  </RegistryDialog>
</template>
