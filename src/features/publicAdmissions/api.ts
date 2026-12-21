import { api } from '../../services/request'
import type { IntakeOptions, PublicAdmissionState } from './model'

type Data<T> = {data: T}
const publicPath = '/api/v1/public/admissions'
const staffPath = '/api/v1/admissions/public-intake'

export interface PublicIntakeStatus {
  reference: string
  status: PublicAdmissionState
  received_at: string
}
export interface PublicIntakeReceipt {
  reference: string
  status: 'received'
  tracking_key: string
}
export const publicIntakeOptions = (signal?: AbortSignal) =>
  api<Data<IntakeOptions>>(publicPath + '/options', 'GET', undefined, {signal, noSessionRedirect:true})
export const submitPublicIntake = (form: FormData, signal?: AbortSignal) =>
  api<Data<PublicIntakeReceipt>>(publicPath + '/applications', 'POST', form, {signal, noSessionRedirect:true})
export const trackPublicIntake = (reference: string, tracking_key: string, signal?: AbortSignal) =>
  api<Data<PublicIntakeStatus>>(publicPath + '/status', 'POST', {reference, tracking_key}, {signal, noSessionRedirect:true})

export interface IntakeDocument {kind:string; size_bytes:number; mime_type:string}
export interface StaffIntake extends PublicIntakeStatus {
  id:number
  student_name:string
  birth_date:string
  guardian_name:string
  guardian_email:string
  guardian_phone:string
  academic_year_id:number
  grade_id:number
  academic_year_name:string
  grade_name:string
  duplicate_candidate:boolean
  application_id:number|null
  has_documents?:boolean
  documents:IntakeDocument[]
}
export interface IntakePage { data: StaffIntake[]; meta:{current_page:number;last_page:number;per_page:number;total:number} }
export interface IntakeSection { id:number; name:string; code:string }
export const staffIntake = (page:number, signal?:AbortSignal) =>
  api<IntakePage>(staffPath + '?page=' + page, 'GET', undefined, {signal})
export const intakeSections = (id:number, signal?:AbortSignal) =>
  api<Data<IntakeSection[]>>(staffPath + '/' + id + '/placement-options', 'GET', undefined, {signal})
export const downloadIntakeDocument = (id:number, kind:string, signal?:AbortSignal) =>
  api<Blob>(staffPath + '/' + id + '/documents/' + encodeURIComponent(kind), 'GET', undefined, {signal, download:true})
export const handoffIntake = (id:number, section_id:number, starts_on:string, signal?:AbortSignal) =>
  api<Data<{application_id:number;status:PublicAdmissionState}>>(staffPath + '/' + id + '/handoff', 'POST', {section_id, starts_on}, {signal})
export const dismissIntake = (id:number, reason:string, signal?:AbortSignal) =>
  api<Data<{id:number;status:'closed'}>>(staffPath + '/' + id + '/dismiss', 'POST', {reason}, {signal})
