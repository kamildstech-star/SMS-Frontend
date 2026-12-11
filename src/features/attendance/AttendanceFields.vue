<script setup lang="ts">
import { computed } from 'vue'
import Field from '../../components/Field.vue'
import type { Options } from './api'
const props=defineProps<{prefix:string;options?:Options;year:string;section:string;busy?:boolean;required?:boolean}>()
const emit=defineEmits<{year:[string];section:[string]}>()
const sections=computed(()=>props.options?.sections.filter(section=>!props.year || String(section.year_id)===props.year) || [])
function selected(event:Event) { return (event.target as HTMLSelectElement).value }
</script>
<template>
  <Field label="Academic year" :for-id="prefix+'-year'" :required="required">
    <select :id="prefix+'-year'" :value="year" :disabled="busy" :required="required" @change="emit('year',selected($event))">
      <option value="">{{ required ? 'Select a year' : 'All visible years' }}</option>
      <option v-for="item in options?.years" :key="item.id" :value="String(item.id)">{{ item.name }}{{ item.is_current ? ' (current)' : '' }}</option>
    </select>
  </Field>
  <Field label="Class and section" :for-id="prefix+'-section'" :required="required">
    <select :id="prefix+'-section'" :value="section" :disabled="busy || (required && !year)" :required="required" @change="emit('section',selected($event))">
      <option value="">{{ required ? 'Select a section' : 'All visible sections' }}</option>
      <option v-for="item in sections" :key="item.id" :value="String(item.id)">{{ item.class_name }} · {{ item.name }}{{ !year ? ' · '+(options?.years.find(candidate=>candidate.id===item.year_id)?.name || '') : '' }}</option>
    </select>
  </Field>
</template>
