<script setup lang="ts">
import { ref } from 'vue'
import Alert from '../../components/Alert.vue'
import Field from '../../components/Field.vue'
import PageHeading from '../../components/PageHeading.vue'
import { useSession } from '../../stores/session'
import HrCatalog from './HrCatalog.vue'
import RecordPages from './RecordPages.vue'
import RecordState from './RecordState.vue'
import { getData, sendData, useAction, useQuery, useTable } from './shared'
import type { CatalogRow, Staff } from './contracts'
import './hr.css'

const session=useSession()
const search=ref('')
const term=ref('')
const table=useTable<Staff>('/hr/staff',()=>({q:term.value}))
const dept=useQuery(signal=>getData<CatalogRow[]>('/hr/departments',signal))
const desig=useQuery(signal=>getData<CatalogRow[]>('/hr/designations',signal))
const action=useAction()
const editor=ref<Omit<Staff,'id'> & {id?:number}>()
const current=ref<'directory'|'catalogs'>('directory')
function select(tab:'directory'|'catalogs') {
  if (action.busy.value || current.value===tab) return
  editor.value=undefined
  action.clear()
  current.value=tab
  if (tab==='directory') { void table.load(); void dept.load(); void desig.load() }
}
function open(staff?:Staff) {
  action.clear()
  editor.value=staff?{...staff}:{name:'',employee_no:'',is_teaching_eligible:true,is_active:true,department_id:null,designation_id:null,hired_on:null}
}
async function save() {
  if (!editor.value || !session.can('hr.staff.manage')) return
  const { id,...values }=editor.value
  await action.run(async () => {
    await sendData(id?'/hr/staff/'+id:'/hr/staff',id?'PATCH':'POST',{
      name:values.name.trim(),employee_no:values.employee_no.trim(),is_teaching_eligible:values.is_teaching_eligible,
      is_active:values.is_active,department_id:values.department_id,designation_id:values.designation_id,hired_on:values.hired_on || null,
    })
    editor.value=undefined
    await table.load()
  },'Staff record saved.')
}
function find() { term.value=search.value.trim(); void table.first() }
function name(records:CatalogRow[]|undefined,id:number|null) {
  return records?.find(record=>record.id===id)?.name || '—'
}
</script>

<template>
  <PageHeading section="STAFF OPERATIONS" title="Human resources" description="Manage existing teaching and non-teaching staff, departments and designations." />
  <div class="hr-stack">
    <div class="hr-nav" aria-label="Human resources views">
      <button type="button" class="btn btn-secondary" :aria-pressed="current==='directory'" :disabled="action.busy.value" @click="select('directory')">Staff directory</button>
      <button type="button" class="btn btn-secondary" :aria-pressed="current==='catalogs'" :disabled="action.busy.value" @click="select('catalogs')">Departments &amp; designations</button>
    </div>
    <template v-if="current==='catalogs'">
      <HrCatalog resource="departments" heading="Departments" singular="department" :can-manage="session.can('hr.staff.manage')" @saved="dept.load" />
      <HrCatalog resource="designations" heading="Designations" singular="designation" :can-manage="session.can('hr.staff.manage')" @saved="desig.load" />
    </template>
    <section v-else class="panel hr-card hr-stack" aria-label="Staff directory">
      <div class="hr-row hr-row-spread">
        <h2>Staff directory</h2>
        <button v-if="session.can('hr.staff.manage')" type="button" class="btn btn-primary" :disabled="action.busy.value" @click="open()">Add staff member</button>
      </div>
      <Alert v-if="action.error.value">{{ action.error.value }}</Alert>
      <Alert v-if="action.notice.value" kind="success">{{ action.notice.value }}</Alert>
      <form v-if="editor" class="hr-stack" @submit.prevent="save">
        <fieldset class="hr-stack" :disabled="action.busy.value">
          <legend class="sr-only">{{ editor.id?'Edit staff member':'New staff member' }}</legend>
          <div class="hr-grid">
            <Field label="Full name" for-id="hr-staff-name" required><input id="hr-staff-name" v-model.trim="editor.name" required maxlength="160" /></Field>
            <Field label="Employee number" for-id="hr-staff-number" required><input id="hr-staff-number" v-model.trim="editor.employee_no" :readonly="!!editor.id" required maxlength="40" /></Field>
            <Field label="Staff classification" for-id="hr-staff-teaching">
              <select id="hr-staff-teaching" v-model="editor.is_teaching_eligible"><option :value="true">Teaching</option><option :value="false">Non-teaching</option></select>
            </Field>
            <Field label="Hire date" for-id="hr-staff-hire"><input id="hr-staff-hire" v-model="editor.hired_on" type="date" /></Field>
            <Field label="Department" for-id="hr-staff-dept" :error="dept.error.value">
              <select id="hr-staff-dept" v-model="editor.department_id" :disabled="dept.loading.value || !!dept.error.value">
                <option :value="null">No department</option>
                <option v-for="row in dept.value.value?.filter(item=>item.is_active || item.id===editor?.department_id)" :key="row.id" :value="row.id">{{ row.name }}</option>
              </select>
            </Field>
            <Field label="Designation" for-id="hr-staff-desig" :error="desig.error.value">
              <select id="hr-staff-desig" v-model="editor.designation_id" :disabled="desig.loading.value || !!desig.error.value">
                <option :value="null">No designation</option>
                <option v-for="row in desig.value.value?.filter(item=>item.is_active || item.id===editor?.designation_id)" :key="row.id" :value="row.id">{{ row.name }}</option>
              </select>
            </Field>
          </div>
          <label class="field-checkbox"><input v-model="editor.is_active" type="checkbox" /> Active staff member</label>
          <div class="hr-row">
            <button class="btn btn-primary" type="submit" :disabled="dept.loading.value || desig.loading.value || !!dept.error.value || !!desig.error.value">Save staff record</button>
            <button class="btn btn-secondary" type="button" @click="editor=undefined; action.clear()">Cancel</button>
          </div>
        </fieldset>
      </form>
      <form class="hr-row" @submit.prevent="find">
        <Field label="Find by name or employee number" for-id="hr-search"><input id="hr-search" v-model.trim="search" type="search" maxlength="100" /></Field>
        <button class="btn btn-secondary hr-form-actions" type="submit" :disabled="table.loading.value">Search directory</button>
      </form>
      <RecordState :loading="table.loading.value" :error="table.error.value" :empty="!table.rows.value.length" @retry="table.load">
        <div class="hr-scroll" tabindex="0" role="region" aria-label="Staff directory table">
          <table class="hr-table">
            <thead><tr><th scope="col">Staff / employee no.</th><th scope="col">Classification</th><th scope="col">Department / designation</th><th scope="col">Hired</th><th scope="col">Status</th><th v-if="session.can('hr.staff.manage')" scope="col">Actions</th></tr></thead>
            <tbody>
              <tr v-for="staff in table.rows.value" :key="staff.id">
                <th scope="row">{{ staff.name }}<p class="hr-meta">{{ staff.employee_no }}</p></th>
                <td>{{ staff.is_teaching_eligible?'Teaching':'Non-teaching' }}</td>
                <td>{{ name(dept.value.value,staff.department_id) }}<p class="hr-meta">{{ name(desig.value.value,staff.designation_id) }}</p></td>
                <td>{{ staff.hired_on || '—' }}</td>
                <td><span class="hr-chip" :data-status="staff.is_active?'active':'inactive'">{{ staff.is_active?'Active':'Inactive' }}</span></td>
                <td v-if="session.can('hr.staff.manage')"><button class="btn btn-secondary btn-small" type="button" :disabled="action.busy.value" :aria-label="'Edit '+staff.name" @click="open(staff)">Edit</button></td>
              </tr>
            </tbody>
          </table>
        </div>
        <RecordPages :meta="table.meta.value" :busy="table.loading.value" @move="table.move" />
      </RecordState>
    </section>
  </div>
</template>
