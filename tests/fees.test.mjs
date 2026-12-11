import test from 'node:test'
import assert from 'node:assert/strict'
import { allocationPayload, parseRupees, pkr, retryKey, rupeeInput, safePrintPath, validId } from '../src/features/fees/model.ts'

test('fee inputs never round decimals and reject malformed amounts', () => {
  for (const invalid of ['', '1.001', '1e3', '1,000', '.25', '10000000000', '-1', '--2', '1.']) {
    assert.equal(parseRupees(invalid), null, invalid)
  }
  assert.equal(parseRupees(' 3000.00 '), 300000)
  assert.equal(parseRupees('0.01'), 1)
  assert.equal(parseRupees('1.3'), 130)
  assert.equal(parseRupees('9999999999.99'), 999999999999)
  assert.equal(parseRupees('-250.00', true), -25000)
  assert.equal(parseRupees('-0', true), 0)
  assert.equal(pkr(200000), 'PKR 2,000.00')
  assert.equal(pkr(-1), '−PKR 0.01')
  assert.equal(rupeeInput(300050), '3000.50')
})

test('fee collection prepares exact partial/split payments, in stable invoice order', () => {
  const allocation = allocationPayload([
    { id: 4, entered: '10.04', balance: 300000 },
    { id: 2, entered: '125.00', balance: 15000 },
    { id: 7, entered: '', balance: 42000 },
  ])
  assert.deepEqual(allocation, {
    allocations: [{ invoice_id: 2, amount_paisa: 12500 }, { invoice_id: 4, amount_paisa: 1004 }],
    amount_paisa: 13504,
  })
  assert.throws(() => allocationPayload([{ id:1, entered:'1.01', balance:100 }]), /exceeds/)
  assert.throws(() => allocationPayload([{ id:1, entered:'0', balance:100 }]), /positive/)
  assert.throws(() => allocationPayload([]), /at least one/)
  assert.throws(() => allocationPayload([{ id:1, entered:'1', balance:100 }, { id:1, entered:'1', balance:100 }]), /only be allocated once/)
})

test('a lost response can retry the same approved payload under one key', () => {
  let next = 0
  const keys = retryKey(() => 'fixture-key-' + (++next))
  const payment = { student_id: 15, amount_paisa: 10000 }
  assert.equal(keys.for(payment), 'fixture-key-1')
  assert.equal(keys.for({ ...payment }), 'fixture-key-1')
  assert.equal(keys.for({ ...payment, amount_paisa: 11000 }), 'fixture-key-2')
  keys.clear()
  assert.equal(keys.for({ ...payment, amount_paisa: 11000 }), 'fixture-key-3')
})

test('print endpoints are private fixed same-origin paths, not user-supplied links', () => {
  assert.equal(safePrintPath('invoice', 7), '/api/v1/fee-invoices/7/challan')
  assert.equal(safePrintPath('payment', 12), '/api/v1/fee-payments/12/receipt')
  assert.throws(() => safePrintPath('payment', '//fixture.test'), /Invalid finance record/)
  assert.equal(validId('9007199254740999'), false)
  assert.equal(validId('0'), false)
  assert.equal(validId('12'), true)
})
