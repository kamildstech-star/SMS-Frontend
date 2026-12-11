import { onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { ApiError, availableError } from '../../services/request'
import { feeList, type FeePage, type Filters } from './api'

export function useRead<T>(request: (signal:AbortSignal) => Promise<T>, immediate = true) {
  const value = shallowRef<T>()
  const error = shallowRef<unknown>()
  const busy = ref(false)
  let pending: AbortController | undefined
  async function load() {
    pending?.abort()
    const run = new AbortController()
    pending = run
    value.value = undefined
    error.value = undefined
    busy.value = true
    try {
      const data = await request(run.signal)
      if (!run.signal.aborted) value.value = data
    } catch (failure) {
      if (!run.signal.aborted) error.value = failure
    } finally {
      if (!run.signal.aborted) busy.value = false
    }
  }
  function reset() {
    pending?.abort()
    value.value = undefined
    error.value = undefined
    busy.value = false
  }
  if (immediate) void load()
  onBeforeUnmount(() => pending?.abort())
  return { value, error, busy, load, reset }
}

export function useFeeList<T>(path: string, filters: () => Filters = () => ({}), enabled: () => boolean = () => true) {
  const page = ref(1)
  const state = useRead<FeePage<T>>(signal => feeList<T>(path, {...filters(), page:page.value}, signal), false)
  async function load() {
    if (!enabled()) { state.reset(); return }
    await state.load()
    const last = state.value.value?.meta.last_page || 1
    if (state.value.value && page.value > last) page.value = last
  }
  function first() { if (page.value === 1) void load(); else page.value = 1 }
  watch(page, load, {immediate:true})
  return { ...state, page, load, first }
}

export function financeError(error: unknown) {
  if (error instanceof ApiError && error.status === 422) {
    const message = Object.values(error.fields).find(errors => errors.length)?.[0]
    return message || availableError(error)
  }
  if (error instanceof Error && !(error instanceof ApiError)) return error.message
  return availableError(error)
}

export function useWrite() {
  const busy = ref(false)
  const error = shallowRef<unknown>()
  const success = ref('')
  async function run(action:() => Promise<string | void>) {
    if (busy.value) return
    busy.value = true
    error.value = undefined
    success.value = ''
    try { success.value = await action() || '' }
    catch (failure) { error.value = failure }
    finally { busy.value = false }
  }
  function clear() { error.value = undefined; success.value = '' }
  return { busy, error, success, run, clear }
}
