import type { Filters, ReportOption, Scalar } from './api'

export function reportingFilters(option: ReportOption, year: number | '', month: string, includeFeeMonth: boolean): Filters {
  return {
    ...(option.needs_year && year !== '' ? { year_id: year } : {}),
    ...(option.needs_month && (!option.optional_month || includeFeeMonth) ? { month } : {}),
  }
}

export function reportLabel(key: string): string {
  const words = key.replace(/_paisa$/, '').replaceAll('_', ' ')
  return words.charAt(0).toUpperCase() + words.slice(1)
}

export function displayReportValue(key: string, value: Scalar | undefined, row?: Record<string, Scalar>): string {
  if (value === null || value === undefined) return '—'
  const field = key === 'total' && typeof row?.metric === 'string' ? row.metric : key
  if (field.endsWith('_paisa') && (typeof value === 'number' ? Number.isSafeInteger(value) : /^-?\d+$/.test(value))) {
    const paisa = BigInt(value)
    const abs = paisa < 0n ? -paisa : paisa
    return (paisa < 0n ? '−' : '') + 'PKR ' + (abs / 100n).toLocaleString('en-PK') + '.' + String(abs % 100n).padStart(2, '0')
  }
  if (field === 'attendance_rate') return value + '%'
  if (key === 'metric' || key === 'status') return reportLabel(String(value))
  return typeof value === 'number' ? value.toLocaleString('en-PK') : value
}
