export const attendanceStatuses = ['present','absent','late','leave'] as const
export type AttendanceStatus = (typeof attendanceStatuses)[number]
export type SessionStatus = 'draft'|'submitted'|'locked'
export type DecisionStatus = 'requested'|'approved'|'rejected'
export type Mark = { status:AttendanceStatus|null; note:string|null }
export type EditableRow = Mark & { id:number|null; approved_leave:boolean }

export function label(value:string|null|undefined):string {
  return value ? value.charAt(0).toUpperCase()+value.slice(1) : 'Unmarked'
}
export function normalizeMark(mark:Mark):Mark {
  return {status:mark.status,note:mark.status ? mark.note?.trim() || null : null}
}
export function changedMarks<T extends EditableRow>(rows:T[], edits:Readonly<Record<number,Mark>>) {
  return rows.flatMap(row => {
    if (row.id === null || !Object.hasOwn(edits,row.id)) return []
    const next=normalizeMark(edits[row.id])
    const prev=normalizeMark(row)
    return next.status !== prev.status || next.note !== prev.note ? [{id:row.id,...next}] : []
  })
}
export function applyBulk<T extends EditableRow>(rows:T[], edits:Readonly<Record<number,Mark>>, selected:ReadonlySet<number>, status:AttendanceStatus, unmarkedOnly:boolean) {
  const next={...edits}
  for (const row of rows) {
    if (row.id === null) continue
    const mark=edits[row.id] || row
    if ((unmarkedOnly && (mark.status !== null || row.approved_leave)) || (!unmarkedOnly && !selected.has(row.id))) continue
    next[row.id]={status,note:mark.status === status ? mark.note : null}
  }
  return next
}
export function countMarks(rows:EditableRow[], edits:Readonly<Record<number,Mark>> = {}) {
  const counts={ present:0, absent:0, late:0, leave:0, unmarked:0 }
  for (const row of rows) {
    const mark=row.id === null ? row : edits[row.id] || row
    counts[mark.status || 'unmarked']++
  }
  return counts
}
export function safeId(input:unknown):number|undefined {
  if (typeof input !== 'string' || !/^[1-9][0-9]*$/.test(input)) return
  const id=Number(input)
  if (Number.isSafeInteger(id)) return id
}
export function validDay(value:string):boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return false
  const date=new Date(value+'T12:00:00Z')
  return !Number.isNaN(Number(date)) && date.toISOString().slice(0,10)===value
}
