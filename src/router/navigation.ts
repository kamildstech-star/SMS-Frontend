export function safeNext(value: unknown): string {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') || /[\\\u0000-\u001f]/.test(value)) return '/dashboard'
  const path = value.split(/[?#]/, 1)[0].replace(/\/+$/, '').toLowerCase()
  if (['/login', '/forgot-password', '/reset-password', '/session-unavailable'].includes(path)) return '/dashboard'
  return value
}
