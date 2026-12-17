<script setup lang="ts">
import { onMounted,reactive,ref } from 'vue'
import { useRoute } from 'vue-router'
import Alert from '../../../components/Alert.vue'
import Field from '../../../components/Field.vue'
import PageHeading from '../../../components/PageHeading.vue'
import { useSession } from '../../../stores/session'
import RecordPages from '../../hr/RecordPages.vue'
import RecordState from '../../hr/RecordState.vue'
import { getData,query,useQuery,useTable } from '../../hr/shared'
import PayrollStaffPicker from '../PayrollStaffPicker.vue'
import type { PayrollRun } from '../contracts'
import { showPaisa } from '../model'
import AdvanceRegister from './AdvanceRegister.vue'
import RunReconciliation from './RunReconciliation.vue'
import LedgerTotals from './LedgerTotals.vue'
import type { LedgerSummary } from './contracts'
import { ledgerId,ledgerPeriod } from './model'
import '../../hr/hr.css'
const session=useSession()
const route=useRoute()
const form=reactive<{month:string;staff?:number}>({month:''})
const scope=reactive<{month:string;staff?:number}>({month:''})
const summary=useQuery(signal=>getData<LedgerSummary>(query('/payroll/ledger',{month:scope.month,staff_id:scope.staff}),signal),false)
const runs=useTable<PayrollRun>('/payroll/runs',()=>({month:scope.month,staff_id:scope.staff,status:'finalized'}),false)
const linkedId=ref<number>()
const linked=useQuery(signal=>getData<PayrollRun>('/payroll/runs/'+linkedId.value,signal),false)
const selected=ref<PayrollRun>()
const locked=ref(false)
function search() {
  if (!ledgerPeriod(form.month) || locked.value) return
  selected.value=undefined
  Object.assign(scope,form)
  void summary.load()
  if (session.can('payroll.view')) void runs.first()
}
function select(row:PayrollRun) {
  if (!locked.value && row.status==='finalized' && row.month===scope.month) selected.value=row
}
async function openLink() {
  const month=ledgerPeriod(route.query.month)
  if (!month) return
  form.month=month
  search()
  const id=ledgerId(route.query.run)
  if (!id || !session.can('payroll.view')) return
  linkedId.value=id
  await linked.load()
  const row=linked.value.value
  if (row) select(row)
}
onMounted(()=>{ void openLink() })
function refresh() { void summary.load(); if (session.can('payroll.view')) void runs.load() }
</script>
<template>
  <PageHeading section="STAFF OPERATIONS" title="Payroll ledger" description="Reconcile finalized salary expense, approved adjustments, recovered advances and observed settlement entries without editing the original payroll.">
    <template #actions><RouterLink v-if="session.can('payroll.view')" class="btn btn-secondary" to="/payroll">Payroll &amp; reports</RouterLink></template>
  </PageHeading>
  <div class="hr-stack">
    <section class="panel hr-card hr-stack" aria-label="Payroll ledger period">
      <h2>Reconciliation period</h2>
      <form class="hr-stack" @submit.prevent="search">
        <fieldset class="hr-stack" :disabled="locked">
          <legend class="sr-only">Load month and employee scope</legend>
          <div class="hr-grid"><Field label="Ledger month" for-id="ledger-month" required><input id="ledger-month" v-model="form.month" type="month" required /></Field>
            <PayrollStaffPicker v-if="session.can('payroll.view')" v-model="form.staff" id="ledger-filter-staff" label="Ledger employee filter" />
          </div>
          <div><button class="btn btn-primary" type="submit" :disabled="summary.loading.value">Load payroll ledger</button></div>
        </fieldset>
      </form>
      <Alert v-if="linked.error.value">{{ linked.error.value }}</Alert>
    </section>
    <section v-if="scope.month" class="panel hr-card hr-stack" aria-label="Payroll expense reconciliation">
      <div><h2>Expense reconciliation: {{ scope.month }}</h2><p class="hr-muted">{{ scope.staff?'Selected employee':'All authorized employees' }}. Obligation figures use the payroll month; dated cash activity uses the recorded event date.</p></div>
      <RecordState :loading="summary.loading.value" :error="summary.error.value" @retry="summary.load">
        <template v-if="summary.value.value">
          <LedgerTotals :record="summary.value.value" />
          <h3>Activity dated in this month</h3>
          <dl class="hr-totals">
            <div><dt>Finalized obligations</dt><dd>{{ summary.value.value.run_count }}</dd></div>
            <div><dt>Advances disbursed</dt><dd>{{ showPaisa(summary.value.value.advance_disbursed_in_month_paisa) }}</dd></div>
            <div><dt>Advances recovered</dt><dd>{{ showPaisa(summary.value.value.advance_recovered_in_month_paisa) }}</dd></div>
            <div><dt>Salary cash paid</dt><dd>{{ showPaisa(summary.value.value.salary_cash_paid_in_month_paisa) }}</dd></div>
          </dl>
        </template>
      </RecordState>
    </section>
    <section v-if="scope.month && session.can('payroll.view')" class="panel hr-card hr-stack" aria-label="Reconcile finalized employee payroll">
      <h2>Finalized payroll runs</h2>
      <RecordState :loading="runs.loading.value" :error="runs.error.value" :empty="!runs.rows.value.length" @retry="runs.load">
        <div class="hr-scroll" tabindex="0" role="region" aria-label="Finalized obligations table">
          <table class="hr-table"><thead><tr><th scope="col">Employee</th><th scope="col">Month</th><th scope="col">Original net pay</th><th scope="col">Reconciliation</th></tr></thead>
            <tbody><tr v-for="row in runs.rows.value" :key="row.id"><th scope="row">{{ row.staff_name }}<p class="hr-meta">{{ row.employee_no }}</p></th><td>{{ row.month }}</td>
              <td>{{ showPaisa(row.net_paisa) }}</td><td><button class="btn btn-secondary btn-small" type="button" :aria-label="'Reconcile payroll for '+row.staff_name" :disabled="locked" @click="select(row)">Reconcile</button></td>
            </tr></tbody>
          </table>
        </div>
        <RecordPages :meta="runs.meta.value" :busy="runs.loading.value || locked" @move="page=>{if(!locked) runs.move(page)}" />
      </RecordState>
    </section>
    <RunReconciliation v-if="selected" :key="selected.id" :run="selected" @changed="refresh" @close="selected=undefined" @unresolved="locked=$event" />
    <AdvanceRegister />
  </div>
</template>
