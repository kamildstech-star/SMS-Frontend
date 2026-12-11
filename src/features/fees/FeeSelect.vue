<script setup lang="ts">
import Field from '../../components/Field.vue'
import { fieldError } from '../../services/request'
defineProps<{ id:string; label:string; options:{value:string;label:string}[]; required?:boolean; disabled?:boolean; blank?:string; hint?:string; error?:unknown; field?:string }>()
const model = defineModel<string>({default:''})
</script>
<template>
  <Field :label="label" :for-id="id" :required="required" :hint="hint" :error="fieldError(error,field || id)" v-slot="{description}">
    <select :id="id" v-model="model" :required="required" :disabled="disabled" :aria-describedby="description" :aria-invalid="!!fieldError(error,field || id)">
      <option value="" :disabled="required">{{ blank || 'Choose an option' }}</option>
      <option v-for="option in options" :key="option.value" :value="option.value">{{ option.label }}</option>
    </select>
  </Field>
</template>
