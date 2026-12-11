<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import Alert from '../../components/Alert.vue'
import Field from '../../components/Field.vue'
import { availableError, fieldError } from '../../services/request'
import { allAcademic, saveAcademic } from './api'
import { gradeRangeError, prepareDraft, resources, rowLabel, savePayload, selectionOptions, visibleField } from './model'
import type { AcademicResource, AcademicRow, FieldSpec, GradeBand, Lookups, Scalar } from './model'

const props = defineProps<{
  resource: AcademicResource
  yearId: number|null
  year?: AcademicRow
  row?: AcademicRow
  lookups: Lookups
  canManage: boolean
}>()
const emit = defineEmits<{ saved:[AcademicRow]; cancel:[]; busy:[boolean] }>()
const spec = resources[props.resource]
const draft = ref(prepareDraft(props.resource,props.row))
const fields = computed(() => spec.fields.filter(field => visibleField(props.resource,field.key,draft.value)))
const readOnlyGrade = props.resource === 'grading-scales' && !!props.row
const bands = computed(() => Array.isArray(draft.value.bands) ? draft.value.bands : [])
const form = ref<HTMLFormElement>()
const saving = ref(false)
const error = ref<unknown>(null)
const gradeError = ref('')
const accountChoices = ref<AcademicRow[]>([])
const loadingAccounts = ref(false)
const accountError = ref<unknown>(null)
const lookups = computed(() => ({...props.lookups,'staff-account-options':accountChoices.value}))
let accountRequest: AbortController|undefined

async function loadAccounts() {
  accountRequest?.abort()
  const request = new AbortController()
  accountRequest = request
  loadingAccounts.value = true
  accountError.value = null
  try {
    accountChoices.value = await allAcademic('staff-account-options',{staffId:props.row?.id,signal:request.signal})
  } catch (failure) {
    if (!request.signal.aborted) accountError.value = failure
  } finally {
    if (!request.signal.aborted) loadingAccounts.value = false
  }
}
if (props.resource === 'staff') void loadAccounts()
onBeforeUnmount(() => accountRequest?.abort())
watch(() => draft.value.year_class_id, () => {
  if (props.resource !== 'teacher-assignments' || props.row) return
  draft.value.section_id = null
  draft.value.class_subject_id = null
})
watch(() => draft.value.role, role => {
  if (props.resource === 'teacher-assignments' && !props.row && role !== 'subject') draft.value.class_subject_id = null
})
function value(field: FieldSpec): Scalar {
  const current = draft.value[field.key]
  return Array.isArray(current) ? '' : current ?? ''
}
function writeValue(field: FieldSpec, event: Event) {
  const input = event.target as HTMLInputElement
  if (field.kind === 'checkbox') draft.value[field.key] = input.checked
  else if (field.kind === 'number' || field.source) draft.value[field.key] = input.value === '' ? null : Number(input.value)
  else draft.value[field.key] = input.value
}
function disabled(field: FieldSpec): boolean {
  return !props.canManage || saving.value || (!!props.row && (
    field.fixed || (readOnlyGrade && field.key !== 'is_active')
  )) || (field.source === 'staff-account-options' && (loadingAccounts.value || !!accountError.value))
    || (props.resource === 'teacher-assignments' && ['section_id','class_subject_id'].includes(field.key) && !draft.value.year_class_id)
}
function addBand() {
  const last = bands.value.at(-1)
  bands.value.push({name:'',min_score:last?.max_score ?? '0',max_score:'100'})
  void nextTick(() => form.value?.querySelector<HTMLElement>('#academy-band-name-' + (bands.value.length - 1))?.focus())
}
function updateBand(band: GradeBand, key: keyof GradeBand, event: Event) {
  band[key] = (event.target as HTMLInputElement).value
}
async function submit() {
  if (saving.value || !props.canManage || (props.resource === 'staff' && loadingAccounts.value)) return
  gradeError.value = props.resource === 'grading-scales' && !readOnlyGrade ? gradeRangeError(bands.value) : ''
  error.value = null
  if (gradeError.value) {
    await nextTick()
    form.value?.querySelector<HTMLElement>('#academy-band-help')?.focus()
    return
  }
  saving.value = true
  emit('busy',true)
  try {
    const body = savePayload(props.resource,draft.value,props.yearId,props.row)
    const saved = await saveAcademic(props.resource,body,props.row?.id)
    emit('saved',saved)
  } catch (failure) {
    error.value = failure
    await nextTick()
    form.value?.querySelector<HTMLElement>('[aria-invalid=true], #academy-save-error')?.focus()
  } finally { saving.value = false; emit('busy',false) }
}
</script>

<template>
  <form ref="form" class="form-stack" :aria-busy="saving" @submit.prevent="submit">
    <Alert v-if="error" id="academy-save-error" tabindex="-1">
      {{ availableError(error,'This record could not be saved. Your edits are still here.') }}
      <template v-if="fieldError(error,'year_id')"> {{ fieldError(error,'year_id') }}</template>
    </Alert>
    <p v-if="year" class="scope-readout"><strong>Academic year:</strong> {{ rowLabel('years', year) }}. This record stays in that year.</p>
    <Alert v-if="readOnlyGrade" kind="info">Names and bands are fixed once saved. To change a scale, create a new version with the same code.</Alert>
    <Alert v-if="accountError">
      Login options could not be loaded. Leave the current selection unchanged, or <button class="text-link" type="button" @click="loadAccounts">retry loading options</button>.
    </Alert>
    <div class="academy-form-fields">
      <template v-for="field in fields" :key="field.key">
        <div v-if="field.kind === 'checkbox'" class="field academy-check">
          <label :for="'academy-field-' + field.key" class="check-label">
            <input :id="'academy-field-' + field.key" type="checkbox" :checked="!!value(field)" :disabled="disabled(field)"
              :aria-describedby="field.hint || fieldError(error,field.key) ? 'academy-note-' + field.key : undefined"
              :aria-invalid="!!fieldError(error,field.key)" @change="writeValue(field,$event)" />
            <span>{{ field.label }}</span>
          </label>
          <p v-if="field.hint || fieldError(error,field.key)" :id="'academy-note-' + field.key" :class="fieldError(error,field.key) ? 'field-error' : 'field-hint'">{{ fieldError(error,field.key) || field.hint }}</p>
        </div>
        <Field v-else :label="field.label" :for-id="'academy-field-' + field.key" :required="field.required"
          :hint="field.source === 'staff-account-options' && loadingAccounts ? 'Loading eligible logins…' : field.hint"
          :error="fieldError(error,field.key)" v-slot="{description}">
          <select v-if="field.kind === 'select'" :id="'academy-field-' + field.key"
            :value="value(field)" :required="field.required" :disabled="disabled(field)"
            :aria-invalid="!!fieldError(error,field.key)" :aria-describedby="description" @change="writeValue(field,$event)">
            <option value="">{{ field.optionalLabel || 'Choose ' + field.label.toLowerCase() }}</option>
            <option v-for="option in selectionOptions(field,draft,lookups,row)" :key="option.value" :value="option.value">{{ option.label }}</option>
          </select>
          <input v-else :id="'academy-field-' + field.key" :type="field.kind"
            :value="value(field)" :required="field.required" :maxlength="field.maxLength" :min="field.min" :max="field.max"
            :disabled="disabled(field)" :aria-describedby="description" :aria-invalid="!!fieldError(error,field.key)"
            @input="writeValue(field,$event)" />
        </Field>
      </template>
    </div>
    <fieldset v-if="resource === 'grading-scales'" class="choice-panel academy-bands">
      <legend>Score bands</legend>
      <p id="academy-band-help" tabindex="-1" :class="gradeError || fieldError(error,'bands',true) ? 'field-error' : 'field-hint'">
        {{ gradeError || fieldError(error,'bands',true) || 'Start at 0. Each maximum is excluded except 100. The next band must begin at the previous maximum.' }}
      </p>
      <fieldset v-for="(band,index) in bands" :key="index" class="academy-band">
        <legend>Band {{ index + 1 }}</legend>
        <div class="academy-form-fields">
          <Field v-for="input in ([{key:'name',label:'Band name',type:'text'},{key:'min_score',label:'Minimum score',type:'number'},{key:'max_score',label:'Maximum score',type:'number'}] as const)"
            :key="input.key" :label="input.label" :for-id="'academy-band-' + input.key + '-' + index" required
            :error="fieldError(error,'bands.' + index + '.' + input.key)" v-slot="{description}">
            <input :id="'academy-band-' + input.key + '-' + index" :type="input.type" :value="band[input.key]"
              :maxlength="input.type === 'text' ? 50 : undefined"
              :min="input.type === 'number' ? 0 : undefined" :max="input.type === 'number' ? 100 : undefined" :step="input.type === 'number' ? 0.01 : undefined"
              required :disabled="readOnlyGrade || saving" :aria-describedby="description"
              :aria-invalid="!!fieldError(error,'bands.' + index + '.' + input.key)" @input="updateBand(band,input.key,$event)" />
          </Field>
        </div>
        <button v-if="!readOnlyGrade && bands.length > 1" class="btn btn-ghost btn-small" type="button" :disabled="saving" @click="bands.splice(index,1)">Remove band {{ index + 1 }}</button>
      </fieldset>
      <button v-if="!readOnlyGrade" class="btn btn-secondary btn-small" type="button" :disabled="saving || bands.length >= 20" @click="addBand">Add score band</button>
    </fieldset>
    <div class="form-actions">
      <button class="btn btn-secondary" type="button" :disabled="saving" @click="emit('cancel')">{{ canManage ? 'Cancel' : 'Close' }}</button>
      <button v-if="canManage" class="btn btn-primary" type="submit" :disabled="saving || loadingAccounts">{{ saving ? 'Saving…' : 'Save ' + spec.singular }}</button>
    </div>
  </form>
</template>

<style scoped>
.academy-form-fields { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:.85rem .75rem; }
.academy-check { align-content:start; padding-top:.1rem; }
.academy-check > label { min-height:38px; gap:.5rem; }
.scope-readout { font-size:.87rem; color:var(--muted); margin:0; }
.academy-bands { display:grid; gap:.65rem; min-width:0; }
.academy-bands > button { justify-self:start; }
.academy-band { border:1px solid var(--line); padding:.55rem .7rem .7rem; border-radius:.55rem; min-width:0; }
.academy-band legend { padding:0 .2rem; color:var(--muted); font-size:.78rem; }
.academy-band button { margin-top:.55rem; }
@media (max-width:540px) { .academy-form-fields { grid-template-columns:minmax(0,1fr); } }
</style>
