export type Child = { id: number; name: string; admission_no: string }
export type Viewer = { data: Child[]; viewer_kind: 'student' | 'parent' }
export type AttendanceHistory = { from:string; to:string; recorded:number; present:number; absent:number; late:number; leave:number; days:Array<{date:string; status:'present'|'absent'|'late'|'leave'}> }
export type ChildRecord = {
  student: Child
  attendance: AttendanceHistory
  fees: { currency: 'PKR'; outstanding_paisa: number; invoices: Array<{id:number; invoice_no:string; month:string; due_on:string; issued_paisa:number; balance_paisa:number}>; receipts:Array<{id:number; receipt_no:string; business_date:string; amount_paisa:number}> }
  results: Array<{ exam_id:number; name:string; percent_basis_points:number|null; earned_hundredths:number; max_hundredths:number; outcome:string; grade:string|null; revision:number }>
  timetable: Array<{ date:string; subject:string; starts_at:string; ends_at:string; teacher:string; room:string }>
}
export type Identity = {
  id:number; kind:'student'|'parent'; user_id:number; user_name:string; student_id:number|null; guardian_id:number|null
  subject_name:string; verified_at:string; revoked_at:string|null; status:string
}
export type IdentityOptions = {
  accounts:Array<{id:number; name:string; kind:string}>
  students:Child[]
  guardians:Array<{id:number;name:string}>
}
export type PortalWork = {
  id:number; title:string; instructions:string; status:'draft'|'published'|'closed'; due_on:string; published_on:string
  subject_name:string; can_submit:boolean; academic_year_status:string
  attachments:Array<{id:number;name:string;mime:string;size:number}>
  work:{status:'not_received'|'received'|'reviewed';received_on:string|null;late:boolean;score:number|null;feedback:string|null;online:{name:string;size:number;submitted_at:string}|null}
}
export type StaffWork = {student_id:number;student_name:string;admission_no:string;filename:string;size:number;submitted_at:string;received_on:string;late:boolean;score:number|null;feedback:string|null;assignment_version:number}
export type RequestKind = 'leave'|'message'|'meeting'
export type Care = {id:number;student_id:number;kind:RequestKind;subject:string;message:string;starts_on:string|null;ends_on:string|null;status:'pending'|'responded'|'approved'|'declined';staff_response:string|null;created_at:string;updated_at:string;version:number;student_name?:string}
export type Notice = { id:number; title:string; body:string; audience:'family'|'staff'|'all'; section_id:number|null; published_at:string }
export type InboxItem = {id:number;title:string;body:string;published_at:string;read_at:string|null}
export type Preferences = {in_app:boolean;channels:{email:'disabled';sms:'disabled';messaging:'disabled'}}
