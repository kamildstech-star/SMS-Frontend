<script setup lang="ts">
import { ref } from 'vue'
import { useSession } from '../../stores/session'
import { updateProfile } from '../../services/resources'
import { availableError, fieldError } from '../../services/request'
import Alert from '../../components/Alert.vue'
import Field from '../../components/Field.vue'
import PageHeading from '../../components/PageHeading.vue'

const session = useSession()
const name = ref(session.user?.name || '')
const busy = ref(false)
const saved = ref(false)
const error = ref<unknown>(null)
async function submit() {
  if (busy.value) return
  busy.value = true
  error.value = null
  saved.value = false
  try {
    session.user = await updateProfile(name.value.trim())
    name.value = session.user.name
    saved.value = true
  } catch (failure) { error.value = failure }
  finally { busy.value = false }
}
</script>

<template>
  <PageHeading section="ACCOUNT" title="My profile" description="Manage the name shown in your school workspace." />
  <section class="panel form-panel narrow-panel">
    <div class="panel-heading"><h2>Account information</h2><p>Your school administrator manages account email and permissions.</p></div>
    <div class="panel-content">
      <Alert v-if="saved" kind="success" class="mb-4">Your profile was updated.</Alert>
      <Alert v-if="error" class="mb-4">{{ availableError(error) }}</Alert>
      <form class="form-stack" @submit.prevent="submit">
        <Field label="Display name" for-id="profile-name" :error="fieldError(error, 'name')" required v-slot="{description}">
          <input id="profile-name" v-model="name" required autocomplete="name" maxlength="140" :disabled="busy" :aria-describedby="description" :aria-invalid="!!fieldError(error,'name')" />
        </Field>
        <Field label="Sign-in email" for-id="profile-email"><input id="profile-email" type="email" :value="session.user?.email" readonly /></Field>
        <div class="form-actions"><button class="btn btn-primary" :disabled="busy" type="submit">{{ busy ? 'Saving…' : 'Save profile' }}</button></div>
      </form>
    </div>
  </section>
</template>
