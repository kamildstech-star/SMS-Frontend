<script setup lang="ts">
import { computed, ref } from 'vue'
import PageHeading from '../../components/PageHeading.vue'
import { useSession } from '../../stores/session'
import PayrollComponents from './PayrollComponents.vue'
import PayrollStructures from './PayrollStructures.vue'
import PayrollRuns from './PayrollRuns.vue'
import '../hr/hr.css'
const session=useSession()
const tabs=[
  { key:'operations', label:'Payroll & reports' },
  { key:'components', label:'Salary components' },
  { key:'structures', label:'Salary structures' },
] as const
type Tab=typeof tabs[number]['key']
const view=ref<Tab>('operations')
const availableTabs=computed(()=>tabs.filter(tab=>tab.key==='operations' || session.can('payroll.configure')))
</script>

<template>
  <PageHeading section="STAFF OPERATIONS" title="Payroll" description="Manage salary terms, review monthly obligations, verify payment status and download authorized payslips.">
    <template #actions><RouterLink v-if="session.can('payroll.ledger.view')" class="btn btn-secondary" to="/payroll-ledger">Payroll ledger</RouterLink></template>
  </PageHeading>
  <div class="hr-stack">
    <div class="hr-nav" aria-label="Payroll views">
      <button v-for="tab in availableTabs" :key="tab.key" class="btn btn-secondary" type="button" :aria-pressed="view===tab.key" @click="view=tab.key">{{ tab.label }}</button>
    </div>
    <PayrollComponents v-if="view==='components' && session.can('payroll.configure')" />
    <PayrollStructures v-else-if="view==='structures' && session.can('payroll.configure')" />
    <PayrollRuns v-else />
  </div>
</template>
