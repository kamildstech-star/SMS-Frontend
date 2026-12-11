<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useSession } from '../../stores/session'
import RegistryField from '../registry/RegistryField.vue'
import FeeFeedback from './FeeFeedback.vue'
import FeePager from './FeePager.vue'
import FeeSelect from './FeeSelect.vue'
import FeeStudentPicker from './FeeStudentPicker.vue'
import { feeGet, feeList, feeWrite, type FeeAssignment, type FeeAwardKind, type FeeConcession, type FeeOptions, type FeePlan, type FeeStudent } from './api'
import { pkr, positivePaisa, validId } from './model'
import { useFeeList, useRead, useWrite } from './state'

const session=useSession()
const canConfigure=computed(()=>session.can('fees.configure'))
const student=ref<FeeStudent|null>(null)
const enrollmentId=ref('')
const context=useRead<FeeOptions>(s=>feeGet('/fees/options',{student_id:student.value!.id},s),false)
const enrollmentOptions=computed(()=>(context.value.value?.enrollments||[]).map(e=>({value:String(e.id),label:[e.year_name||('Year '+e.year_id),e.class_name,e.section_name].filter(Boolean).join(' · ')})))
const enrollment=computed(()=>context.value.value?.enrollments.find(e=>String(e.id)===enrollmentId.value))
const plans=useRead<FeePlan[]>(async signal=>{
  const result:FeePlan[]=[]
  let page=1
  let last=1
  do {
    const next=await feeList<FeePlan>('/fee-structures',{year_id:enrollment.value!.year_id,page,per_page:100},signal)
    result.push(...next.data)
    last=next.meta.last_page
  } while (++page<=last)
  return result
},false)
const planOptions=computed(()=>(plans.value.value || []).map(p=>({value:String(p.id),label:p.name+' · '+p.starts_on})))
const assignment=useFeeList<FeeAssignment>('/fee-assignments',()=>({enrollment_id:enrollmentId.value}),()=>validId(enrollmentId.value))
const concession=useFeeList<FeeConcession>('/fee-concessions',()=>({enrollment_id:enrollmentId.value}),()=>validId(enrollmentId.value))
const assignForm=useWrite()
const concessionForm=useWrite()
const planId=ref('')
const assignmentStart=ref('')
const concessionStart=ref('')
const concessionEnd=ref('')
const concessionAmount=ref('')
const concessionKind=ref<FeeAwardKind>('concession')
const concessionReason=ref('')
watch(student,()=>{
  enrollmentId.value=''; context.reset()
  if (student.value) void context.load()
})
watch(enrollmentId,()=>{
  planId.value=''; assignmentStart.value=''; concessionStart.value=''; concessionEnd.value=''; concessionAmount.value=''; concessionReason.value=''; concessionKind.value='concession'
  assignForm.clear(); concessionForm.clear()
  plans.reset()
  if (enrollment.value) void plans.load()
  assignment.first(); concession.first()
})
function planLabel(id:number) { return plans.value.value?.find(p=>p.id===id)?.name || 'Revision #'+id }
function assign() {
  const id=enrollmentId.value
  void assignForm.run(async()=>{
    if (!validId(id)||!validId(planId.value)) throw new Error('Choose an enrollment and a fee structure.')
    await feeWrite('/fee-assignments',{enrollment_id:Number(id),fee_structure_id:Number(planId.value),starts_on:assignmentStart.value})
    planId.value=''; assignmentStart.value=''
    void assignment.load()
    return 'Student fee assignment saved.'
  })
}
function grantConcession() {
  const id=enrollmentId.value
  void concessionForm.run(async()=>{
    if (!validId(id)) throw new Error('Choose an enrollment.')
    const kind=concessionKind.value
    if (kind!=='concession'&&kind!=='scholarship') throw new Error('Choose an award kind.')
    await feeWrite('/fee-concessions',{kind,enrollment_id:Number(id),starts_on:concessionStart.value,...(concessionEnd.value ? {ends_on:concessionEnd.value}:{}),amount_paisa:positivePaisa(concessionAmount.value,'Monthly award'),reason:concessionReason.value.trim()})
    concessionStart.value=''; concessionEnd.value=''; concessionAmount.value=''; concessionReason.value=''; concessionKind.value='concession'
    void concession.load()
    return kind==='scholarship'?'Student scholarship saved.':'Student concession saved.'
  })
}
const locked=computed(()=>assignForm.busy.value||concessionForm.busy.value)
</script>
<template>
  <div class="fee-stack">
    <section class="panel fee-panel fee-stack">
      <header><h2>Student fee assignments &amp; awards</h2><p class="fee-note">Use the student’s annual enrollment. Changes apply to future issues from the effective date, not to posted charges.</p></header>
      <FeeStudentPicker v-model="student" id="student-fee" :disabled="locked" />
      <FeeFeedback :error="context.error.value" retry @retry="context.load" />
      <p v-if="student && context.busy.value" class="fee-note" role="status">Loading enrollments…</p>
      <FeeSelect v-if="student && enrollmentOptions.length" id="fee-enrollment" v-model="enrollmentId" label="Enrollment" :options="enrollmentOptions" :disabled="locked" />
      <p v-else-if="student && context.value.value" class="fee-empty">No annual enrollments are available for this student.</p>
    </section>
    <div v-if="enrollmentId" class="fee-panels">
      <section class="panel fee-panel fee-stack" aria-labelledby="fee-assignment-label">
        <h2 id="fee-assignment-label">Fee structure overrides</h2>
        <FeeFeedback :error="assignForm.error.value" :success="assignForm.success.value" />
        <FeeFeedback :error="plans.error.value" retry @retry="plans.load" />
        <form v-if="canConfigure" class="fee-stack" @submit.prevent="assign">
          <FeeSelect id="fee-student-plan" v-model="planId" label="Approved structure" field="fee_structure_id" :options="planOptions" :error="assignForm.error.value" :disabled="locked" required />
          <RegistryField id="fee-student-plan-start" v-model="assignmentStart" label="Effective from" field="starts_on" type="date" :error="assignForm.error.value" :readonly="locked" required />
          <div><button type="submit" class="btn btn-primary" :disabled="locked || !planOptions.length">Save assignment</button></div>
        </form>
        <FeeFeedback :error="assignment.error.value" retry @retry="assignment.load" />
        <p v-if="assignment.busy.value" class="fee-note" role="status">Loading assignments…</p>
        <p v-else-if="assignment.value.value && !assignment.value.value.data.length" class="fee-empty">No overrides. The effective class plan applies.</p>
        <ul v-else-if="assignment.value.value" class="registry-history"><li v-for="row in assignment.value.value.data" :key="row.id"><strong>{{ row.structure_name || planLabel(row.fee_structure_id) }}</strong><p class="fee-note">From {{ row.starts_on }}</p></li></ul>
        <FeePager v-model="assignment.page.value" :meta="assignment.value.value?.meta" />
      </section>
      <section class="panel fee-panel fee-stack" aria-labelledby="fee-concession-label">
        <h2 id="fee-concession-label">Monthly concessions &amp; scholarships</h2>
        <p class="fee-note">Record an approved fixed award. Only the latest applicable award applies; amounts do not stack.</p>
        <FeeFeedback :error="concessionForm.error.value" :success="concessionForm.success.value" />
        <form v-if="canConfigure" class="fee-fields" @submit.prevent="grantConcession">
          <FeeSelect id="fee-concession-kind" v-model="concessionKind" label="Award kind" field="kind" :options="[{value:'concession',label:'Concession'},{value:'scholarship',label:'Scholarship'}]" :disabled="locked" required />
          <RegistryField id="fee-concession-start" v-model="concessionStart" label="Effective from" field="starts_on" type="date" :error="concessionForm.error.value" :readonly="locked" required />
          <RegistryField id="fee-concession-end" v-model="concessionEnd" label="Ends before" hint="Optional, exclusive end date." field="ends_on" type="date" :error="concessionForm.error.value" :readonly="locked" />
          <RegistryField id="fee-concession-amount" v-model="concessionAmount" label="Monthly award (PKR)" field="amount_paisa" :error="concessionForm.error.value" :readonly="locked" :max="14" required class="fee-wide" />
          <RegistryField id="fee-concession-reason" v-model="concessionReason" label="Reason" field="reason" :error="concessionForm.error.value" :readonly="locked" type="textarea" :max="500" required class="fee-wide" />
          <div class="fee-wide"><button type="submit" class="btn btn-primary" :disabled="locked">Save award</button></div>
        </form>
        <FeeFeedback :error="concession.error.value" retry @retry="concession.load" />
        <p v-if="concession.busy.value" class="fee-note" role="status">Loading awards…</p>
        <p v-else-if="concession.value.value && !concession.value.value.data.length" class="fee-empty">No awards recorded.</p>
        <ul v-else-if="concession.value.value" class="registry-history">
          <li v-for="row in concession.value.value.data" :key="row.id"><strong>{{ row.kind==='scholarship'?'Scholarship':'Concession' }} · {{ pkr(row.amount_paisa) }}</strong><p class="fee-note">From {{ row.starts_on }}{{ row.ends_on ? ' to before '+row.ends_on:'' }}</p><p v-if="row.reason">{{ row.reason }}</p></li>
        </ul>
        <FeePager v-model="concession.page.value" :meta="concession.value.value?.meta" />
      </section>
    </div>
  </div>
</template>
