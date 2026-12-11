<script setup lang="ts">
import { computed } from 'vue'
import Field from '../../components/Field.vue'
import { fieldError } from '../../services/request'
import RegistryField from './RegistryField.vue'
import { dateLabel, nextDate, positiveInt, schoolChoices, setOffering, setYear, statusName } from './model'
import type { Options, ScopeDraft } from './model'
const props = defineProps<{ options:Options; prefix:string; error?:unknown; pinned?:boolean; minDate?:string; transfer?:boolean; disabled?:boolean }>()
const model = defineModel<ScopeDraft>({required:true})
const choices = computed(() => schoolChoices(props.options,model.value))
const selected = computed(() => props.options.years.find(y => y.id === model.value.year_id))
const dateMin = computed(() => props.minDate || selected.value?.starts_on)
const dateMax = computed(() => selected.value ? nextDate(selected.value.ends_on,-1) : undefined)
function changeYear(event:Event) { model.value = setYear(model.value,positiveInt((event.target as HTMLSelectElement).value)) }
function changeOffering(event:Event) { model.value = setOffering(model.value,positiveInt((event.target as HTMLSelectElement).value)) }
function changeSection(event:Event) { model.value = {...model.value,section_id:positiveInt((event.target as HTMLSelectElement).value)} }
function changeDate(date:string) { model.value = {...model.value,starts_on:date} }
</script>
<template>
  <fieldset class="registry-fieldset" :disabled="disabled">
    <legend>{{ transfer ? 'New placement' : 'Academic placement' }}</legend>
    <div class="registry-fields">
      <p v-if="pinned" class="registry-pinned"><strong>Academic year:</strong> {{ selected?.name || 'Selected enrollment' }}. Transfers stay in the same year.</p>
      <Field v-else label="Academic year" :for-id="prefix+'-year'" required :error="fieldError(error,'year_id')" hint="The record stays in the year you select." v-slot="{description}">
        <select :id="prefix+'-year'" :value="model.year_id ?? ''" :aria-describedby="description" :aria-invalid="!!fieldError(error,'year_id')" required @change="changeYear">
          <option value="">Choose academic year</option>
          <option v-for="y in choices.years" :key="y.id" :value="y.id">{{ y.name }}{{ options.current_year_id === y.id ? ' (Current)' : ' ('+statusName(y.status)+')' }}</option>
        </select>
      </Field>
      <Field label="Class" :for-id="prefix+'-class'" required :error="fieldError(error,'year_class_id')" v-slot="{description}">
        <select :id="prefix+'-class'" :value="model.year_class_id ?? ''" :aria-describedby="description" :aria-invalid="!!fieldError(error,'year_class_id')" :disabled="!model.year_id" required @change="changeOffering">
          <option value="">{{ model.year_id && !choices.offerings.length ? 'No classes configured' : 'Choose class' }}</option>
          <option v-for="o in choices.offerings" :key="o.id" :value="o.id">{{ o.name }}</option>
        </select>
      </Field>
      <Field label="Section" :for-id="prefix+'-section'" required :error="fieldError(error,'section_id')" v-slot="{description}">
        <select :id="prefix+'-section'" :value="model.section_id ?? ''" :aria-describedby="description" :aria-invalid="!!fieldError(error,'section_id')" :disabled="!model.year_class_id" required @change="changeSection">
          <option value="">{{ model.year_class_id && !choices.sections.length ? 'No sections configured' : 'Choose section' }}</option>
          <option v-for="s in choices.sections" :key="s.id" :value="s.id">{{ s.name }}</option>
        </select>
      </Field>
      <RegistryField :model-value="model.starts_on" @update:model-value="changeDate" :label="transfer ? 'Effective date' : 'Starts on'" :id="prefix+'-starts'" field="starts_on" required type="date" :min="dateMin" :max-date="dateMax" :error="error" :hint="selected ? 'Use a date in '+selected.name+' (ends before '+dateLabel(selected.ends_on)+').' : undefined" />
    </div>
  </fieldset>
</template>
