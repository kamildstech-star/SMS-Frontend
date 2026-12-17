import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { ApiError } from '../../../services/request'
import { sendData,useAction } from '../../hr/shared'
import { ledgerIntent } from './model'

export function useLedgerWrite() {
  const action=useAction()
  const unresolved=ref(false)
  const intent=ledgerIntent(()=>globalThis.crypto.randomUUID())
  const guarded=computed(()=>action.busy.value || unresolved.value)
  const leaving=(event:BeforeUnloadEvent)=>{ if (guarded.value) { event.preventDefault();event.returnValue='' } }
  const stopWatch=watch(guarded, flag=>{
    if (flag) window.addEventListener('beforeunload',leaving)
    else window.removeEventListener('beforeunload',leaving)
  })
  onBeforeRouteLeave(to=>to.name==='login' || !guarded.value || window.confirm(
    'The last action was not confirmed. Inspect the latest ledger before sending it again. Leave this screen?',
  ))
  onBeforeUnmount(()=>{ stopWatch();window.removeEventListener('beforeunload',leaving) })
  function discard() { intent.clear(); unresolved.value=false; action.clear() }
  async function post<T>(path:string, payload:Record<string,unknown>, idempotent=true) {
    const key=idempotent?intent.begin(path,payload):undefined
    try {
      const result=await sendData<T>(path,'POST',key?{...payload,idempotency_key:key}:payload)
      intent.clear()
      unresolved.value=false
      return result
    } catch (error) {
      if (!idempotent || !(error instanceof ApiError) || error.status>=500 || error.status===408) {
        if (idempotent) intent.unconfirmed()
        // A review decision is not automatically replayed. Its latest status must be inspected instead.
        unresolved.value=idempotent
      } else if (!unresolved.value) {
        intent.clear()
      }
      throw error
    }
  }
  return {...action, unresolved, discard, post}
}
