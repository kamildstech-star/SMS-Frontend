<script setup lang="ts">
import { reactive,ref } from 'vue'
import Alert from '../../../components/Alert.vue'
import Field from '../../../components/Field.vue'
import { useSession } from '../../../stores/session'
import RecordPages from '../../hr/RecordPages.vue'
import RecordState from '../../hr/RecordState.vue'
import { useTable } from '../../hr/shared'
import PayrollStaffPicker from '../PayrollStaffPicker.vue'
import { parsePaisa,showPaisa } from '../model'
import type { PayrollAdvance } from './contracts'
import { useLedgerWrite } from './write'
const session=useSession()
const draftStaff=ref<number>()
const selected=ref<number>()
const form=reactive({amount:'',date:'',reference:''})
const action=useLedgerWrite()
const inspected=ref(false)
const table=useTable<PayrollAdvance>('/payroll/advances',()=>({staff_id:selected.value}),false)
function load() {
  if (!draftStaff.value || action.unresolved.value) return
  selected.value=draftStaff.value
  Object.assign(form,{amount:'',date:'',reference:''})
  action.discard()
  inspected.value=false
  void table.first()
}
async function save() {
  if (!selected.value || selected.value!==draftStaff.value || !session.can('payroll.advance.record')) return
  if (!action.unresolved.value && !window.confirm('Record a salary advance that was already paid outside the system?')) return
  inspected.value=false
  await action.run(async()=>{
    await action.post<PayrollAdvance>('/payroll/advances',{
      staff_id:selected.value,amount_paisa:parsePaisa(form.amount),disbursed_on:form.date,reference:form.reference.trim(),
    })
    Object.assign(form,{amount:'',date:'',reference:''})
    await table.load()
  },'Recorded advance saved.')
}
async function inspect() {
  await table.load()
  inspected.value=!!table.value.value && !table.error.value
}
function discardAfterInspect() {
  if (!inspected.value || !window.confirm('Discard the pending form after you have checked its external reference in the advance register?')) return
  action.discard()
  inspected.value=false
  Object.assign(form,{amount:'',date:'',reference:''})
}
</script>
<template>
  <section class="panel hr-card hr-stack" aria-label="Salary advances">
    <h2>Salary advances</h2>
    <p class="hr-muted">Record a salary advance already disbursed outside the system. An approved recovery reduces the payable on the selected payroll run; it does not reduce salary expense.</p>
    <form v-if="session.can('payroll.view')" class="hr-stack" @submit.prevent="load">
      <PayrollStaffPicker v-model="draftStaff" id="advance-employee" label="Advance employee" required :disabled="action.busy.value || action.unresolved.value" />
      <div><button class="btn btn-secondary" type="submit" :disabled="!draftStaff || table.loading.value || action.busy.value || action.unresolved.value">Load salary advances</button></div>
    </form>
    <p v-else class="hr-muted">Payroll viewing access is required to select an employee.</p>
    <template v-if="selected">
      <Alert v-if="action.error.value">{{ action.error.value }}</Alert>
      <Alert v-if="action.notice.value" kind="success">{{ action.notice.value }}</Alert>
      <Alert v-if="action.unresolved.value" kind="info">The server did not confirm the entry. Retry the original request, or refresh the register and check its reference before starting another request.</Alert>
      <form v-if="session.can('payroll.advance.record') && selected===draftStaff" class="hr-stack" @submit.prevent="save">
        <fieldset class="hr-stack" :disabled="action.busy.value">
          <legend class="section-title">Record completed advance</legend>
          <div class="hr-grid hr-grid-wide">
            <Field label="Advance amount (PKR)" for-id="advance-amount" required><input id="advance-amount" v-model="form.amount" inputmode="decimal" maxlength="13" :readonly="action.unresolved.value" required /></Field>
            <Field label="Advance disbursed on" for-id="advance-date" required><input id="advance-date" v-model="form.date" type="date" :readonly="action.unresolved.value" required /></Field>
            <Field label="External evidence reference" for-id="advance-reference" required><input id="advance-reference" v-model.trim="form.reference" maxlength="64" :readonly="action.unresolved.value" required /></Field>
          </div>
          <div class="hr-row">
            <button type="submit" class="btn btn-primary">{{ action.unresolved.value?'Retry same advance':'Record salary advance' }}</button>
            <button v-if="action.unresolved.value" type="button" class="btn btn-secondary" :disabled="table.loading.value" @click="inspect">Check recorded advance</button>
            <button v-if="action.unresolved.value && inspected" type="button" class="btn btn-secondary" @click="discardAfterInspect">Discard pending form after checking</button>
          </div>
        </fieldset>
      </form>
      <RecordState :loading="table.loading.value" :error="table.error.value" :empty="!table.rows.value.length" @retry="table.load">
        <div class="hr-scroll" tabindex="0" role="region" aria-label="Advance register">
          <table class="hr-table">
            <thead><tr><th scope="col">Reference</th><th scope="col">Disbursed</th><th scope="col">Original advance</th><th scope="col">Recovered</th><th scope="col">Remaining</th></tr></thead>
            <tbody><tr v-for="row in table.rows.value" :key="row.id"><th scope="row">{{ row.reference }}</th><td>{{ row.disbursed_on }}</td>
              <td>{{ showPaisa(row.amount_paisa) }}</td><td>{{ showPaisa(row.recovered_paisa) }}</td><td>{{ showPaisa(row.outstanding_paisa) }}</td>
            </tr></tbody>
          </table>
        </div>
        <RecordPages :meta="table.meta.value" :busy="table.loading.value" @move="table.move" />
      </RecordState>
    </template>
  </section>
</template>
