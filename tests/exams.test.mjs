import test from 'node:test'
import assert from 'node:assert/strict'
import { markHundredths, displayHundredths, positiveId, verifiedPdfPath } from '../src/features/exams/model.ts'

test('converts decimal marks without adding floating-point scoring or rounding', () => {
  assert.equal(markHundredths('80.05'),8005)
  assert.equal(markHundredths('0'),0)
  assert.equal(markHundredths(' 99.1 '),9910)
  for (const raw of ['', '5e2', '4.199', '-3', '2,5', 'NaN', '.5']) assert.equal(markHundredths(raw),null)
  assert.equal(displayHundredths(8395),'83.95')
  assert.equal(displayHundredths(null),'—')
})

test('report-card paths contain only exact positive identity keys', () => {
  assert.equal(verifiedPdfPath('17',24),'/api/v1/exams/17/report-cards/24')
  for(const invalid of ['17/24','01','0','1e2',[],Infinity,Number.MAX_SAFE_INTEGER+1]) {
    assert.equal(positiveId(invalid),undefined)
    assert.throws(()=>verifiedPdfPath(23,invalid))
  }
})
