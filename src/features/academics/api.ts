import { api } from '../../services/request'
import type { Resource } from '../../services/contracts'
import { yearTransitionPayload } from './model'
import type { AcademicResource, AcademicRow, Draft, LookupResource } from './model'

const prefix = '/api/v1/academics'
export interface AcademicPage {
  data: AcademicRow[]
  meta: { current_page: number; last_page: number; per_page: number; total: number }
}
export async function academicContext(signal?: AbortSignal) {
  return (await api<Resource<{ current_year_id: number|null }>>(prefix, 'GET', undefined, { signal })).data
}
export function listAcademic(resource: LookupResource, options: { yearId?: number|null; staffId?: number; query?: string; status?: string; page?: number; perPage?: number; signal?: AbortSignal } = {}) {
  const params = new URLSearchParams({page:String(options.page ?? 1), per_page:String(options.perPage ?? 15)})
  if (options.yearId != null) params.set('year_id',String(options.yearId))
  if (options.staffId != null) params.set('staff_id',String(options.staffId))
  if (options.query) params.set('q',options.query)
  if (options.status) params.set('status',options.status)
  return api<AcademicPage>(`${prefix}/${resource}?${params}`, 'GET', undefined, { signal:options.signal })
}
export async function allAcademic(resource: LookupResource, options: { yearId?: number|null; staffId?: number; signal?: AbortSignal } = {}): Promise<AcademicRow[]> {
  const first = await listAcademic(resource,{ ...options, perPage:100 })
  const rows = [...first.data]
  for (let page = 2; page <= first.meta.last_page; page++) {
    const following = await listAcademic(resource,{ ...options,page,perPage:100 })
    rows.push(...following.data)
  }
  return rows
}
export async function saveAcademic(resource: AcademicResource, body: Draft, id?: number) {
  return (await api<Resource<AcademicRow>>(
    id === undefined ? `${prefix}/${resource}` : `${prefix}/${resource}/${id}`,
    id === undefined ? 'POST' : 'PATCH',body,
  )).data
}
export async function changeYear(action: 'activate'|'close', yearId: number, expectedCurrent: number|null) {
  return (await api<Resource<AcademicRow>>(`${prefix}/years/${yearId}/${action}`,'POST',yearTransitionPayload(action,expectedCurrent))).data
}
