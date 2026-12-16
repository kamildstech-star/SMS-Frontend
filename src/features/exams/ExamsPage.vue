<script setup lang="ts">
import { computed, reactive, ref, shallowRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Alert from '../../components/Alert.vue'
import Field from '../../components/Field.vue'
import PageHeading from '../../components/PageHeading.vue'
import RegistryPager from '../registry/RegistryPager.vue'
import { useSession } from '../../stores/session'
import { useAttendanceRead } from '../attendance/state'
import { get, list, message, type Envelope } from './common'
import type { Exam, ExamOptions } from './contracts'
import { positiveId } from './model'
import ExamSetup from './ExamSetup.vue'
import ExamWorkspace from './ExamWorkspace.vue'
import ExamResults from './ExamResults.vue'
import '../registry/registry.css'
import './exams.css'

const route=useRoute()
const router=useRouter()
const session=useSession()
const examId=computed(()=>positiveId(route.query.exam))
const studentId=computed(()=>session.can('exams.results')&&session.can('exams.all')?positiveId(route.query.student):undefined)
const canManage=computed(()=>session.can('exams.all')&&session.can('exams.manage'))
const showSetup=ref(false)
const options=useAttendanceRead<ExamOptions>()
const catalog=shallowRef<ExamOptions>()
const exams=useAttendanceRead<Envelope<Exam[]>>()
const filters=reactive({q:'',year_id:'',section_id:'',status:''})
let applied={...filters}
const page=ref(1)
async function refreshOptions(){
  await options.load(signal=>get('/exams/options',{},signal))
  if(options.value.value)catalog.value=options.value.value
}
function refreshList(next=page.value){page.value=next;return exams.load(signal=>list('/exams',{...applied,page:next},signal))}
function applyFilter(){applied={...filters};void refreshList(1)}
function changeYear(){filters.section_id=''}
const sections=computed(()=>catalog.value?.sections.filter(x=>!filters.year_id||String(x.year_id)===filters.year_id)??[])
function open(exam:Exam){showSetup.value=false;void refreshList();void router.push({name:'exams',query:{exam:String(exam.id)}})}
watch(()=>[examId.value, studentId.value],([a,b])=>{if(!a&&!b&&!exams.value.value)void refreshList()},{immediate:true})
void refreshOptions()
</script>

<template>
  <div class="exam-stack">
    <PageHeading section="ACADEMICS" title="Exams and results" description="Set schedules, record marks, and publish approved results for authorized staff.">
      <template #actions>
        <RouterLink v-if="examId||studentId" class="btn btn-secondary" :to="{name:'exams'}">All exams</RouterLink>
        <RouterLink v-if="session.can('promotions.view')" class="btn btn-secondary" :to="{name:'promotions'}">Promotions</RouterLink>
      </template>
    </PageHeading>
    <ExamResults v-if="studentId" :key="'student:'+studentId" :student-id="studentId" />
    <ExamWorkspace v-else-if="examId" :key="'exam:'+examId" :exam-id="examId" :options="catalog" @changed="refreshList()" />
    <template v-else>
      <section class="panel exam-panel">
        <div class="exam-flex exam-head"><h2>Exam register</h2><button v-if="canManage" type="button" class="btn btn-primary" :aria-expanded="showSetup" @click="showSetup=!showSetup">{{ showSetup?'Hide setup':'Open setup' }}</button></div>
        <form class="exam-stack" @submit.prevent="applyFilter">
          <div class="exam-grid">
            <Field label="Search exams" for-id="exam-filter-name"><input id="exam-filter-name" v-model.trim="filters.q" type="search" maxlength="100" placeholder="Exam name" /></Field>
            <Field label="Filter by year" for-id="exam-filter-year"><select id="exam-filter-year" v-model="filters.year_id" @change="changeYear"><option value="">All years</option><option v-for="y in catalog?.years" :key="y.id" :value="String(y.id)">{{ y.name }}</option></select></Field>
            <Field label="Filter by section" for-id="exam-filter-section"><select id="exam-filter-section" v-model="filters.section_id"><option value="">All sections</option><option v-for="s in sections" :key="s.id" :value="String(s.id)">{{ s.class_name }} · {{ s.name }}</option></select></Field>
            <Field label="Filter by status" for-id="exam-filter-status"><select id="exam-filter-status" v-model="filters.status"><option value="">All statuses</option><option value="draft">Draft</option><option value="submitted">Submitted</option><option value="approved">Approved</option><option value="published">Published</option></select></Field>
          </div>
          <div><button class="btn btn-secondary" :disabled="exams.busy.value">Filter exams</button></div>
        </form>
        <Alert v-if="options.error.value">{{ message(options.error.value) }} <button type="button" class="text-link" @click="refreshOptions">Retry setup options</button></Alert>
      </section>
      <ExamSetup v-if="showSetup&&canManage&&catalog" :options="catalog" @created="open" @refresh="refreshOptions" />
      <section class="panel exam-panel">
        <h2>Matching exams</h2>
        <p v-if="exams.busy.value" role="status">Loading exams…</p>
        <Alert v-if="exams.error.value">{{ message(exams.error.value) }} <button type="button" class="text-link" @click="refreshList()">Retry</button></Alert>
        <p v-if="exams.value.value&&!exams.value.value.data.length" class="exam-muted">No exams match these filters.</p>
        <ul v-if="exams.value.value?.data.length" class="exam-list">
          <li v-for="e in exams.value.value.data" :key="e.id" class="exam-item exam-flex exam-head">
            <div><strong>{{ e.name }}</strong><p class="exam-muted">{{ e.year_name }} · {{ e.term_name }} · {{ e.class_name }} · {{ e.section_name }}</p><span class="exam-badge">{{ e.status }}</span></div>
            <RouterLink class="btn btn-secondary btn-small" :to="{name:'exams',query:{exam:String(e.id)}}" :aria-label="'Open exam '+e.name+' for '+e.section_name">Open exam</RouterLink>
          </li>
        </ul>
        <RegistryPager v-if="exams.value.value?.meta" :page="page" :last="exams.value.value.meta.last_page" :total="exams.value.value.meta.total" @page="refreshList" />
      </section>
    </template>
  </div>
</template>
