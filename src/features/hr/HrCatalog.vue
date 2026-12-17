<script setup lang="ts">
import { ref } from 'vue'
import Alert from '../../components/Alert.vue'
import Field from '../../components/Field.vue'
import RecordState from './RecordState.vue'
import { getData, sendData, useAction, useQuery } from './shared'
import type { CatalogRow } from './contracts'

const props=defineProps<{ resource:'departments'|'designations'|'leave-types'; heading:string; singular:string; canManage:boolean }>()
const emit=defineEmits<{ saved:[] }>()
const path='/hr/'+props.resource
const itemLabel=props.singular.charAt(0).toUpperCase()+props.singular.slice(1)
const rows=useQuery(signal=>getData<CatalogRow[]>(path,signal))
const action=useAction()
const editor=ref<{id?:number;code:string;name:string;is_active:boolean}>()
function edit(current?:CatalogRow) {
  action.clear()
  editor.value=current?{...current}:{code:'',name:'',is_active:true}
}
async function save() {
  if (!editor.value || !props.canManage) return
  const draft={...editor.value}
  const success=await action.run(async () => {
    const payload={code:draft.code.trim(),name:draft.name.trim(),is_active:draft.is_active}
    await sendData(draft.id ? path+'/'+draft.id : path,draft.id ? 'PATCH' : 'POST',payload)
    editor.value=undefined
    emit('saved')
    await rows.load()
  },'Catalog updated.')
  return success
}
</script>
<template>
  <section class="panel hr-card hr-stack" :aria-label="heading">
    <div class="hr-row hr-row-spread">
      <h2>{{ heading }}</h2>
      <button v-if="canManage" class="btn btn-primary btn-small" type="button" :disabled="action.busy.value" @click="edit()">Add {{ singular }}</button>
    </div>
    <Alert v-if="action.error.value">{{ action.error.value }}</Alert>
    <Alert v-if="action.notice.value" kind="success">{{ action.notice.value }}</Alert>
    <form v-if="editor" class="hr-stack" @submit.prevent="save">
      <fieldset class="hr-stack" :disabled="action.busy.value || !canManage">
        <legend class="sr-only">{{ editor.id ? 'Edit' : 'New' }} {{ singular }}</legend>
        <div class="hr-grid">
          <Field :label="itemLabel + ' code'" :for-id="resource+'-code'" required><input :id="resource+'-code'" v-model.trim="editor.code" required maxlength="32" /></Field>
          <Field :label="itemLabel + ' name'" :for-id="resource+'-name'" required><input :id="resource+'-name'" v-model.trim="editor.name" required maxlength="120" /></Field>
        </div>
        <label class="field-checkbox"><input v-model="editor.is_active" type="checkbox" /> Active {{ singular }}</label>
        <div class="hr-row">
          <button class="btn btn-primary btn-small" type="submit">Save {{ singular }}</button>
          <button class="btn btn-secondary btn-small" type="button" @click="editor=undefined; action.clear()">Cancel</button>
        </div>
      </fieldset>
    </form>
    <RecordState :loading="rows.loading.value" :error="rows.error.value" :empty="!rows.value.value?.length" @retry="rows.load">
      <div class="hr-scroll" tabindex="0" role="region" :aria-label="heading + ' table'">
        <table class="hr-table">
          <thead><tr><th scope="col">Name</th><th scope="col">Code</th><th scope="col">Status</th><th v-if="canManage" scope="col">Actions</th></tr></thead>
          <tbody>
            <tr v-for="row in rows.value.value" :key="row.id">
              <th scope="row">{{ row.name }}</th><td>{{ row.code }}</td>
              <td><span class="hr-chip" :data-status="row.is_active?'active':'inactive'">{{ row.is_active?'Active':'Inactive' }}</span></td>
              <td v-if="canManage"><button class="btn btn-secondary btn-small" type="button" :disabled="action.busy.value" :aria-label="'Edit '+row.name" @click="edit(row)">Edit</button></td>
            </tr>
          </tbody>
        </table>
      </div>
    </RecordState>
  </section>
</template>
