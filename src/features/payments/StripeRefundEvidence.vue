<script setup lang="ts">
import { ref } from 'vue'
import Alert from '../../components/Alert.vue'
import Field from '../../components/Field.vue'
import { pkr } from '../fees/model'
import { displayError, useQuery } from '../hr/shared'
import { readTestRefunds, recordTestRefund } from './api'
import { stripeTestRefundId } from './model'

const props=defineProps<{attempt:number}>()
const query=useQuery(signal=>readTestRefunds(props.attempt,signal))
const refundId=ref('')
const saving=ref(false)
const message=ref('')
const error=ref('')
async function record(){
  if(saving.value || !query.value.value?.can_reconcile) return
  message.value=''
  error.value=''
  const id=stripeTestRefundId(refundId.value)
  if(!id){error.value='Enter a Stripe refund reference starting with re_.';return}
  saving.value=true
  try {
    await recordTestRefund(props.attempt,id)
    refundId.value=''
    message.value='Verified sandbox refund evidence recorded. No money was moved.'
    await query.load()
  } catch(failure){error.value=displayError(failure)}
  finally{saving.value=false}
}
</script>
<template>
  <section class="hr-stack refund-evidence" :aria-label="'Refund evidence for test attempt '+attempt">
    <p>Record evidence of a refund already completed in the same Stripe Sandbox. This does not issue a refund or change the school invoice.</p>
    <p v-if="query.loading.value" role="status">Loading test refund evidence…</p>
    <Alert v-if="query.error.value">{{query.error.value}}</Alert>
    <Alert v-if="error">{{error}}</Alert>
    <p v-if="message" role="status">{{message}}</p>
    <template v-if="query.value.value">
      <dl class="hr-totals">
        <div><dt>Test captured</dt><dd>{{pkr(query.value.value.captured_paisa)}}</dd></div>
        <div><dt>Test refunds recorded</dt><dd>{{pkr(query.value.value.reconciled_refund_paisa)}}</dd></div>
        <div><dt>Net test captured</dt><dd>{{pkr(query.value.value.net_test_captured_paisa)}}</dd></div>
      </dl>
      <p v-if="!query.value.value.refunds.length">No verified refund evidence recorded.</p>
      <ul v-else>
        <li v-for="refund in query.value.value.refunds" :key="refund.id">
          {{refund.refund_id}} · {{pkr(refund.amount_paisa)}}
        </li>
      </ul>
      <form v-if="query.value.value.can_reconcile" class="hr-row" @submit.prevent="record">
        <Field label="Stripe sandbox refund reference" :for-id="'refund-reference-'+attempt">
          <input :id="'refund-reference-'+attempt" v-model="refundId" placeholder="re_…" maxlength="100"
            required autocomplete="off" :disabled="saving" />
        </Field>
        <button type="submit" class="btn btn-secondary btn-small hr-form-actions" :disabled="saving">
          {{saving?'Verifying…':'Verify and record'}}
        </button>
      </form>
    </template>
  </section>
</template>
<style scoped>
.refund-evidence{flex:1 0 100%;border-top:1px solid var(--border,#cbd5e1);padding-top:.65rem}
</style>
