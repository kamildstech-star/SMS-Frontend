<script setup lang="ts">
import { nextTick, ref, shallowRef } from 'vue'
import { useRouter } from 'vue-router'
import { useSession } from '../../stores/session'
import PageHeading from '../../components/PageHeading.vue'
import { saveStudent } from './api'
import PersonalFields from './PersonalFields.vue'
import RegistryError from './RegistryError.vue'
import { personalDraft, personalPayload } from './model'
const router = useRouter()
const session = useSession()
const model = ref(personalDraft())
const error = shallowRef<unknown>()
const busy = ref(false)
async function save(event:SubmitEvent) {
  if (busy.value || !session.can('students.create')) return
  const form = event.currentTarget as HTMLFormElement
  busy.value = true; error.value = undefined
  try {
    const saved = await saveStudent(personalPayload(model.value))
    await router.replace({name:'student-detail',params:{id:saved.id},query:{tab:'enrollment',created:'1'}})
  } catch (failure) {
    error.value = failure
    await nextTick()
    form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  } finally { busy.value = false }
}
</script>
<template>
  <RouterLink :to="{name:'students'}" class="back-link">Back to student records</RouterLink>
  <PageHeading section="STUDENT SERVICES" title="Add student" description="Create a student profile. The system assigns a unique admission number; enrollment can be added from the profile." />
  <section class="panel narrow-panel">
    <header class="panel-heading"><h2>Personal information</h2><p>Enter only the contact information your school needs.</p></header>
    <div class="panel-content">
      <RegistryError :error="error" fallback="The student could not be saved. Your entries are still here." />
      <form class="form-stack" @submit.prevent="save">
        <PersonalFields v-model="model" prefix="new-student" :error="error" :readonly="busy" />
        <div class="form-actions"><RouterLink :to="{name:'students'}" class="btn btn-secondary">Cancel</RouterLink><button type="submit" class="btn btn-primary" :disabled="busy">{{ busy ? 'Saving…' : 'Create student' }}</button></div>
      </form>
    </div>
  </section>
</template>
