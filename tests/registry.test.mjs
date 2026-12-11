import test from 'node:test'
import assert from 'node:assert/strict'
import { completeScope, scopeDraft, setYear, setOffering, schoolChoices, statusName, groupImportErrors, profileTab, positiveInt, applicationAction, dateLabel, nextDate, safeFileName, personalDraft, personalPayload, canAddEnrollment, canExitEnrollment } from '../src/features/registry/model.ts'

test('selecting a new academic year invalidates a previous offering, section and effective date', () => {
  const old = {year_id:7,year_class_id:23,section_id:81,starts_on:'2027-09-04'}
  assert.equal(completeScope(old),true)
  assert.deepEqual(setYear(old,8), {year_id:8,year_class_id:null,section_id:null,starts_on:''})
  assert.deepEqual(setOffering(old,27),{...old,year_class_id:27,section_id:null})
  assert.equal(setYear(old,7),old)
  assert.equal(completeScope(scopeDraft()),false)
})

test('section options belong only to the explicitly selected year and class', () => {
  const options={current_year_id:7,years:[{id:7,status:'open'},{id:8,status:'planned'},{id:6,status:'closed'}],year_classes:[{id:23,year_id:7},{id:25,year_id:8}],sections:[{id:81,year_id:7,year_class_id:23},{id:82,year_id:8,year_class_id:25},{id:83,year_id:7,year_class_id:25}]}
  const chosen=schoolChoices(options,{year_id:8,year_class_id:25,section_id:null,starts_on:''})
  assert.deepEqual(chosen.years.map(v=>v.id),[7,8])
  assert.deepEqual(chosen.offerings.map(v=>v.id),[25])
  assert.deepEqual(chosen.sections.map(v=>v.id),[82])
})

test('actor routing preserves explicit action states without treating draft, review, and approval interchangeably', () => {
  assert.equal(applicationAction('draft','submit'),true)
  assert.equal(applicationAction('draft','approve'),false)
  assert.equal(applicationAction('submitted','review'),true)
  assert.equal(applicationAction('submitted','reject'),false)
  assert.equal(applicationAction('in_review','approve'),true)
  assert.equal(applicationAction('in_review','reject','closed'),false)
  assert.equal(applicationAction('in_review','reject','open'),true)
  assert.equal(applicationAction('approved','approve'),false)
  assert.equal(statusName('in_review'),'In review')
  assert.equal(profileTab('fees'),'personal')
  assert.equal(profileTab('documents'),'documents')
  for (const invalid of ['0','1e3','x1','/abc',9007199254740992,null]) assert.equal(positiveInt(invalid),null)
})

test('a withdrawn student can enroll later, but lifecycle actions on an earlier year are read-only when later enrollment exists', () => {
  assert.equal(canAddEnrollment('withdrawn'),true)
  assert.equal(canAddEnrollment('graduated'),false)
  const previous={id:1,starts_on:'2025-08-10',status:'active'}
  const current={id:2,starts_on:'2026-08-01',status:'withdrawn'}
  assert.equal(canExitEnrollment(previous,[current,previous]),false)
  assert.equal(canExitEnrollment(current,[current,previous]),true)
})

test('constructs a new personal input without changing admission number, academic context or status', () => {
  const draft=personalDraft({name:' Synthetic Student ',date_of_birth:'2013-08-11',admission_no:'ADM-001',status:'withdrawn',contact_phone:null})
  assert.deepEqual(personalPayload(draft),{name:'Synthetic Student',date_of_birth:'2013-08-11',contact_phone:null,email:null,address:null,notes:null})
})

test('sorts CSV row errors and never creates prototype or global keys', () => {
  const rows=groupImportErrors({'rows.8.year_id':['Select a year.'],'rows.3.date_of_birth':['Use YYYY-MM-DD.'],'rows.8.name':['Required.'],'rows.2.__proto__':['blocked'],'file':['not a row']})
  assert.deepEqual(rows,[{row:3,errors:{date_of_birth:['Use YYYY-MM-DD.']}},{row:8,errors:{year_id:['Select a year.'],name:['Required.']}}])
})

test('displays school-local date portions without browser time zone drift and sanitizes a downloaded base name', () => {
  assert.equal(dateLabel('2028-08-01T01:00:00+05:00'),'1 Aug 2028')
  assert.equal(nextDate('2028-02-29'),'2028-03-01')
  assert.equal(nextDate('2028-03-01',-1),'2028-02-29')
  assert.equal(safeFileName('../inner/fictional.pdf'),'fictional.pdf')
  assert.equal(safeFileName(''),'school-document')
})
