import { api, ApiError, availableError } from '../../services/request'
import type { Resource } from '../../services/contracts'
import type { AttendanceHistory, Care, ChildRecord, Identity, IdentityOptions, InboxItem, Notice, PortalWork, Preferences, StaffWork, Viewer } from './contracts'
import { safePortalFilename } from './model'

function pathId(id:number) {
  if (!Number.isSafeInteger(id) || id<=0) throw new TypeError('Invalid school record.')
  return id
}
const path = (child:number) => '/portal/children/'+pathId(child)
const hw = (child:number,work:number) => path(child)+'/homework/'+pathId(work)
const prefix = '/api/v1'
type Method = 'POST'|'PATCH'|'PUT'|'DELETE'
export async function read<T>(url:string,signal?:AbortSignal) {return (await api<Resource<T>>(prefix+url,'GET',undefined,{signal})).data}
export async function write<T>(url:string,method:Method,payload?:unknown) {return (await api<Resource<T>|undefined>(prefix+url,method,payload))?.data}
export const getViewer=(signal?:AbortSignal)=>api<Viewer>(prefix+'/portal/children','GET',undefined,{signal})
export const childRecord=(child:number,signal?:AbortSignal)=>read<ChildRecord>(path(child),signal)
export const childAttendance=(child:number,month:string,signal?:AbortSignal)=>read<AttendanceHistory>(path(child)+'/attendance?'+new URLSearchParams({month}),signal)
export const familyHomework=(child:number,signal?:AbortSignal)=>read<PortalWork[]>(path(child)+'/homework',signal)
export function submitHomework(child:number,work:number,file:File) {
  const data=new FormData();data.append('file',file);return write<unknown>(hw(child,work)+'/submission','POST',data)
}
export const careList=(child:number,signal?:AbortSignal)=>read<Care[]>(path(child)+'/care',signal)
export const careCreate=(child:number,body:unknown)=>write<Care>(path(child)+'/care','POST',body)
export const identityList=(signal?:AbortSignal)=>read<Identity[]>('/portal-identities',signal)
export const identityOptions=(text:string,signal?:AbortSignal)=>read<IdentityOptions>('/portal-identities/options?'+new URLSearchParams({q:text}),signal)
export const identityVerify=(body:unknown)=>write<Identity>('/portal-identities','POST',body)
export const identityRevoke=(id:number,reason:string)=>write<Identity>('/portal-identities/'+pathId(id),'DELETE',{reason})
export const notices=(signal?:AbortSignal)=>read<Notice[]>('/portal/announcements',signal)
export const preferences=(signal?:AbortSignal)=>read<Preferences>('/portal/notification-preferences',signal)
export const savePreference=(in_app:boolean)=>write<Preferences>('/portal/notification-preferences','PATCH',{in_app})
export const inbox=(signal?:AbortSignal)=>read<InboxItem[]>('/portal/notifications',signal)
export const markInboxRead=(id:number)=>write<InboxItem>('/portal/notifications/'+pathId(id)+'/read','POST')
export const staffSubmissions=(homework:number,signal?:AbortSignal)=>read<StaffWork[]>('/homework/'+pathId(homework)+'/portal-submissions',signal)
export const staffReview=(homework:number,pupil:number,body:unknown)=>write<unknown>('/homework/'+pathId(homework)+'/portal-submissions/'+pathId(pupil),'PUT',body)

async function download(relative:string,filename:string,signal:AbortSignal) {
  const contents=await api<Blob>(prefix+relative,'GET',undefined,{download:true,signal})
  if (signal.aborted) return
  const href=URL.createObjectURL(contents)
  const el=document.createElement('a');el.href=href;el.download=safePortalFilename(filename);el.click()
  setTimeout(()=>URL.revokeObjectURL(href),1000)
}
export const reportCard=(child:number,exam:number,revision:number,signal:AbortSignal)=>download(path(child)+'/report-cards/'+pathId(exam)+'?revision='+pathId(revision),'report-card-'+pathId(exam)+'-r'+pathId(revision)+'.pdf',signal)
export const feeDocument=(child:number,kind:'invoice'|'receipt',id:number,signal:AbortSignal)=>download(path(child)+'/'+kind+'s/'+pathId(id)+'/pdf',kind+'-'+id+'.pdf',signal)
export const assignmentAttachment=(child:number,work:number,id:number,name:string,signal:AbortSignal)=>download(hw(child,work)+'/attachments/'+pathId(id),name,signal)
export const ownSubmission=(child:number,work:number,name:string,signal:AbortSignal)=>download(hw(child,work)+'/submission',name,signal)
export const staffSubmissionFile=(homework:number,pupil:number,name:string,signal:AbortSignal)=>download('/homework/'+pathId(homework)+'/portal-submissions/'+pathId(pupil)+'/file',name,signal)
export function portalError(error:unknown) {
  if (error instanceof ApiError && error.status===422) return Object.values(error.fields).flat()[0] || availableError(error)
  return availableError(error,'This request could not be confirmed. Refresh the latest records before retrying.')
}
