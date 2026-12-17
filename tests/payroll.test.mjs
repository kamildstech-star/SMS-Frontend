import test from 'node:test'
import assert from 'node:assert/strict'
import { parsePaisa, showPaisa, salaryRevision, payrollCommands, payslipPath } from '../src/features/payroll/model.ts'

test('salary amounts are positive integer paisa with no implicit rounding', () => {
  assert.equal(parsePaisa(' 50000.03 '), 5_000_003)
  assert.equal(parsePaisa('0.01'), 1)
  assert.equal(parsePaisa('01.5'), 150)
  assert.equal(parsePaisa('100000000.00'), 10_000_000_000)
  for (const input of ['','0','0.00','1.001','1e2','1,000','-1','.01','10.','100000000.01','9000000000']) {
    assert.throws(()=>parsePaisa(input),/PKR/,input)
  }
  assert.equal(showPaisa(5_000_003),'PKR 50,000.03')
  assert.equal(showPaisa(1),'PKR 0.01')
  assert.equal(showPaisa(1.5),'—')
})

test('salary revision applies only to the selected effective date and chooses the latest version', () => {
  const older={id:1,version:1,starts_on:'2026-10-01'}
  const current={id:2,version:2,starts_on:'2026-10-01'}
  const newer={id:3,version:5,starts_on:'2026-11-01'}
  assert.equal(salaryRevision([newer,current,older],'2026-10-01'),current)
  assert.equal(salaryRevision([older,current,newer],'2026-12-01'),undefined)
})

test('payroll actions require the relevant capability and workflow state', () => {
  const everyone=()=>true
  assert.deepEqual(payrollCommands('draft','unpaid',everyone),{prepare:true,approve:false,payment:false,pdf:false})
  assert.deepEqual(payrollCommands('submitted','unpaid',everyone),{prepare:false,approve:true,payment:false,pdf:false})
  assert.deepEqual(payrollCommands('finalized','unpaid',everyone),{prepare:false,approve:false,payment:true,pdf:true})
  assert.deepEqual(payrollCommands('finalized','paid',everyone),{prepare:false,approve:false,payment:false,pdf:true})
  assert.deepEqual(payrollCommands('finalized','unpaid',p=>p==='payroll.payslip.view'),{prepare:false,approve:false,payment:false,pdf:true})
})

test('payslips always use a fixed private API route with a valid integer ID', () => {
  assert.equal(payslipPath(12),'/payroll/runs/12/payslip')
  for (const invalid of [0,-1,1.5,'//not-a-route',9_007_199_254_740_992]) {
    assert.throws(()=>payslipPath(invalid),/Invalid payroll record/)
  }
})
