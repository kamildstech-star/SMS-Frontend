'use strict'

const assert = require('node:assert/strict')
const { origin, chromium, request, login, verifyWidth } = require('./phase-13-journey.cjs')

async function main() {
  const browser = await chromium.launch(process.env.SMS_CHROMIUM_EXECUTABLE ? { executablePath: process.env.SMS_CHROMIUM_EXECUTABLE } : {})
  try {
    const guest = await browser.newPage({ viewport:{width:390,height:900} })
    await guest.goto(origin + '/')
    await guest.waitForURL(url => url.pathname === '/login' && url.searchParams.get('next') === '/dashboard')
    await guest.getByRole('heading',{name:'Welcome back',exact:true}).waitFor()
    await guest.close()
    const staff = await login(browser,'staff','/dashboard',1440)
    const me = await request(staff, '/me')
    assert.equal(me.data.school.name, 'Fictional Phase 13 QA School')
    assert.deepEqual((await request(staff,'/academics/years')).data, [], 'Run against a fresh disposable school.')
    const create = async (path, data, expected = 201) => (await request(staff,path,{method:'POST',data,expected})).data
    const currentYear = new Date().getUTCFullYear()
    const startsOn = (currentYear - 1) + '-01-01', endsOn = (currentYear + 1) + '-12-31'
    const year = await create('/academics/years', {code:'B13',name:'Fictional browser year',starts_on:startsOn,ends_on:endsOn})
    const grade = await create('/academics/classes', {code:'B13G',name:'Fictional grade'})
    const offering = await create('/academics/year-classes',{year_id:year.id,class_id:grade.id})
    const section = await create('/academics/sections',{year_id:year.id,year_class_id:offering.id,code:'A',name:'Fictional section A'})
    await create('/academics/terms',{year_id:year.id,code:'B13T',name:'Fictional term',starts_on:startsOn,ends_on:endsOn})
    await create('/academics/years/'+year.id+'/activate',{expected_current_year_id:null},200)
    const student = await create('/students',{name:'Fictional browser pupil',date_of_birth:'2017-02-01'})
    await create('/students/'+student.id+'/enrollments',{year_id:year.id,year_class_id:offering.id,section_id:section.id,starts_on:startsOn})
    await create('/admissions',{name:'Fictional browser applicant',date_of_birth:'2017-03-01',year_id:year.id,year_class_id:offering.id,section_id:section.id,starts_on:startsOn})
    const guardian = await create('/guardians',{name:'Fictional browser guardian'})
    const link = await create('/students/'+student.id+'/guardians',{guardian_id:guardian.id,relationship:'Guardian'})
    await create('/students/'+student.id+'/guardians/'+link.id+'/verify',{reason:'Fictional QA',method:'school_record'},200)
    const users=(await request(staff,'/users')).data
    const parentId=users.find(u=>u.email==='parent@sms-qa.example.test').id
    await create('/portal-identities',{user_id:parentId,guardian_id:guardian.id,reason:'Fictional verified parent'})

    await staff.goto(origin+'/')
    await staff.waitForURL('**/dashboard')
    await staff.getByRole('heading',{name:'Overview',exact:true}).waitFor()
    await staff.reload()
    await staff.getByRole('heading',{name:'Overview',exact:true}).waitFor()
    const parent = await login(browser,'parent','/family',390)
    await parent.goto(origin+'/')
    await parent.waitForURL('**/family')
    await parent.getByRole('heading',{name:'Parent portal',exact:true}).waitFor()
    await parent.getByRole('heading',{name:'Fictional browser pupil',exact:true}).waitFor()
    console.log('PASS real guest, staff and linked parent open the base URL; staff reload is not blank.')

    for(const width of [320,390]){
      await staff.setViewportSize({width,height:900})
      for(const [path,name] of [
        ['/admissions','Fictional browser applicant'],
        ['/students','Fictional browser pupil'],
        ['/guardians','Fictional browser guardian'],
        ['/students/'+student.id+'?tab=guardians','Fictional browser guardian'],
      ]){
        await staff.goto(origin+path)
        const region=staff.locator('.table-wrap').filter({has:staff.getByText(name,{exact:true})})
        await region.waitFor()
        await verifyWidth(staff)
        const info=await region.evaluate(el=>({width:el.clientWidth,scroll:el.scrollWidth,overflow:getComputedStyle(el).overflowX}))
        assert.equal(info.overflow,'auto')
        assert.ok(info.scroll>info.width,'Fixture must exercise a genuinely wider table.')
        await region.focus()
        await staff.keyboard.press('ArrowRight')
        await staff.waitForFunction(()=>document.activeElement?.scrollLeft>0)
        await staff.keyboard.press('Tab')
        assert.ok(await staff.evaluate(()=>document.activeElement?.closest('.registry-table')!==null))
        const lastAction=region.locator('tbody tr').first().locator('a, button').last()
        await lastAction.scrollIntoViewIfNeeded()
        assert.ok(await lastAction.evaluate(el=>{ const r=el.getBoundingClientRect();return r.left>=0 && r.right<=innerWidth+1 }))
        await verifyWidth(staff)
      }
      await staff.goto(origin+'/users')
      await staff.locator('.users-table tbody tr').first().waitFor()
      assert.equal(await staff.locator('.users-table tbody tr').first().evaluate(el=>getComputedStyle(el).display),'block')
      await verifyWidth(staff)
      console.log('PASS '+width+'px populated registry pages contain horizontal scroll, actions stay reachable, Users remains stacked.')
    }

    await staff.goto(origin+'/stripe-test-reconciliation')
    if(process.env.SMS_QA_STRIPE_MODE==='enabled'){
      await staff.getByText('No Stripe test attempts match this view.',{exact:true}).waitFor()
      const filter=await staff.locator('#stripe-test-status').elementHandle()
      await staff.locator('#stripe-test-status').selectOption('expired')
      const [filtered]=await Promise.all([staff.waitForResponse(r=>r.url().includes('/stripe-sandbox/reconciliation')),staff.getByRole('button',{name:'Filter attempts'}).click()])
      assert.equal(filtered.status(),200)
      assert.ok(await filter.evaluate(el=>el.isConnected),'Refresh must not remove the filter controls.')
      console.log('PASS enabled Stripe reconciliation filters the local sandbox ledger; no provider call.')
    }else{
      await staff.getByRole('status').filter({hasText:'Stripe test reconciliation is not enabled for this school.'}).waitFor()
      assert.equal(await staff.getByRole('button',{name:'Filter attempts'}).count(),0)
      await staff.getByRole('button',{name:'Refresh test reconciliation'}).waitFor()
      console.log('PASS disabled Stripe reconciliation shows status instead of an unusable filter.')
    }

    // Inject only the read-side failure. All real sessions and other endpoints remain in place.
    await staff.goto(origin+'/dashboard')
    const retryTarget='/students?q=fictional#main-content'
    const mutations=[]
    staff.on('request',r=>{if(r.url().startsWith(origin) && r.method()!=='GET') mutations.push(r.method())})
    let studentRequests=0
    staff.on('request',r=>{if(r.url().startsWith(origin+'/api/v1/students')) studentRequests++})
    const limiter=route=>route.fulfill({status:429,headers:{'Retry-After':'1'},json:{message:'Synthetic transient workload response'}})
    await staff.route('**/api/v1/me',limiter,{times:2})
    await staff.goto(origin+retryTarget)
    await staff.getByRole('heading',{name:'Session check unavailable',exact:true}).waitFor()
    assert.equal(new URL(staff.url()).searchParams.get('next'),retryTarget)
    assert.equal(studentRequests,0,'Protect destination until a fresh session check succeeds.')
    await staff.getByRole('button',{name:'Retry session check'}).click()
    await staff.getByRole('status').filter({hasText:'Retrying did not submit any changes.'}).waitFor()
    assert.equal(studentRequests,0)
    await staff.getByRole('button',{name:'Retry session check'}).click()
    await staff.waitForURL(url=>url.pathname+url.search+url.hash===retryTarget)
    await staff.getByRole('heading',{name:'Student records',exact:true}).waitFor()
    assert.deepEqual(mutations,[],'Retrying session verification must not submit a write.')
    console.log('PASS two simulated HTTP 429 responses do not sign out or load protected data; a real retry restores the exact destination without a mutation.')

    // Discard the actual browser session; do not mock the 401 or merely a client-side flag.
    await staff.context().clearCookies()
    const [rejected]=await Promise.all([staff.waitForResponse(r=>r.url()===origin+'/api/v1/me' && r.status()===401),staff.goto(origin+'/students')])
    assert.equal(rejected.status(),401)
    await staff.waitForURL(url=>url.pathname==='/login' && url.searchParams.get('next')==='/students')
    console.log('PASS actual unauthenticated Laravel response still sends the browser to sign-in.')

    await staff.route('**/api/v1/me',route=>route.fulfill({status:503,json:{message:'Synthetic temporarily unavailable session service'}}),{times:1})
    let credentialPosts = 0
    staff.on('request', r=>{if(r.url()===origin+'/login' && r.method()==='POST') credentialPosts++})
    await staff.getByLabel('Email address').fill('staff@sms-qa.example.test')
    await staff.getByLabel('Password',{exact:false}).first().fill(process.env.SMS_QA_PASSWORD)
    await staff.getByRole('button',{name:'Sign in',exact:true}).click()
    await staff.getByRole('heading',{name:'Session check unavailable',exact:true}).waitFor()
    await staff.getByRole('button',{name:'Retry session check'}).click()
    await staff.waitForURL(url=>url.pathname==='/students')
    await staff.getByRole('heading',{name:'Student records',exact:true}).waitFor()
    assert.equal(credentialPosts,1)
    console.log('PASS valid credentials followed by simulated 503 recover without resubmitting login.')

  } finally { await browser.close() }
}

main().catch(error => { console.error(error); process.exitCode = 1 })
