<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef } from 'vue'
import { useSession } from '../../stores/session'
import Alert from '../../components/Alert.vue'
import Field from '../../components/Field.vue'
import PageHeading from '../../components/PageHeading.vue'
import { ApiError, fieldError } from '../../services/request'
import { schoolOptions, writeRecord } from './api'
import { groupImportErrors, requiredImportColumns } from './model'
import type { ImportRowError, Options } from './model'
import RegistryError from './RegistryError.vue'
import RegistryDialog from './RegistryDialog.vue'
const session=useSession()
interface Result { total_rows:number; valid_rows:number; invalid_rows:number; errors:ImportRowError[]; preview_token?:string; created_rows?:number; replayed?:boolean }
const selected=shallowRef<File>()
const preview=shallowRef<Result>()
const committed=shallowRef<Result>()
const error=shallowRef<unknown>()
const rowErrors=computed(() => error.value instanceof ApiError ? groupImportErrors(error.value.fields) : [])
const fileError=ref('')
const busy=ref(false)
const committing=ref(false)
const dialog=ref(false)
const key=ref('')
const school=shallowRef<Options>()
const schoolError=shallowRef<unknown>()
const optionsBusy=ref(false)
let request:AbortController|undefined
const importAllowed=computed(() => session.can('students.view') && session.can('students.import'))
const canCommit=computed(() => importAllowed.value && !!selected.value && !!preview.value?.preview_token && !!preview.value.valid_rows && preview.value.invalid_rows===0 && !committed.value)
const headers=[...requiredImportColumns,'email','contact_phone','address']
const academicIds=computed(() => {
  const current=school.value
  if (!current) return []
  return current.sections.map(s => ({section:s,offering:current.year_classes.find(c=>c.id===s.year_class_id&&c.year_id===s.year_id),year:current.years.find(y=>y.id===s.year_id)}))
    .filter(s => s.offering && s.year && (s.year.status==='open'||s.year.status==='planned'))
})
function fileChange(event:Event) {
  const input=event.target as HTMLInputElement
  const file=input.files?.item(0) || undefined
  preview.value=undefined; committed.value=undefined; error.value=undefined; fileError.value=''; key.value=''
  if (file && (!file.name.toLowerCase().endsWith('.csv') || !file.size || file.size > 512*1024)) {
    input.value=''; selected.value=undefined; fileError.value='Choose a non-empty CSV file up to 512 KiB.'
  } else selected.value=file
}
function makeBody(mode:'preview'|'commit',file:File) {
  const body=new FormData()
  body.set('file',file); body.set('mode',mode)
  if (mode==='commit') { body.set('preview_token',preview.value!.preview_token!); body.set('request_key',key.value) }
  return body
}
async function validateFile() {
  if (!selected.value || busy.value || committing.value || !importAllowed.value) return
  busy.value=true; preview.value=undefined; committed.value=undefined; error.value=undefined
  try {
    preview.value=await writeRecord<Result>('/students/import',makeBody('preview',selected.value))
    key.value=''
  } catch (failure) { error.value=failure }
  finally { busy.value=false }
}
async function commit() {
  if (!selected.value || !canCommit.value || busy.value || committing.value) return
  committing.value=true; error.value=undefined
  try {
    key.value ||= crypto.randomUUID()
    committed.value=await writeRecord<Result>('/students/import',makeBody('commit',selected.value))
    dialog.value=false
  } catch (failure) {
    error.value=failure
    // Keep the same request key if delivery was uncertain. No automatic retry.
    if (failure instanceof ApiError && (failure.status === 422 || failure.status === 409)) {
      preview.value=undefined; key.value=''; dialog.value=false
    }
  } finally { committing.value=false }
}
async function loadSchool() {
  request?.abort()
  const next=new AbortController()
  request=next; optionsBusy.value=true; schoolError.value=undefined
  try { const result=await schoolOptions(next.signal); if (!next.signal.aborted) school.value=result }
  catch (failure) { if (!next.signal.aborted) schoolError.value=failure }
  finally { if (!next.signal.aborted) optionsBusy.value=false }
}
onBeforeUnmount(() => request?.abort())
function template() {
  const href=URL.createObjectURL(new Blob([headers.join(',')+'\r\n'],{type:'text/csv;charset=utf-8'}))
  const a=document.createElement('a')
  a.href=href; a.download='student-import-template.csv'; document.body.append(a); a.click(); a.remove()
  window.setTimeout(() => URL.revokeObjectURL(href),5000)
}
</script>
<template>
  <RouterLink :to="{name:'students'}" class="back-link">Back to student records</RouterLink>
  <PageHeading section="STUDENT SERVICES" title="Import students" description="Validate a CSV first, then confirm before adding students and enrollments. A preview does not save records.">
    <template #actions><button type="button" class="btn btn-secondary" @click="template">Download CSV template</button></template>
  </PageHeading>
  <section class="panel narrow-panel">
    <div class="panel-heading"><h2>1. Prepare the CSV</h2><p>Use UTF-8, one student per row. Dates must use YYYY-MM-DD. Do not include unnecessary private details.</p></div>
    <div class="panel-content registry-section">
      <div class="registry-tags"><span v-for="header in requiredImportColumns" :key="header" class="registry-tag">{{ header }} (required)</span></div>
      <p class="registry-note">Optional columns: email, contact_phone and address. Use the academic IDs for the exact year, class offering and section below.</p>
      <details @toggle="($event.target as HTMLDetailsElement).open && !school && !optionsBusy && !schoolError && loadSchool()">
        <summary class="font-semibold">Look up academic IDs</summary>
        <div class="mt-3" v-if="optionsBusy" role="status">Loading academic IDs…</div>
        <RegistryError v-else-if="schoolError" :error="schoolError" fallback="Academic IDs could not be loaded." retry @retry="loadSchool"/>
        <p v-else-if="school && !academicIds.length" class="registry-note mt-3">No eligible sections. Set up the intended academic year, class offering and section first.</p>
        <div v-else-if="academicIds.length" class="table-wrap mt-3" tabindex="0" role="region" aria-label="Academic IDs">
          <table class="data-table registry-table"><thead><tr><th scope="col">Year ID</th><th scope="col">Class offering ID</th><th scope="col">Section ID</th></tr></thead>
            <tbody><tr v-for="item in academicIds" :key="item.section.id"><td>{{ item.year?.name }} (#{{ item.year?.id }})</td><td>{{ item.offering?.name }} (#{{ item.offering?.id }})</td><td>{{ item.section.name }} (#{{ item.section.id }})</td></tr></tbody>
          </table>
        </div>
      </details>
    </div>
  </section>
  <section class="panel narrow-panel mt-4">
    <div class="panel-heading"><h2>2. Preview validation</h2><p>Correct any reported row before confirming.</p></div>
    <div class="panel-content registry-section">
      <RegistryError v-if="!dialog" :error="error" fallback="The import request could not be completed." />
      <form class="form-stack" @submit.prevent="validateFile">
        <Field label="CSV file" for-id="student-csv" :error="fileError || fieldError(error,'file')" required v-slot="{description}">
          <input id="student-csv" type="file" accept=".csv,text/csv" required :disabled="busy || committing" :aria-describedby="description" @change="fileChange" />
        </Field>
        <div><button class="btn btn-secondary" type="submit" :disabled="busy || committing || !selected">{{ busy ? 'Validating…' : 'Validate CSV' }}</button></div>
      </form>
      <div v-if="preview" class="registry-tags" role="status">
        <span class="registry-tag">{{ preview.total_rows }} rows</span>
        <span class="registry-tag">{{ preview.valid_rows }} valid</span>
        <span class="registry-tag">{{ preview.invalid_rows }} need attention</span>
      </div>
      <template v-if="rowErrors.length || preview?.errors?.length">
        <h3 class="font-bold">Rows to fix</h3>
        <div class="table-wrap" tabindex="0" role="region" aria-label="Import validation errors">
          <table class="data-table registry-table"><thead><tr><th scope="col">CSV row</th><th scope="col">Field</th><th scope="col">Problem</th></tr></thead>
            <tbody>
              <template v-for="item in rowErrors.length ? rowErrors : preview?.errors" :key="item.row">
                <tr v-for="(messages,field) in item.errors" :key="field"><td>{{ item.row }}</td><td>{{ field }}</td><td>{{ messages.join(' ') }}</td></tr>
              </template>
            </tbody>
          </table>
        </div>
      </template>
      <Alert v-if="committed" kind="success">{{ committed.created_rows }} {{ committed.created_rows === 1 ? 'student imported' : 'students imported' }}. <span v-if="committed.replayed">The previous import was confirmed; no duplicate records were created.</span> <RouterLink class="text-link" :to="{name:'students'}">Open student records</RouterLink></Alert>
      <div v-else-if="canCommit"><button class="btn btn-primary" type="button" @click="dialog=true">Review and confirm import</button></div>
    </div>
  </section>
  <RegistryDialog :open="dialog" title="Confirm student import" :busy="committing" @close="dialog=false">
    <form class="form-stack" @submit.prevent="commit">
      <p>{{ preview?.valid_rows }} {{ preview?.valid_rows === 1 ? 'student will' : 'students will' }} be added with their CSV enrollment. Check the academic IDs in the file before continuing.</p>
      <RegistryError :error="error" fallback="The import result could not be confirmed. Retry this same import to check its result."/>
      <div class="form-actions"><button type="button" class="btn btn-secondary" :disabled="committing" @click="dialog=false">Cancel</button><button type="submit" class="btn btn-primary" :disabled="committing || !canCommit">{{ committing ? 'Importing…' : 'Import students' }}</button></div>
    </form>
  </RegistryDialog>
</template>
