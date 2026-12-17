import test from 'node:test'
import assert from 'node:assert/strict'
import { homeworkCompletionPercent, dateInSchoolWeek, inYear, parseId, safeAttachmentName, timetableEffectiveMinimum } from '../src/features/teaching/model.ts'

test('timetable substitution dates are exact civil weekdays across month and year boundaries', () => {
  assert.equal(dateInSchoolWeek('2027-01-01', 1), '2026-12-28')
  assert.equal(dateInSchoolWeek('2027-01-03', 7), '2027-01-03')
  assert.equal(dateInSchoolWeek('2028-02-29', 2), '2028-02-29')
  assert.equal(dateInSchoolWeek('2026-02-29', 1), '')
  assert.equal(dateInSchoolWeek('2026-12-17', 0), '')
})

test('teaching year date scope follows the half-open academic interval', () => {
  const year={starts_on:'2026-08-01',ends_on:'2027-08-01'}
  assert.equal(inYear('2026-08-01',year),true)
  assert.equal(inYear('2027-07-31',year),true)
  assert.equal(inYear('2027-08-01',year),false)
  assert.equal(inYear('2026-11-31',year),false)
})

test('route selection takes positive integral IDs and attachments retain safe local names', () => {
  assert.equal(parseId('22'),22)
  assert.equal(parseId(['22']),undefined)
  assert.equal(parseId('22e1'),undefined)
  assert.equal(parseId('001'),undefined)
  assert.equal(parseId('9007199254740992'),undefined)
  assert.equal(safeAttachmentName('..\\student/report.pdf'), '_student_report.pdf')
  assert.equal(safeAttachmentName('...'),'homework-attachment')
})

test('homework completion rate displays fractional progress and never divides by an empty roster', () => {
  assert.equal(homeworkCompletionPercent(2,3),'66.7%')
  assert.equal(homeworkCompletionPercent(0,3),'0%')
  assert.equal(homeworkCompletionPercent(3,3),'100%')
  assert.equal(homeworkCompletionPercent(0,0),'—')
  assert.equal(homeworkCompletionPercent(4,3),'—')
})

test('future timetable edits cannot start before school today, year opening, or the slot version', () => {
  assert.equal(timetableEffectiveMinimum('2026-12-17','2026-08-01'),'2026-12-17')
  assert.equal(timetableEffectiveMinimum('2026-12-17','2027-08-01'),'2027-08-01')
  assert.equal(timetableEffectiveMinimum('2026-12-17','2026-08-01','2027-01-01'),'2027-01-01')
})
