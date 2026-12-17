export const weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const

function civilDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return
  const date = new Date(value + 'T00:00:00Z')
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) return
  return date
}

// The timetable uses local school calendar dates, not the browser's timezone.
export function dateInSchoolWeek(anchor: string, weekday: number): string {
  const date = civilDate(anchor)
  if (!date || !Number.isInteger(weekday) || weekday < 1 || weekday > 7) return ''
  date.setUTCDate(date.getUTCDate() - (date.getUTCDay() + 6) % 7 + weekday - 1)
  return date.toISOString().slice(0, 10)
}

export function inYear(date: string, year?: { starts_on: string; ends_on: string }): boolean {
  return Boolean(civilDate(date) && year && date >= year.starts_on && date < year.ends_on)
}

export function parseId(raw: unknown): number | undefined {
  if (typeof raw !== 'number' && typeof raw !== 'string') return
  if (!/^[1-9]\d*$/.test(String(raw))) return
  const n = Number(raw)
  return Number.isSafeInteger(n) ? n : undefined
}

export function safeAttachmentName(value: string) {
  return value.replace(/[\u0000-\u001f\u007f/\\<>:"|?*]/g, '_').replace(/^\.+/, '').trim().slice(0, 140) || 'homework-attachment'
}

export function homeworkCompletionPercent(received: number, total: number) {
  if (!Number.isSafeInteger(total) || !Number.isSafeInteger(received) || total<=0 || received<0 || received>total) return '—'
  return (Math.round(received * 1000 / total) / 10) + '%'
}

export function timetableEffectiveMinimum(today: string, yearStart: string, slotStart?: string) {
  return [today, yearStart, slotStart ?? ''].sort().at(-1) ?? ''
}
