<script setup lang="ts">
import Field from '../../components/Field.vue'
import { getData,useQuery } from './shared'
import type { CatalogRow } from './contracts'
defineProps<{id:string;label?:string;required?:boolean;activeOnly?:boolean;disabled?:boolean}>()
const choice=defineModel<number|undefined>()
const options=useQuery(signal=>getData<CatalogRow[]>('/hr/leave-types',signal))
</script>
<template>
  <Field :label="label || 'Leave type'" :for-id="id" :required="required" :error="options.error.value" :hint="options.loading.value?'Loading leave types…':undefined">
    <template #default="{description}">
      <select :id="id" v-model="choice" :disabled="disabled || options.loading.value || !!options.error.value" :required="required" :aria-describedby="description">
        <option :value="undefined">{{ required?'Select a leave type':'All leave types' }}</option>
        <option v-for="row in options.value.value?.filter(row=>!activeOnly || row.is_active)" :key="row.id" :value="row.id">{{ row.name }} ({{ row.code }})</option>
      </select>
    </template>
  </Field>
</template>
