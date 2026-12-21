<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import Alert from '../../components/Alert.vue'
import Field from '../../components/Field.vue'
import Icon from '../../components/Icon.vue'
import { ApiError, fieldError } from '../../services/request'
import { publicIntakeOptions, submitPublicIntake, trackPublicIntake, type PublicIntakeReceipt, type PublicIntakeStatus } from './api'
import { admissionFileAccept, buildIntakeForm, choiceKey, documentLabel, statusLabel, validateAdmissionFile, type IntakeDraft, type IntakeOptions } from './model'

const choices = shallowRef<IntakeOptions>()
const receipt = shallowRef<PublicIntakeReceipt>()
const trackingResult = shallowRef<PublicIntakeStatus>()
const loadState = ref<'loading'|'ready'|'closed'|'error'>('loading')
const blank = (): IntakeDraft => ({student_name:'', birth_date:'', guardian_name:'', guardian_email:'', guardian_phone:''})
const draft = ref(blank())
const selected = ref('')
const choice = computed(() => choices.value?.choices.find(item => choiceKey(item) === selected.value))
const kinds = computed(() => choices.value?.required_document_kinds ?? [])
const eligible = computed(() => loadState.value === 'ready' && (choices.value?.choices.length ?? 0) > 0)
const uploads = shallowRef(new Map<string, File>())
const localFileErrors = ref<Record<string, string>>({})
const sendError = shallowRef<unknown>()
const sendMessage = ref('')
const sendBusy = ref(false)
const trackingBusy = ref(false)
const trackingError = ref('')
const reference = ref('')
const trackingKey = ref('')
const maybeSubmitted = ref(false)
const sendSummary = ref<HTMLElement>()
const receiptHeading = ref<HTMLElement>()
const trackingSummary = ref<HTMLElement>()
const formKey = ref(0)
let requestKey: string | undefined
let loadingController: AbortController | undefined
let sendController: AbortController | undefined
let trackController: AbortController | undefined

const fields = [
  {label:'Student full name', name:'student_name', type:'text', max:128},
  {label:'Student date of birth', name:'birth_date', type:'date', max:undefined},
  {label:'Guardian full name', name:'guardian_name', type:'text', max:128},
  {label:'Guardian email', name:'guardian_email', type:'email', max:254},
  {label:'Guardian phone', name:'guardian_phone', type:'tel', max:32},
] as const
const now = new Date()
const twoDigits = (value: number) => String(value).padStart(2, '0')
const today = now.getFullYear() + '-' + twoDigits(now.getMonth() + 1) + '-' + twoDigits(now.getDate())

async function loadOptions() {
  loadingController?.abort()
  const controller = new AbortController()
  loadingController = controller
  loadState.value = 'loading'
  try {
    const next = await publicIntakeOptions(controller.signal)
    if (controller.signal.aborted) return
    choices.value = next.data
    loadState.value = 'ready'
  } catch (failure) {
    if (!controller.signal.aborted) {
      choices.value = undefined
      loadState.value = failure instanceof ApiError && [403,404].includes(failure.status) ? 'closed' : 'error'
    }
  }
}
void loadOptions()
async function refreshChecklist() {
  if (sendBusy.value || maybeSubmitted.value) return
  uploads.value = new Map()
  localFileErrors.value = {}
  requestKey = undefined
  sendError.value = undefined
  sendMessage.value = ''
  await loadOptions()
  if (!choice.value) selected.value = ''
}

function changeFile(kind: string, event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  const next = new Map(uploads.value)
  const warning = validateAdmissionFile(file)
  localFileErrors.value[kind] = warning
  if (file && !warning) next.set(kind, file)
  else { next.delete(kind); input.value = '' }
  uploads.value = next
}
function resetDraft() {
  draft.value = blank()
  selected.value = ''
  uploads.value = new Map()
  localFileErrors.value = {}
  requestKey = undefined
  maybeSubmitted.value = false
  sendError.value = undefined
  sendMessage.value = ''
  formKey.value++
}
async function submit() {
  if (!choice.value || sendBusy.value) return
  sendError.value = undefined
  sendMessage.value = ''
  localFileErrors.value = Object.fromEntries(kinds.value.map(kind => [kind, validateAdmissionFile(uploads.value.get(kind))]))
  if (Object.values(localFileErrors.value).some(Boolean)) {
    sendMessage.value = 'Review the required documents, then submit again.'
    await nextTick()
    sendSummary.value?.focus()
    return
  }
  const controller = new AbortController()
  sendController = controller
  sendBusy.value = true
  try {
    requestKey ??= crypto.randomUUID()
    const payload = buildIntakeForm(choice.value, draft.value, kinds.value, uploads.value, requestKey, choices.value?.policy_token)
    const result = await submitPublicIntake(payload, controller.signal)
    if (controller.signal.aborted) return
    if (!result.data?.reference || !result.data.tracking_key) throw new ApiError(502, 'The receipt could not be read.')
    receipt.value = result.data
    resetDraft()
    await nextTick()
    receiptHeading.value?.focus()
  } catch (failure) {
    if (controller.signal.aborted) return
    sendError.value = failure
    const state = failure instanceof ApiError ? failure.status : 503
    maybeSubmitted.value = state >= 500 || (maybeSubmitted.value && [419,429].includes(state))
    if (!maybeSubmitted.value) requestKey = undefined
    if (state === 422) sendMessage.value = 'Review the highlighted fields and required documents.'
    else if (state === 409) sendMessage.value = 'This application could not be submitted with the current details. Contact the admissions office before starting another application.'
    else if (state === 429) sendMessage.value = 'Too many attempts. Wait a moment and retry.'
    else if (state === 413) sendMessage.value = 'The application is too large. Choose smaller copies of the required files.'
    else if (state === 419) sendMessage.value = 'The form security session expired. Retry using this page.'
    else if (maybeSubmitted.value) sendMessage.value = 'We could not confirm the response. Retry the same application below; do not start a duplicate.'
    else sendMessage.value = 'The school could not accept the application. Contact the admissions office or try again later.'
    await nextTick()
    sendSummary.value?.focus()
  } finally { if (!controller.signal.aborted) sendBusy.value = false }
}
async function track() {
  if (trackingBusy.value) return
  const controller = new AbortController()
  trackController = controller
  trackingBusy.value = true
  trackingError.value = ''
  trackingResult.value = undefined
  try {
    const next = await trackPublicIntake(reference.value.trim(), trackingKey.value.trim(), controller.signal)
    if (!controller.signal.aborted) {
      trackingResult.value = next.data
      trackingKey.value = ''
    }
  } catch (failure) {
    if (controller.signal.aborted) return
    const state = failure instanceof ApiError ? failure.status : 503
    trackingError.value = state === 429 ? 'Too many attempts. Wait and try again.'
      : [400,401,403,404,422].includes(state) ? 'No application matched. Check both the reference and tracking key.'
      : 'Status could not be checked. Try again later.'
  } finally {
    if (!controller.signal.aborted) {
      trackingBusy.value = false
      await nextTick()
      trackingSummary.value?.focus()
    }
  }
}
watch([reference, trackingKey], () => {
  if (!trackingBusy.value) {
    trackingResult.value = undefined
    trackingError.value = ''
  }
}, {flush:'sync'})
// Cross-document back/forward restoration should not display an old receipt.
function hidePrivateState(event: PageTransitionEvent) {
  if (!event.persisted) return
  sendController?.abort()
  trackController?.abort()
  sendBusy.value = false
  trackingBusy.value = false
  receipt.value = undefined
  trackingResult.value = undefined
  trackingError.value = ''
  trackingKey.value = ''
  reference.value = ''
  resetDraft()
}
onMounted(() => window.addEventListener('pagehide', hidePrivateState))
onBeforeUnmount(() => {
  window.removeEventListener('pagehide', hidePrivateState)
  loadingController?.abort()
  sendController?.abort()
  trackController?.abort()
})
</script>

<template>
  <main class="intake-shell">
    <header class="intake-heading">
      <div>
        <p class="eyebrow">{{ choices?.school_name || 'SCHOOL ADMISSIONS' }}</p>
        <h1>Online admissions</h1>
        <p>Request a place or check the status of an application you already submitted.</p>
      </div>
      <RouterLink class="text-link" to="/login">School sign-in</RouterLink>
    </header>
    <nav class="intake-nav" aria-label="Admissions actions">
      <a class="text-link" href="#submit-application">Start application</a>
      <a class="text-link" href="#track-application">Check application status</a>
    </nav>
    <div class="intake-grid">
      <section id="submit-application" class="panel panel-content" aria-labelledby="apply-heading">
        <h2 id="apply-heading">New application</h2>
        <p>Use the student's and guardian's correct details. The school will choose a section if a place is available.</p>
        <p v-if="loadState === 'loading'" role="status">Loading available grades…</p>
        <template v-else-if="loadState === 'error'">
          <Alert>Admissions options could not be loaded.</Alert>
          <button class="btn btn-secondary" type="button" @click="loadOptions">Retry</button>
        </template>
        <Alert v-else-if="!eligible && !receipt" kind="info">Online applications are not open right now. Contact the admissions office for help.</Alert>
        <div v-if="receipt" class="intake-receipt">
          <h3 ref="receiptHeading" tabindex="-1">Application received</h3>
          <p>The school will review it. No place has been reserved.</p>
          <p>Keep both values privately. The tracking key is needed to check this application's status.</p>
          <dl>
            <dt>Application reference</dt><dd><code>{{ receipt.reference }}</code></dd>
            <dt>Tracking key</dt><dd><code>{{ receipt.tracking_key }}</code></dd>
          </dl>
          <button class="btn btn-secondary" type="button" @click="receipt = undefined">Hide this receipt</button>
        </div>
        <form v-else-if="eligible" :key="formKey" autocomplete="off" class="form-stack intake-form" @submit.prevent="submit">
          <div v-if="sendMessage" ref="sendSummary" tabindex="-1">
            <Alert>{{ sendMessage }}</Alert>
            <p v-if="fieldError(sendError,'documents')" class="field-error">{{ fieldError(sendError,'documents') }}</p>
            <button v-if="!maybeSubmitted && fieldError(sendError,'documents',true)" type="button" class="btn btn-secondary" @click="refreshChecklist">Refresh document checklist</button>
          </div>
          <fieldset class="intake-fields" :disabled="sendBusy || maybeSubmitted">
            <legend class="sr-only">Application details</legend>
            <Field label="Requested academic year and grade" for-id="intake-choice" :error="fieldError(sendError,'grade_id') || fieldError(sendError,'academic_year_id')" required v-slot="{description}">
              <select id="intake-choice" v-model="selected" required :aria-describedby="description" :aria-invalid="!!(fieldError(sendError,'grade_id') || fieldError(sendError,'academic_year_id'))">
                <option value="">Choose a year and grade</option>
                <option v-for="item in choices?.choices" :key="choiceKey(item)" :value="choiceKey(item)">{{ item.academic_year_name }} · {{ item.grade_name }}</option>
              </select>
            </Field>
            <Field v-for="item in fields" :key="item.name" :label="item.label" :for-id="'intake-' + item.name" :error="fieldError(sendError,item.name)" required v-slot="{description}">
              <input :id="'intake-' + item.name" v-model="draft[item.name]" :type="item.type" :maxlength="item.max" :max="item.type === 'date' ? today : undefined" autocomplete="off" required :aria-describedby="description" :aria-invalid="!!fieldError(sendError,item.name)" />
            </Field>
            <div v-if="kinds.length" class="intake-fields">
              <h3>Required documents</h3>
              <p>Submit only the requested files. Each file must be a PDF, JPEG or PNG up to 5 MB.</p>
              <Field v-for="(kind, i) in kinds" :key="kind" :label="documentLabel(kind)" :for-id="'intake-file-' + i" :error="localFileErrors[kind] || fieldError(sendError,'documents.' + kind)" required v-slot="{description}">
                <input :id="'intake-file-' + i" type="file" :accept="admissionFileAccept" :aria-describedby="description"
                  :aria-invalid="!!(localFileErrors[kind] || fieldError(sendError,'documents.' + kind))" @change="changeFile(kind,$event)" />
              </Field>
            </div>
          </fieldset>
          <p>Application details and files are shared with the admissions office for review. Submission does not reserve a place or create a student account.</p>
          <button class="btn btn-primary" :disabled="sendBusy" type="submit">{{ sendBusy ? 'Submitting…' : maybeSubmitted ? 'Retry same application' : 'Submit application' }}</button>
        </form>
      </section>
      <section id="track-application" class="panel panel-content" aria-labelledby="track-heading">
        <h2 id="track-heading">Check application status</h2>
        <p>Enter the application reference and private tracking key from your receipt.</p>
        <form class="form-stack intake-form" autocomplete="off" @submit.prevent="track">
          <Field label="Application reference" for-id="track-reference" required>
            <input id="track-reference" v-model.trim="reference" maxlength="100" autocomplete="off" required :disabled="trackingBusy" />
          </Field>
          <Field label="Private tracking key" for-id="track-key" required>
            <input id="track-key" v-model.trim="trackingKey" type="password" maxlength="160" autocomplete="off" required :disabled="trackingBusy" />
          </Field>
          <button class="btn btn-secondary" :disabled="trackingBusy" type="submit">{{ trackingBusy ? 'Checking…' : 'Check status' }}</button>
        </form>
        <div v-if="trackingError || trackingResult" ref="trackingSummary" class="intake-result" tabindex="-1">
          <Alert v-if="trackingError">{{ trackingError }}</Alert>
          <Alert v-else-if="trackingResult" kind="info">
            Reference: {{ trackingResult.reference }} · <strong>{{ statusLabel(trackingResult.status) }}</strong>
            <p v-if="trackingResult.status === 'received'">No place has been reserved.</p>
          </Alert>
        </div>
      </section>
    </div>
  </main>
</template>

<style scoped>
.intake-shell{width:min(1080px,calc(100% - 2rem));margin:2rem auto 4rem}
.intake-heading{display:flex;justify-content:space-between;align-items:flex-start;gap:1rem;margin-bottom:1rem}
.intake-heading h1{font-size:clamp(1.7rem,4vw,2.55rem);font-weight:750;margin:.15rem 0 .4rem}
.intake-heading p,.intake-shell section>p,.intake-form p,.intake-receipt p{color:#46566c;line-height:1.55}
.intake-nav{display:flex;flex-wrap:wrap;gap:1rem;margin:1rem 0}
.intake-grid{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(0,1fr);align-items:start;gap:1rem}
.intake-grid section{scroll-margin-top:1rem}
.intake-grid h2{font-size:1.3rem;font-weight:700;margin-bottom:.35rem}
.intake-grid h3{font-weight:650}
.intake-form,.intake-result,.intake-grid button,.intake-grid [role=alert],.intake-grid [role=status]{margin-top:.75rem}
.intake-fields{display:grid;gap:.85rem;min-inline-size:0;border:0;padding:0}
.intake-fields input[type=file]{width:100%;min-width:0}
.intake-receipt{margin-top:1rem;padding:1rem;background:#f1f7ff;border:1px solid #adc9ed;border-radius:.6rem}
.intake-receipt dt{font-weight:650;margin-top:.75rem}
.intake-receipt dd{overflow-wrap:anywhere}
@media (max-width:760px){.intake-grid{grid-template-columns:minmax(0,1fr)}.intake-heading{flex-direction:column;gap:.5rem}}
</style>
