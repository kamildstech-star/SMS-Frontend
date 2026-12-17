import test from 'node:test'
import assert from 'node:assert/strict'
import { ledgerId,ledgerIntent,ledgerPeriod } from '../src/features/payroll/ledger/model.ts'
import { calendarYear,leavePolicyFlags,wholeDays } from '../src/features/hr/leave-policy-model.ts'
import { showPaisa } from '../src/features/payroll/model.ts'

test('leave balance settings and unpaid divisor require explicit valid choices', () => {
  assert.deepEqual(leavePolicyFlags('yes','yes','22'),{track_balance:true,is_unpaid:true,base_divisor:22})
  assert.deepEqual(leavePolicyFlags('no','no','22'),{track_balance:false,is_unpaid:false,base_divisor:null})
  assert.throws(()=>leavePolicyFlags('','yes','22'),/explicitly/)
  assert.throws(()=>leavePolicyFlags('yes','yes','0'),/1 through 366/)
  assert.throws(()=>wholeDays('12.5'),/whole calendar days/)
  assert.equal(wholeDays('0'),0)
  assert.equal(calendarYear('2027'),2027)
  assert.throws(()=>calendarYear('27'),/four-digit/)
})
test('ledger route selection rejects malformed periods and record identities', () => {
  assert.equal(ledgerPeriod('2027-02'),'2027-02')
  assert.equal(ledgerId('392'),392)
  for (const invalid of ['2027-00','2027-13','2027-2',null,['2027-02']]) assert.equal(ledgerPeriod(invalid),undefined)
  for (const invalid of ['01','0','https://test.invalid',Infinity,'9007199254740992',[3]]) assert.equal(ledgerId(invalid),undefined)
})
test('an uncertain payroll mutation reuses its exact key and cannot silently become a new payment', () => {
  let keys=0
  const tracker=ledgerIntent(()=>`fixture-key-${++keys}`)
  assert.equal(tracker.begin('/runs/4/settlements',{amount_paisa:20000,reference:'FICT-1'}),'fixture-key-1')
  tracker.unconfirmed()
  assert.equal(tracker.begin('/runs/4/settlements',{reference:'FICT-1',amount_paisa:20000}),'fixture-key-1')
  assert.throws(()=>tracker.begin('/runs/4/settlements',{amount_paisa:21000,reference:'FICT-1'}),/Check your last operation/)
  assert.throws(()=>tracker.begin('/runs/23/settlements',{amount_paisa:20000,reference:'FICT-1'}),/Check your last operation/)
  tracker.clear()
  assert.equal(tracker.begin('/runs/4/settlements',{amount_paisa:21000,reference:'FICT-2'}),'fixture-key-2')
})
test('ledger displays legitimate zero and aggregated balances without rounding to rupees', () => {
  assert.equal(showPaisa(0),'PKR 0.00')
  assert.equal(showPaisa(5),'PKR 0.05')
  assert.equal(showPaisa(10_000_000_001),'PKR 100,000,000.01')
  assert.equal(showPaisa(-3),'-PKR 0.03')
})
