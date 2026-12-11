export type AcademicResource = 'years' | 'terms' | 'classes' | 'year-classes' | 'sections' | 'subjects' | 'class-subjects' | 'staff' | 'teacher-assignments' | 'holidays' | 'grading-scales'
export type LookupResource = AcademicResource | 'staff-account-options'
export type Scalar = string | number | boolean | null
export interface GradeBand { name: string; min_score: string | number; max_score: string | number }
export type AcademicValue = Scalar | GradeBand[]
export interface AcademicRow {
  id: number
  [key: string]: AcademicValue | undefined
}
export type Draft = Record<string, AcademicValue>
type FieldKind = 'text' | 'date' | 'number' | 'checkbox' | 'select'
export interface FieldSpec {
  key: string; label: string; kind: FieldKind; required?: boolean; hint?: string; maxLength?: number
  min?: number; max?: number; source?: LookupResource; options?: readonly { value: string; label: string }[]
  fixed?: boolean; optionalLabel?: string
}
export interface ResourceSpec {
  title: string; singular: string; description: string; scoped?: boolean
  fields: readonly FieldSpec[]
  dependencies?: readonly LookupResource[]
}
const code: FieldSpec = { key:'code',label:'Code',kind:'text',required:true,maxLength:40 }
const name: FieldSpec = { key:'name',label:'Name',kind:'text',required:true,maxLength:160 }
const start: FieldSpec = { key:'starts_on',label:'Start date',kind:'date',required:true }
const end: FieldSpec = { key:'ends_on',label:'End date (not included)',kind:'date',required:true,hint:'This date is the first day outside the selected period.' }
const active: FieldSpec = { key:'is_active',label:'Active',kind:'checkbox',hint:'Inactive records stay in the system for history.' }
const yearClass: FieldSpec = { key:'year_class_id',label:'Class for this year',kind:'select',source:'year-classes',required:true,fixed:true }
export const resources: Record<AcademicResource, ResourceSpec> = {
  years: { title:'Academic years',singular:'academic year',description:'Prepare the next year without changing the current one. Activation and closing are separate actions.',fields:[code,name,start,end] },
  terms: { title:'Terms',singular:'term',description:'Set non-overlapping periods within the selected academic year.',scoped:true,fields:[code,name,start,end,active] },
  classes: { title:'Class catalog',singular:'class',description:'Define reusable classes, then offer them in an academic year.',fields:[code,name,active] },
  'year-classes': { title:'Class offerings',singular:'class offering',description:'Add classes to this academic year. Offerings have their own sections and subject mappings.',scoped:true,
    dependencies:['classes','grading-scales'],fields:[
      {key:'class_id',label:'Class',kind:'select',source:'classes',required:true,fixed:true},
      {key:'grading_scale_id',label:'Grading scale',kind:'select',source:'grading-scales',optionalLabel:'No scale selected'},
      active,
    ] },
  sections: { title:'Sections',singular:'section',description:'Set up named groups and optional capacity within each class offering.',scoped:true,
    dependencies:['year-classes','classes'],fields:[yearClass,code,name,{key:'capacity',label:'Capacity',kind:'number',min:1,max:10000,hint:'Leave blank if the school has not set a limit.'},active] },
  subjects: { title:'Subject catalog',singular:'subject',description:'Maintain reusable subjects before adding them to a class offering.',fields:[code,name,active] },
  'class-subjects': { title:'Class subjects',singular:'class subject',description:'Choose required or elective subjects for a class offering in the selected year.',scoped:true,
    dependencies:['year-classes','classes','subjects'],fields:[yearClass,{key:'subject_id',label:'Subject',kind:'select',source:'subjects',required:true,fixed:true},{key:'is_elective',label:'Elective',kind:'checkbox'},active] },
  staff: { title:'Academic staff',singular:'staff member',description:'Maintain the staff records used for teacher assignments. A login is optional.',fields:[
    {key:'employee_no',label:'Employee number',kind:'text',required:true,fixed:true,maxLength:40},name,
    {key:'user_id',label:'Linked login',kind:'select',source:'staff-account-options',optionalLabel:'No login',hint:'Linking a login does not assign permissions.'},
    {key:'is_teaching_eligible',label:'Eligible for teaching assignments',kind:'checkbox'},active,
  ] },
  'teacher-assignments': { title:'Teacher assignments',singular:'teacher assignment',description:'Assign an eligible staff member to a section as its homeroom or subject teacher.',scoped:true,
    dependencies:['year-classes','classes','sections','class-subjects','subjects','staff'],fields:[
      yearClass,
      {key:'section_id',label:'Section',kind:'select',source:'sections',required:true,fixed:true},
      {key:'role',label:'Assignment role',kind:'select',required:true,fixed:true,options:[{value:'homeroom',label:'Homeroom teacher'},{value:'subject',label:'Subject teacher'}]},
      {key:'class_subject_id',label:'Class subject',kind:'select',source:'class-subjects',required:true,fixed:true},
      {key:'staff_id',label:'Staff member',kind:'select',source:'staff',required:true,fixed:true},
      start,{...end,required:false,hint:'Leave blank to cover the rest of the academic year.'},active,
    ] },
  holidays: { title:'Academic calendar',singular:'calendar entry',description:'Record school holidays and events by academic year.',scoped:true,fields:[
    name,{key:'kind',label:'Type',kind:'select',required:true,options:[{value:'holiday',label:'Holiday'},{value:'event',label:'Event'}]},start,end,active,
  ] },
  'grading-scales': { title:'Grading scales',singular:'grading scale',description:'Configure contiguous score bands from 0 to 100. Create a new version instead of overwriting an existing scale.',fields:[code,name,active] },
}
export const resourceGroups: ReadonlyArray<{ label: string; entries: readonly AcademicResource[] }> = [
  {label:'Academic year setup',entries:['years','terms','year-classes','sections','class-subjects','teacher-assignments','holidays']},
  {label:'School-wide catalogs',entries:['classes','subjects','staff','grading-scales']},
]

function positiveId(value: unknown): number | null { return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : null }
export function numericId(value: AcademicValue | undefined): number | null { return positiveId(value) }
export function academicResource(value: unknown): AcademicResource {
  return typeof value === 'string' && Object.hasOwn(resources, value) ? value as AcademicResource : 'years'
}
export function statusesFor(resource: AcademicResource): ReadonlyArray<{value:string;label:string}> {
  return resource === 'years'
    ? [{value:'current',label:'Current'}, {value:'planned',label:'Planned'}, {value:'open',label:'Open'}, {value:'closed',label:'Closed'}]
    : [{value:'active',label:'Active'}, {value:'inactive',label:'Inactive'}]
}
export function yearLocked(year?: AcademicRow): boolean {
  return year?.status === 'closed' || year?.status === 'archived'
}
export function initialYear(selected: number | null, current: number | null, rows: AcademicRow[]): number | null {
  if (selected !== null) return selected
  if (current !== null) return current
  return rows.find(row => !yearLocked(row))?.id ?? rows[0]?.id ?? null
}
export function text(value: AcademicValue | undefined): string {
  return typeof value === 'number' || typeof value === 'string' ? String(value) : ''
}
export function visibleField(resource: AcademicResource, key: string, draft: Draft): boolean {
  return resource !== 'teacher-assignments' || key !== 'class_subject_id' || draft.role === 'subject'
}
export function prepareDraft(resource: AcademicResource, row?: AcademicRow): Draft {
  const draft: Draft = {}
  for (const field of resources[resource].fields) {
    const original = row?.[field.key]
    draft[field.key] = original ?? (field.kind === 'checkbox' ? field.key === 'is_active' : field.kind === 'select' && field.source ? null : '')
  }
  if (!row && resource === 'staff') draft.is_teaching_eligible = true
  if (!row && resource === 'teacher-assignments') draft.role = 'homeroom'
  if (!row && resource === 'holidays') draft.kind = 'holiday'
  if (resource === 'grading-scales') {
    draft.bands = Array.isArray(row?.bands) ? row.bands.map(band => ({...band})) : [{name:'',min_score:'0',max_score:'100'}]
  }
  return draft
}
/** A selected or server-default year must not replace the year captured when the editor opened. */
export function savePayload(resource: AcademicResource, draft: Draft, boundYear: number | null, row?: AcademicRow): Draft {
  if (row && resource === 'grading-scales') return {is_active: draft.is_active}
  const result: Draft = {}
  if (resources[resource].scoped) {
    if (boundYear === null) throw new Error('Select an academic year before entering this record.')
    result.year_id = boundYear
  }
  for (const field of resources[resource].fields) {
    if (!visibleField(resource,field.key,draft) || (row && field.fixed)) continue
    const value = draft[field.key]
    result[field.key] = typeof value === 'string' ? value.trim() || null : value ?? null
  }
  if (!row && resource === 'teacher-assignments' && draft.role === 'homeroom') result.class_subject_id = null
  if (resource === 'grading-scales' && Array.isArray(draft.bands)) {
    result.bands = draft.bands.map(band => ({ name:band.name.trim(), min_score:String(band.min_score).trim(), max_score:String(band.max_score).trim() }))
  }
  return result
}
export function scoreUnits(value: number | string): number | null {
  const parts = /^(100|\d{1,2})(?:\.(\d{1,2}))?$/.exec(String(value).trim())
  if (!parts) return null
  const result = Number(parts[1]) * 100 + Number((parts[2] || '').padEnd(2,'0'))
  return result <= 10000 ? result : null
}
export function gradeRangeError(bands: GradeBand[]): string {
  if (!bands.length) return 'Add at least one score band.'
  let next = 0
  for (const band of bands) {
    const min = scoreUnits(band.min_score)
    const max = scoreUnits(band.max_score)
    if (!band.name.trim()) return 'Enter a name for each score band.'
    if (min === null || max === null || min >= max) return 'Each band needs increasing scores from 0 to 100, with up to two decimal places.'
    if (min !== next) return 'Start at 0. Each next minimum must match the previous maximum; bands cannot overlap or leave gaps.'
    next = max
  }
  return next === 10000 ? '' : 'Your final band must end at 100.'
}
export function yearTransitionPayload(action: 'activate'|'close', expectedCurrent: number|null): { expected_current_year_id: number|null } | undefined {
  return action === 'activate' ? { expected_current_year_id: expectedCurrent } : undefined
}

export type Lookups = Partial<Record<LookupResource, AcademicRow[]>>
export function lookupLabel(lookups: Lookups, resource: LookupResource, idValue: AcademicValue | undefined): string {
  const id = numericId(idValue)
  if (id === null) return 'Not set'
  const row = lookups[resource]?.find(record => record.id === id)
  return row ? rowLabel(resource,row,lookups) : 'Record #' + id
}
export function rowLabel(resource: LookupResource, row: AcademicRow, lookups: Lookups = {}): string {
  if (resource === 'year-classes') return lookupLabel(lookups,'classes',row.class_id)
  if (resource === 'class-subjects') return lookupLabel(lookups,'subjects',row.subject_id)
  if (resource === 'teacher-assignments') return lookupLabel(lookups,'staff',row.staff_id)
  if (resource === 'grading-scales' && row.version != null) return (text(row.name) || text(row.code)) + ' · v' + text(row.version)
  return text(row.name) || text(row.code) || 'Record #' + row.id
}
export function statusLabel(row: AcademicRow): string {
  if (row.status) return ({planned:'Planned',open:'Open',closed:'Closed',archived:'Archived'} as Record<string,string>)[text(row.status)] || 'Unknown'
  return row.is_active ? 'Active' : 'Inactive'
}
export function selectionOptions(field: FieldSpec, draft: Draft, lookups: Lookups, existing?: AcademicRow): { value: string|number; label: string }[] {
  if (field.options) return [...field.options]
  const source = field.source
  if (!source) return []
  const chosen = draft[field.key]
  const rows = (lookups[source] || []).filter(row => {
    if (row.is_active === false && row.id !== chosen) return false
    if (field.key === 'section_id' || field.key === 'class_subject_id') {
      return row.year_class_id === draft.year_class_id
    }
    if (field.key === 'staff_id') return row.is_teaching_eligible === true || row.id === chosen
    return true
  })
  const options = rows.map(row => {
    const label = rowLabel(source,row,lookups)
    const linkedCode = source === 'year-classes' ? lookups.classes?.find(item => item.id === row.class_id)?.code
      : source === 'class-subjects' ? lookups.subjects?.find(item => item.id === row.subject_id)?.code
        : undefined
    const identity = text(linkedCode ?? row.code ?? row.employee_no)
    return {value:row.id,label:identity && label !== identity ? label + ' · ' + identity : label}
  })
  if (typeof chosen === 'number' && existing?.[field.key] === chosen && !rows.some(row => row.id === chosen)) {
    options.unshift({value:chosen,label:lookupLabel(lookups,source,chosen)})
  }
  return options
}
