import { test } from 'node:test'
import assert from 'node:assert/strict'
import { toPaisa } from '../src/features/transport/contracts.ts'

test('transport rates parse as integer paisa with no floating point rounding', () => {
  assert.equal(toPaisa('0'), 0)
  assert.equal(toPaisa('0.01'), 1)
  assert.equal(toPaisa('0.29'), 29)
  assert.equal(toPaisa('1250.5'), 125050)
  assert.equal(toPaisa('90000000.00'), 9000000000)
})

test('transport rates reject invalid precision, signs, notation and overflow', () => {
  for (const invalid of ['', '1.005', '3e3', '-10', '+15', '12,000', '90000000.01', '100000000', '12.']) {
    assert.equal(toPaisa(invalid), null, invalid)
  }
})
