import { api } from '../../services/request'
import type { Resource } from '../../services/contracts'
import type { AdmissionSummary, Application, Enquiry, Guardian, GuardianLink, Options, Student, StudentDetail } from './model'
export type Query = Record<string,string|number|null|undefined>
export interface RegistryPage<T> extends Resource<T[]> { meta:{ current_page:number; last_page:number; total:number; per_page?:number } }
export const v1 = '/api/v1'
export function address(path:string,query:Query={}) {
  const qs = new URLSearchParams()
  for (const [key,value] of Object.entries(query)) if (value !== undefined && value !== null && value !== '') qs.set(key,String(value))
  return v1 + path + (qs.size ? '?' + qs : '')
}
export function registryPage<T>(path:string,query:Query={},signal?:AbortSignal) {
  return api<RegistryPage<T>>(address(path,query),'GET',undefined,{signal})
}
export async function readRecord<T>(path:string,signal?:AbortSignal) {
  return (await api<Resource<T>>(address(path),'GET',undefined,{signal})).data
}
export async function writeRecord<T>(path:string,body:unknown,method:'POST'|'PATCH'='POST') {
  return (await api<Resource<T>>(address(path),method,body)).data
}
export const admissionSummary = (signal?:AbortSignal) => readRecord<AdmissionSummary>('/admissions/summary',signal)
export const enquiries = (query:Query,signal?:AbortSignal) => registryPage<Enquiry>('/admissions/enquiries',query,signal)
export const applications = (query:Query,signal?:AbortSignal) => registryPage<Application>('/admissions',query,signal)
export const students = (query:Query,signal?:AbortSignal) => registryPage<Student>('/students',query,signal)
export const guardians = (query:Query,signal?:AbortSignal) => registryPage<Guardian>('/guardians',query,signal)
export const schoolOptions = (signal?:AbortSignal) => readRecord<Options>('/students/options',signal)
export const student = (id:number,signal?:AbortSignal) => readRecord<StudentDetail>('/students/'+id,signal)
export const application = (id:number,signal?:AbortSignal) => readRecord<Application>('/admissions/'+id,signal)
export const saveStudent = (body:unknown,id?:number) => writeRecord<StudentDetail>(id ? '/students/'+id : '/students',body,id ? 'PATCH' : 'POST')
export const saveApplication = (body:unknown,id?:number) => writeRecord<Application>(id ? '/admissions/'+id : '/admissions',body,id ? 'PATCH' : 'POST')
export const saveGuardian = (body:unknown,id?:number) => writeRecord<Guardian>(id ? '/guardians/'+id : '/guardians',body,id ? 'PATCH' : 'POST')
export const saveEnquiry = (body:unknown,id?:number) => writeRecord<Enquiry>(id ? '/admissions/enquiries/'+id : '/admissions/enquiries',body,id ? 'PATCH' : 'POST')
export const saveGuardianLink = (studentId:number,body:unknown,id?:number) => writeRecord<GuardianLink>('/students/'+studentId+'/guardians'+(id ? '/'+id : ''),body,id ? 'PATCH' : 'POST')
