<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, shallowRef } from 'vue'
import { useSession } from '../../stores/session'
import type { Capability } from '../../services/contracts'
import Alert from '../../components/Alert.vue'
import { schoolOptions, writeRecord } from './api'
import { canAddEnrollment, canExitEnrollment, completeScope, dateLabel, nextDate, scopeDraft, statusName } from './model'
import type { Enrollment, Options, Placement, StudentDetail } from './model'
import RegistryDialog from './RegistryDialog.vue'
import RegistryError from './RegistryError.vue'
import RegistryField from './RegistryField.vue'
import ScopeFields from './ScopeFields.vue'
type Action = 'enrollments'|'transfers'|'withdraw'|'graduate'
const actions:Record<Action,{title:string;text:string;perm:Capability}> = {
  enrollments:{title:'Add enrollment',text:'Create a dated enrollment and its first placement. Previous enrollment records will stay in history.',perm:'enrollments.manage'},
  transfers:{title:'Transfer student',text:'End the current placement and create a new placement in the same academic year. Historical references stay with the original placement.',perm:'enrollments.transfer'},
  withdraw:{title:'Withdraw student',text:'Close this enrollment and record a withdrawal. The profile and history will remain available.',perm:'enrollments.withdraw'},
  graduate:{title:'Record graduation',text:'Close this enrollment and record graduation. This does not generate a certificate or change past results.',perm:'enrollments.graduate'},
}
const props=defineProps<{student:StudentDetail}>()
const emit=defineEmits<{updated:[StudentDetail]}>()
const session=useSession()
const mode=ref<Action>()
const old=shallowRef<{enrollment:Enrollment;placement:Placement}>()
const draft=ref(scopeDraft())
const effective=ref('')
const reason=ref('')
const choices=shallowRef<Options>()
const loadBusy=ref(false)
const loadError=shallowRef<unknown>()
const actionError=shallowRef<unknown>()
const saving=ref(false)
const notice=ref('')
let optionRequest:AbortController|undefined
const isScope=computed(() => mode.value === 'enrollments' || mode.value === 'transfers')
const closedYear=computed(() => old.value && choices.value?.years.find(y => y.id===old.value?.enrollment.year_id)?.status === 'closed')
function openPlacement(enrollment:Enrollment) {
  return enrollment.status === 'active' ? [...enrollment.placements].reverse().find(p => !p.ends_on) : undefined
}
function hasPermission(action:Action) { return session.can(actions[action].perm) }
function canOperate(enrollment:Enrollment,action:Action) {
  return hasPermission(action) && !!openPlacement(enrollment) && enrollment.year_status !== 'closed'
    && (action === 'transfers' || canExitEnrollment(enrollment,props.student.enrollments))
}
async function options() {
  optionRequest?.abort()
  const next=new AbortController()
  optionRequest=next; loadBusy.value=true; loadError.value=undefined
  try { const loaded=await schoolOptions(next.signal); if (!next.signal.aborted) choices.value=loaded }
  catch (failure) { if (!next.signal.aborted) loadError.value=failure }
  finally { if (!next.signal.aborted) loadBusy.value=false }
}
function open(action:Action,enrollment?:Enrollment) {
  if (saving.value || !hasPermission(action)) return
  const placement=enrollment && openPlacement(enrollment)
  if (action !== 'enrollments' && (!placement || !enrollment || !canOperate(enrollment,action))) return
  mode.value=action
  old.value=enrollment && placement ? {enrollment,placement} : undefined
  draft.value=scopeDraft({year_id:enrollment?.year_id ?? null})
  effective.value=''; reason.value=''; actionError.value=undefined
  void options()
}
onBeforeUnmount(() => optionRequest?.abort())
async function submit(event:SubmitEvent) {
  const action=mode.value,previous=old.value
  if (!action || !hasPermission(action) || saving.value || loadBusy.value || loadError.value || closedYear.value) return
  if (isScope.value && !completeScope(draft.value)) return
  if (action!=='enrollments' && !previous) return
  const form=event.currentTarget as HTMLFormElement
  saving.value=true; actionError.value=undefined
  try {
    const original = previous ? {enrollment_id:previous.enrollment.id,from_placement_id:previous.placement.id,reason:reason.value.trim()} : {}
    const payload = action === 'enrollments' ? {...draft.value}
      : action === 'transfers' ? {...original,year_class_id:draft.value.year_class_id,section_id:draft.value.section_id,starts_on:draft.value.starts_on}
      : {...original,starts_on:effective.value}
    const saved=await writeRecord<StudentDetail>('/students/'+props.student.id+'/'+action,payload)
    mode.value=undefined; notice.value=({enrollments:'Enrollment saved.',transfers:'Transfer recorded.',withdraw:'Withdrawal recorded.',graduate:'Graduation recorded.'})[action]
    emit('updated',saved)
  } catch (failure) {
    actionError.value=failure
    await nextTick()
    form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  } finally { saving.value=false }
}
</script>
<template>
  <Alert v-if="notice" kind="success" class="mb-4">{{ notice }}</Alert>
  <section class="panel" aria-labelledby="enrollment-title">
    <div class="panel-heading registry-actions">
      <div class="mr-auto"><h2 id="enrollment-title">Enrollment history</h2><p>Placements and transfers are tied to their original academic years.</p></div>
      <button v-if="hasPermission('enrollments') && canAddEnrollment(student.status)" class="btn btn-primary" type="button" @click="open('enrollments')">Add enrollment</button>
    </div>
    <div v-if="!student.enrollments?.length" class="empty-state compact"><h3>No enrollments yet</h3><p>Create an enrollment when the student is ready to join a class and section.</p></div>
    <div v-else class="panel-content registry-section">
      <article v-for="item in student.enrollments" :key="item.id" class="panel panel-content">
        <div class="registry-actions"><h3 class="font-bold mr-auto">{{ item.year_name || 'Academic year #'+item.year_id }}</h3><span class="pill" :class="item.status === 'active' ? 'pill-active':'pill-muted'">{{ statusName(item.status) }}</span><span v-if="item.year_status==='closed'" class="pill pill-muted">Closed academic year</span></div>
        <p class="registry-note mt-1">Enrollment: {{ dateLabel(item.starts_on) }} to {{ item.ends_on ? dateLabel(item.ends_on) : 'not ended' }}</p>
        <ul v-if="item.placements?.length" class="registry-history" aria-label="Placements">
          <li v-for="placement in item.placements" :key="placement.id"><strong>{{ placement.class_name }} · {{ placement.section_name }}</strong><p class="registry-note">{{ dateLabel(placement.starts_on) }} to {{ placement.ends_on ? dateLabel(placement.ends_on) : 'not ended' }}</p></li>
        </ul>
        <template v-if="item.transfers?.length">
          <h4 class="font-semibold text-sm mt-4">Transfers</h4>
          <ul class="registry-history">
            <li v-for="transfer in item.transfers" :key="transfer.id">
              <strong>{{ dateLabel(transfer.starts_on || transfer.effective_on) }}</strong>
              <span v-if="transfer.from_class_name || transfer.to_class_name"> · {{ transfer.from_class_name }} {{ transfer.from_section_name }} → {{ transfer.to_class_name }} {{ transfer.to_section_name }}</span>
              <p v-if="transfer.reason" class="registry-note">{{ transfer.reason }}</p>
            </li>
          </ul>
        </template>
        <div v-if="openPlacement(item)" class="registry-actions mt-3">
          <button v-if="canOperate(item,'transfers')" type="button" class="btn btn-secondary" @click="open('transfers',item)">Transfer student</button>
          <button v-if="canOperate(item,'withdraw')" type="button" class="btn btn-secondary" @click="open('withdraw',item)">Withdraw</button>
          <button v-if="canOperate(item,'graduate')" type="button" class="btn btn-secondary" @click="open('graduate',item)">Record graduation</button>
        </div>
      </article>
    </div>
  </section>
  <section v-if="student.status_history?.length" class="panel mt-4" aria-labelledby="status-history-title">
    <header class="panel-heading"><h2 id="status-history-title">Status history</h2></header>
    <ul class="panel-content registry-history">
      <li v-for="event in student.status_history" :key="event.id">
        <strong>{{ statusName(event.to_status || event.status) }}</strong> · {{ dateLabel(event.effective_on || event.starts_on || event.created_at) }}
        <p v-if="event.reason" class="registry-note">{{ event.reason }}</p>
      </li>
    </ul>
  </section>
  <RegistryDialog :open="!!mode" :title="mode ? actions[mode].title : ''" :busy="saving" @close="mode=undefined">
    <form v-if="mode" class="form-stack" @submit.prevent="submit">
      <p>{{ actions[mode].text }}</p>
      <p v-if="old" class="registry-pinned">{{ old.enrollment.year_name }} · {{ old.placement.class_name }} · {{ old.placement.section_name }}</p>
      <RegistryError :error="actionError" fallback="The enrollment change could not be saved. Your entries are still here." />
      <p v-if="loadBusy" role="status">Loading academic choices…</p>
      <RegistryError :error="loadError" fallback="Academic choices could not be loaded." retry @retry="options"/>
      <Alert v-if="closedYear" kind="info">This academic year is closed. Its enrollment history is read-only.</Alert>
      <ScopeFields v-if="isScope && choices && !loadBusy && !closedYear" v-model="draft" :options="choices" :pinned="mode === 'transfers'" :transfer="mode === 'transfers'" prefix="enrollment-scope" :disabled="saving" :min-date="old ? nextDate(old.placement.starts_on) : undefined" :error="actionError" />
      <RegistryField v-if="!isScope && !closedYear" v-model="effective" id="enrollment-effective" label="Effective date" field="starts_on" type="date" required :min="old ? nextDate(old.placement.starts_on) : undefined" :error="actionError" />
      <RegistryField v-if="mode !== 'enrollments' && !closedYear" v-model="reason" id="enrollment-reason" label="Reason" field="reason" type="textarea" :max="1000" required :error="actionError" />
      <div class="form-actions"><button type="button" class="btn btn-secondary" :disabled="saving" @click="mode=undefined">Cancel</button><button type="submit" class="btn btn-primary" :disabled="saving || loadBusy || !!loadError || !!closedYear">{{ saving ? 'Saving…' : actions[mode].title }}</button></div>
    </form>
  </RegistryDialog>
</template>
