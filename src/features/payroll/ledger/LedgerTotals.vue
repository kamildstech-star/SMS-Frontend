<script setup lang="ts">
import { computed } from 'vue'
import { showPaisa } from '../model'
import type { LedgerTotals } from './contracts'
const props=defineProps<{ record:LedgerTotals }>()
const figures=computed(()=>[
  ['Original salary expense', props.record.original_expense_paisa],
  ['Approved increases', props.record.correction_increase_paisa],
  ['Approved decreases', props.record.correction_decrease_paisa],
  ['Adjusted salary expense', props.record.adjusted_expense_paisa],
  ['Advance recoveries', props.record.advance_recovered_paisa],
  ['Cash paid', props.record.cash_paid_paisa],
  ['Outstanding payable', props.record.outstanding_paisa],
  ['Reconciliation credit', props.record.credit_paisa],
] as const)
</script>
<template>
  <dl class="hr-totals"><div v-for="[label,value] in figures" :key="label"><dt>{{ label }}</dt><dd>{{ showPaisa(value) }}</dd></div></dl>
</template>
