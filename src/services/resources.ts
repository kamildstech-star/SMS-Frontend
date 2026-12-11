import { api } from './request'
import type { Page, Permission, Resource, Role, RoleInput, SessionUser, Settings, User, UserInput } from './contracts'

export async function currentUser() { return (await api<Resource<SessionUser>>('/api/v1/me', 'GET', undefined, { noSessionRedirect: true })).data }
export async function updateProfile(name: string) { return (await api<Resource<SessionUser>>('/api/v1/me', 'PATCH', {name})).data }
export async function listUsers(q: string, page = 1, signal?: AbortSignal) {
  const params = new URLSearchParams({ page: String(page) })
  if (q.trim()) params.set('q', q.trim())
  return api<Page<User>>('/api/v1/users?' + params.toString(), 'GET', undefined, {signal})
}
export async function getUser(id: number) { return (await api<Resource<User>>('/api/v1/users/' + id)).data }
export async function saveUser(input: UserInput, id?: number) {
  return (await api<Resource<User>>(id === undefined ? '/api/v1/users' : '/api/v1/users/' + id, id === undefined ? 'POST' : 'PATCH', input)).data
}
export async function listRoles(assignable = false) { return (await api<Resource<Role[]>>('/api/v1/roles' + (assignable ? '?assignable=1' : ''))).data }
export async function listPermissions() { return (await api<Resource<Permission[]>>('/api/v1/permissions')).data }
export async function saveRole(input: RoleInput, id?: number) {
  return (await api<Resource<Role>>(id === undefined ? '/api/v1/roles' : '/api/v1/roles/' + id, id === undefined ? 'POST' : 'PATCH', input)).data
}
export async function getSettings() { return (await api<Resource<Settings>>('/api/v1/settings')).data }
export async function saveSettings(settings: Settings) { return (await api<Resource<Settings>>('/api/v1/settings', 'PATCH', settings)).data }
