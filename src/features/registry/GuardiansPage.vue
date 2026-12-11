<script setup lang="ts">
import { nextTick, onBeforeUnmount, reactive, ref, shallowRef } from 'vue'
import { useSession } from '../../stores/session'
import PageHeading from '../../components/PageHeading.vue'
import Alert from '../../components/Alert.vue'
import Field from '../../components/Field.vue'
import RegistryDialog from './RegistryDialog.vue'
import RegistryPager from './RegistryPager.vue'
import RegistryField from './RegistryField.vue'
import RegistryError from './RegistryError.vue'
import { guardians, readRecord, saveGuardian } from './api'
import { usePage } from './usePage'
import type { Guardian } from './model'
const session=useSession()
const query=ref('')
const applied=ref('')
const {data,busy,error,page,reload,first}=usePage((page,signal) => guardians({q:applied.value,page,per_page:15},signal))
function search() { applied.value = query.value.trim(); first() }
function reset() { query.value = ''; search() }
type GuardianDetail = Guardian & { students?:{id?:number;student_id?:number;name?:string;student_name?:string;relationship?:string;admission_no?:string}[] }
const open=ref(false); const viewing=ref(false); const selected=ref<number>()
const draft=reactive({name:'',phone:'',email:'',address:'',notes:''})
const detail=shallowRef<GuardianDetail>(); const detailBusy=ref(false); const formError=shallowRef<unknown>()
const saving=ref(false); const notice=ref('')
let detailRequest:AbortController|undefined
function close() { detailRequest?.abort(); detailBusy.value = false; open.value = false }
onBeforeUnmount(() => detailRequest?.abort())
function fill(row?:Guardian) {
  for (const key of Object.keys(draft) as (keyof typeof draft)[]) draft[key] = row?.[key] ?? ''
}
async function show(row?:Guardian,view=false) {
  detailRequest?.abort()
  selected.value = row?.id; viewing.value = view; detail.value = undefined; fill(row); formError.value = undefined; open.value = true
  detailBusy.value = !!row
  if (!row) return
  const request = new AbortController()
  detailRequest = request
  try {
    const loaded = await readRecord<GuardianDetail>('/guardians/'+row.id,request.signal)
    if (!request.signal.aborted) { detail.value = loaded; fill(loaded) }
  } catch (failure) { if (!request.signal.aborted) formError.value = failure }
  finally { if (!request.signal.aborted) detailBusy.value = false }
}
async function save(event:SubmitEvent) {
  if (!session.can('guardians.manage') || saving.value || detailBusy.value || viewing.value || (selected.value && !detail.value)) return
  const form = event.currentTarget as HTMLFormElement
  saving.value = true; formError.value = undefined
  try {
    await saveGuardian({name:draft.name.trim(),phone:draft.phone.trim() || null,email:draft.email.trim() || null,address:draft.address.trim() || null,notes:draft.notes.trim() || null},selected.value)
    close(); notice.value = 'Guardian saved. Link this guardian from each student’s profile.'
    await reload()
  } catch (failure) {
    formError.value = failure
    await nextTick()
    form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  } finally { saving.value = false }
}
</script>
<template>
  <PageHeading section="STUDENT SERVICES" title="Guardians" description="Maintain family contacts. Link each contact to one or more student profiles without duplicating their record.">
    <template #actions><button v-if="session.can('guardians.manage')" class="btn btn-primary" type="button" @click="show()">Add guardian</button></template>
  </PageHeading>
  <Alert v-if="notice" class="mb-4" kind="success">{{ notice }}</Alert>
  <section class="panel" aria-labelledby="guardians-title" :aria-busy="busy">
    <div class="panel-heading"><h2 id="guardians-title">Guardian directory</h2><p>A guardian contact does not have parent portal access.</p></div>
    <form class="registry-toolbar" @submit.prevent="search">
      <Field label="Search" for-id="guardian-search"><input id="guardian-search" v-model="query" type="search" maxlength="120" placeholder="Name or phone"/></Field>
      <button class="btn btn-primary" type="submit">Search</button><button class="btn btn-secondary" type="button" @click="reset">Clear filters</button>
    </form>
    <div v-if="busy" class="empty-state compact" role="status">Loading guardians…</div>
    <div v-else-if="error" class="panel-content"><RegistryError :error="error" fallback="Guardians could not be loaded." retry @retry="reload"/></div>
    <div v-else-if="!data?.data.length" class="empty-state compact"><h3>No guardians found</h3><p>Try a different search or add a guardian if your role allows it.</p></div>
    <template v-else>
      <div class="table-wrap" tabindex="0" role="region" aria-label="Guardian results">
        <table class="data-table registry-table">
          <thead><tr><th scope="col">Name</th><th scope="col">Phone</th><th scope="col">Email</th><th scope="col">Actions</th></tr></thead>
          <tbody><tr v-for="row in data.data" :key="row.id"><td><strong>{{ row.name }}</strong></td><td>{{ row.phone || 'Not recorded' }}</td><td>{{ row.email || 'Not recorded' }}</td>
            <td><div class="registry-actions"><button class="btn btn-secondary btn-small" type="button" :aria-label="'View '+row.name" @click="show(row,true)">View</button><button v-if="session.can('guardians.manage')" class="btn btn-secondary btn-small" type="button" :aria-label="'Edit '+row.name" @click="show(row)">Edit</button></div></td>
          </tr></tbody>
        </table>
      </div>
      <RegistryPager :page="page" :last="data.meta.last_page" :total="data.meta.total" @page="page=$event" />
    </template>
  </section>
  <RegistryDialog :open="open" :title="viewing ? 'Guardian details' : selected ? 'Edit guardian' : 'Add guardian'" :busy="saving" @close="close">
    <RegistryError :error="formError" fallback="The guardian record could not be loaded or saved." />
    <p v-if="detailBusy" role="status">Loading guardian details…</p>
    <div v-else-if="selected && !detail" class="form-actions">
      <button class="btn btn-secondary" type="button" @click="close">Cancel</button>
      <button class="btn btn-primary" type="button" @click="show({id:selected,...draft},viewing)">Retry loading details</button>
    </div>
    <template v-else-if="viewing">
      <dl v-if="detail" class="registry-facts">
        <div v-for="([label,value]) in [['Name',detail.name],['Phone',detail.phone],['Email',detail.email],['Address',detail.address],['Notes',detail.notes]]" :key="label">
          <dt>{{ label }}</dt><dd>{{ value || 'Not recorded' }}</dd>
        </div>
      </dl>
      <section v-if="detail?.students" class="registry-section mt-4">
        <h3 class="font-semibold">Linked students</h3>
        <ul v-if="detail.students.length" class="registry-history">
          <li v-for="link in detail.students" :key="link.student_id || link.id">
            <RouterLink v-if="session.can('students.view') && link.student_id" :to="{name:'student-detail',params:{id:link.student_id}}" class="text-link">{{ link.student_name || link.name || link.admission_no || 'Open student profile' }}</RouterLink>
            <span v-else>{{ link.student_name || link.name || 'Student link' }}</span>
            <span v-if="link.relationship" class="registry-muted"> · {{ link.relationship }}</span>
          </li>
        </ul>
        <p v-else class="registry-note">No linked students available.</p>
      </section>
    </template>
    <form v-else class="form-stack" @submit.prevent="save">
      <RegistryField v-model="draft.name" id="guardian-name" label="Full name" field="name" required :max="160" :error="formError" />
      <div class="registry-fields">
        <RegistryField v-model="draft.phone" id="guardian-phone" label="Phone" field="phone" type="tel" :max="32" :error="formError" />
        <RegistryField v-model="draft.email" id="guardian-email" label="Email" field="email" type="email" :max="254" :error="formError" />
      </div>
      <RegistryField v-model="draft.address" id="guardian-address" label="Address" field="address" type="textarea" :max="500" :error="formError" />
      <RegistryField v-model="draft.notes" id="guardian-notes" label="Notes" field="notes" type="textarea" :max="1000" :error="formError" />
      <div class="form-actions"><button type="button" class="btn btn-secondary" :disabled="saving" @click="close">Cancel</button><button type="submit" class="btn btn-primary" :disabled="saving">{{ saving ? 'Saving…' : 'Save guardian' }}</button></div>
    </form>
  </RegistryDialog>
</template>
