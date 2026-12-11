import { onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'
import { ApiError, availableError } from '../../services/request'

export function useAttendanceRead<T>() {
  const value=shallowRef<T>()
  const error=shallowRef<unknown>()
  const busy=ref(false)
  let last:((signal:AbortSignal)=>Promise<T>)|undefined
  let pending:AbortController|undefined
  function reset() {
    pending?.abort()
    last=undefined
    value.value=undefined
    error.value=undefined
    busy.value=false
  }
  async function load(request?: (signal:AbortSignal)=>Promise<T>) {
    if (request) last=request
    if (!last) return
    pending?.abort()
    const run=new AbortController()
    pending=run
    busy.value=true
    value.value=undefined
    error.value=undefined
    try {
      const result=await last(run.signal)
      if (!run.signal.aborted) value.value=result
    } catch (failure) {
      if (!run.signal.aborted) error.value=failure
    } finally {
      if (!run.signal.aborted) busy.value=false
    }
  }
  onBeforeUnmount(reset)
  return {value,error,busy,load,reset}
}

export function attendanceError(failure:unknown) {
  if (failure instanceof ApiError) {
    if (failure.status===503) return 'Could not reach the school server. Check your connection and try again.'
    if (failure.status===422) return Object.values(failure.fields).find(messages=>messages.length)?.[0] || failure.message
  }
  return availableError(failure,'The attendance request could not be completed.')
}
export function needsReload(failure:unknown) {
  return !(failure instanceof ApiError) || failure.status===409 || failure.status===408 || failure.status>=500
}
export function useEditGuard(blocked:()=>boolean,message:string) {
  const confirmLeave=()=>!blocked() || window.confirm(message)
  const onUnload=(event:BeforeUnloadEvent)=>{
    if (!blocked()) return
    event.preventDefault()
    event.returnValue=''
  }
  onBeforeRouteLeave(to=>to.name==='login' || confirmLeave())
  onBeforeRouteUpdate(confirmLeave)
  const stop=watch(blocked,value=>{
    if (value) window.addEventListener('beforeunload',onUnload)
    else window.removeEventListener('beforeunload',onUnload)
  },{immediate:true})
  onBeforeUnmount(()=>{stop();window.removeEventListener('beforeunload',onUnload)})
  return confirmLeave
}
