<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import PageHeading from '../../components/PageHeading.vue'
import FeeSetup from './FeeSetup.vue'
import FeeStudentSetup from './FeeStudentSetup.vue'
import FeeBilling from './FeeBilling.vue'
import FeeInvoices from './FeeInvoices.vue'
import FeeCollect from './FeeCollect.vue'
import FeeHistory from './FeeHistory.vue'
import FeeReports from './FeeReports.vue'
import './fees.css'

const route = useRoute()
const tabs = [
  { key:'overview', title:'Fee dashboard' },
  { key:'setup', title:'Fee setup' },
  { key:'assignments', title:'Student fees' },
  { key:'billing', title:'Monthly billing' },
  { key:'invoices', title:'Challans' },
  { key:'collect', title:'Collect fees' },
  { key:'payments', title:'Payment history' },
  { key:'corrections', title:'Adjustments & refunds' },
  { key:'ledger', title:'Student ledger' },
  { key:'defaulters', title:'Overdue report' },
  { key:'daily', title:'Daily collection' },
] as const
const active = computed(() => tabs.find(tab => tab.key === route.query.view)?.key || 'overview')
</script>
<template>
  <div class="fee-workspace">
    <PageHeading section="FINANCE" title="Fees &amp; collections" description="Configure fees, issue challans, and track collections without changing posted records." />
    <nav aria-label="Finance" class="panel fee-menu">
      <RouterLink v-for="tab in tabs" :key="tab.key" :to="{name:'fees',query:{view:tab.key}}" :aria-current="active===tab.key ? 'page' : undefined">{{ tab.title }}</RouterLink>
    </nav>
    <FeeSetup v-if="active==='setup'" />
    <FeeStudentSetup v-else-if="active==='assignments'" />
    <FeeBilling v-else-if="active==='billing'" />
    <FeeInvoices v-else-if="active==='invoices'" />
    <FeeCollect v-else-if="active==='collect'" />
    <FeeHistory v-else-if="active==='payments'||active==='corrections'" :key="active" :mode="active" />
    <FeeReports v-else :key="active" :mode="active" />
  </div>
</template>
