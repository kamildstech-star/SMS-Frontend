<script setup lang="ts">
import { computed, ref } from 'vue'
import { useSession } from '../../stores/session'
import RegistryField from '../registry/RegistryField.vue'
import RegistryDialog from '../registry/RegistryDialog.vue'
import FeeFeedback from './FeeFeedback.vue'
import FeePager from './FeePager.vue'
import { feeWrite, type FeeShift } from './api'
import { labelOf, pkr, positivePaisa } from './model'
import { useFeeList, useWrite } from './state'

const props=withDefaults(defineProps<{mode?:'cashier'|'report';disabled?:boolean}>(),{mode:'cashier'})
const emit=defineEmits<{updated:[]}>()
const session=useSession()
const mayCollect=computed(()=>session.can('fees.collect'))
const mayReconcile=computed(()=>session.can('fees.reconcile'))
const mayOpen=computed(()=>mayCollect.value&&props.mode==='cashier')
const day=ref('')
const filteredDay=ref('')
const shifts=useFeeList<FeeShift>('/fees/shifts',()=>props.mode==='cashier'?{own:1,status:'open'}:{date:filteredDay.value,...(!mayReconcile.value?{own:1}:{})},()=>mayCollect.value||mayReconcile.value)
const form=useWrite()
const opening=ref('')
const counted=ref('')
const reason=ref('')
const selected=ref<FeeShift>()
function filter() { filteredDay.value=day.value; shifts.first() }
function openShift() {
  void form.run(async()=>{
    await feeWrite('/fees/shifts',{opening_paisa:positivePaisa(opening.value,'Opening cash',true)})
    opening.value=''; void shifts.load(); emit('updated')
    return 'Cash shift opened.'
  })
}
function closeOffer(row:FeeShift) { form.clear(); selected.value=row; counted.value=''; reason.value='' }
function closeShift() {
  const row=selected.value
  if(!row) return
  void form.run(async()=>{
    const count=positivePaisa(counted.value,'Counted cash',true)
    if(count!==row.expected_paisa && !reason.value.trim()) throw new Error('Enter a reason for the cash variance.')
    await feeWrite('/fees/shifts/'+row.id+'/close',{counted_paisa:count,...(reason.value.trim()?{reason:reason.value.trim()}:{})})
    selected.value=undefined
    void shifts.load(); emit('updated')
    return 'Cash shift reconciled and closed.'
  })
}
function canClose(row:FeeShift) {
  return row.status==='open' && (mayReconcile.value || mayCollect.value&&row.cashier_id===session.user?.id)
}
</script>
<template>
  <section v-if="mayCollect||mayReconcile" class="panel fee-panel fee-stack" aria-label="Cashier shifts">
    <header><h2>{{ mode==='cashier'?'My cash shift':'Cashier reconciliation' }}</h2><p class="fee-note">Cash payments and cash refunds are tracked by shift. Count the drawer before closing.</p></header>
    <FeeFeedback :error="shifts.error.value" retry @retry="shifts.load" />
    <FeeFeedback v-if="!selected" :error="form.error.value" :success="form.success.value" />
    <form v-if="mode==='report'" class="fee-toolbar" @submit.prevent="filter">
      <RegistryField id="cashier-shift-date" v-model="day" label="Shift business date" type="date" field="date" />
      <button type="submit" class="btn btn-secondary">Filter shifts</button>
    </form>
    <form v-if="mayOpen && shifts.value.value && !shifts.value.value.data.length" class="fee-toolbar" @submit.prevent="openShift">
      <RegistryField id="cashier-shift-opening" v-model="opening" label="Opening cash (PKR)" field="opening_paisa" :max="14" required :readonly="form.busy.value || disabled" />
      <button class="btn btn-primary" type="submit" :disabled="form.busy.value || disabled">Open cash shift</button>
    </form>
    <p v-if="shifts.busy.value" class="fee-note" role="status">Loading shifts…</p>
    <p v-else-if="shifts.value.value && !shifts.value.value.data.length" class="fee-note">No shifts in this view.</p>
    <div v-else-if="shifts.value.value" class="fee-scroll" role="region" tabindex="0" aria-label="Cash shifts">
      <table class="fee-table">
        <thead><tr><th scope="col">Cashier and date</th><th scope="col">Opening</th><th scope="col">Collected</th><th scope="col">Cash refunds / corrections</th><th scope="col">Expected</th><th scope="col">Counted and variance</th><th scope="col">Status</th></tr></thead>
        <tbody>
          <tr v-for="row in shifts.value.value.data" :key="row.id">
            <td>{{ row.cashier_name || 'Cashier #'+row.cashier_id }}<br /><span class="fee-note">{{ row.business_date }}</span></td>
            <td class="money">{{ pkr(row.opening_paisa) }}</td><td class="money">{{ pkr(row.cash_collected_paisa) }}</td>
            <td class="money">{{ pkr(row.cash_refunded_paisa) }}<br />{{ pkr(row.cash_corrected_paisa) }}</td><td class="money">{{ pkr(row.expected_paisa) }}</td>
            <td class="money">{{ pkr(row.counted_paisa) }}<br />{{ pkr(row.variance_paisa) }}</td>
            <td>{{ labelOf(row.status) }}<br /><button v-if="canClose(row)" class="text-link" type="button" :disabled="disabled||form.busy.value" @click="closeOffer(row)">Reconcile and close</button></td>
          </tr>
        </tbody>
      </table>
    </div>
    <FeePager v-model="shifts.page.value" :meta="shifts.value.value?.meta" />
    <RegistryDialog :open="Boolean(selected)" title="Reconcile cash drawer" :busy="form.busy.value" @close="selected=undefined;form.clear()">
      <form v-if="selected" class="fee-stack" @submit.prevent="closeShift">
        <FeeFeedback :error="form.error.value" />
        <p class="fee-note">Expected cash for {{ selected.business_date }}: <strong>{{ pkr(selected.expected_paisa) }}</strong>. Closing posts the counted amount and cannot be edited.</p>
        <RegistryField id="shift-counted" v-model="counted" label="Counted cash (PKR)" field="counted_paisa" :max="14" required />
        <RegistryField id="shift-close-reason" v-model="reason" label="Variance reason" field="reason" type="textarea" :max="500" hint="Required when counted cash differs from expected." />
        <div><button class="btn btn-primary" type="submit" :disabled="form.busy.value">Confirm cash closing</button></div>
      </form>
    </RegistryDialog>
  </section>
</template>
