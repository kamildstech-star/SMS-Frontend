import { ref } from 'vue'
import { api, ApiError, availableError } from '../../services/request'
import { needsReload } from '../attendance/state'
import { parseId, safeAttachmentName } from './model'
import type { Resource } from '../../services/contracts'
import type { Homework, HomeworkInput, Period, Room, Slot, SlotInput, Submission, TeacherWorkspace, TeachingOptions } from './contracts'

type Params = Record<string, string | number | null | undefined>

function url(path: string, params: Params = {}) {
  const search = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) if (v !== null && v !== undefined && v !== '') search.set(k, String(v))
  return '/api/v1' + path + (search.size ? '?' + search : '')
}
async function get<T>(path: string, params: Params, signal?: AbortSignal) {
  return (await api<Resource<T>>(url(path, params), 'GET', undefined, { signal })).data
}
async function write<T>(path: string, method: 'POST' | 'PATCH' | 'PUT' | 'DELETE', payload: unknown) {
  return (await api<Resource<T> | undefined>(url(path), method, payload))?.data
}

export function getOptions(params: Params, signal?: AbortSignal) { return get<TeachingOptions>('/timetable/options', params, signal) }
export function getSlots(params: Params, signal?: AbortSignal) { return get<Slot[]>('/timetable', params, signal) }
export function getHomework(params: Params, signal?: AbortSignal) { return get<Homework[]>('/homework', params, signal) }
export function getAssignment(id: number, signal?: AbortSignal) { return get<Homework>('/homework/' + id, {}, signal) }
export function getTeacherWorkspace(on?: string, signal?: AbortSignal) { return get<TeacherWorkspace>('/teacher-workspace', {on}, signal) }
export function saveRoom(row: Omit<Room, 'id'>, id?: number) { return write<Room>('/timetable/rooms' + (id ? '/' + id : ''), id ? 'PATCH' : 'POST', row) }
export function savePeriod(row: Omit<Period, 'id'>, id?: number) { return write<Period>('/timetable/periods' + (id ? '/' + id : ''), id ? 'PATCH' : 'POST', row) }
export function saveSlot(row: SlotInput, effectiveOn: string, prior?: Slot) { return write<Slot>('/timetable' + (prior ? '/' + prior.id : ''), prior ? 'PATCH' : 'POST', { ...row, effective_on:effectiveOn, ...(prior ? {expected_version:prior.version} : {}) }) }
export function removeSlot(row: Slot, effectiveOn: string) { return write<null>('/timetable/' + row.id, 'DELETE', {expected_version:row.version,effective_on:effectiveOn}) }
export function setSubstitution(row: Slot, value: {on: string; teacher_id: number; reason: string} | {on: string}) {
  return write<Slot>('/timetable/' + row.id + '/substitution', 'teacher_id' in value ? 'PUT' : 'DELETE', {...value,expected_version:row.version})
}
export function saveHomework(row: HomeworkInput, prior?: Homework) { return write<Homework>('/homework' + (prior ? '/' + prior.id : ''), prior ? 'PATCH' : 'POST', { ...row, ...(prior ? {expected_version:prior.version} : {}) }) }
export function homeworkStatus(row: Homework, action: 'publish' | 'close') { return write<Homework>('/homework/' + row.id + '/' + action, 'POST', {expected_version:row.version}) }
export function attachHomework(row: Homework, file: File) {
  const form = new FormData()
  form.append('file', file)
  form.append('expected_version', String(row.version))
  return write<Homework>('/homework/' + row.id + '/attachments', 'POST', form)
}
export function removeAttachment(row: Homework, attachment: number) { return write<Homework>('/homework/' + row.id + '/attachments/' + attachment, 'DELETE', {expected_version:row.version}) }
export async function downloadAttachment(assignment: number, attachment: number, filename: string, signal?: AbortSignal) {
  if (!parseId(assignment) || !parseId(attachment)) throw new TypeError('Invalid attachment.')
  const data = await api<Blob>(url('/homework/' + assignment + '/attachments/' + attachment), 'GET', undefined, {download:true, signal})
  if (signal?.aborted) return
  const href = URL.createObjectURL(data)
  const link = document.createElement('a')
  link.href = href
  link.download = safeAttachmentName(filename)
  link.click()
  setTimeout(() => URL.revokeObjectURL(href), 1000)
}
export function teachingError(failure: unknown) {
  if (failure instanceof ApiError && failure.status === 422) return Object.values(failure.fields).flat()[0] || availableError(failure)
  return availableError(failure, 'Could not complete the request. Review the latest school data before retrying.')
}
export function useTeachingMutation(reload: () => Promise<void>, onUncertain?: () => void) {
  const busy = ref(false)
  const success = ref('')
  const error = ref('')
  function clear() { error.value = ''; success.value = '' }
  async function run(action: () => Promise<unknown>, done: string) {
    if (busy.value) return false
    clear()
    busy.value = true
    try {
      await action()
      await reload()
      success.value = done
      return true
    } catch (failure) {
      error.value = teachingError(failure)
      if (needsReload(failure)) {
        onUncertain?.()
        await reload()
      }
      return false
    } finally { busy.value = false }
  }
  return { busy, success, error, clear, run }
}
export function getSubmissions(assignment: number, signal?: AbortSignal) { return get<Submission[]>('/homework/' + assignment + '/submissions', {}, signal) }
export function recordSubmission(row: Homework, student: number, payload: {received_on: string; feedback?: string | null; score?: number | null}) {
  return write<Homework>('/homework/' + row.id + '/submissions/' + student, 'PUT', {...payload,expected_version:row.version})
}
