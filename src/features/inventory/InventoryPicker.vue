<script setup lang="ts">
import { computed, ref } from 'vue'
import Field from '../../components/Field.vue'
import RecordPages from '../hr/RecordPages.vue'
import { useTable } from '../hr/shared'

type Option = { id:number; name:string; code?:string; employee_no?:string }
const props=defineProps<{ id:string; kind:'vendor'|'staff'|'category'; label:string; initialName?:string|null; required?:boolean }>()
const selected=defineModel<number|null>({required:true})
const picked=ref<Option|null>(selected.value && props.initialName? {id:selected.value,name:props.initialName}:null)
const search=ref('')
const term=ref('')
const state=useTable<Option>(props.kind==='vendor'?'/inventory/vendors':props.kind==='category'?'/inventory/categories':'/inventory/staff-options',
  ()=>({q:term.value,status:props.kind==='staff'?undefined:'active'}))
const options=computed(()=>picked.value && selected.value===picked.value.id && !state.rows.value.some(row=>row.id===picked.value?.id)
  ? [picked.value,...state.rows.value]:state.rows.value)
function find(){ term.value=search.value.trim(); void state.first() }
function remember(){ picked.value=options.value.find(row=>row.id===selected.value)??null }
</script>

<template>
  <div class="hr-stack">
    <div class="hr-row">
      <Field :label="'Search '+kind+' by name or '+(kind==='staff'?'employee number':'code')" :for-id="id+'-search'">
        <input :id="id+'-search'" v-model="search" maxlength="160" @keydown.enter.prevent="find" />
      </Field>
      <button type="button" class="btn btn-secondary btn-small hr-form-actions" :disabled="state.loading.value" @click="find">Find {{ kind }}</button>
    </div>
    <Field :label="label" :for-id="id" :error="state.error.value" :hint="state.loading.value?'Loading eligible options…':undefined" :required="required">
      <template #default="{description}">
        <select :id="id" v-model="selected" :required="required" :aria-describedby="description" @change="remember">
          <option :value="null">{{ required?'Choose a '+kind:'None' }}</option>
          <option v-for="row in options" :key="row.id" :value="row.id">{{ row.name }}{{ row.code || row.employee_no ? ' ('+(row.code||row.employee_no)+')':'' }}</option>
        </select>
      </template>
    </Field>
    <RecordPages :meta="state.meta.value" :busy="state.loading.value" @move="state.move" />
    <p v-if="state.value.value && state.rows.value.length===0" class="hr-muted">No eligible {{ kind }} records match.</p>
  </div>
</template>
