import { api, ApiError, availableError } from '../../services/request'

export type Params = Record<string, string | number | undefined>
export type Meta = { current_page:number; last_page:number; per_page:number; total:number }
export type Envelope<T> = { data:T; meta?:Meta }

function toUrl(path: string, params: Params) {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) if (value !== '' && value !== undefined) search.set(key, String(value))
  return '/api/v1'+path+(search.size ? '?'+search : '')
}
export function list<T>(path: string, params: Params, signal?: AbortSignal) {
  return api<Envelope<T>>(toUrl(path,params),'GET',undefined,{signal})
}
export async function get<T>(path: string, params: Params = {}, signal?: AbortSignal) {
  return (await list<T>(path,params,signal)).data
}
export async function write<T>(path: string, payload: unknown, method: 'POST' | 'PUT' | 'PATCH' | 'DELETE' = 'POST') {
  return (await api<Envelope<T>>(toUrl(path,{}),method,payload)).data
}
export function message(error: unknown) {
  if (error instanceof ApiError && error.status===422) return Object.values(error.fields).find(x=>x.length)?.[0] || availableError(error)
  return availableError(error, 'Could not complete this request. Reload to check saved changes before retrying.')
}
