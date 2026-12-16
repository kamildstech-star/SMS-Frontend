<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import Field from '../../components/Field.vue'
import Alert from '../../components/Alert.vue'
import type { Exam, ExamOptions, ExamType } from './contracts'
import { message, write } from './common'
import { markHundredths } from './model'

const props=defineProps<{options:ExamOptions}>()
const emit=defineEmits<{created:[exam:Exam];refresh:[]}>()
const initial={exam_type_id:0,year_id:0,term_id:0,section_id:0,roster_on:props.options.today,name:'',pass:''}
const form=reactive({...initial})
const types=ref(false)
const type=reactive({code:'',name:'',is_active:true})
const typeId=ref(0)
const busy=ref(false)
const error=ref('')
const feedback=ref('')
const terms=computed(()=>props.options.terms.filter(x=>x.year_id===form.year_id))
const sections=computed(()=>props.options.sections.filter(x=>x.year_id===form.year_id))
const term=computed(()=>terms.value.find(x=>x.id===form.term_id))
const activeTypes=computed(()=>props.options.types.filter(x=>x.is_active))
async function create() {
  if (busy.value) return
  const pass=markHundredths(form.pass)
  if(pass===null || pass<1 || pass>10000){error.value='Enter a passing threshold from 0.01 to 100 with up to two decimal places.';return}
  const {pass:_ignored,...data}=form
  busy.value=true;error.value='';feedback.value=''
  try {const row=await write<Exam>('/exams',{...data,pass_basis_points:pass});feedback.value='Exam created.';Object.assign(form,initial);emit('created',row)}
  catch(e){error.value=message(e)}
  finally{busy.value=false}
}
function editType(row?:ExamType){
  typeId.value=row?.id??0
  Object.assign(type,{code:row?.code??'',name:row?.name??'',is_active:row?.is_active??true})
}
async function saveType() {
  if(busy.value)return
  busy.value=true;error.value='';feedback.value=''
  try{
    await write('/exams/types'+(typeId.value?'/'+typeId.value:''),type,typeId.value?'PATCH':'POST')
    if(form.exam_type_id===typeId.value&&!type.is_active)form.exam_type_id=0
    editType();feedback.value='Exam type saved.';emit('refresh')
  }catch(e){error.value=message(e)}finally{busy.value=false}
}
</script>
<template>
  <section class="panel exam-panel">
    <div class="exam-flex exam-head"><h2>Exam setup</h2><button type="button" class="btn btn-secondary" :aria-expanded="types" @click="types=!types">{{ types?'Hide exam types':'Manage exam types' }}</button></div>
    <Alert v-if="error">{{ error }}</Alert><Alert v-if="feedback" kind="success">{{ feedback }}</Alert>
    <template v-if="types">
      <h3>Exam types</h3>
      <div class="exam-flex"><button v-for="row in options.types" :key="row.id" type="button" class="btn btn-secondary btn-small" @click="editType(row)">{{ row.name }} ({{ row.code }}){{ row.is_active?'':' · inactive' }}</button></div>
      <form class="exam-grid" @submit.prevent="saveType">
        <Field label="Type code" for-id="exam-type-code" required><input id="exam-type-code" v-model.trim="type.code" required maxlength="30" /></Field>
        <Field label="Type name" for-id="exam-type-name" required><input id="exam-type-name" v-model.trim="type.name" required maxlength="100" /></Field>
        <label><input v-model="type.is_active" type="checkbox" /> Active</label>
        <div class="exam-flex"><button class="btn btn-primary" :disabled="busy">{{ typeId?'Update type':'Add type' }}</button><button v-if="typeId" type="button" class="btn btn-secondary" @click="editType()">New type</button></div>
      </form>
    </template>
    <form class="exam-stack" @submit.prevent="create">
      <h3>New exam</h3>
      <div class="exam-grid">
        <Field label="Exam name" for-id="exam-name" required><input id="exam-name" v-model.trim="form.name" required maxlength="120" /></Field>
        <Field label="Exam type" for-id="exam-type" required><select id="exam-type" v-model.number="form.exam_type_id" required><option :value="0" disabled>Select type</option><option v-for="row in activeTypes" :key="row.id" :value="row.id">{{ row.name }}</option></select></Field>
        <Field label="Academic year" for-id="exam-year" required><select id="exam-year" v-model.number="form.year_id" required @change="form.term_id=0;form.section_id=0"><option :value="0" disabled>Select year</option><option v-for="row in options.years" :key="row.id" :value="row.id">{{ row.name }}</option></select></Field>
        <Field label="Term" for-id="exam-term" required><select id="exam-term" v-model.number="form.term_id" required><option :value="0" disabled>Select term</option><option v-for="row in terms" :key="row.id" :value="row.id">{{ row.name }}</option></select></Field>
        <Field label="Class and section" for-id="exam-section" required><select id="exam-section" v-model.number="form.section_id" required><option :value="0" disabled>Select section</option><option v-for="row in sections" :key="row.id" :value="row.id">{{ row.class_name }} · {{ row.name }}</option></select></Field>
        <Field label="Roster date" for-id="exam-roster" required><input id="exam-roster" v-model="form.roster_on" :min="term?.starts_on" :max="term?.ends_on" required type="date" /></Field>
        <Field label="Passing percentage" for-id="exam-pass" required><input id="exam-pass" v-model="form.pass" required inputmode="decimal" placeholder="e.g. 40" /></Field>
      </div>
      <p class="exam-muted">Set the school’s approved threshold. The backend captures the dated roster and grade rules for this exam.</p>
      <div><button class="btn btn-primary" :disabled="busy||!form.year_id||!form.term_id||!form.section_id||!form.exam_type_id">Create exam</button></div>
    </form>
  </section>
</template>
