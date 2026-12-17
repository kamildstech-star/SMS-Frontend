<script setup lang="ts">
import { ref } from 'vue'
import Alert from '../../components/Alert.vue'
import Field from '../../components/Field.vue'
import { useSession } from '../../stores/session'
import RecordPages from '../hr/RecordPages.vue'
import RecordState from '../hr/RecordState.vue'
import { sendData, useAction, useTable } from '../hr/shared'
import type { SalaryComponent } from './contracts'
import { titleCase } from './model'
const session=useSession()
const path='/payroll/components'
const table=useTable<SalaryComponent>(path)
const action=useAction()
const editor=ref<Omit<SalaryComponent,'id'> & { id?:number }>()
function open(row?:SalaryComponent) {
  action.clear()
  editor.value=row?{...row}:{code:'',name:'',is_active:true,kind:'allowance'}
}
async function save() {
  if (!session.can('payroll.configure') || !editor.value) return
  const draft={...editor.value}
  await action.run(async () => {
    if (draft.id) {
      await sendData(path+'/'+draft.id,'PATCH',{name:draft.name.trim(),is_active:draft.is_active})
    } else {
      await sendData(path,'POST',{code:draft.code.trim(),name:draft.name.trim(),kind:draft.kind})
    }
    editor.value=undefined
    await table.load()
  },'Salary component saved.')
}
</script>
<template>
  <section class="panel hr-card hr-stack" aria-label="Salary components">
    <div class="hr-row hr-row-spread">
      <div><h2>Salary components</h2><p class="hr-muted">Define configurable allowances and deductions. A component does not affect pay until an effective salary structure includes it.</p></div>
      <button v-if="session.can('payroll.configure')" type="button" class="btn btn-primary" :disabled="action.busy.value" @click="open()">Add salary component</button>
    </div>
    <Alert v-if="action.error.value">{{ action.error.value }}</Alert>
    <Alert v-if="action.notice.value" kind="success">{{ action.notice.value }}</Alert>
    <form v-if="editor" class="hr-stack" @submit.prevent="save">
      <fieldset class="hr-stack" :disabled="action.busy.value">
        <legend class="section-title">{{ editor.id?'Edit salary component':'New salary component' }}</legend>
        <div class="hr-grid hr-grid-wide">
          <Field label="Component code" for-id="salary-component-code" required><input id="salary-component-code" v-model.trim="editor.code" :readonly="!!editor.id" required maxlength="24" /></Field>
          <Field label="Component name" for-id="salary-component-name" required><input id="salary-component-name" v-model.trim="editor.name" required maxlength="100" /></Field>
          <Field label="Component kind" for-id="salary-component-kind">
            <select id="salary-component-kind" v-model="editor.kind" :disabled="!!editor.id"><option value="allowance">Allowance</option><option value="deduction">Deduction</option></select>
          </Field>
        </div>
        <label v-if="editor.id" class="field-checkbox"><input v-model="editor.is_active" type="checkbox" /> Active component</label>
        <div class="hr-row">
          <button class="btn btn-primary" type="submit">Save component</button><button class="btn btn-secondary" type="button" @click="editor=undefined; action.clear()">Cancel</button>
        </div>
      </fieldset>
    </form>
    <RecordState :loading="table.loading.value" :error="table.error.value" :empty="!table.rows.value.length" @retry="table.load">
      <div class="hr-scroll" tabindex="0" role="region" aria-label="Salary components table">
        <table class="hr-table">
          <thead><tr><th scope="col">Name</th><th scope="col">Code</th><th scope="col">Kind</th><th scope="col">Status</th><th v-if="session.can('payroll.configure')" scope="col">Actions</th></tr></thead>
          <tbody>
            <tr v-for="row in table.rows.value" :key="row.id">
              <th scope="row">{{ row.name }}</th><td>{{ row.code }}</td><td>{{ titleCase(row.kind) }}</td>
              <td><span class="hr-chip" :data-status="row.is_active?'active':'inactive'">{{ row.is_active?'Active':'Inactive' }}</span></td>
              <td v-if="session.can('payroll.configure')"><button type="button" class="btn btn-secondary btn-small" :disabled="action.busy.value" :aria-label="'Edit '+row.name" @click="open(row)">Edit</button></td>
            </tr>
          </tbody>
        </table>
      </div>
      <RecordPages :meta="table.meta.value" :busy="table.loading.value" @move="table.move" />
    </RecordState>
  </section>
</template>
