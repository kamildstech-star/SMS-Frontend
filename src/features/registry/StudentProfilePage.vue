<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useSession } from '../../stores/session'
import Alert from '../../components/Alert.vue'
import PageHeading from '../../components/PageHeading.vue'
import RegistryError from './RegistryError.vue'
import PersonalFields from './PersonalFields.vue'
import StudentGuardiansPanel from './StudentGuardiansPanel.vue'
import EnrollmentPanel from './EnrollmentPanel.vue'
import PrivateDocumentsPanel from './PrivateDocumentsPanel.vue'
import { saveStudent, student } from './api'
import { dateLabel, personalDraft, personalPayload, positiveInt, profileTab, statusName } from './model'
import type { StudentDetail, Tab } from './model'
const route=useRoute()
const session=useSession()
const id=computed(() => positiveInt(route.params.id))
const row=shallowRef<StudentDetail>()
const wanted=computed(() => profileTab(route.query.tab))
const tab=computed(() => wanted.value === 'guardians' && !session.can('guardians.view') || wanted.value === 'documents' && !session.can('documents.view') ? 'personal' : wanted.value)
const tabs=computed<{label:string;value:Tab}[]>(() => [
  {label:'Personal',value:'personal'},
  ...(session.can('guardians.view') ? [{label:'Guardians',value:'guardians' as const}] : []),
  {label:'Enrollment history',value:'enrollment'},
  ...(session.can('documents.view') ? [{label:'Documents',value:'documents' as const}] : []),
])
const loading=ref(false)
const loadError=shallowRef<unknown>()
const editing=ref(false)
const draft=ref(personalDraft())
const saving=ref(false)
const editError=shallowRef<unknown>()
const saved=ref(false)
let request:AbortController|undefined
async function load(background=false) {
  const target=id.value
  if (target === null) return
  request?.abort()
  const next=new AbortController()
  request=next; loading.value=!background; loadError.value=undefined
  if (!background) { row.value=undefined; editing.value=false; saved.value=false; editError.value=undefined }
  try {
    const loaded=await student(target,next.signal)
    if (!next.signal.aborted) update(loaded)
  } catch (failure) { if (!next.signal.aborted) loadError.value=failure }
  finally { if (!next.signal.aborted) loading.value=false }
}
function update(value:StudentDetail) {
  if (value.id === id.value) { row.value=value; if (!editing.value) draft.value=personalDraft(value) }
}
watch(id,() => load(),{immediate:true})
onBeforeUnmount(() => request?.abort())
function startEdit() {
  if (!row.value || !session.can('students.update')) return
  draft.value=personalDraft(row.value); editing.value=true; editError.value=undefined; saved.value=false
}
async function save(event:SubmitEvent) {
  const target=id.value
  if (target === null || saving.value || !session.can('students.update')) return
  const form=event.currentTarget as HTMLFormElement
  saving.value=true; editError.value=undefined
  try {
    const updated=await saveStudent(personalPayload(draft.value),target)
    if (target === id.value) { editing.value=false; update(updated); saved.value=true }
  } catch (failure) {
    if (target === id.value) {
      editError.value=failure
      await nextTick()
      form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
    }
  } finally { saving.value=false }
}
const facts=computed<Array<[string,string|null|undefined]>>(() => row.value ? [
  ['Full name',row.value.name],['Date of birth',dateLabel(row.value.date_of_birth)],['Contact phone',row.value.contact_phone],
  ['Contact email',row.value.email],['Address',row.value.address],['Notes',row.value.notes],
] : [])
</script>
<template>
  <RouterLink :to="{name:'students'}" class="back-link">Back to student records</RouterLink>
  <PageHeading section="STUDENT SERVICES" :title="row?.name || 'Student profile'" :description="row ? 'Admission no. '+row.admission_no+' · '+statusName(row.status) : undefined">
    <template v-if="row && ((session.can('attendance.view') && session.can('attendance.reports')) || (session.can('exams.view') && session.can('exams.results')))" #actions>
      <RouterLink v-if="session.can('attendance.view') && session.can('attendance.reports')" class="btn btn-secondary" :to="{name:'attendance',query:{view:'reports',student:String(row.id)}}">Attendance summary</RouterLink>
      <RouterLink v-if="session.can('exams.view') && session.can('exams.results')" class="btn btn-secondary" :to="{name:'exams',query:{student:String(row.id)}}">Published results</RouterLink>
    </template>
  </PageHeading>
  <Alert v-if="route.query.created === '1' && row" kind="success" class="mb-4">Student profile created. Add enrollment when ready.</Alert>
  <RegistryError :error="loadError" fallback="The student record could not be loaded." retry @retry="load(!!row)" />
  <div v-if="loading" class="panel panel-content" role="status">Loading student profile…</div>
  <template v-else-if="row">
    <div class="panel panel-content mb-4">
      <p class="eyebrow">CURRENT PLACEMENT</p>
      <p class="m-0" v-if="row.current_placement"><strong>{{ row.current_placement.class_name }} · {{ row.current_placement.section_name }}</strong><span class="registry-muted"> · {{ row.current_placement.year_name }}</span></p>
      <p class="m-0 registry-muted" v-else>There is no placement in the current academic year. Other years remain visible in Enrollment history.</p>
    </div>
    <nav class="panel registry-tabs" aria-label="Student profile sections">
      <RouterLink v-for="item in tabs" :key="item.value" :to="{name:'student-detail',params:{id:row.id},query:item.value==='personal' ? {} : {tab:item.value}}" :aria-current="tab===item.value ? 'page' : undefined" exact-active-class="">{{ item.label }}</RouterLink>
    </nav>
    <template v-if="tab==='personal'">
      <Alert v-if="saved" kind="success" class="mb-4">Student details saved.</Alert>
      <section class="panel narrow-panel" aria-labelledby="student-personal">
        <header class="panel-heading registry-actions">
          <div class="mr-auto"><h2 id="student-personal">Personal information</h2><p>Manage contact information without changing the student’s enrollment.</p></div>
          <button v-if="session.can('students.update') && !editing" type="button" class="btn btn-primary" @click="startEdit">Edit personal details</button>
        </header>
        <div class="panel-content">
          <dl v-if="!editing" class="registry-facts"><div v-for="([label,value]) in facts" :key="label"><dt>{{ label }}</dt><dd>{{ value || 'Not recorded' }}</dd></div></dl>
          <template v-else>
            <RegistryError :error="editError" fallback="Student details could not be saved. Your entries are still here." />
            <form class="form-stack" @submit.prevent="save">
              <PersonalFields v-model="draft" prefix="student-edit" :error="editError" :readonly="saving" />
              <div class="form-actions"><button class="btn btn-secondary" type="button" :disabled="saving" @click="editing=false">Cancel</button><button class="btn btn-primary" type="submit" :disabled="saving">{{ saving ? 'Saving…' : 'Save personal details' }}</button></div>
            </form>
          </template>
        </div>
      </section>
    </template>
    <StudentGuardiansPanel v-else-if="tab==='guardians'" :key="row.id" :student="row" @refresh="load(true)" />
    <EnrollmentPanel v-else-if="tab==='enrollment'" :key="row.id" :student="row" @updated="update" />
    <PrivateDocumentsPanel v-else-if="tab==='documents'" :key="row.id" owner="students" :record-id="row.id" />
  </template>
</template>
