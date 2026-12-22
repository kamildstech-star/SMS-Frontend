<script setup lang="ts">
import { ref } from 'vue'
import PageHeading from '../../components/PageHeading.vue'
import Alert from '../../components/Alert.vue'
import Field from '../../components/Field.vue'
import StripeRefundEvidence from './StripeRefundEvidence.vue'
import { ApiError } from '../../services/request'
import { pkr } from '../fees/model'
import { useQuery } from '../hr/shared'
import { reconcileTestPayments } from './api'
import { paymentState, type TestPaymentState } from './model'
import '../hr/hr.css'

const openRefund=ref<number>()
const page=ref(1)
const status=ref<TestPaymentState|''>('')
const filter=ref<TestPaymentState|''>('')
const available=ref<boolean>()
const states:TestPaymentState[]=['creating','open','pending','simulated','unapplied','expired','failed']
const ledger=useQuery(async signal=>{
  try {
    const result=await reconcileTestPayments(page.value,filter.value,signal)
    if(!signal.aborted) available.value=true
    return result
  } catch (error) {
    if(error instanceof ApiError && error.status===404) {
      if(!signal.aborted) available.value=false
      return null
    }
    throw error
  }
})
function applyStatus(){page.value=1;filter.value=status.value;void ledger.load()}
function move(next:number){
  if(ledger.loading.value||next<1||next>(ledger.value.value?.meta.last_page??1))return
  page.value=next
  void ledger.load()
}
</script>
<template>
  <div class="hr-stack">
    <PageHeading section="FINANCE · TEST ONLY" title="Stripe test reconciliation"
      description="Review sandbox attempts and synthetic receipt evidence. These totals are excluded from actual school collections." />
    <section class="panel hr-card hr-stack" aria-label="Stripe test reconciliation">
      <div class="hr-row">
        <strong>Sandbox only. No live funds or school fee balance changes.</strong>
        <button class="btn btn-secondary btn-small" type="button" :disabled="ledger.loading.value" @click="ledger.load">Refresh test reconciliation</button>
      </div>
      <p v-if="available === false" role="status">Stripe test reconciliation is not enabled for this school.</p>
      <form v-if="available === true" class="hr-row" @submit.prevent="applyStatus">
        <Field label="Attempt status" for-id="stripe-test-status"><select id="stripe-test-status" v-model="status">
          <option value="">All statuses</option><option v-for="state in states" :key="state" :value="state">{{paymentState(state).label}}</option>
        </select></Field>
        <button type="submit" class="btn btn-secondary btn-small hr-form-actions" :disabled="ledger.loading.value">Filter attempts</button>
      </form>
      <p v-if="ledger.loading.value" role="status">Loading Stripe test attempts…</p>
      <Alert v-if="ledger.error.value">{{ledger.error.value}}</Alert>
      <template v-if="ledger.value.value">
        <dl class="hr-totals">
          <div><dt>Verified test amount</dt><dd>{{pkr(ledger.value.value.totals.simulated_paisa)}}</dd></div>
          <div><dt>Unapplied test amount</dt><dd>{{pkr(ledger.value.value.totals.unapplied_paisa)}}</dd></div>
          <div><dt>Pending test attempts</dt><dd>{{ledger.value.value.totals.pending_count}}</dd></div>
        </dl>
        <p v-if="!ledger.value.value.data.length">No Stripe test attempts match this view.</p>
        <ul v-else class="sandbox-register">
          <li v-for="row in ledger.value.value.data" :key="row.id">
            <div><strong>{{row.invoice_no}}</strong><p>Test attempt {{row.id}}<span v-if="row.created_at"> · {{row.created_at.slice(0,10)}}</span></p></div>
            <div><strong>{{pkr(row.amount_paisa)}}</strong><p>{{paymentState(row.status).label}}</p>
              <p v-if="row.status==='simulated' && row.outcome?.receipt_no">TEST receipt {{row.outcome.receipt_no}}</p>
              <p v-else-if="row.status==='unapplied'">Review the test evidence. Nothing posted to the actual fee ledger.</p>
              <button v-if="row.outcome && (row.status==='simulated'||row.status==='unapplied')" type="button"
                class="btn btn-secondary btn-small" :aria-expanded="openRefund===row.id"
                @click="openRefund=openRefund===row.id?undefined:row.id">Test refund evidence</button>
            </div>
            <StripeRefundEvidence v-if="openRefund===row.id" :key="row.id" :attempt="row.id" />
          </li>
        </ul>
        <nav v-if="ledger.value.value.meta.last_page>1" class="hr-row" aria-label="Stripe test reconciliation pages">
          <button type="button" class="btn btn-secondary btn-small" :disabled="page<=1" @click="move(page-1)">Previous</button>
          <span>Page {{ledger.value.value.meta.current_page}} of {{ledger.value.value.meta.last_page}}</span>
          <button type="button" class="btn btn-secondary btn-small" :disabled="page>=ledger.value.value.meta.last_page" @click="move(page+1)">Next</button>
        </nav>
      </template>
    </section>
  </div>
</template>
<style scoped>
.sandbox-register{list-style:none;padding:0;margin:0;display:grid;gap:.6rem}
.sandbox-register>li{display:flex;flex-wrap:wrap;gap:.6rem 1rem;justify-content:space-between;padding:.8rem;border:1px solid var(--border,#cbd5e1);border-radius:.6rem;overflow-wrap:anywhere}
.sandbox-register p{margin:.25rem 0 0}
</style>
