<script setup lang="ts">
import {ref} from 'vue'
import Alert from '../../components/Alert.vue'
import Field from '../../components/Field.vue'
import RecordPages from '../hr/RecordPages.vue'
import RecordState from '../hr/RecordState.vue'
import {fetchOptions,getPage,query,useQuery} from '../hr/shared'
import type {Page} from '../../services/contracts'
import {pkr,type FeeRow,type FeeSummary,type Option,type Period} from './contracts'
const options=useQuery(async signal=>{
 const [periods,heads]=await Promise.all([
  fetchOptions<Period>('/transport/finance-options/periods',{},signal),
  fetchOptions<Option>('/transport/finance-options/fee-heads',{},signal),
 ])
 return {periods,heads}
})
const period=ref<number>(), head=ref<number>(), search=ref('')
const selected=ref<{period_id:number;fee_head_id:number;q:string}>()
const page=ref(1)
const state=useQuery(async signal=>getPage<FeeRow>(query('/transport/reconciliation',{...selected.value,page:page.value,per_page:20}),signal) as Promise<Page<FeeRow>&{summary:FeeSummary}>,false)
function compare(){
 if(!period.value||!head.value)return
 selected.value={period_id:period.value,fee_head_id:head.value,q:search.value.trim()}
 page.value=1
 void state.load()
}
function move(p:number){page.value=p;void state.load()}
const labels={matched:'Matched',duplicate_lines:'Duplicate fee lines',charge_without_allocation:'Charge without allocation',
 missing_invoice:'No invoice',missing_line:'Fee line missing',amount_mismatch:'Amount differs'}
</script>
<template>
 <section class="panel hr-card hr-stack" aria-label="Transport fee reconciliation">
  <h2>Transport fee reconciliation</h2><p class="hr-muted">Compare frozen fares at the invoice cutoff with the chosen charge line on issued invoices. This does not post payments, adjust invoices or include general fee concessions in the transport line.</p>
  <Alert v-if="options.error.value">{{options.error.value}} <button type="button" class="btn btn-secondary" @click="options.load">Retry options</button></Alert>
  <p v-if="options.loading.value" role="status">Loading billing options…</p>
  <form class="hr-row transport-fields" @submit.prevent="compare">
   <Field label="Issued billing period" for-id="tr-fin-period" required><select id="tr-fin-period" v-model.number="period" required><option :value="undefined">Choose a period</option><option v-for="p in options.value.value?.periods??[]" :key="p.id" :value="p.id">{{p.month}} · {{p.year_name}} · cutoff {{p.cutoff_on}}</option></select></Field>
   <Field label="Transport fee head" for-id="tr-fin-head" required><select id="tr-fin-head" v-model.number="head" required><option :value="undefined">Choose the existing fee head</option><option v-for="h in options.value.value?.heads??[]" :key="h.id" :value="h.id">{{h.name}} · {{h.code}}</option></select></Field>
   <Field label="Find student or invoice (optional)" for-id="tr-fin-q"><input id="tr-fin-q" v-model="search" maxlength="160" /></Field>
   <button type="submit" class="btn btn-primary hr-form-actions" :disabled="!period||!head||state.loading.value">Compare invoices</button>
  </form>
  <template v-if="selected">
   <RecordState :loading="state.loading.value" :error="state.error.value" :empty="!state.value.value?.data.length" empty-label="No transport allocations or matching fee lines in this billing period." @retry="state.load" />
   <template v-if="state.value.value">
    <h3>{{state.value.value.summary.month}} · {{state.value.value.summary.fee_head}}</h3>
    <p>Cutoff {{state.value.value.summary.cutoff_on}} · {{state.value.value.summary.compared}} students · Expected {{pkr(state.value.value.summary.expected_paisa)}} · Billed {{pkr(state.value.value.summary.billed_paisa)}} · Difference {{pkr(state.value.value.summary.difference_paisa)}}</p>
    <div class="transport-list">
     <article v-for="row in state.value.value.data" :key="row.enrollment_id" class="transport-list-row">
      <div><h3>{{row.student_name}} · {{row.admission_no}}</h3><p class="hr-muted">{{row.invoice_no??'No invoice'}} · Expected {{pkr(row.expected_paisa)}} · Billed {{pkr(row.billed_paisa)}}</p></div>
      <strong>{{labels[row.status]}}</strong>
     </article>
    </div>
    <RecordPages :meta="state.value.value.meta" :busy="state.loading.value" @move="move" />
   </template>
  </template>
 </section>
</template>
