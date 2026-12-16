<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import Alert from '../../components/Alert.vue'
import Field from '../../components/Field.vue'
import { api, ApiError } from '../../services/request'
import { useAttendanceRead } from '../attendance/state'
import { get, message } from './common'
import { displayHundredths, verifiedPdfPath } from './model'
import type { ResultHistory, ResultSet } from './contracts'

const props=defineProps<{examId?:number;studentId?:number}>()
const lookup=useAttendanceRead<ResultSet|ResultHistory[]>()
const report=computed(()=>Array.isArray(lookup.value.value)?undefined:lookup.value.value)
const history=computed(()=>Array.isArray(lookup.value.value)?lookup.value.value:undefined)
const filter=ref('')
const filtered=computed(()=>report.value?.results?.filter(x=>[x.name,x.admission_no].some(y=>y.toLowerCase().includes(filter.value.toLowerCase().trim())))??[])
const pdfError=ref('')
const downloading=ref(false)
let request:AbortController|undefined
function load(){
  request?.abort();pdfError.value='';downloading.value=false;filter.value=''
  const path=props.studentId?'/students/'+props.studentId+'/results':'/exams/'+props.examId+'/results'
  void lookup.load(signal=>get(path,{},signal))
}
watch(()=>[props.examId,props.studentId],load,{immediate:true})
onBeforeUnmount(()=>request?.abort())
function pct(value:number|null){return value==null?'—':displayHundredths(value)+'%'}
async function pdf(exam:number, student:number, revision?:number){
  if(downloading.value)return
  pdfError.value='';downloading.value=true;request=new AbortController()
  const active=request
  try{
    const suffix=revision?'?revision='+encodeURIComponent(String(revision)):''
    const file=await api<Blob>(verifiedPdfPath(exam,student)+suffix,'GET',undefined,{signal:active.signal,download:true})
    if(active.signal.aborted)return
    if(file.type!=='application/pdf')throw new ApiError(502,'The response is not a PDF report card.')
    const url=URL.createObjectURL(file)
    const link=document.createElement('a')
    link.href=url;link.download='report-card-'+exam+'-'+student+'.pdf'
    link.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
  }catch(e){if(!active.signal.aborted)pdfError.value=message(e)}
  finally{if(!active.signal.aborted)downloading.value=false}
}
</script>
<template>
  <section class="panel exam-panel" aria-labelledby="result-title">
    <div class="exam-flex exam-head"><h2 id="result-title">{{ studentId?'Published student results':'Published results' }}</h2><button v-if="studentId" type="button" class="btn btn-secondary" @click="load">Refresh history</button></div>
    <p v-if="lookup.busy.value" role="status">Loading results…</p>
    <Alert v-if="lookup.error.value">{{ message(lookup.error.value) }} <button type="button" class="text-link" @click="load">Retry</button></Alert>
    <Alert v-if="pdfError">{{ pdfError }}</Alert>
    <template v-if="history">
      <p v-if="!history.length" class="exam-muted">No published report cards are available for this pupil.</p>
      <ul v-else class="exam-list">
        <li v-for="item in history" :key="item.exam.id+':'+item.exam.published_revision" class="exam-item exam-stack">
          <div class="exam-flex exam-head"><div><h3>{{ item.exam.name }}</h3><p>{{ item.result.name }} · {{ item.result.admission_no }}</p><p class="exam-muted">{{ item.exam.year_name }} · {{ item.exam.class_name }} · {{ item.exam.section_name }}</p></div><button type="button" class="btn btn-secondary" :disabled="downloading" @click="pdf(item.exam.id,item.result.student_id,item.exam.published_revision)">Download PDF</button></div>
          <p>{{ displayHundredths(item.result.earned_hundredths) }} / {{ displayHundredths(item.result.max_hundredths) }} · {{ pct(item.result.percentage_basis_points) }} · {{ item.result.grade ?? item.result.outcome.replace('_',' ') }}</p>
        </li>
      </ul>
    </template>
    <template v-if="report">
      <Field label="Filter results" for-id="result-search"><input id="result-search" v-model="filter" type="search" placeholder="Name or admission number" /></Field>
      <p v-if="!filtered.length" class="exam-muted">No published results match the filter.</p>
      <ul v-else class="exam-list">
        <li v-for="item in filtered" :key="item.student_id" class="exam-item exam-stack">
          <div class="exam-flex exam-head"><div><h3>{{ item.name }}</h3><p class="exam-muted">{{ item.admission_no }} · {{ item.outcome.replace('_',' ') }}<template v-if="item.grade"> · Grade {{ item.grade }}</template></p></div><button type="button" class="btn btn-secondary btn-small" :disabled="downloading" :aria-label="'Download report card for '+item.admission_no" @click="pdf(report!.exam.id,item.student_id,report!.exam.published_revision)">Download PDF</button></div>
          <p>{{ displayHundredths(item.earned_hundredths) }} / {{ displayHundredths(item.max_hundredths) }} · {{ pct(item.percentage_basis_points) }}</p>
          <details v-if="item.subjects?.length"><summary>Subject breakdown</summary><ul class="exam-list"><li v-for="subject in item.subjects" :key="subject.exam_subject_id">{{ subject.name }} · {{ subject.status==='scored'?displayHundredths(subject.score_hundredths)+' / '+displayHundredths(subject.max_hundredths):subject.status }}</li></ul></details>
        </li>
      </ul>
      <h3>Subject performance</h3>
      <div class="exam-scroll" role="region" aria-label="Subject performance" tabindex="0">
        <table class="exam-table"><thead><tr><th scope="col">Subject</th><th scope="col">Scored</th><th scope="col">Absent</th><th scope="col">Exempt</th><th scope="col">Average</th></tr></thead>
        <tbody><tr v-for="subject in report.performance" :key="subject.exam_subject_id"><th scope="row">{{ subject.name }}</th><td>{{ subject.scored }}</td><td>{{ subject.absent }}</td><td>{{ subject.exempt }}</td><td>{{ pct(subject.average_basis_points) }}</td></tr></tbody></table>
      </div>
    </template>
  </section>
</template>
