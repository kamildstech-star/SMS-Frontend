<script setup lang="ts">
import {computed,onBeforeUnmount,onMounted,ref} from 'vue'
import Alert from '../../components/Alert.vue'
import Field from '../../components/Field.vue'
import ParentStripeTestPayments from '../payments/ParentStripeTestPayments.vue'
import {useAttendanceRead} from '../attendance/state'
import {pkr} from '../fees/model'
import {childAttendance,childRecord,feeDocument,portalError,reportCard} from './api'
import type {AttendanceHistory,ChildRecord} from './contracts'
const props=defineProps<{child:number;parent:boolean}>()
const records=useAttendanceRead<ChildRecord>()
const data=computed(()=>records.value.value)
const failure=ref(''), downloading=ref<string>()
const history=useAttendanceRead<AttendanceHistory>()
const month=ref('')
const selectedMonth=computed(()=>month.value||data.value?.attendance.from.slice(0,7)||'')
const attendance=computed(()=>month.value?history.value.value:data.value?.attendance)
function selectMonth(event:Event) {
 const value=(event.target as HTMLInputElement).value
 month.value=value
 if(value) void history.load(signal=>childAttendance(props.child,value,signal))
 else history.reset()
}
let pending:AbortController|undefined
function load(){failure.value='';pending?.abort();downloading.value=undefined;return records.load(signal=>childRecord(props.child,signal))}
onMounted(load)
onBeforeUnmount(()=>pending?.abort())
function decimal(hundredths:number|null){return typeof hundredths==='number'?(hundredths/100).toFixed(2):'—'}
async function getDocument(key:string, download:(signal:AbortSignal)=>Promise<void>) {
 if (downloading.value!==undefined) return
 const ctrl=new AbortController();pending=ctrl;downloading.value=key;failure.value=''
 try{await download(ctrl.signal)}
 catch(error){if(!ctrl.signal.aborted)failure.value=(key.startsWith('report:')?'report:':'')+portalError(error)}
 finally{if(!ctrl.signal.aborted)downloading.value=undefined}
}
</script>
<template>
  <p v-if="records.busy.value" role="status">Loading this student’s school records…</p>
  <Alert v-if="records.error.value">{{ portalError(records.error.value) }} <button class="text-link" type="button" @click="load">Retry student records</button></Alert>
  <template v-if="data">
    <section class="panel portal-panel" aria-labelledby="portal-attendance">
      <h2 id="portal-attendance">Attendance history</h2>
      <Field label="Attendance month" for-id="portal-attendance-month">
        <input id="portal-attendance-month" type="month" :value="selectedMonth" :max="data.attendance.from.slice(0,7)" @change="selectMonth" />
      </Field>
      <p v-if="history.busy.value" role="status">Loading attendance history…</p>
      <Alert v-if="history.error.value">{{ portalError(history.error.value) }}</Alert>
      <template v-if="attendance">
        <p class="portal-muted">{{ attendance.from }} to {{ attendance.to }}. Days without an official record are not counted.</p>
        <dl class="portal-grid">
          <div v-for="stat in [{label:'Recorded days',value:attendance.recorded},{label:'Present',value:attendance.present},{label:'Absent',value:attendance.absent},{label:'Late',value:attendance.late},{label:'Leave',value:attendance.leave}]" :key="stat.label" class="portal-stat"><dt>{{ stat.label }}</dt><dd>{{ stat.value }}</dd></div>
        </dl>
        <ul v-if="attendance.days?.length" class="portal-list" aria-label="Official attendance days">
          <li v-for="day in attendance.days" :key="day.date">{{ day.date }} · {{ day.status.charAt(0).toUpperCase()+day.status.slice(1) }}</li>
        </ul>
      </template>
    </section>
    <section class="panel portal-panel" aria-label="Student timetable">
      <h2>Timetable this school week</h2>
      <p v-if="!data.timetable.length" class="portal-empty">No teaching slots are available for this week.</p>
      <div v-else class="portal-scroll" role="region" aria-label="Weekly timetable" tabindex="0">
        <table class="portal-table"><thead><tr><th scope="col">Date</th><th scope="col">Time</th><th scope="col">Subject</th><th scope="col">Teacher</th><th scope="col">Room</th></tr></thead>
          <tbody><tr v-for="(slot,i) in data.timetable" :key="i"><td>{{ slot.date }}</td><td>{{ slot.starts_at }}–{{ slot.ends_at }}</td><th scope="row">{{ slot.subject }}</th><td>{{ slot.teacher }}</td><td>{{ slot.room }}</td></tr></tbody>
        </table>
      </div>
    </section>
    <section class="panel portal-panel" aria-label="Fee balance">
      <h2>School fees</h2><p class="portal-stat">Outstanding balance: <strong>{{ pkr(data.fees.outstanding_paisa) }}</strong></p>
      <p v-if="!data.fees.invoices.length" class="portal-empty">No invoices are available to show.</p>
      <Alert v-if="failure && !failure.startsWith('report:')">{{ failure }}</Alert>
      <template v-if="data.fees.invoices.length">
        <p class="portal-muted">Latest 24 invoices. The outstanding balance includes all billing months.</p>
        <ul class="portal-list"><li v-for="row in data.fees.invoices" :key="row.id">
          <div class="portal-flex portal-between"><strong>{{ row.invoice_no }} · {{ row.month }}</strong>
            <button type="button" class="btn btn-secondary btn-small" :disabled="downloading!==undefined"
              @click="getDocument('invoice:'+row.id, signal=>feeDocument(child,'invoice',row.id,signal))">Download invoice</button>
          </div><p>Due {{ row.due_on }} · Issued {{ pkr(row.issued_paisa) }} · Balance {{ pkr(row.balance_paisa) }}</p>
        </li></ul>
      </template>
      <ParentStripeTestPayments v-if="parent" :key="child" :child="child" />
      <h3>Recent receipts</h3>
      <p v-if="!data.fees.receipts?.length" class="portal-empty">No receipts are available to show.</p>
      <ul v-else class="portal-list"><li v-for="row in data.fees.receipts" :key="row.id">
        <div class="portal-flex portal-between"><strong>{{ row.receipt_no }}</strong>
          <button type="button" class="btn btn-secondary btn-small" :disabled="downloading!==undefined"
            @click="getDocument('receipt:'+row.id, signal=>feeDocument(child,'receipt',row.id,signal))">Download receipt</button>
        </div><p>{{ row.business_date }} · Originally received {{ pkr(row.amount_paisa) }}</p>
      </li></ul>
    </section>
    <section class="panel portal-panel" aria-label="Published exam results">
      <h2>Published results</h2><Alert v-if="failure.startsWith('report:')">{{ failure.slice(7) }}</Alert>
      <p v-if="!data.results.length" class="portal-empty">No published results are available.</p>
      <ul v-else class="portal-list"><li v-for="row in data.results" :key="row.exam_id">
        <div class="portal-flex portal-between"><h3>{{ row.name }}</h3><button type="button" class="btn btn-secondary btn-small" :disabled="downloading!==undefined" @click="getDocument('report:'+row.exam_id, signal=>reportCard(child,row.exam_id,row.revision,signal))">{{ downloading==='report:'+row.exam_id?'Downloading…':'Download report card' }}</button></div>
        <p>{{ decimal(row.earned_hundredths) }} / {{ decimal(row.max_hundredths) }} · {{ row.percent_basis_points===null?'Not assessed':decimal(row.percent_basis_points)+'%' }}<template v-if="row.grade"> · Grade {{ row.grade }}</template> · Published revision {{ row.revision }}</p>
      </li></ul>
    </section>
  </template>
</template>
