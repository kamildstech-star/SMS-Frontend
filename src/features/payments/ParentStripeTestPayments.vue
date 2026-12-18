<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { useRoute } from 'vue-router'
import Alert from '../../components/Alert.vue'
import { ApiError, availableError } from '../../services/request'
import { pkr } from '../fees/model'
import { prepareTestCheckout, readTestPayments, type FamilyTestPayments, type TestAttempt } from './api'
import { createTestCheckoutIntent, paymentState, stripeTestCheckoutUrl, stripeTestReturnFlag } from './model'

const props=defineProps<{child:number}>()
const route=useRoute()
const returned=computed(()=>stripeTestReturnFlag(route.query.stripe_test))
const snapshot=shallowRef<FamilyTestPayments>()
const error=ref('')
const loading=ref(false)
const verified=ref(false)
const starting=ref<number>()
const leaving=ref(false)
let viewActive=true
let checks=0
let timer:ReturnType<typeof setTimeout>|undefined
let reading:AbortController|undefined
let writing:AbortController|undefined
const intent=createTestCheckoutIntent()

const latest=computed(()=>{
  const rows=new Map<number,TestAttempt>()
  for(const attempt of snapshot.value?.attempts??[]) {
    if((rows.get(attempt.invoice_id)?.id??0)<attempt.id) rows.set(attempt.invoice_id,attempt)
  }
  return [...rows.values()].sort((a,b)=>b.id-a.id)
})
const open=computed(()=>latest.value.filter(a=>snapshot.value?.enabled&&a.status==='open'&&!!stripeTestCheckoutUrl(a.checkout_url)))
const eligible=computed(()=>(snapshot.value?.eligible_invoices??[]).filter(x=>{
  const current=latest.value.find(row=>row.invoice_id===x.id)
  if(!current)return true
  if(current.status==='creating'||(intent.armedFor(x.id)&&current.status==='open'&&!stripeTestCheckoutUrl(current.checkout_url)))return true
  return current.status==='failed'||current.status==='expired'
}))
function recoverable(attempt:TestAttempt){
  return snapshot.value?.enabled===true && intent.armedFor(attempt.invoice_id)
    && (attempt.status==='creating'||(attempt.status==='open' && !stripeTestCheckoutUrl(attempt.checkout_url)))
}
const visible=computed(()=>returned.value||snapshot.value?.enabled===true||!!latest.value.length||!!error.value)
const quietPollText=ref('')
function clearTimer(){ if(timer!==undefined) { clearTimeout(timer);timer=undefined } }
function schedule(){
  clearTimer()
  if(!viewActive||!snapshot.value?.enabled||leaving.value)return
  const pending=latest.value.some(a=>['creating','pending'].includes(a.status)||(returned.value&&a.status==='open'))
  if(!pending||checks>=12)return
  timer=setTimeout(()=>{
    checks++;void refresh(false)
  },2500)
}
async function refresh(manual=true){
  if(!viewActive)return
  if(manual){checks=0;error.value='';quietPollText.value=''}
  clearTimer()
  reading?.abort()
  const c=new AbortController()
  reading=c
  loading.value=true
  try{
    const next=await readTestPayments(props.child,c.signal)
    if(!c.signal.aborted){
      snapshot.value=next
      verified.value=true
      quietPollText.value=''
    }
  }catch(failure){
    if(!c.signal.aborted){
      verified.value=false
      if(failure instanceof ApiError && (failure.status===401||failure.status===403||failure.status===404)) {
        snapshot.value=undefined
      }
      const message=availableError(failure,'Test status could not be refreshed. No real school fees were paid.')
      if(manual) error.value=message
      else quietPollText.value=message
    }
  }finally{
    if(!c.signal.aborted){loading.value=false;schedule()}
  }
}
async function start(invoice:number){
  if(starting.value!==undefined||leaving.value||!verified.value||!snapshot.value?.enabled||(!eligible.value.some(inv=>inv.id===invoice)&&!latest.value.some(a=>a.invoice_id===invoice&&recoverable(a))))return
  error.value=''
  const c=new AbortController()
  writing=c
  starting.value=invoice
  clearTimer()
  try{
    const key=intent.prepare(invoice)
    const result=await prepareTestCheckout(props.child,invoice,key,c.signal)
    if(c.signal.aborted||!viewActive)return
    if(result.invoice_id!==invoice) throw new Error('The server did not return the selected invoice.')
    const prior=snapshot.value
    if(prior) snapshot.value={...prior,attempts:[result,...prior.attempts.filter(row=>row.id!==result.id)]}
    intent.clear(invoice)
    await refresh()
    if(!stripeTestCheckoutUrl(result.checkout_url)&&result.status==='open'){
      error.value='The test checkout link was not verified. Do not use it. Refresh test status or ask the school office.'
    }
  }catch(failure){
    if(!c.signal.aborted&&viewActive){
      if(failure instanceof ApiError && [401,403,404,419,422].includes(failure.status)) intent.clear(invoice)
      const fallback='Test checkout setup could not be confirmed. Refresh or retry the same invoice. Nothing was applied to the school ledger.'
      await refresh()
      error.value=availableError(failure,fallback)
    }
  }finally{
    if(!c.signal.aborted)starting.value=undefined
  }
}
function follow(event:MouseEvent){
  if(leaving.value||starting.value!==undefined){event.preventDefault();return}
  leaving.value=true
  clearTimer()
}
function pageShown(event:PageTransitionEvent){
  if(event.persisted){leaving.value=false;void refresh()}
}
onMounted(()=>{window.addEventListener('pageshow',pageShown);void refresh()})
watch(returned,on=>{if(on)void refresh()})
onBeforeUnmount(()=>{
  viewActive=false
  clearTimer()
  reading?.abort()
  writing?.abort()
  window.removeEventListener('pageshow',pageShown)
})
</script>
<template>
  <section v-if="visible" class="portal-stack" aria-label="Stripe test payments">
    <div class="portal-test-banner">
      <h3>Stripe test payments</h3>
      <p><strong>TEST ONLY.</strong> Use Stripe’s test card details, not a real card. Test payments and test receipts do not change the school’s actual fee balance.</p>
    </div>
    <p v-if="returned" role="status">Back from test checkout. Status below is verified by the school server; returning does not mean payment succeeded.</p>
    <Alert v-if="error">{{error}}</Alert>
    <p v-if="quietPollText" role="status">{{quietPollText}}</p>
    <p v-if="!snapshot?.enabled && !loading && !error" class="portal-muted">Test checkout is not available for this account right now.</p>
    <p v-if="loading && !snapshot" role="status">Checking test payments…</p>
    <div><button type="button" class="btn btn-secondary btn-small" :disabled="loading||starting!==undefined||leaving" @click="refresh()">Refresh test status</button></div>
    <template v-if="snapshot?.enabled">
      <p v-if="!eligible.length&&!open.length&&!latest.some(a=>paymentState(a.status).pending)" class="portal-muted">No invoices are available for a new test checkout.</p>
      <ul v-if="eligible.length" class="portal-list" aria-label="Invoices eligible for test checkout">
        <li v-for="invoice in eligible" :key="invoice.id" class="portal-flex portal-between">
          <span><strong>{{invoice.invoice_no}}</strong> · Test amount {{pkr(invoice.balance_paisa)}}</span>
          <button type="button" class="btn btn-secondary btn-small" :disabled="loading||!verified||starting!==undefined||leaving||intent.blockedFor(invoice.id)" @click="start(invoice.id)">
            {{starting===invoice.id?'Preparing test checkout…':intent.armedFor(invoice.id)?'Retry this test invoice':latest.some(a=>a.invoice_id===invoice.id&&a.status==='creating')?'Resume test setup':'Prepare test checkout'}}
          </button>
        </li>
      </ul>
    </template>
    <div v-if="latest.length" aria-label="Recent Stripe test attempts">
      <h4>Latest attempt per test invoice</h4>
      <ul class="portal-list">
        <li v-for="attempt in latest" :key="attempt.id">
          <strong>{{attempt.invoice_no}} · {{pkr(attempt.amount_paisa)}}</strong>
          <p>{{paymentState(attempt.status).label}}</p>
          <p v-if="attempt.status==='simulated' && attempt.outcome?.receipt_no"><strong>TEST receipt:</strong> {{attempt.outcome.receipt_no}} (not a school receipt)</p>
          <p v-else-if="attempt.status==='unapplied'" class="portal-muted">Stripe reported a test result, but the school server could not apply it to the simulation. Ask the finance office to review it.</p>
          <a v-if="verified && snapshot?.enabled && attempt.status==='open' && stripeTestCheckoutUrl(attempt.checkout_url)"
             :href="stripeTestCheckoutUrl(attempt.checkout_url)" rel="noreferrer" referrerpolicy="no-referrer"
             class="btn btn-primary btn-small" :aria-disabled="leaving||starting!==undefined" @click="follow">Continue to Stripe test checkout</a>
          <button v-else-if="recoverable(attempt)&&!eligible.some(invoice=>invoice.id===attempt.invoice_id)" type="button" class="btn btn-secondary btn-small"
            :disabled="loading||!verified||starting!==undefined||leaving" @click="start(attempt.invoice_id)">Retry this test setup</button>
        </li>
      </ul>
    </div>
  </section>
</template>
<style scoped>
.portal-test-banner{background:var(--surface-muted,#f3f6fb);border:1px solid var(--border,#cbd5e1);border-radius:.75rem;padding:1rem;overflow-wrap:anywhere}
.portal-test-banner h3,.portal-test-banner p{margin:0}
.portal-test-banner p{margin-top:.4rem}
[aria-disabled="true"]{opacity:.65}
</style>
