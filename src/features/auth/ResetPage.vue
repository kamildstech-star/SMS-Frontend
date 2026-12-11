<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useSession } from '../../stores/session'
import { api, availableError, fieldError } from '../../services/request'
import Alert from '../../components/Alert.vue'
import Field from '../../components/Field.vue'
import PasswordField from '../../components/PasswordField.vue'
import Icon from '../../components/Icon.vue'

const route = useRoute()
const router = useRouter()
const session = useSession()
const token = computed(() => typeof route.query.token === 'string' ? route.query.token : '')
const email = ref(typeof route.query.email === 'string' ? route.query.email : '')
const password = ref('')
const confirmation = ref('')
const busy = ref(false)
const error = ref<unknown>(null)
const localError = ref('')
async function submit() {
  if (busy.value || !token.value) return
  error.value = null
  localError.value = ''
  if (password.value !== confirmation.value) { localError.value = 'Passwords do not match.'; return }
  busy.value = true
  try {
    await api('/reset-password', 'POST', { email:email.value.trim(), token:token.value, password:password.value, password_confirmation:confirmation.value }, { noSessionRedirect:true })
    password.value = ''
    confirmation.value = ''
    if (session.user) await session.ensure(true)
    await router.replace({ path:'/login', query:{reset:'success'} })
  } catch (failure) { error.value = failure }
  finally { busy.value = false }
}
</script>

<template>
  <div class="auth-intro">
    <span class="module-icon"><Icon name="key" /></span>
    <p class="eyebrow">ACCOUNT RECOVERY</p>
    <h1>Set a new password</h1>
    <p>Choose a password you don’t use for another account.</p>
  </div>
  <Alert v-if="!token" class="mb-4">This reset link is missing its token. <RouterLink class="text-link" to="/forgot-password">Request a new link</RouterLink>.</Alert>
  <Alert v-if="error" class="mb-4">
    <template v-if="fieldError(error, 'token')">This reset link is invalid or expired. <RouterLink class="text-link" to="/forgot-password">Request a new link</RouterLink>.</template>
    <template v-else>{{ availableError(error, 'We couldn’t reset your password. Try again.') }}</template>
  </Alert>
  <form v-if="token" class="form-stack" @submit.prevent="submit">
    <Field label="Email address" for-id="reset-email" :error="fieldError(error, 'email')" required v-slot="{description}">
      <input id="reset-email" v-model="email" type="email" required autocomplete="username" maxlength="254" :disabled="busy" :aria-describedby="description" :aria-invalid="!!fieldError(error, 'email')" />
    </Field>
    <PasswordField id="reset-password" v-model="password" label="New password" required :error="fieldError(error, 'password')" :disabled="busy" />
    <PasswordField id="reset-confirmation" v-model="confirmation" label="Confirm password" required :error="localError || fieldError(error, 'password_confirmation')" :disabled="busy" />
    <button class="btn btn-primary" type="submit" :disabled="busy">{{ busy ? 'Saving…' : 'Reset password' }} <Icon name="arrow" :size="18" /></button>
  </form>
  <RouterLink class="text-link auth-back mt-5" to="/login"><Icon name="back" :size="16" /> Back to sign in</RouterLink>
</template>
