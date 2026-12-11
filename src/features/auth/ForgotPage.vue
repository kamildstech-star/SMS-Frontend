<script setup lang="ts">
import { ref } from 'vue'
import { api, availableError, fieldError } from '../../services/request'
import Alert from '../../components/Alert.vue'
import Field from '../../components/Field.vue'
import Icon from '../../components/Icon.vue'

const email = ref('')
const busy = ref(false)
const sent = ref(false)
const error = ref<unknown>(null)
async function submit() {
  if (busy.value) return
  busy.value = true
  sent.value = false
  error.value = null
  try {
    await api('/forgot-password', 'POST', { email:email.value.trim() }, { noSessionRedirect:true })
    sent.value = true
  } catch (failure) { error.value = failure }
  finally { busy.value = false }
}
</script>

<template>
  <div class="auth-intro">
    <span class="module-icon"><Icon name="mail" /></span>
    <p class="eyebrow">ACCOUNT RECOVERY</p>
    <h1>Forgot your password?</h1>
    <p>Enter the email address you use at school to request a reset link.</p>
  </div>
  <Alert v-if="sent" kind="success" class="mb-4">If the account can receive a reset link, it will be sent to that email address. Check your inbox or ask your school administrator for help.</Alert>
  <Alert v-if="error" class="mb-4">{{ availableError(error, 'We couldn’t request a reset link. Try again.') }}</Alert>
  <form class="form-stack" @submit.prevent="submit">
    <Field label="Email address" for-id="forgot-email" :error="fieldError(error, 'email')" required v-slot="{description}">
      <input id="forgot-email" v-model="email" type="email" required autocomplete="email" maxlength="254" placeholder="name@school.edu.pk" :disabled="busy" :aria-describedby="description" :aria-invalid="!!fieldError(error, 'email')" />
    </Field>
    <button class="btn btn-primary" type="submit" :disabled="busy">{{ busy ? 'Requesting…' : 'Send reset link' }} <Icon name="arrow" :size="18" /></button>
    <RouterLink class="text-link auth-back" to="/login"><Icon name="back" :size="16" /> Back to sign in</RouterLink>
  </form>
</template>
