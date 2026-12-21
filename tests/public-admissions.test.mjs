import test from 'node:test'
import assert from 'node:assert/strict'
import { admissionFileMaxBytes, buildIntakeForm, choiceKey, documentLabel, statusLabel, validateAdmissionFile } from '../src/features/publicAdmissions/model.ts'

const choice = {academic_year_id: 3, grade_id: 18, academic_year_name:'Fixture Year', grade_name:'Grade three'}
const draft = {student_name:' Fictional Pupil ', birth_date:'2016-04-01', guardian_name:'Fictional Guardian', guardian_email:'guardian@example.test', guardian_phone:'00000000000'}

test('public intake preserves year/offering pair and sends only explicit checklist files', () => {
  const doc = new File(['sample'], 'document.pdf', {type:'application/pdf'})
  const files = new Map([['birth_certificate', doc], ['unrequested', doc]])
  const form = buildIntakeForm(choice, draft, ['birth_certificate'], files, 'fixture-key')
  assert.equal(choiceKey(choice), '3:18')
  assert.equal(form.get('academic_year_id'), '3')
  assert.equal(form.get('grade_id'), '18')
  assert.equal(form.get('student_name'), 'Fictional Pupil')
  assert.equal(form.get('submission_key'), 'fixture-key')
  assert.equal(form.get('documents[birth_certificate]'), doc)
  assert.equal(form.get('documents[unrequested]'), null)
  assert.equal(form.get('section_id'), null)
  assert.throws(() => buildIntakeForm(choice, draft, ['missing'], files, 'fixture-key'), /required/)
})

test('public intake file UX rejects empty, oversized and wrong-format files', () => {
  assert.equal(validateAdmissionFile({size:admissionFileMaxBytes,name:'fixture.PDF',type:'application/pdf'}), '')
  assert.equal(validateAdmissionFile({size:51,name:'fixture.jpeg',type:''}), '')
  assert.match(validateAdmissionFile({size:admissionFileMaxBytes+1,name:'fixture.png',type:'image/png'}), /5 MB/)
  assert.match(validateAdmissionFile({size:0,name:'fixture.jpeg',type:'image/jpeg'}), /5 MB/)
  assert.match(validateAdmissionFile({size:12,name:'fixture.png',type:'text/plain'}), /PDF/)
  assert.match(validateAdmissionFile({size:12,name:'fixture.txt',type:'text/plain'}), /PDF/)
  assert.match(validateAdmissionFile(undefined), /required/)
})

test('applicant status labels do not imply a seat when only received', () => {
  assert.equal(statusLabel('received'), 'Received')
  assert.equal(statusLabel('under_review'), 'Under review')
  assert.equal(statusLabel('enrolled'), 'Enrolled')
  assert.equal(statusLabel('closed'), 'Closed')
  assert.equal(statusLabel('staff-only-note'), 'Status unavailable')
  assert.equal(documentLabel('birth_certificate'), 'Birth certificate')
})
