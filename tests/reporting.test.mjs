import test from 'node:test'
import assert from 'node:assert/strict'
import { reportingFilters, displayReportValue } from '../src/features/reporting/model.ts'

test('report filters send only permitted dimensions and explicitly opt into the fee month', () => {
  const academic = { needs_year: true, needs_month: true, optional_month: false }
  const fees = { ...academic, optional_month: true }
  assert.deepEqual(reportingFilters(academic, 12, '2028-04', false), { year_id: 12, month: '2028-04' })
  assert.deepEqual(reportingFilters(fees, 12, '2028-04', false), { year_id: 12 })
  assert.deepEqual(reportingFilters(fees, 12, '2028-04', true), { year_id: 12, month: '2028-04' })
  assert.deepEqual(reportingFilters({ ...academic, needs_year: false }, 12, '2028-04', true), { month: '2028-04' })
  assert.deepEqual(reportingFilters({ ...academic, needs_year: false, needs_month: false }, '', '2028-04', true), {})
})

test('financial values show exact paisa, credits remain signed and empty attendance is not treated as zero', () => {
  assert.equal(displayReportValue('balance_paisa', 420000), 'PKR 4,200.00')
  assert.equal(displayReportValue('net_paisa', -123456), '−PKR 1,234.56')
  assert.equal(displayReportValue('total', '5300001', {metric:'adjusted_expense_paisa'}), 'PKR 53,000.01')
  assert.equal(displayReportValue('attendance_rate', null), '—')
  assert.equal(displayReportValue('attendance_rate', 66.67), '66.67%')
})

test('drill-down previews retain authorized class, section, historical status and date scope', () => {
  const rule = {needs_year:true, needs_month:true, optional_month:false, class_section:true, date_range:true, statuses:['withdrawn']}
  const filters = {year_class_id:2, section_id:9, from:'2028-07-01', to:'2028-07-11', status:'withdrawn', on:'2028-07-02'}
  assert.deepEqual(reportingFilters(rule, 12, '2028-07', false, filters),
    { year_id:12, year_class_id:2, section_id:9, from:'2028-07-01', to:'2028-07-11', status:'withdrawn' })
  assert.deepEqual(reportingFilters({needs_year:true, needs_month:false, report_on:true}, 12, '', false, filters),
    { year_id:12, on:'2028-07-02' })
})
