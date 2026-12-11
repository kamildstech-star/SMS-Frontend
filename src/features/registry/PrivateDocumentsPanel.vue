<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue'
import { useSession } from '../../stores/session'
import Alert from '../../components/Alert.vue'
import Field from '../../components/Field.vue'
import { api, fieldError } from '../../services/request'
import { address, registryPage, writeRecord } from './api'
import { dateLabel, safeFileName } from './model'
import RegistryError from './RegistryError.vue'
import RegistryPager from './RegistryPager.vue'
import RegistryDialog from './RegistryDialog.vue'
import { usePage } from './usePage'
const props=defineProps<{owner:'students'|'admissions';recordId:number;readOnly?:boolean}>()
interface DocumentRecord {id:number; kind:string; filename:string; mime_type:string; size_bytes:number; created_at:string}
const kinds:Record<string,string>={identity:'Identity',address:'Address',prior_school:'Prior school',consent:'Consent',other:'Other'}
const session=useSession()
const path=computed(() => '/'+props.owner+'/'+props.recordId+'/documents')
const canUpload=computed(() => !props.readOnly && session.can('documents.view') && session.can('documents.manage') && session.can(props.owner === 'admissions' ? 'admissions.manage' : 'students.update'))
const {data,busy,error,page,reload,first}=usePage((page,signal) => registryPage<DocumentRecord>(path.value,{page,per_page:15},signal))
const dialog=ref(false)
const file=shallowRef<File>()
const kind=ref('other')
const saving=ref(false)
const saveError=shallowRef<unknown>()
const sizeError=ref('')
const note=ref('')
const downloadError=shallowRef<unknown>()
const downloading=ref<number|null>(null)
function open() {
  file.value=undefined; kind.value='other'; saveError.value=undefined; sizeError.value=''; dialog.value=true
}
function pick(event:Event) {
  const input=event.target as HTMLInputElement
  const next=input.files?.item(0) || undefined
  saveError.value=undefined; sizeError.value=''
  if (next && (next.size < 1 || next.size > 5*1024*1024)) {
    file.value=undefined; sizeError.value='Choose a non-empty PDF, JPEG or PNG file up to 5 MiB.'; input.value=''
  } else file.value=next
}
async function upload() {
  const selected=file.value
  if (!selected || saving.value || !canUpload.value) return
  saving.value=true; saveError.value=undefined
  try {
    const body=new FormData(); body.set('file',selected); body.set('kind',kind.value)
    await writeRecord<DocumentRecord>(path.value,body)
    dialog.value=false; file.value=undefined; note.value='Private document uploaded.'
    first()
  } catch (failure) { saveError.value=failure }
  finally { saving.value=false }
}
async function download(row:DocumentRecord) {
  if (downloading.value !== null || !session.can('documents.view')) return
  downloading.value=row.id; downloadError.value=undefined
  try {
    const blob=await api<Blob>(address(path.value+'/'+row.id+'/download'),'GET',undefined,{download:true})
    const url=URL.createObjectURL(blob)
    const link=document.createElement('a')
    link.href=url; link.download=safeFileName(row.filename)
    document.body.append(link); link.click(); link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url),5000)
  } catch (failure) { downloadError.value=failure }
  finally { downloading.value=null }
}
const bytes=(size:number) => size >= 1024*1024 ? (size/1024/1024).toFixed(1)+' MiB' : size >= 1024 ? Math.ceil(size/1024)+' KiB' : size+' bytes'
watch(path,() => { note.value=''; downloadError.value=undefined; first() })
</script>
<template>
  <section class="panel" aria-labelledby="private-documents-title" :aria-busy="busy">
    <header class="panel-heading registry-actions">
      <div class="mr-auto"><h2 id="private-documents-title">Private documents</h2><p>Only authorized staff can access these attachments. Files are downloaded, not displayed inline.</p></div>
      <button v-if="canUpload" type="button" class="btn btn-primary" @click="open">Upload document</button>
    </header>
    <div v-if="note || downloadError" class="panel-content">
      <Alert v-if="note" kind="success">{{ note }}</Alert>
      <RegistryError :error="downloadError" fallback="This document could not be downloaded." />
    </div>
    <div v-if="busy" class="empty-state compact" role="status">Loading documents…</div>
    <div v-else-if="error" class="panel-content"><RegistryError :error="error" fallback="Documents could not be loaded." retry @retry="reload" /></div>
    <div v-else-if="!data?.data.length" class="empty-state compact"><h3>No attachments yet</h3><p>Upload a required document only if your role and school policy allow it.</p></div>
    <template v-else>
      <div class="table-wrap" tabindex="0" role="region" aria-label="Private documents list">
        <table class="data-table registry-table">
          <thead><tr><th scope="col">File name</th><th scope="col">Type</th><th scope="col">Uploaded</th><th scope="col">Size</th><th scope="col">Actions</th></tr></thead>
          <tbody><tr v-for="row in data.data" :key="row.id">
            <td><strong>{{ row.filename }}</strong></td><td>{{ kinds[row.kind] || row.kind }}</td><td>{{ dateLabel(row.created_at) }}</td><td>{{ bytes(row.size_bytes) }}</td>
            <td><button class="btn btn-small btn-secondary" type="button" :disabled="downloading !== null" :aria-label="'Download '+row.filename" @click="download(row)">{{ downloading === row.id ? 'Downloading…' : 'Download' }}</button></td>
          </tr></tbody>
        </table>
      </div>
      <RegistryPager :page="page" :last="data.meta.last_page" :total="data.meta.total" @page="page=$event" />
    </template>
  </section>
  <RegistryDialog :open="dialog" title="Upload private document" :busy="saving" @close="dialog=false">
    <RegistryError :error="saveError" fallback="The document could not be uploaded." />
    <form class="form-stack" @submit.prevent="upload">
      <Field label="Document type" for-id="record-document-kind" required :error="fieldError(saveError,'kind')" v-slot="{description}">
        <select id="record-document-kind" v-model="kind" :aria-describedby="description" required><option v-for="(label,value) in kinds" :key="value" :value="value">{{ label }}</option></select>
      </Field>
      <Field label="File" for-id="record-document-file" required hint="PDF, JPEG or PNG, up to 5 MiB." :error="sizeError || fieldError(saveError,'file')" v-slot="{description}">
        <input id="record-document-file" type="file" accept="application/pdf,image/jpeg,image/png,.pdf,.jpg,.jpeg,.png" :disabled="saving" :aria-describedby="description" required @change="pick" />
      </Field>
      <div class="form-actions"><button type="button" class="btn btn-secondary" :disabled="saving" @click="dialog=false">Cancel</button><button type="submit" class="btn btn-primary" :disabled="saving || !file">{{ saving ? 'Uploading…' : 'Upload document' }}</button></div>
    </form>
  </RegistryDialog>
</template>
