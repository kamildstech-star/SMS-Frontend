<script setup lang="ts">
import { ref } from 'vue'
import Field from '../../components/Field.vue'
import { getData, query, useQuery } from '../hr/shared'
import type { PayrollOptions } from './contracts'

const props=defineProps<{id:string;label?:string;activeOnly?:boolean;disabled?:boolean;required?:boolean}>()
const value=defineModel<number|undefined>()
const needle=ref('')
const term=ref('')
const staff=useQuery(async signal => {
  const options=await getData<PayrollOptions>(query('/payroll/options',{q:term.value}),signal)
  return {...options,staff:options.staff.filter(member=>!props.activeOnly || member.is_active)}
})
function search() {
  value.value=undefined
  term.value=needle.value.trim()
  void staff.load()
}
</script>
<template>
  <div class="hr-stack">
    <div class="hr-row">
      <Field label="Employee name or number" :for-id="id+'-q'"><input :id="id+'-q'" v-model.trim="needle" type="search" maxlength="100" :disabled="disabled" @keydown.enter.prevent="search" /></Field>
      <button class="btn btn-secondary btn-small hr-form-actions" type="button" :disabled="disabled || staff.loading.value" @click="search">Find employee</button>
    </div>
    <Field :label="label||'Employee'" :for-id="id" :required="required" :error="staff.error.value" :hint="staff.loading.value?'Loading employees…':undefined">
      <template #default="{description}">
        <select :id="id" v-model="value" :required="required" :aria-describedby="description" :disabled="disabled || staff.loading.value || !!staff.error.value">
          <option :value="undefined">{{ required?'Select an employee':'All employees' }}</option>
          <option v-for="person in staff.value.value?.staff" :key="person.id" :value="person.id">{{ person.name }} ({{ person.employee_no }}){{ person.is_active?'':' • Inactive' }}</option>
        </select>
      </template>
    </Field>
    <p v-if="staff.value.value?.staff_truncated" class="hr-muted">More records are available. Search for a specific employee by name or number.</p>
    <p v-if="staff.value.value && !staff.value.value.staff.length" class="hr-muted">No eligible employees match that search.</p>
  </div>
</template>
