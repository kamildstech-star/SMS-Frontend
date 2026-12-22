import test from 'node:test'
import assert from 'node:assert/strict'
import { safeNext } from '../src/router/navigation.ts'
import { canEditStaffAccount, canManageRolePermissions } from '../src/services/access.ts'
import { api, availableError, ApiError, fieldError, readCookie, requestHeaders, setCsrfMismatchHandler, setUnauthorizedHandler } from '../src/services/request.ts'

test('redirects stay on the app and skip auth-page loops', () => {
  assert.equal(safeNext('/users?page=2'), '/users?page=2')
  assert.equal(safeNext('/settings#details'), '/settings#details')
  for (const bad of [undefined, ['//outside.test'], '//outside.test', 'https://outside.test', '/\\outside.test', '/\nusers', '/login?next=/users', '/LOGIN/', '/forgot-password', '/reset-password?token=some-token', '/Reset-Password/', '/session-unavailable?next=/users', '/SESSION-UNAVAILABLE/']) {
    assert.equal(safeNext(bad), '/dashboard')
  }
})

test('XSRF cookie is decoded and only mutations receive the CSRF header', () => {
  assert.equal(readCookie('session=private; XSRF-TOKEN=abc%3D%3D; theme=light', 'XSRF-TOKEN'), 'abc==')
  assert.equal(readCookie('XSRF-TOKEN=%XX', 'XSRF-TOKEN'), undefined)
  assert.equal(readCookie('OLD-XSRF-TOKEN=x', 'XSRF-TOKEN'), undefined)
  assert.equal(requestHeaders('GET', 'csrf', false).get('X-XSRF-TOKEN'), null)
  assert.equal(requestHeaders('POST', 'csrf', true).get('X-XSRF-TOKEN'), 'csrf')
  assert.equal(requestHeaders('PATCH', 'csrf', true).get('Content-Type'), 'application/json')
  assert.equal(requestHeaders('POST', 'csrf', false).get('Content-Type'), null)
})

test('safe error rendering handles validation groups and correlation without leaking server detail', () => {
  const invalid = new ApiError(422, 'Invalid input', { 'role_ids.1': ['Choose a valid role.'] })
  assert.equal(fieldError(invalid, 'role_ids'), '')
  assert.equal(fieldError(invalid, 'role_ids', true), 'Choose a valid role.')
  assert.match(availableError(new ApiError(503, 'Internal stack trace', {}, 'fixture-42')), /fixture-42/)
  assert.doesNotMatch(availableError(new ApiError(503, 'Internal stack trace')), /stack trace/)
  assert.match(availableError(new ApiError(403, 'secret error')), /permission/)
})

test('same-origin API initializes CSRF before writes and does not replay a rejected mutation', async () => {
  const originalFetch = globalThis.fetch
  const originalDocument = globalThis.document
  const sent = []
  globalThis.document = { cookie: '' }
  globalThis.fetch = async (url, options) => {
    sent.push([url, options])
    if (url === '/sanctum/csrf-cookie') {
      document.cookie = 'XSRF-TOKEN=fresh%3D'
      return new Response(null, { status: 204 })
    }
    return Response.json({ message: 'Mismatch' }, { status: 419 })
  }
  try {
    await assert.rejects(() => api('/login', 'POST', { email:'staff@example.test', password:'fictional' }), { status: 419 })
    assert.deepEqual(sent.map(([url, options]) => [url,options.method]), [
      ['/sanctum/csrf-cookie','GET'], ['/login','POST'], ['/sanctum/csrf-cookie','GET'],
    ])
    assert.equal(sent[1][1].credentials, 'same-origin')
    assert.equal(sent[1][1].headers.get('X-XSRF-TOKEN'), 'fresh=')
    assert.equal(sent[1][1].headers.get('Authorization'), null)
    assert.equal(sent[1][1].referrerPolicy, 'origin')
    await assert.rejects(() => api('//outside.test/path'), TypeError)
  } finally {
    globalThis.fetch = originalFetch
    globalThis.document = originalDocument
  }
})

test('session expiry is routed only for authenticated requests', async () => {
  const originalFetch = globalThis.fetch
  const originalDocument = globalThis.document
  let expired = 0
  setUnauthorizedHandler(() => { expired += 1 })
  globalThis.document = { cookie:'' }
  globalThis.fetch = async () => Response.json({ message:'Unauthenticated.' }, { status:401 })
  try {
    await assert.rejects(() => api('/api/v1/me','GET',undefined,{ noSessionRedirect:true }), { status:401 })
    assert.equal(expired,0)
    await assert.rejects(() => api('/api/v1/users'), { status:401 })
    assert.equal(expired,1)
  } finally {
    globalThis.fetch = originalFetch
    globalThis.document = originalDocument
    setUnauthorizedHandler(() => {})
  }
})

test('account edit controls honor self-protection, delegated role scope and unavailable catalogues', () => {
  const actorId = 1
  const available = new Set([2, 3])
  assert.equal(canEditStaffAccount(actorId, { id:8, role_ids:[2,3] }, true, available), true)
  assert.equal(canEditStaffAccount(actorId, { id:8, role_ids:[] }, true, new Set()), true)
  assert.equal(canEditStaffAccount(actorId, { id:8, role_ids:[4] }, true, available), false)
  assert.equal(canEditStaffAccount(actorId, { id:8, role_ids:[] }, false, available), false)
  assert.equal(canEditStaffAccount(actorId, { id:1, role_ids:[2] }, true, available), false)
  assert.equal(canEditStaffAccount(actorId, { id:8, role_ids:[] }, true, undefined), false)
})

test('role managers can only change roles and grant permissions within their own scope', () => {
  const allowed = new Set([2, 4])
  assert.equal(canManageRolePermissions([], allowed, false), true)
  assert.equal(canManageRolePermissions([2, 4], allowed, false), true)
  assert.equal(canManageRolePermissions([2, 5], allowed, false), false)
  assert.equal(canManageRolePermissions([2, 5], allowed, true), true)
})

test('419 invokes an optional session check without replaying the write or redirecting account recovery', async () => {
  const originalFetch = globalThis.fetch
  const originalDocument = globalThis.document
  const requests = []
  let sessionChecks = 0
  globalThis.document = { cookie:'XSRF-TOKEN=stale' }
  setCsrfMismatchHandler(() => { sessionChecks += 1 })
  globalThis.fetch = async (url, options) => {
    requests.push([url, options.method])
    return url === '/sanctum/csrf-cookie'
      ? new Response(null, { status:204 })
      : Response.json({message:'CSRF mismatch'}, {status:419})
  }
  try {
    await assert.rejects(() => api('/api/v1/settings','PATCH',{school_name:'Fixture school'}),{status:419})
    assert.equal(sessionChecks,1)
    await assert.rejects(() => api('/reset-password','POST',{}, { noSessionRedirect:true }),{status:419})
    assert.equal(sessionChecks,1)
    assert.deepEqual(requests.filter(([,method]) => method !== 'GET'), [
      ['/api/v1/settings','PATCH'], ['/reset-password','POST'],
    ])
  } finally {
    globalThis.fetch = originalFetch
    globalThis.document = originalDocument
    setCsrfMismatchHandler(() => {})
  }
})
