<script setup lang="ts">
import { ref } from 'vue'
import Alert from '../../components/Alert.vue'
import Field from '../../components/Field.vue'
import { useSession } from '../../stores/session'
import RecordState from '../hr/RecordState.vue'
import { fetchOptions, sendData, useAction, useQuery } from '../hr/shared'
import PayrollStaffPicker from './PayrollStaffPicker.vue'
import type { SalaryComponent, SalaryStructure } from './contracts'
import { parsePaisa, salaryRevision, showPaisa, titleCase } from './model'
const session=useSession()
const path='/payroll/structures'
const draftStaff=ref<number>()
const selected=ref<number>()
const draft=ref<{month:string;base:string;items:{code:number;component?:number;amount:string}[]}>()
let rowCode=0
const table=useQuery(signal=>fetchOptions<SalaryStructure>(path,{staff_id:selected.value},signal),false)
const components=useQuery(signal=>fetchOptions<SalaryComponent>('/payroll/components',{},signal)
  .then(rows=>rows.filter(row=>row.is_active)),false)
const action=useAction()
function choose() {
  if (!draftStaff.value) return
  draft.value=undefined
  action.clear()
  selected.value=draftStaff.value
  void table.load()
}
function add() {
  action.clear()
  draft.value={month:'',base:'',items:[]}
  void components.load()
}
function addLine() { draft.value?.items.push({code:++rowCode,amount:''}) }
async function save() {
  const form=draft.value
  if (!form || !selected.value || !session.can('payroll.configure')) return
  await action.run(async () => {
    const itemIds=new Set<number>()
    const items=form.items.map(item => {
      if (!item.component || itemIds.has(item.component)) throw new Error('Select each salary component only once.')
      itemIds.add(item.component)
      return {component_id:item.component,amount_paisa:parsePaisa(item.amount)}
    })
    const sameDate=salaryRevision(table.value.value??[],form.month+'-01')
    await sendData(path,'POST',{staff_id:selected.value,starts_on:form.month+'-01',base_paisa:parsePaisa(form.base),
      items,...(sameDate?{expected_structure_id:sameDate.id}:{})})
    draft.value=undefined
    await table.load()
  },'Effective salary structure saved.')
}
</script>
<template>
  <section class="panel hr-card hr-stack" aria-label="Salary structures">
    <h2>Effective salary structures</h2>
    <p class="hr-muted">A new structure applies from the first day of the selected month. Saving for the same month creates a revision. It does not rewrite earlier records or finalized payroll.</p>
    <form class="hr-stack" @submit.prevent="choose">
      <PayrollStaffPicker v-model="draftStaff" id="salary-structure-staff" required :disabled="action.busy.value" />
      <div><button class="btn btn-secondary" type="submit" :disabled="!draftStaff || action.busy.value || table.loading.value">Load salary structures</button></div>
    </form>
    <template v-if="selected">
      <Alert v-if="action.error.value">{{ action.error.value }}</Alert>
      <Alert v-if="action.notice.value" kind="success">{{ action.notice.value }}</Alert>
      <div v-if="session.can('payroll.configure') && table.value.value !== undefined && !draft"><button class="btn btn-primary" type="button" @click="add">Add effective structure</button></div>
      <form v-if="draft" class="hr-stack" @submit.prevent="save">
        <fieldset class="hr-stack" :disabled="action.busy.value || table.loading.value">
          <legend class="section-title">New effective structure</legend>
          <div class="hr-grid">
            <Field label="Effective month" for-id="salary-effective-month" required><input id="salary-effective-month" v-model="draft.month" type="month" required /></Field>
            <Field label="Base salary (PKR)" for-id="salary-base" required><input id="salary-base" v-model.trim="draft.base" inputmode="decimal" maxlength="13" placeholder="50000.00" required /></Field>
          </div>
          <Alert v-if="components.error.value">{{ components.error.value }}</Alert>
          <p v-if="components.loading.value" role="status" class="hr-muted">Loading active components…</p>
          <p v-else-if="!components.value.value?.length" class="hr-muted">No active components. You can save a base-only structure.</p>
          <div v-for="(line,index) in draft.items" :key="line.code" class="hr-grid hr-grid-wide">
            <Field label="Salary component" :for-id="'salary-line-component-'+line.code" required>
              <select :id="'salary-line-component-'+line.code" v-model="line.component" required>
                <option :value="undefined">Select a component</option>
                <option v-for="row in components.value.value?.filter(row=>row.id===line.component || !draft?.items.some(item=>item.component===row.id))" :key="row.id" :value="row.id">{{ row.name }} • {{ titleCase(row.kind) }}</option>
              </select>
            </Field>
            <Field label="Amount (PKR)" :for-id="'salary-line-amount-'+line.code" required><input :id="'salary-line-amount-'+line.code" v-model.trim="line.amount" inputmode="decimal" maxlength="13" required /></Field>
            <div class="hr-form-actions"><button type="button" class="btn btn-secondary btn-small" :aria-label="'Remove salary component '+(index+1)" @click="draft.items.splice(index,1)">Remove</button></div>
          </div>
          <div v-if="components.value.value?.length"><button type="button" class="btn btn-secondary btn-small" :disabled="draft.items.length>=components.value.value.length || draft.items.length>=30" @click="addLine">Add component to structure</button></div>
          <div class="hr-row"><button class="btn btn-primary" type="submit" :disabled="components.loading.value">Save effective structure</button><button class="btn btn-secondary" type="button" @click="draft=undefined; action.clear()">Cancel</button></div>
        </fieldset>
      </form>
      <RecordState :loading="table.loading.value" :error="table.error.value" :empty="!table.value.value?.length" empty-label="No saved salary structures for this employee." @retry="table.load">
        <div class="hr-scroll" tabindex="0" role="region" aria-label="Salary structure history table">
          <table class="hr-table">
            <thead><tr><th scope="col">Effective from</th><th scope="col" class="hr-money">Base salary</th><th scope="col">Configured components</th></tr></thead>
            <tbody>
              <tr v-for="version in table.value.value" :key="version.id">
                <th scope="row">{{ version.starts_on }}</th><td class="hr-money">{{ showPaisa(version.base_paisa) }}</td>
                <td><p v-if="!version.items.length" class="hr-meta">Base salary only</p><ul v-else><li v-for="item in version.items" :key="item.component_id">{{ item.name }} ({{ titleCase(item.kind) }}): {{ showPaisa(item.amount_paisa) }}</li></ul></td>
              </tr>
            </tbody>
          </table>
        </div>
      </RecordState>
    </template>
  </section>
</template>
