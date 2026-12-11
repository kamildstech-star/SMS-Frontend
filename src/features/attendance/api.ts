import { api } from '../../services/request'
import type { Resource } from '../../services/contracts'
import type { AttendanceStatus, DecisionStatus, Mark, SessionStatus } from './model'

type Params = Record<string,string|number|undefined>
export function attendanceGet<T>(path:string,filters:Params = {},signal?:AbortSignal) {
  return api<Resource<T>>(attendanceUrl(path,filters),'GET',undefined,{signal}).then(result=>result.data)
}
export function attendanceList<T>(path:string,filters:Params,signal:AbortSignal) {
  return api<List<T>>(attendanceUrl(path,filters),'GET',undefined,{signal})
}
export function attendanceWrite<T>(path:string,method:'POST'|'PATCH',payload:unknown) {
  return api<Resource<T>>(attendanceUrl(path,{}),method,payload).then(result=>result.data)
}
function attendanceUrl(path:string,filters:Params) {
  const params=new URLSearchParams()
  for (const [key,value] of Object.entries(filters)) if (value !== '' && value !== undefined) params.set(key,String(value))
  const query=params.toString()
  return '/api/v1'+path+(query ? '?'+query : '')
}

export interface Meta {current_page:number;last_page:number;per_page:number;total:number}
export interface List<T> {data:T[];meta:Meta}
export interface Year {id:number;name:string;starts_on:string;ends_on:string;status:string;is_current:boolean}
export interface Section {id:number;year_id:number;year_class_id:number;name:string;class_name:string}
export interface Student {id:number;name:string;admission_no:string;enrollment_id:number;section_id:number;year_id:number}
export interface Options {today:string;default_year_id:number|null;years:Year[];sections:Section[];students:Student[];student_meta:Meta}
export interface Session {
  id:number
  year_id:number
  year_class_id:number
  section_id:number
  attendance_date:string
  status:SessionStatus
  version:number
  year_name:string
  class_name:string
  section_name:string
  holiday_override_reason:string|null
  submitted_at:string|null
  locked_at:string|null
}
export interface RegisterRow extends Mark {
  id:number|null
  student_id:number
  enrollment_id:number
  placement_id:number
  student_name:string
  admission_no:string
  original_status:AttendanceStatus|null
  version:number|null
  approved_leave:boolean
}
export interface Register {
  year_id:number
  section_id:number
  year_class_id:number
  date:string
  year_name:string
  class_name:string
  section_name:string
  year_status:string
  holiday:{id:number;name:string}|null
  session:Session|null
  roster:RegisterRow[]
  roster_stale?:boolean
  roster_conflict?:boolean
}
export interface Decision {
  id:number
  year_id:number
  section_id:number
  student_id:number
  student_name:string
  admission_no:string
  class_name:string
  section_name:string
  status:DecisionStatus
  reason:string|null
  decision_reason:string|null
  requested_by:number
  reviewed_by:number|null
  version:number
}
export interface LeaveRequest extends Decision { starts_on:string;ends_on:string;enrollment_id:number }
export interface Amendment extends Decision {
  record_id:number
  attendance_date:string
  old_status:AttendanceStatus
  new_status:AttendanceStatus
}
export interface Totals {present:number;late:number;absent:number;leave:number;total:number;eligible:number;attendance_rate:number|null}
export interface ReportGroup extends Totals {year_id:number;year_class_id:number;section_id:number;year_name:string;class_name:string;section_name:string}
export interface ReportRow {
  attendance_date:string
  session_id:number
  section_name:string
  class_name:string
  year_name:string
  status:AttendanceStatus
  student_id:number
  student_name:string
  admission_no:string
  original_status:AttendanceStatus|null
}
export interface Report {
  from:string;to:string
  student?:{id:number;name:string;admission_no:string}
  totals:Totals
  groups:ReportGroup[]
  rows:ReportRow[]
  row_meta:Meta
}
