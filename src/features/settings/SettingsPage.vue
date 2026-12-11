<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useSession } from '../../stores/session'
import { getSettings, saveSettings } from '../../services/resources'
import { availableError, fieldError } from '../../services/request'
import type { Settings } from '../../services/contracts'
import Alert from '../../components/Alert.vue'
import Field from '../../components/Field.vue'
import PageHeading from '../../components/PageHeading.vue'
import Icon from '../../components/Icon.vue'

const session = useSession()
const form = reactive<Settings>({school_name:'',timezone:'',currency:'',office_email:'',office_phone:'',office_address:''})
const canEdit = computed(() => session.can('settings.update'))
const loading = ref(true)
const saving = ref(false)
const loadError = ref<unknown>(null)
const error = ref<unknown>(null)
const saved = ref(false)
const timezones = [...new Set(['Asia/Karachi','UTC',...(Intl.supportedValuesOf?.('timeZone') || [])])]
async function load() {
  loading.value = true
  loadError.value = null
  error.value = null
  saved.value = false
  try { Object.assign(form,await getSettings()) }
  catch (failure) { loadError.value = failure }
  finally { loading.value = false }
}
async function submit() {
  if (!canEdit.value || saving.value || loading.value) return
  saving.value = true
  error.value = null
  saved.value = false
  try {
    Object.assign(form, await saveSettings({
      school_name: form.school_name.trim(), timezone: form.timezone.trim(), currency: form.currency.trim().toUpperCase(),
      office_email: form.office_email?.trim() || null,
      office_phone: form.office_phone?.trim() || null,
      office_address: form.office_address?.trim() || null,
    }))
    if (session.user) session.user.school.name = form.school_name
    saved.value = true
  } catch (failure) { error.value = failure }
  finally { saving.value = false }
}
void load()
</script>

<template>
  <PageHeading section="ADMINISTRATION" title="School profile" description="Manage school office details and the workspace defaults for dates and money." />
  <section class="panel narrow-panel" aria-label="School settings">
    <div v-if="loading" class="empty-state compact" role="status">Loading school settings…</div>
    <div v-else-if="loadError" class="panel-content"><Alert>{{ availableError(loadError, 'School settings could not be loaded.') }} <button type="button" class="text-link" @click="load">Try again</button></Alert></div>
    <template v-else>
      <div class="panel-heading"><h2>School defaults</h2><p>{{ canEdit ? 'These settings apply to the staff workspace.' : 'Your role can view the school settings but cannot change them.' }}</p></div>
      <div class="panel-content">
        <Alert v-if="saved" kind="success" class="mb-4">School settings saved.</Alert>
        <Alert v-if="error" class="mb-4">{{ availableError(error, 'School settings could not be saved.') }}</Alert>
        <form class="form-stack" @submit.prevent="submit">
          <Field label="School name" for-id="school-name" :error="fieldError(error, 'school_name')" required v-slot="{description}">
            <input id="school-name" v-model="form.school_name" type="text" required maxlength="160" :readonly="!canEdit" :disabled="saving" :aria-invalid="!!fieldError(error, 'school_name')" :aria-describedby="description"/>
          </Field>
          <div class="two-cols">
            <Field label="Time zone" for-id="school-timezone" :error="fieldError(error, 'timezone')" hint="For example: Asia/Karachi" required v-slot="{description}">
              <input id="school-timezone" v-model="form.timezone" type="text" list="school-timezones" required maxlength="64" :readonly="!canEdit" :disabled="saving" :aria-invalid="!!fieldError(error,'timezone')" :aria-describedby="description"/>
              <datalist id="school-timezones"><option v-for="tz in timezones" :key="tz" :value="tz" /></datalist>
            </Field>
            <Field label="Currency code" for-id="school-currency" :error="fieldError(error, 'currency')" hint="Enter a three-letter currency code, such as PKR." required v-slot="{description}">
              <input id="school-currency" v-model="form.currency" type="text" required pattern="[A-Za-z]{3}" maxlength="3" :readonly="!canEdit" :disabled="saving" :aria-invalid="!!fieldError(error,'currency')" :aria-describedby="description"/>
            </Field>
          </div>
          <h3 class="mt-3 font-semibold">School office contact</h3>
          <div class="two-cols">
            <Field label="Office email" for-id="school-office-email" :error="fieldError(error, 'office_email')" v-slot="{description}">
              <input id="school-office-email" v-model="form.office_email" type="email" maxlength="254" :readonly="!canEdit" :disabled="saving" :aria-invalid="!!fieldError(error, 'office_email')" :aria-describedby="description"/>
            </Field>
            <Field label="Office phone" for-id="school-office-phone" :error="fieldError(error, 'office_phone')" hint="Use the school office number, with country code if needed." v-slot="{description}">
              <input id="school-office-phone" v-model="form.office_phone" type="tel" maxlength="32" :readonly="!canEdit" :disabled="saving" :aria-invalid="!!fieldError(error, 'office_phone')" :aria-describedby="description"/>
            </Field>
          </div>
          <Field label="Office address" for-id="school-office-address" :error="fieldError(error, 'office_address')" v-slot="{description}">
            <textarea id="school-office-address" v-model="form.office_address" maxlength="500" rows="3" :readonly="!canEdit" :disabled="saving" :aria-invalid="!!fieldError(error, 'office_address')" :aria-describedby="description"></textarea>
          </Field>
          <div v-if="canEdit" class="form-actions"><button class="btn btn-primary" type="submit" :disabled="saving"><Icon name="check" :size="17" /> {{ saving ? 'Saving…' : 'Save settings' }}</button></div>
        </form>
      </div>
    </template>
  </section>
</template>
