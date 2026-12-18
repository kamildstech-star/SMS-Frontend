<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import Alert from '../../components/Alert.vue'
import Field from '../../components/Field.vue'
import { useSession } from '../../stores/session'
import { api } from '../../services/request'
import type { Page } from '../../services/contracts'
import RecordPages from '../hr/RecordPages.vue'
import RecordState from '../hr/RecordState.vue'
import { query, sendData, useAction, useQuery, useTable } from '../hr/shared'

type Pupil = { id:number; name:string; admission_no:string }
type CaseRow = {id:number; student_id:number; student_name:string; admission_no:string; occurred_on:string; category:string; status:'open'|'resolved'; version:number}
type CaseDetail = { data: CaseRow&{summary:string}; history:Page<{created_at:string; version:number; status:string; reason:string}> }
const session = useSession()
const path = '/operations/discipline'
const action = useAction()
const filter = ref('')
const cases = useTable<CaseRow>(path, () => ({ status:filter.value }))
const pupilSearch = ref('')
const applied = ref('')
const pupils = useTable<Pupil>(path+'/pupils',()=>({q:applied.value}),false)
const form = reactive<{student_id?:number; occurred_on:string; category:string; summary:string}>({occurred_on:'',category:'',summary:''})
const selected = ref<Pupil>()
const caseId = ref<number>()
const detailPage = ref(1)
const details = useQuery(signal=>api<CaseDetail>(query('/api/v1'+path+'/'+caseId.value,{page:detailPage.value}),'GET',undefined,{signal}),false)
const detail = computed(()=>details.value.value?.data)
const reason = ref('')
function search() {
  if (pupilSearch.value.trim().length < 2) return
  applied.value=pupilSearch.value.trim()
  void pupils.first()
}
function choose(pupil:Pupil) { selected.value=pupil; form.student_id=pupil.id }
function open(row:CaseRow) { caseId.value=row.id; detailPage.value=1; reason.value=''; action.clear(); void details.load() }
async function create() {
  if (!form.student_id) return
  await action.run(async()=>{
    await sendData(path,'POST',{...form})
    Object.assign(form,{student_id:undefined,occurred_on:'',category:'',summary:''})
    selected.value=undefined
    pupils.reset()
    pupilSearch.value=''
    await cases.first()
  },'Restricted case recorded.')
}
async function transition() {
  const row=detail.value
  if (!row) return
  await action.run(async()=>{
    await sendData(path+'/'+row.id+'/status','POST',{expected_version:row.version,action:row.status==='open'?'resolve':'reopen',reason:reason.value})
    reason.value=''
    detailPage.value=1
    await Promise.all([details.load(),cases.load()])
  },'Case history updated.')
}
</script>

<template>
  <section class="panel hr-stack hr-card" aria-label="Restricted discipline">
    <div><h2>Restricted discipline</h2><p class="hr-muted">Confidential. Summaries and reasons are shown only when you open a case. Nothing is sent to families or included in the public school calendar.</p></div>
    <Alert v-if="action.error.value">{{ action.error.value }}</Alert>
    <Alert v-if="action.notice.value" kind="success">{{ action.notice.value }}</Alert>
    <template v-if="session.can('operations.discipline.manage')">
      <form class="hr-stack" @submit.prevent="search">
        <Field label="Find pupil by name or admission number" for-id="ops-case-pupil">
          <input id="ops-case-pupil" v-model="pupilSearch" minlength="2" maxlength="100" required />
        </Field>
        <div><button type="submit" class="btn btn-secondary" :disabled="pupils.loading.value">Search pupils</button></div>
      </form>
      <RecordState v-if="applied && pupils.value.value || pupils.loading.value || pupils.error.value"
        :loading="pupils.loading.value" :error="pupils.error.value" :empty="!pupils.rows.value.length" @retry="pupils.load">
        <div class="hr-row"><button v-for="p in pupils.rows.value" :key="p.id" type="button" class="btn btn-secondary btn-small"
            :aria-pressed="p.id===selected?.id" @click="choose(p)">{{ p.name }} ({{ p.admission_no }})</button></div>
        <RecordPages :meta="pupils.meta.value" :busy="pupils.loading.value" @move="pupils.move" />
      </RecordState>
      <form v-if="selected" class="hr-stack" @submit.prevent="create">
        <fieldset class="hr-stack" :disabled="action.busy.value">
          <legend>Record incident for {{ selected.name }}</legend>
          <div class="hr-grid">
            <Field label="Occurred on" for-id="ops-case-date" required><input id="ops-case-date" v-model="form.occurred_on" type="date" required /></Field>
            <Field label="Category" for-id="ops-case-category" required><input id="ops-case-category" v-model.trim="form.category" maxlength="80" required /></Field>
          </div>
          <Field label="Confidential summary" for-id="ops-case-summary" required>
            <textarea id="ops-case-summary" v-model.trim="form.summary" maxlength="2400" required />
          </Field>
          <div><button type="submit" class="btn btn-primary">Record case</button></div>
        </fieldset>
      </form>
    </template>
    <Field label="Case status" for-id="ops-case-filter"><select id="ops-case-filter" v-model="filter" @change="cases.first()">
      <option value="">All statuses</option><option value="open">Open</option><option value="resolved">Resolved</option>
    </select></Field>
    <RecordState :loading="cases.loading.value" :error="cases.error.value" :empty="!cases.rows.value.length" @retry="cases.load">
      <ul class="hr-stack"><li v-for="row in cases.rows.value" :key="row.id">
        <strong>{{ row.student_name }}</strong><p>{{ row.occurred_on }} · {{ row.category }} · {{ row.status }}</p>
        <button type="button" class="btn btn-secondary btn-small" :disabled="action.busy.value" @click="open(row)">Open case {{ row.id }}</button>
      </li></ul>
      <RecordPages :meta="cases.meta.value" :busy="cases.loading.value" @move="cases.move" />
    </RecordState>
    <section v-if="caseId" class="hr-stack" aria-label="Case detail">
      <div class="hr-row"><h3>Case {{ caseId }}</h3>
        <button type="button" class="btn btn-secondary btn-small" :disabled="action.busy.value" @click="caseId=undefined;details.reset()">Close detail</button></div>
      <RecordState :loading="details.loading.value" :error="details.error.value" @retry="details.load">
        <template v-if="detail">
          <p>{{ detail.student_name }} · {{ detail.status }}</p><p class="portal-prose">{{ detail.summary }}</p>
          <h4>Status history</h4>
          <ul class="hr-stack"><li v-for="entry in details.value.value?.history.data" :key="entry.version">
            <strong>{{ entry.status }}</strong> ({{ entry.created_at.slice(0,10) }}) <span>{{ entry.reason }}</span>
          </li></ul>
          <RecordPages :meta="details.value.value?.history.meta" :busy="details.loading.value" @move="p => { detailPage=p; void details.load() }" />
          <form v-if="session.can('operations.discipline.manage')" class="hr-stack" @submit.prevent="transition">
            <Field label="Decision reason" for-id="ops-case-reason" required>
              <textarea id="ops-case-reason" v-model.trim="reason" maxlength="600" required :disabled="action.busy.value" />
            </Field>
            <div><button type="submit" class="btn btn-primary" :disabled="action.busy.value">{{ detail.status==='open'?'Resolve case':'Reopen case' }}</button></div>
          </form>
        </template>
      </RecordState>
    </section>
  </section>
</template>
