'use strict'

const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const fs = require('node:fs/promises')

function configuration() {
  const url = new URL(process.env.SMS_QA_ORIGIN || 'http://127.0.0.1:5173')
  if (process.env.SMS_SYNTHETIC_QA !== '1' || url.protocol !== 'http:' || url.hostname !== '127.0.0.1'
    || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
    throw Error('Run only on an opted-in HTTP loopback with a disposable school.')
  }
  if ((process.env.SMS_QA_PASSWORD || '').length < 16) throw Error('Set ephemeral SMS_QA_PASSWORD.')
  return url.origin
}

const origin = configuration()
const { chromium } = require(process.env.SMS_PLAYWRIGHT_MODULE || 'playwright')
const yyyyMmDd = date => date.toISOString().slice(0, 10)
const schoolNow = () => new Date(new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' }) + 'T12:00:00Z')

async function request(page, path, { method = 'GET', data, expected = 200, responseBody = true } = {}) {
  const cookies = await page.context().cookies()
  const token = cookies.find(item => item.name === 'XSRF-TOKEN')
  if (method !== 'GET') assert.ok(token, 'Same-origin request needs the CSRF cookie.')
  const headers = { accept: 'application/json', origin }
  if (method !== 'GET') headers['x-xsrf-token'] = decodeURIComponent(token.value)
  const response = await page.request.fetch(origin + '/api/v1' + path, { method, data, headers, maxRedirects: 0 })
  assert.equal(response.status(), expected, method + ' ' + path)
  if (!responseBody) return response
  return response.json()
}

async function login(browser, id, landing, width) {
  const context = await browser.newContext({ viewport: { width, height: 900 }, acceptDownloads: true })
  const page = await context.newPage()
  page.setDefaultTimeout(18000)
  await page.goto(origin + '/login')
  await page.getByLabel('Email address').fill(id + '@sms-qa.example.test')
  await page.getByLabel('Password',{exact:false}).first().fill(process.env.SMS_QA_PASSWORD)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await page.waitForURL(url => url.pathname === landing)
  assert.ok((await context.cookies()).some(item => item.name === 'XSRF-TOKEN' && !item.httpOnly))
  assert.ok((await context.cookies()).some(item => item.httpOnly && item.name !== 'XSRF-TOKEN'))
  return page
}

async function verifyWidth(page) {
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth),
    'Page must not overflow at '+page.viewportSize().width+'px')
}

async function main() {
  const browser = await chromium.launch(process.env.SMS_CHROMIUM_EXECUTABLE ? { executablePath: process.env.SMS_CHROMIUM_EXECUTABLE } : {})
  try {
    const staff = await login(browser, 'staff', '/dashboard', 390)
    const me = await request(staff, '/me')
    assert.equal(me.data.school.name, 'Fictional Phase 13 QA School')
    const academicYear = (await request(staff, '/academics/years')).data
    assert.equal(academicYear.length, 0, 'Never run writes against a previously used QA database.')
    const post = async (path, data, expected = 201) => (await request(staff, path, { method: 'POST', data, expected })).data
    const get = async path => (await request(staff, path)).data

    const today = schoolNow()
    assert.ok(!isNaN(today.valueOf()), 'Use Node with full ICU for school-date calculation.')
    const year = today.getUTCFullYear()
    const previousMonth = new Date(Date.UTC(year, today.getUTCMonth() - 1, 1))
    const month = yyyyMmDd(previousMonth).slice(0, 7)
    const yearStart = (year - 1) + '-01-01', yearEnd = (year + 1) + '-12-31'
    const day = yyyyMmDd(today)
    const dateOfBirth = (year - 10) + '-05-01'
    const pupilName = 'Fictional Journey Pupil'
    const academic = await post('/academics/years', { code: 'QA13', name: 'Synthetic QA year', starts_on: yearStart, ends_on: yearEnd })
    const grade = await post('/academics/classes', { code: 'QA13G', name: 'Synthetic Grade' })
    const offering = await post('/academics/year-classes', { year_id: academic.id, class_id: grade.id })
    const section = await post('/academics/sections', { year_id: academic.id, year_class_id: offering.id, code: 'A', name: 'Synthetic Section A' })
    await post('/academics/terms', { year_id: academic.id, code: 'QA13T', name: 'Synthetic QA term', starts_on: yearStart, ends_on: yearEnd })
    await post('/academics/years/' + academic.id + '/activate', { expected_current_year_id: null }, 200)

    await staff.goto(origin + '/admissions/new')
    await staff.locator('#app-name').fill(pupilName)
    await staff.locator('#app-dob').fill(dateOfBirth)
    await staff.locator('#app-scope-year').selectOption(String(academic.id))
    await staff.locator('#app-scope-class').selectOption(String(offering.id))
    await staff.locator('#app-scope-section').selectOption(String(section.id))
    await staff.locator('#app-scope-starts').fill(month + '-01')
    await staff.getByRole('button', { name: 'Save draft', exact: true }).click()
    await staff.waitForURL(url => /^\/admissions\/\d+$/.test(url.pathname))
    const appPath = new URL(staff.url()).pathname
    for (const action of ['Submit for review', 'Start review', 'Approve application']) {
      await staff.getByRole('button', { name: action, exact: true }).click()
      await staff.getByRole('dialog').getByRole('button', { name: action, exact: true }).click()
      await staff.getByRole('dialog').waitFor({ state: 'hidden' })
    }
    await staff.getByRole('link', { name: 'Open student profile' }).waitFor()
    const app = await get(appPath)
    assert.equal(app.status, 'approved')
    const student = app.student_id
    assert.ok(Number.isSafeInteger(student))
    const replay = await post(appPath + '/approve', { expected_version: app.version }, 200)
    assert.equal(replay.student_id, student)
    await verifyWidth(staff)
    console.log('PASS 390px UI admission draft → submit → review → approve; API replay retained one student.')

    const attendance = await post('/attendance/sessions', { year_id: academic.id, section_id: section.id, date: day })
    assert.deepEqual(attendance.roster.map(row => row.student_id), [student])
    const attendancePath = '/attendance/sessions/' + attendance.session.id
    const saved = (await request(staff, attendancePath, {
      method: 'PATCH',
      data: { expected_version: attendance.session.version, records: [{ id: attendance.roster[0].id, status: 'present' }] },
    })).data
    const submitted = await post(attendancePath + '/submit', { expected_version: saved.session.version }, 200)
    assert.equal(submitted.session.status, 'submitted')
    const locked = await post(attendancePath + '/lock', { expected_version: submitted.session.version }, 200)
    assert.equal(locked.session.status, 'locked')
    console.log('PASS official attendance via same-origin API: one enrolled pupil present and register locked.')

    const head = await post('/fee-heads', { name: 'Synthetic tuition', code: 'QA13F' })
    await post('/fee-structures', {
      year_id: academic.id, year_class_id: offering.id, name: 'Synthetic QA fee structure', starts_on: yearStart,
      late_fee_paisa: 0, items: [{ fee_head_id: head.id, amount_paisa: 420000 }],
    })
    const period = { year_id: academic.id, month, cutoff_on: month + '-01', due_on: month + '-10' }
    const preview = await post('/fee-invoices/generate', { ...period, mode: 'preview' }, 200)
    await post('/fee-invoices/generate', { ...period, mode: 'issue', preview_token: preview.preview_token })
    const invoices = await get('/fee-invoices?student_id=' + student + '&month=' + month)
    assert.equal(invoices.length, 1)
    const [invoice] = invoices
    assert.equal(invoice.balance_paisa, 420000)
    const payment = {
      student_id: student, method: 'bank', amount_paisa: 100000, client_key: randomUUID(),
      bank_channel: 'Synthetic reconciliation source', bank_reference: 'QA13-NO-ACTUAL-PAYMENT', confirmed: true,
      allocations: [{ invoice_id: invoice.id, amount_paisa: 100000 }],
    }
    const receipt = await post('/fee-payments', payment)
    assert.equal((await post('/fee-payments', payment, 200)).id, receipt.id)
    assert.equal((await get('/fee-invoices?student_id=' + student + '&month=' + month))[0].balance_paisa, 320000)
    console.log('PASS synthetic recorded payment via API: PKR 4,200 − PKR 1,000 = PKR 3,200; idempotent replay.')

    await staff.setViewportSize({ width: 1440, height: 920 })
    await staff.goto(origin + '/reporting')
    await staff.getByRole('button', { name: 'Open Fee balances and overdue invoices', exact: true }).click()
    await staff.getByRole('cell', { name: 'PKR 3,200.00', exact: true }).waitFor()
    await verifyWidth(staff)
    console.log('PASS 1440px reporting workbench reconciles the authoritative balance.')

    // The second pupil has no relationship to the parent. Add them only after attendance and billing fixtures.
    const unrelated = await post('/students', { name: 'Fictional Unrelated Pupil', date_of_birth: (year - 11) + '-05-01' })
    const parent = (await get('/users?per_page=50')).find(row => row.email === 'parent@sms-qa.example.test')
    const guardian = await post('/guardians', { name: 'Fictional Journey Guardian' })
    const relation = await post('/students/' + student + '/guardians', { guardian_id: guardian.id, relationship: 'Guardian' })
    await post('/students/' + student + '/guardians/' + relation.id + '/verify',
      { reason: 'Synthetic school record only', method: 'school_record' }, 200)
    await post('/portal-identities', { user_id: parent.id, guardian_id: guardian.id, reason: 'Synthetic verified account only' })

    const family = await login(browser, 'parent', '/family', 320)
    await family.getByRole('heading', { name: 'School fees', exact: true }).waitFor()
    await family.getByRole('strong').filter({hasText:'PKR 3,200.00'}).first().waitFor()
    const dateText = day + ' · Present'
    await family.getByRole('list', { name: 'Official attendance days' }).getByText(dateText, { exact: true }).waitFor()
    assert.equal(await family.getByText(unrelated.name, { exact: true }).count(), 0)
    const downloadPromise = family.waitForEvent('download')
    await family.getByRole('button', { name: 'Download receipt', exact: true }).click()
    const download = await downloadPromise
    assert.equal(await download.failure(), null)
    const bytes = await fs.readFile(await download.path())
    assert.equal(bytes.subarray(0, 5).toString(), '%PDF-')
    await verifyWidth(family)
    await request(family, '/portal/children/' + unrelated.id, { expected: 404, responseBody: false })
    await request(family, '/reporting/options', { expected: 403, responseBody: false })
    await family.goto(origin + '/reporting')
    await family.waitForURL(url => url.pathname === '/family')
    await family.getByRole('button', { name: 'Sign out', exact: true }).click()
    await family.waitForURL(url => url.pathname === '/login')
    await request(family, '/me', { expected: 401, responseBody: false })
    console.log('PASS 320px verified parent saw only scoped balances/attendance; private receipt PDF, 404 unrelated pupil, 403 staff reports, logout 401.')
  } finally {
    await browser.close()
  }
}

module.exports = { origin, chromium, request, login, verifyWidth }
if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1 })
