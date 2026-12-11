<script setup lang="ts">
import { computed, nextTick, reactive, ref, shallowRef } from 'vue'
import { useSession } from '../../stores/session'
import Field from '../../components/Field.vue'
import Alert from '../../components/Alert.vue'
import { saveGuardianLink, writeRecord } from './api'
import { dateLabel, statusName } from './model'
import type { Guardian, GuardianLink, StudentDetail } from './model'
import GuardianPicker from './GuardianPicker.vue'
import RegistryDialog from './RegistryDialog.vue'
import RegistryField from './RegistryField.vue'
import RegistryError from './RegistryError.vue'
const props = defineProps<{student:StudentDetail}>()
const emit = defineEmits<{refresh:[]}>()
const session=useSession()
const canManage=computed(() => session.can('guardians.view') && session.can('guardians.links.manage'))
const canVerify=computed(() => session.can('guardians.view') && session.can('guardians.links.verify'))
const modal=ref<'link'|'edit'|'verify'|'revoke'>()
const selected=shallowRef<GuardianLink>()
const picked=shallowRef<Guardian>()
const draft=reactive({relationship:'',notes:'',is_primary:false,can_pick_up:false,method:'school_record',reason:''})
const busy=ref(false)
const error=shallowRef<unknown>()
const note=ref('')
function open(action:NonNullable<typeof modal.value>,row?:GuardianLink) {
  selected.value=row
  picked.value=undefined
  Object.assign(draft,{relationship:row?.relationship || '',notes:row?.notes || '',is_primary:row?.is_primary || false,can_pick_up:row?.can_pick_up || false,method:'school_record',reason:''})
  error.value=undefined; modal.value=action
}
const canSetPickup=computed(() => canManage.value && canVerify.value && modal.value === 'edit' && selected.value?.verification_status === 'verified')
const title=computed(() => ({link:'Link guardian',edit:'Edit relationship',verify:'Verify relationship',revoke:'Revoke verification'}[modal.value || 'link']))
async function submit(event:SubmitEvent) {
  const mode=modal.value, link=selected.value
  if (!mode || busy.value) return
  if ((mode === 'link' || mode === 'edit') ? !canManage.value : !canVerify.value) return
  if (mode === 'link' ? !picked.value : !link) return
  const form=event.currentTarget as HTMLFormElement
  busy.value=true; error.value=undefined
  try {
    if (mode === 'verify' || mode === 'revoke') {
      await writeRecord<GuardianLink>('/students/'+props.student.id+'/guardians/'+link!.id+'/'+mode,{
        reason:draft.reason.trim(),...(mode === 'verify' ? {method:draft.method} : {}),
      })
      note.value=mode === 'verify' ? 'Guardian relationship verified.' : 'Guardian verification revoked.'
    } else {
      await saveGuardianLink(props.student.id,{
        ...(mode === 'link' ? {guardian_id:picked.value!.id} : {}),relationship:draft.relationship.trim(),notes:draft.notes.trim() || null,
        ...(selected.value?.verification_status === 'revoked' ? {} : {is_primary:draft.is_primary}),...(canSetPickup.value ? {can_pick_up:draft.can_pick_up} : {}),
      },link?.id)
      note.value=mode === 'link' ? 'Guardian linked. Verification is separate.' : 'Relationship updated.'
    }
    modal.value=undefined; emit('refresh')
  } catch (failure) {
    error.value=failure
    await nextTick()
    form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  } finally { busy.value=false }
}
</script>
<template>
  <Alert v-if="note" kind="success" class="mb-4">{{ note }}</Alert>
  <section class="panel" aria-labelledby="guardian-links-heading">
    <header class="panel-heading registry-actions">
      <div class="mr-auto"><h2 id="guardian-links-heading">Linked guardians</h2><p>Verification records a staff decision. It does not create portal access.</p></div>
      <button v-if="canManage" class="btn btn-primary" type="button" @click="open('link')">Link guardian</button>
    </header>
    <div v-if="!student.guardians?.length" class="empty-state compact"><h3>No linked guardians</h3><p>Link an existing contact or create one in the guardian directory.</p></div>
    <div v-else class="table-wrap" tabindex="0" role="region" aria-label="Linked guardians">
      <table class="data-table registry-table">
        <thead><tr><th scope="col">Guardian</th><th scope="col">Relationship</th><th scope="col">Verification</th><th scope="col">Contact flags</th><th v-if="canManage || canVerify" scope="col">Actions</th></tr></thead>
        <tbody><tr v-for="link in student.guardians" :key="link.id">
          <td><strong>{{ link.guardian_name }}</strong></td><td>{{ link.relationship }}</td>
          <td><span class="pill registry-state" :class="link.verification_status === 'verified' ? 'pill-active':'pill-muted'">{{ statusName(link.verification_status) }}</span><p v-if="link.verified_at && link.verification_status==='verified'" class="registry-note">{{ dateLabel(link.verified_at) }}</p></td>
          <td><div class="registry-tags"><span v-if="link.is_primary" class="registry-tag">Primary contact</span><span v-if="link.verification_status === 'verified' && link.can_pick_up" class="registry-tag">Pickup allowed</span><span v-if="!link.is_primary && (link.verification_status !== 'verified' || !link.can_pick_up)" class="registry-muted">None</span></div></td>
          <td v-if="canManage || canVerify"><div class="registry-actions">
            <button v-if="canManage" type="button" class="btn btn-small btn-secondary" :aria-label="'Edit relationship with '+link.guardian_name" @click="open('edit',link)">Edit</button>
            <button v-if="canVerify && link.verification_status !== 'verified'" type="button" class="btn btn-small btn-secondary" :aria-label="'Verify '+link.guardian_name" @click="open('verify',link)">Verify</button>
            <button v-if="canVerify && link.verification_status === 'verified'" type="button" class="btn btn-small btn-secondary" :aria-label="'Revoke verification for '+link.guardian_name" @click="open('revoke',link)">Revoke verification</button>
          </div></td>
        </tr></tbody>
      </table>
    </div>
  </section>
  <RegistryDialog :open="!!modal" :title="title" :busy="busy" @close="modal=undefined">
    <RegistryError :error="error" fallback="The relationship could not be saved." />
    <form v-if="modal" class="form-stack" @submit.prevent="submit">
      <p v-if="selected" class="registry-pinned">{{ selected.guardian_name }} · {{ selected.relationship }}</p>
      <template v-if="modal === 'link' || modal === 'edit'">
        <GuardianPicker v-if="modal === 'link' && !picked" :exclude="student.guardians?.map(g => g.guardian_id)" @select="picked=$event" />
        <p v-if="picked" class="registry-pinned">{{ picked.name }} <button type="button" class="text-link ml-2" @click="picked=undefined">Choose another</button></p>
        <template v-if="modal === 'edit' || picked">
          <RegistryField v-model="draft.relationship" id="student-guardian-relationship" label="Relationship" field="relationship" required :max="48" :error="error" />
          <label v-if="selected?.verification_status !== 'revoked'" class="check-label"><input v-model="draft.is_primary" type="checkbox" />Primary contact</label>
          <label v-if="canSetPickup" class="check-label"><input v-model="draft.can_pick_up" type="checkbox" />Pickup allowed</label>
          <p v-else-if="modal === 'link' || selected?.verification_status !== 'verified'" class="registry-note">Pickup can only be authorized for a verified relationship, by authorized staff.</p>
          <RegistryField v-model="draft.notes" id="student-guardian-notes" label="Notes" field="notes" type="textarea" :max="1000" :error="error" />
        </template>
      </template>
      <template v-else>
        <p v-if="modal === 'verify'" class="registry-note">Choose the method you used and record a short reason. Do not enter ID numbers or other evidence contents here.</p>
        <p v-else class="registry-note">The verification will be revoked. The guardian link and audit history will remain.</p>
        <Field v-if="modal === 'verify'" label="Verification method" for-id="student-guardian-method" required>
          <select id="student-guardian-method" v-model="draft.method" required><option value="school_record">School record</option><option value="in_person">In person</option><option value="other">Other</option></select>
        </Field>
        <RegistryField v-model="draft.reason" id="student-guardian-reason" :label="modal === 'verify' ? 'Verification reason' : 'Revocation reason'" field="reason" required type="textarea" :max="1000" :error="error" />
      </template>
      <div class="form-actions">
        <button type="button" class="btn btn-secondary" :disabled="busy" @click="modal=undefined">Cancel</button>
        <button class="btn btn-primary" type="submit" :disabled="busy || (modal === 'link' && !picked)">{{ busy ? 'Saving…' : title }}</button>
      </div>
    </form>
  </RegistryDialog>
</template>
