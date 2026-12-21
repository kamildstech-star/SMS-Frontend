import { api } from '../../services/request'

export type Filters = { year_id?: number; month?: string; year_class_id?: number; section_id?: number; from?: string; to?: string; status?: string; on?: string }
export interface Dimensions {
  classes: {id: number; name: string; code: string}[]
  sections: {id: number; year_class_id: number; name: string; code: string}[]
}
export type Scalar = string | number | null
export type Format = 'csv' | 'xlsx' | 'pdf'
export interface Year { id: number; name: string; starts_on: string; ends_on: string }
export interface ReportOption { key: string; label: string; needs_year: boolean; needs_month: boolean; optional_month: boolean; class_section?: boolean; date_range?: boolean; report_on?: boolean; statuses?: string[] }
export interface Options {
  years: Year[]; current_year: number | null; month: string; reports: ReportOption[]
  can_export: boolean; can_view_documents: boolean; can_issue_documents: boolean
}
export interface Card { key: string; title: string; totals: Record<string, Scalar>; filters: Filters }
export interface Report extends Card {
  generated_at: string; notes: string | null; columns: string[]; rows: Record<string, Scalar>[]
  total_rows: number; page: number; per_page: number
}
export interface Export {
  id: number; report: string; format: Format; filters: Filters; status: 'queued' | 'ready' | 'failed'
  row_count: number | null; failure_code: string | null; expires_at: string
}
export interface Pupil { id: number; name: string; admission_no: string; status: string }
export interface Template { kind: string; title: string; version: number }
export interface DocumentRow { id: number; kind: string; title: string; reference: string; template_version: number; issued_on: string }

const prefix = '/api/v1/reporting'
const one = async <T>(path: string, method: 'GET' | 'POST' = 'GET', body?: unknown) =>
  (await api<{ data: T }>(prefix + path, method, body)).data

export function params(filters: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value !== '') search.set(key, String(value))
  }
  return '?' + search.toString()
}

export const reporting = {
  options: () => one<Options>('/options'),
  dimensions: (year_id: number) => one<Dimensions>('/dimensions' + params({ year_id })),
  dashboard: (filters: Filters) => one<Card[]>('/dashboard' + params(filters)),
  report: (key: string, filters: Filters, page: number) => one<Report>('/reports/' + encodeURIComponent(key) + params({ ...filters, page })),
  exports: () => one<Export[]>('/exports'),
  queueExport: (report: string, format: Format, filters: Filters) =>
    one<Export>('/exports', 'POST', { report, format, filters }),
  pupils: (year_id: number, q: string) => one<{ students: Pupil[]; templates: Template[] }>(
    '/student-documents/options' + params({ year_id, q })),
  documents: (student: number, year_id: number, page: number) => api<{data: DocumentRow[]; meta: {current_page: number; last_page: number} }>(
    prefix + '/students/' + student + '/documents' + params({ year_id, page })),
  issue: (student: number, year_id: number, kind: string, request_key: string) => one<DocumentRow>(
    '/students/' + student + '/documents', 'POST', { year_id, kind, request_key }),
  download: (type: 'exports' | 'student-documents', id: number) =>
    api<Blob>(prefix + '/' + type + '/' + id + '/download', 'GET', undefined, { download: true }),
}
