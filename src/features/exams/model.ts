export function markHundredths(raw: string): number | null {
  const value = raw.trim()
  if (!/^\d{1,5}(\.\d{1,2})?$/.test(value)) return null
  const [whole, fraction = ''] = value.split('.')
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
}

export function displayHundredths(value: number | null | undefined): string {
  if (value == null) return '—'
  return String(value / 100)
}

export function positiveId(raw: unknown): number | undefined {
  if ((typeof raw !== 'number' && typeof raw !== 'string') || !/^[1-9]\d*$/.test(String(raw))) return
  const id = Number(raw)
  return Number.isSafeInteger(id) ? id : undefined
}

export function verifiedPdfPath(examId: unknown, studentId: unknown): string {
  const exam = positiveId(examId)
  const student = positiveId(studentId)
  if (!exam || !student) throw new Error('Invalid report-card selection.')
  return '/api/v1/exams/' + exam + '/report-cards/' + student
}

export function reportCardDownload(examId: unknown, studentId: unknown, revisionId: unknown) {
  const path = verifiedPdfPath(examId, studentId)
  const revision = positiveId(revisionId)
  if (!revision) throw new Error('Invalid report-card revision.')
  return {path: path + '?revision=' + revision, filename: 'report-card-' + positiveId(examId) + '-' + positiveId(studentId) + '-r' + revision + '.pdf'}
}
