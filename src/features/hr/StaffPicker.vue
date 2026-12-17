<script setup lang="ts">
import { ref } from 'vue'
import Field from '../../components/Field.vue'
import { getPage, query, useQuery } from './shared'
import type { Staff } from './contracts'

const props=defineProps<{ id:string; label?:string; disabled?:boolean; activeOnly?:boolean; required?:boolean }>()
const model=defineModel<number|undefined>()
const term=ref('')
const applied=ref('')
const staff=useQuery(async signal => {
  const response=await getPage<Staff>(query('/hr/staff',{q:applied.value,page:1,per_page:100}),signal)
  return { people:response.data.filter(person=>!props.activeOnly || person.is_active), more:'meta' in response && response.meta.last_page>1 }
})
function search() {
  model.value=undefined
  applied.value=term.value.trim()
  void staff.load()
}
</script>
<template>
  <div class="hr-stack">
    <div class="hr-row">
      <Field label="Staff name or employee number" :for-id="id+'-search'"><input :id="id+'-search'" v-model.trim="term" maxlength="100" :disabled="disabled" @keydown.enter.prevent="search" /></Field>
      <button type="button" class="btn btn-secondary btn-small hr-form-actions" :disabled="disabled || staff.loading.value" @click="search">Find staff</button>
    </div>
    <Field :label="label || 'Staff member'" :for-id="id" :required="required" :hint="staff.loading.value?'Loading eligible staff…':undefined" :error="staff.error.value">
      <template #default="{description}">
        <select :id="id" v-model="model" :disabled="disabled || staff.loading.value || Boolean(staff.error.value)" :required="required" :aria-describedby="description">
          <option :value="undefined">{{ required ? 'Select a staff member' : 'All staff' }}</option>
          <option v-for="person in staff.value.value?.people" :key="person.id" :value="person.id">{{ person.name }} ({{ person.employee_no }})</option>
        </select>
      </template>
    </Field>
    <p v-if="staff.value.value?.more" class="hr-muted">Search for a specific employee if the first 100 matches do not include them.</p>
    <p v-if="staff.value.value && !staff.value.value.people.length" class="hr-muted">No eligible staff match that search.</p>
  </div>
</template>
