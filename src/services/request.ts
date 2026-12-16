export class ApiError extends Error {
  readonly status: number
  readonly fields: Record<string, string[]>
  readonly reference?: string
  constructor(status: number, message: string, fields: Record<string, string[]> = {}, reference?: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.fields = fields
    this.reference = reference
  }
}

export function readCookie(cookies: string, key: string): string | undefined {
  const part = cookies.split(';').map(s => s.trim()).find(s => s.startsWith(key + '='))
  if (!part) return
  try { return decodeURIComponent(part.slice(key.length + 1)) } catch { return }
}

export function availableError(error: unknown, fallback = 'Could not complete this request. Please try again.'): string {
  if (!(error instanceof ApiError)) return fallback
  if (error.status === 401) return 'Your session ended. Sign in again to continue.'
  if (error.status === 403) return 'You don’t have permission to perform this action.'
  if (error.status === 404) return 'This record could not be found.'
  if (error.status === 419) return 'This page’s security session expired. Retry the action or sign in again.'
  if (error.status === 429) return 'Too many attempts. Wait a moment, then try again.'
  if (error.status >= 500) return error.reference ? fallback + ' Reference: ' + error.reference : fallback
  return error.message || fallback
}

function validationMap(value: unknown): Record<string, string[]> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  return Object.fromEntries(Object.entries(value)
    .filter(([key, errors]) => /^(?!__proto__$|constructor$|prototype$)[\w.]+$/.test(key) && Array.isArray(errors) && errors.every(item => typeof item === 'string')))
}

export function fieldError(error: unknown, field: string, group = false): string {
  if (!(error instanceof ApiError)) return ''
  return error.fields[field]?.[0] || (group ? Object.entries(error.fields).find(([k]) => k.startsWith(field + '.'))?.[1]?.[0] : '') || ''
}

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

export function requestHeaders(method: Method, csrf: string | undefined, hasPayload: boolean): Headers {
  const headers = new Headers({ Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' })
  if (method !== 'GET' && csrf) headers.set('X-XSRF-TOKEN', csrf)
  if (hasPayload) headers.set('Content-Type', 'application/json')
  return headers
}

let csrfRequest: Promise<unknown> | undefined
let unauthorized: (() => void) | undefined
let csrfMismatch: (() => void) | undefined
export function setUnauthorizedHandler(handler: () => void) { unauthorized = handler }
export function setCsrfMismatchHandler(handler: () => void) { csrfMismatch = handler }

export async function ensureCsrf(force = false): Promise<void> {
  if (!force && readCookie(document.cookie, 'XSRF-TOKEN')) return
  csrfRequest ??= api<void>('/sanctum/csrf-cookie').finally(() => { csrfRequest = undefined })
  await csrfRequest
}

export async function api<T>(
  path: string,
  method: Method = 'GET',
  payload?: unknown,
  options: { signal?: AbortSignal; noSessionRedirect?: boolean; download?: boolean } = {},
): Promise<T> {
  if (!path.startsWith('/') || path.startsWith('//') || /[\u0000-\u001f\u007f\\]/.test(path)) throw new TypeError('API requests require a relative same-origin path.')
  if (method !== 'GET') await ensureCsrf()
  const multipart = typeof FormData !== 'undefined' && payload instanceof FormData
  let response: Response
  try {
    response = await fetch(path, {
      method, credentials: 'same-origin', redirect: 'error', cache: 'no-store', referrerPolicy: 'origin',
      headers: requestHeaders(method, readCookie(document.cookie, 'XSRF-TOKEN'), payload !== undefined && !multipart),
      body: multipart ? payload : payload === undefined ? undefined : JSON.stringify(payload), signal: options.signal,
    })
  } catch (error) {
    if (options.signal?.aborted) throw error
    throw new ApiError(503, 'The connection to the school server failed.')
  }
  if (response.status === 204) return undefined as T
  const responseRef = response.headers.get('X-Request-ID')
  if (options.download && response.ok) {
    if (!/^attachment(?:;|$)/i.test(response.headers.get('Content-Disposition') || '')) {
      throw new ApiError(502, 'The server did not return a private download.', {}, responseRef || undefined)
    }
    return await response.blob() as T
  }
  let body: { message?: string; errors?: unknown; reference?: string } | undefined
  if (response.headers.get('content-type')?.includes('json')) {
    try { body = await response.json() } catch { /* A malformed response is handled below. */ }
  }
  if (!response.ok) {
    if (response.status === 401 && !options.noSessionRedirect) unauthorized?.()
    // Refresh CSRF for the next deliberate attempt, without replaying any mutation.
    if (response.status === 419 && method !== 'GET') {
      if (!options.noSessionRedirect) csrfMismatch?.()
      void ensureCsrf(true).catch(() => {})
    }
    throw new ApiError(response.status, typeof body?.message === 'string' ? body.message : '', validationMap(body?.errors), responseRef || body?.reference)
  }
  if (body === undefined) throw new ApiError(502, 'Unexpected service response.', {}, responseRef || undefined)
  return body as T
}
