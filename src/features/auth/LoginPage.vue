<script setup lang="ts">
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useSession } from '../../stores/session'
import { ApiError, availableError, fieldError } from '../../services/request'
import { safeNext } from '../../router/navigation'
import Alert from '../../components/Alert.vue'
import Field from '../../components/Field.vue'
import PasswordField from '../../components/PasswordField.vue'
import Icon from '../../components/Icon.vue'

const session = useSession()
const route = useRoute()
const router = useRouter()
const email = ref('')
const password = ref('')
const busy = ref(false)
const error = ref<unknown>(null)
function errorMessage() {
  if (error.value instanceof ApiError && [401, 403].includes(error.value.status)) return 'These credentials did not sign you in. Check your email and password.'
  return availableError(error.value, 'We couldn’t sign you in. Check the school server and try again.')
}
async function submit() {
  if (busy.value) return
  busy.value = true
  error.value = null
  try {
    await session.login(email.value.trim(), password.value)
    password.value = ''
    await router.replace(safeNext(route.query.next))
  } catch (failure) {
    // A successful credential POST can be followed by a temporarily unavailable session check.
    // Retry only that read, not the credentials POST.
    if (session.checkError && failure === session.checkError) {
      password.value = ''
      await router.replace({ name:'session-unavailable', query:{ next:safeNext(route.query.next) } })
    } else error.value = failure
  }
  finally { busy.value = false }
}
</script>

<template>
  <div class="auth-intro">
    <span class="module-icon"><Icon name="lock" :size="21" /></span>
    <p class="eyebrow">SCHOOL SIGN-IN</p>
    <h1>Welcome back</h1>
    <p>Sign in with your school account to open your workspace or family portal.</p>
  </div>
  <Alert v-if="route.query.expired === '1'" kind="info" class="mb-4">Your session ended. Sign in again to continue.</Alert>
  <Alert v-if="route.query.reset === 'success'" kind="success" class="mb-4">Password updated. You can now sign in.</Alert>
  <Alert v-if="session.checkError && !error" class="mb-4">{{ availableError(session.checkError, 'The school server could not be reached. You can try signing in again.') }}</Alert>
  <Alert v-if="error" class="mb-4">{{ errorMessage() }}</Alert>
  <form class="form-stack" @submit.prevent="submit">
    <Field label="Email address" for-id="login-email" :error="fieldError(error, 'email')" required v-slot="{description}">
      <input id="login-email" v-model="email" type="email" placeholder="name@school.edu.pk" autocomplete="username" required maxlength="254" :disabled="busy" :aria-describedby="description" :aria-invalid="!!fieldError(error, 'email')" />
    </Field>
    <PasswordField id="login-password" v-model="password" label="Password" autocomplete="current-password" :error="fieldError(error, 'password')" :disabled="busy" required />
    <div class="auth-form-options">
      <RouterLink class="text-link" to="/forgot-password">Forgot password?</RouterLink>
    </div>
    <button class="btn btn-primary" type="submit" :disabled="busy">{{ busy ? 'Signing in…' : 'Sign in' }} <Icon name="arrow" :size="18" /></button>
  </form>
  <p class="auth-help">Need an account? Contact your school administrator.</p>
  <p class="auth-help"><RouterLink class="text-link" :to="{name:'public-admissions'}">Apply for admission or check application status</RouterLink></p>
</template>
