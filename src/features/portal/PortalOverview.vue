<script setup lang="ts">
import {computed,onBeforeUnmount,onMounted,ref} from 'vue'
import Alert from '../../components/Alert.vue'
import {useAttendanceRead} from '../attendance/state'
import {pkr} from '../fees/model'
import {childRecord,portalError,reportCard} from './api'
import type {ChildRecord} from './contracts'
const props=defineProps<{child:number}>()
const records=useAttendanceRead<ChildRecord>()
const data=computed(()=>records.value.value)
const failure=ref(''), downloading=ref<number>()
let pending:AbortController|undefined
function load(){failure.value='';pending?.abort();downloading.value=undefined;return records.load(signal=>childRecord(props.child,signal))}
onMounted(load)
onBeforeUnmount(()=>pending?.abort())
function decimal(hundredths:number|null){return typeof hundredths==='number'?(hundredths/100).toFixed(2):'—'}
async function getCard(exam:number,revision:number) {
 if (downloading.value!==undefined) return
 const ctrl=new AbortController();pending=ctrl;downloading.value=exam;failure.value=''
 try{await reportCard(props.child,exam,revision,ctrl.signal)}
 catch(error){if(!ctrl.signal.aborted)failure.value=portalError(error)}
 finally{if(!ctrl.signal.aborted)downloading.value=undefined}
}
</script>
<template>
  <p v-if="records.busy.value" role="status">Loading this student’s school records…</p>
  <Alert v-if="records.error.value">{{ portalError(records.error.value) }} <button class="text-link" type="button" @click="load">Retry student records</button></Alert>
  <template v-if="data">
    <section class="panel portal-panel" aria-labelledby="portal-attendance">
      <h2 id="portal-attendance">Recorded attendance</h2>
      <p class="portal-muted">{{ data.attendance.from }} to {{ data.attendance.to }}. Days without an official record are not counted.</p>
      <dl class="portal-grid">
        <div v-for="stat in [{label:'Recorded days',value:data.attendance.recorded},{label:'Present',value:data.attendance.present},{label:'Absent',value:data.attendance.absent},{label:'Late',value:data.attendance.late},{label:'Leave',value:data.attendance.leave}]" :key="stat.label" class="portal-stat"><dt>{{ stat.label }}</dt><dd>{{ stat.value }}</dd></div>
      </dl>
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
      <ul v-else class="portal-list"><li v-for="row in data.fees.invoices" :key="row.id"><strong>{{ row.invoice_no }} · {{ row.month }}</strong><p>Due {{ row.due_on }} · Balance {{ pkr(row.balance_paisa) }}</p></li></ul>
    </section>
    <section class="panel portal-panel" aria-label="Published exam results">
      <h2>Published results</h2><Alert v-if="failure">{{ failure }}</Alert>
      <p v-if="!data.results.length" class="portal-empty">No published results are available.</p>
      <ul v-else class="portal-list"><li v-for="row in data.results" :key="row.exam_id">
        <div class="portal-flex portal-between"><h3>{{ row.name }}</h3><button type="button" class="btn btn-secondary btn-small" :disabled="downloading!==undefined" @click="getCard(row.exam_id,row.revision)">{{ downloading===row.exam_id?'Downloading…':'Download report card' }}</button></div>
        <p>{{ decimal(row.earned_hundredths) }} / {{ decimal(row.max_hundredths) }} · {{ row.percent_basis_points===null?'Not assessed':decimal(row.percent_basis_points)+'%' }}<template v-if="row.grade"> · Grade {{ row.grade }}</template> · Published revision {{ row.revision }}</p>
      </li></ul>
    </section>
  </template>
</template>
