import { onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import type { RegistryPage } from './api'

export function usePage<T>(load:(page:number,signal:AbortSignal)=>Promise<RegistryPage<T>>) {
  const data = shallowRef<RegistryPage<T>>()
  const busy = ref(true)
  const error = shallowRef<unknown>()
  const page = ref(1)
  let current:AbortController|undefined
  async function reload() {
    current?.abort()
    const request = new AbortController()
    current = request
    busy.value = true
    error.value = undefined
    try {
      const next = await load(page.value,request.signal)
      if (!request.signal.aborted) {
        if (page.value > Math.max(1,next.meta.last_page)) page.value = Math.max(1,next.meta.last_page)
        else data.value = next
      }
    } catch (failure) {
      if (!request.signal.aborted) {
        data.value = undefined
        error.value = failure
      }
    } finally {
      if (!request.signal.aborted) busy.value = false
    }
  }
  function first() { if (page.value !== 1) page.value = 1; else void reload() }
  watch(page,reload,{immediate:true})
  onBeforeUnmount(() => current?.abort())
  return { data, busy, error, page, reload, first }
}
