<script setup lang="ts">
import Field from '../../components/Field.vue'
import { fieldError } from '../../services/request'
defineProps<{id:string; field:string; label:string; type?:string; max?:number; required?:boolean; readonly?:boolean; hint?:string; error?:unknown; min?:string; maxDate?:string}>()
const value = defineModel<string>({default:''})
</script>
<template>
  <Field :label="label" :for-id="id" :required="required" :hint="hint" :error="fieldError(error,field)" v-slot="{description}">
    <textarea v-if="type === 'textarea'" :id="id" v-model="value" class="registry-textarea" rows="3" :maxlength="max" :required="required" :readonly="readonly" :aria-invalid="!!fieldError(error,field)" :aria-describedby="description" />
    <input v-else :id="id" v-model="value" :type="type || 'text'" :maxlength="max" :required="required" :readonly="readonly" :min="min" :max="maxDate" :aria-invalid="!!fieldError(error,field)" :aria-describedby="description" />
  </Field>
</template>
