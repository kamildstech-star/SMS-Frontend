export type Tab = 'personal' | 'guardians' | 'enrollment' | 'documents'
export const documentLabels = {
  identity:'Identity',address:'Address',prior_school:'Prior school',consent:'Consent',other:'Other',
} as const
export type DocumentKind = keyof typeof documentLabels

export type ApplicationState = 'draft'|'submitted'|'in_review'|'approved'|'rejected'
export type StudentState = 'inactive'|'active'|'withdrawn'|'graduated'
export interface ScopeDraft { year_id:number|null; year_class_id:number|null; section_id:number|null; starts_on:string }
export interface Year { id:number; name:string; status:string; starts_on:string; ends_on:string }
export interface Offering { id:number; year_id:number; name:string }
export interface Section { id:number; year_id:number; year_class_id:number; name:string; capacity:number|null }
export interface Options { current_year_id:number|null; years:Year[]; year_classes:Offering[]; sections:Section[] }
export interface Placement { id:number; year_id:number; year_name:string; year_class_id:number; class_name:string; section_id:number; section_name:string; starts_on:string; ends_on:string|null }
export interface Transfer { id:number; starts_on?:string; effective_on?:string; reason?:string; from_placement_id?:number; to_placement_id?:number; from_class_name?:string; from_section_name?:string; to_class_name?:string; to_section_name?:string }
export interface Enrollment { id:number; year_id:number; year_name:string; year_status?:string; status:string; starts_on:string; ends_on:string|null; placements:Placement[]; transfers:Transfer[] }
export interface StatusEvent { id:number; from_status?:string|null; to_status?:string; status?:string; starts_on?:string; effective_on?:string; reason?:string|null; created_at?:string }
export interface GuardianLink { id:number; student_id:number; guardian_id:number; guardian_name:string; relationship:string; is_primary:boolean; can_pick_up:boolean; notes?:string|null; verification_status:'unverified'|'verified'|'revoked'; verified_at?:string|null }
export interface Student { id:number; admission_no:string; name:string; date_of_birth:string; status:StudentState; contact_phone:string|null; email:string|null; address:string|null; notes:string|null; current_placement:Placement|null }
export interface StudentDetail extends Student { enrollments:Enrollment[]; guardians?:GuardianLink[]; status_history:StatusEvent[] }
export interface Enquiry { id:number; reference:string; student_name:string; contact_name:string; contact_phone:string; notes:string|null; status:'open'|'closed' }
export interface Application { id:number; reference:string; status:ApplicationState; version:number; student_id:number|null; name:string; date_of_birth:string; contact_name:string|null; contact_phone:string|null; notes:string|null; enquiry_id:number|null; decision_reason:string|null; year_id:number; year_class_id:number; section_id:number; starts_on:string; year_name?:string; year_status?:string; class_name?:string; section_name?:string; required_document_kinds:DocumentKind[]; missing_document_kinds:DocumentKind[]|null; guardians?:{guardian_id:number;guardian_name?:string;relationship:string}[] }
export interface Guardian { id:number; name:string; phone:string|null; email:string|null; address:string|null; notes:string|null }
export interface AdmissionSummary { open_enquiries:number; draft:number; submitted:number; in_review:number; approved:number; rejected:number }

export function positiveInt(value:unknown): number|null {
  if (typeof value !== 'number' && (typeof value !== 'string' || !/^[1-9]\d*$/.test(value))) return null
  const n = Number(value)
  return Number.isSafeInteger(n) && n > 0 ? n : null
}
export function profileTab(value:unknown): Tab {
  return value === 'guardians' || value === 'enrollment' || value === 'documents' ? value : 'personal'
}
export function scopeDraft(source?: Partial<ScopeDraft>): ScopeDraft {
  return {year_id:source?.year_id ?? null,year_class_id:source?.year_class_id ?? null,section_id:source?.section_id ?? null,starts_on:source?.starts_on ?? ''}
}
export function setYear(scope:ScopeDraft, yearId:number|null):ScopeDraft {
  if (scope.year_id === yearId) return scope
  return {year_id:yearId,year_class_id:null,section_id:null,starts_on:''}
}
export function setOffering(scope:ScopeDraft, offeringId:number|null):ScopeDraft {
  if (scope.year_class_id === offeringId) return scope
  return {...scope,year_class_id:offeringId,section_id:null}
}
export function schoolChoices(options:Options, scope:ScopeDraft) {
  return {
    years:options.years.filter(y => y.status === 'planned' || y.status === 'open' || y.id === scope.year_id),
    offerings:options.year_classes.filter(o => o.year_id === scope.year_id),
    sections:options.sections.filter(s => s.year_id === scope.year_id && s.year_class_id === scope.year_class_id),
  }
}
export function completeScope(scope:ScopeDraft): boolean {
  return positiveInt(scope.year_id) !== null && positiveInt(scope.year_class_id) !== null && positiveInt(scope.section_id) !== null && /^\d{4}-\d{2}-\d{2}$/.test(scope.starts_on)
}
export function statusName(state:string|null|undefined):string {
  if (!state) return 'Not set'
  if (state === 'in_review') return 'In review'
  return state.slice(0,1).toUpperCase() + state.slice(1).replaceAll('_',' ')
}
export function dateLabel(iso:string|null|undefined):string {
  if (!iso) return 'Not recorded'
  const day = iso.slice(0,10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return 'Not recorded'
  const value = new Date(day + 'T00:00:00Z')
  return Number.isNaN(value.getTime()) ? 'Not recorded' : value.toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'})
}
export function safeFileName(value:string):string {
  const name = value.split(/[/\\]/).at(-1)?.replace(/[\u0000-\u001f\u007f]/g,'').trim().slice(0,180)
  return name || 'school-document'
}
export function applicationAction(status:ApplicationState, action:'submit'|'review'|'approve'|'reject', yearStatus?:string):boolean {
  if (yearStatus === 'closed') return false
  return (status === 'draft' && action === 'submit') || (status === 'submitted' && action === 'review') || (status === 'in_review' && (action === 'approve' || action === 'reject'))
}
export function canAddEnrollment(status:StudentState):boolean {
  return status !== 'graduated'
}
export function canExitEnrollment(enrollment:Enrollment, history:Enrollment[]):boolean {
  return !history.some(other => other.id !== enrollment.id && other.starts_on >= enrollment.starts_on)
}
export function personalDraft(student?:Partial<Student>) {
  return {
    name:student?.name ?? '',date_of_birth:student?.date_of_birth ?? '',contact_phone:student?.contact_phone ?? '',
    email:student?.email ?? '',address:student?.address ?? '',notes:student?.notes ?? '',
  }
}
export function personalPayload(draft:ReturnType<typeof personalDraft>) {
  return {
    name:draft.name.trim(),date_of_birth:draft.date_of_birth,contact_phone:draft.contact_phone.trim() || null,
    email:draft.email.trim() || null,address:draft.address.trim() || null,notes:draft.notes.trim() || null,
  }
}
export function nextDate(input:string, days=1):string|undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input)) return undefined
  const value = new Date(input+'T00:00:00Z')
  if (Number.isNaN(value.getTime())) return undefined
  value.setUTCDate(value.getUTCDate()+days)
  return value.toISOString().slice(0,10)
}
export interface ImportRowError { row:number; errors:Record<string,string[]> }
export const requiredImportColumns = ['name','date_of_birth','year_id','year_class_id','section_id','starts_on'] as const
export function groupImportErrors(fields:Record<string,string[]>):ImportRowError[] {
  const rows = new Map<number,Record<string,string[]>>()
  for (const [key,messages] of Object.entries(fields)) {
    const parts=/^rows\.(\d+)\.([a-z_]+)$/.exec(key)
    if (!parts) continue
    const row=Number(parts[1]),field=parts[2]
    if (!Number.isSafeInteger(row) || row < 1 || !field || ['constructor','prototype','__proto__'].includes(field)) continue
    const found=rows.get(row) ?? {}
    found[field]=messages
    rows.set(row,found)
  }
  return [...rows].sort(([a],[b])=>a-b).map(([row,errors])=>({row,errors}))
}
