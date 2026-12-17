import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { api, ApiError, availableError } from '../../services/request'
import type { Page, Resource } from '../../services/contracts'

export type Filter = Record<string, string | number | boolean | null | undefined>
const endpoint = (path:string) => '/api/v1' + path
export function query(path:string, values:Filter) {
  const params = new URLSearchParams()
  for (const [name, value] of Object.entries(values)) {
    if (value !== '' && value != null) params.set(name,String(value))
  }
  const suffix = params.toString()
  return path + (suffix ? '?' + suffix : '')
}

export function getData<T>(path:string, signal?:AbortSignal) {
  return api<Resource<T>>(endpoint(path),'GET',undefined,{signal}).then(result => result.data)
}

export function getPage<T>(path:string, signal?:AbortSignal) {
  return api<Page<T> | Resource<T[]>>(endpoint(path),'GET',undefined,{signal})
}

export async function fetchOptions<T>(path:string, filter:Filter, signal?:AbortSignal) {
  const result: T[] = []
  for (let page = 1; page <= 100; ++page) {
    const response = await getPage<T>(query(path,{...filter,page,per_page:100}),signal)
    result.push(...response.data)
    if (!('meta' in response) || page >= response.meta.last_page) return result
  }
  throw new Error('Too many records. Refine the staff search and try again.')
}

export function sendData<T>(path:string, method:'POST'|'PATCH'|'PUT', payload:unknown) {
  return api<Resource<T>>(endpoint(path),method,payload).then(result => result.data)
}

export async function downloadPdf(path:string, filename:string, signal?:AbortSignal) {
  const blob = await api<Blob>(endpoint(path),'GET',undefined,{download:true,signal})
  if (signal?.aborted) return
  if (blob.type !== 'application/pdf') throw new Error('The server did not return a PDF.')
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  window.setTimeout(() => URL.revokeObjectURL(url),1000)
}

export function displayError(error:unknown) {
  if (error instanceof ApiError) {
    if (error.status === 422) return Object.values(error.fields).flat()[0] || availableError(error)
    if (error.status === 409) return (error.message || 'The record changed.') + ' Refresh the data, then review it again.'
    if (error.status === 503 || error.status >= 500) return 'The server did not confirm this operation. Check the latest records before trying again.'
  }
  return error instanceof Error ? error.message : availableError(error)
}

export function useQuery<T>(read:(signal:AbortSignal)=>Promise<T>, immediate=true) {
  const value = shallowRef<T>()
  const loading = ref(false)
  const error = ref('')
  let inflight:AbortController | undefined
  function reset() {
    inflight?.abort()
    value.value=undefined
    loading.value=false
    error.value=''
  }
  async function load() {
    reset()
    const current = new AbortController()
    inflight=current
    loading.value=true
    try {
      const data=await read(current.signal)
      if (!current.signal.aborted) value.value=data
    } catch (failure) {
      if (!current.signal.aborted) error.value=displayError(failure)
    } finally {
      if (!current.signal.aborted) loading.value=false
    }
  }
  if (immediate) onMounted(() => { void load() })
  onBeforeUnmount(reset)
  return {value, loading, error, load, reset}
}

export function useTable<T>(path:string, filters:()=>Filter=()=>({}), immediate=true) {
  const page = ref(1)
  const state = useQuery(signal=>getPage<T>(query(path,{...filters(),page:page.value,per_page:20}),signal),immediate)
  const rows = computed(() => state.value.value?.data ?? [])
  const meta = computed(() => {
    const result=state.value.value
    return result && 'meta' in result ? result.meta : undefined
  })
  function first() { page.value=1; return state.load() }
  function move(next:number) {
    if (!meta.value || next < 1 || next > meta.value.last_page || state.loading.value || next===page.value) return
    page.value=next
    return state.load()
  }
  return {...state, page, rows, meta, first, move}
}

export function useAction() {
  const busy=ref(false)
  const error=ref('')
  const notice=ref('')
  let mounted=true
  onBeforeUnmount(() => { mounted=false })
  function clear() { error.value=''; notice.value='' }
  async function run(work:()=>Promise<void>, success:string) {
    if (busy.value) return false
    busy.value=true
    clear()
    try {
      await work()
      if (!mounted) return false
      notice.value=success
      return true
    } catch (failure) {
      if (mounted) error.value=displayError(failure)
      return false
    } finally {
      if (mounted) busy.value=false
    }
  }
  return { busy, error, notice, run, clear }
}
