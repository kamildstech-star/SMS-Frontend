export const admissionFileMaxBytes = 5 * 1024 * 1024
export const admissionFileAccept = '.pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png'
const extensions = new Set(['pdf', 'jpg', 'jpeg', 'png'])
const mimeTypes = new Set(['application/pdf', 'image/jpeg', 'image/png'])

export type PublicAdmissionState = 'received' | 'under_review' | 'enrolled' | 'closed'
export interface IntakeChoice {
  academic_year_id: number
  grade_id: number
  academic_year_name: string
  grade_name: string
}
export interface IntakeOptions {
  school_name: string
  choices: IntakeChoice[]
  required_document_kinds: string[]
  policy_token?: string
}
export interface IntakeDraft {
  student_name: string
  birth_date: string
  guardian_name: string
  guardian_email: string
  guardian_phone: string
}

export function choiceKey(choice: IntakeChoice) {
  return choice.academic_year_id + ':' + choice.grade_id
}
export function statusLabel(status: PublicAdmissionState) {
  switch (status) {
    case 'received': return 'Received'
    case 'under_review': return 'Under review'
    case 'enrolled': return 'Enrolled'
    case 'closed': return 'Closed'
    default: return 'Status unavailable'
  }
}
export function documentLabel(kind: string) {
  return kind.replace(/[_-]+/g, ' ').replace(/^./, c => c.toUpperCase())
}
export function validateAdmissionFile(file: Pick<File, 'size' | 'name' | 'type'> | undefined): string {
  if (!file) return 'Choose the required document.'
  if (!file.size || file.size > admissionFileMaxBytes) return 'Choose a file between 1 byte and 5 MB.'
  const extension = file.name.split('.').at(-1)?.toLowerCase()
  if (!extension || !extensions.has(extension) || (file.type && !mimeTypes.has(file.type))) {
    return 'Choose a PDF, JPEG or PNG file.'
  }
  return ''
}

export function buildIntakeForm(choice: IntakeChoice, draft: IntakeDraft, kinds: string[], files: ReadonlyMap<string, File>, key: string, policyToken?: string) {
  const form = new FormData()
  form.set('academic_year_id', String(choice.academic_year_id))
  form.set('grade_id', String(choice.grade_id))
  for (const [field, value] of Object.entries(draft)) form.set(field, String(value).trim())
  form.set('submission_key', key)
  if (policyToken) form.set('policy_token', policyToken)
  for (const kind of kinds) {
    const file = files.get(kind)
    if (!file) throw new Error('The document is required.')
    form.set('documents[' + kind + ']', file)
  }
  return form
}
