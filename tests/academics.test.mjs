import test from 'node:test'
import assert from 'node:assert/strict'
import { academicResource, gradeRangeError, initialYear, prepareDraft, resources, savePayload, scoreUnits, selectionOptions, statusesFor, yearLocked, yearTransitionPayload } from '../src/features/academics/model.ts'

test('the view scope is independent of the current-year pointer', () => {
  const years = [{id:1,status:'open'},{id:2,status:'planned'},{id:3,status:'closed'}]
  assert.equal(initialYear(null,1,years),1)
  assert.equal(initialYear(1,2,years),1)
  assert.equal(initialYear(3,2,years),3)
  assert.equal(initialYear(null,null,years),1)
  assert.equal(initialYear(null,null,[]),null)
  assert.equal(yearLocked(years[1]),false)
  assert.equal(yearLocked(years[2]),true)
  assert.equal(academicResource('__proto__'),'years')
  assert.equal(academicResource('calendar'),'years')
  assert.equal(academicResource('holidays'),'holidays')
})

test('scoped drafts keep the year captured when opened and cannot reparent existing records', () => {
  const row = {id:2,year_id:5,year_class_id:9,code:'A',name:'Alpha',is_active:true}
  const draft = prepareDraft('sections',row)
  draft.year_id = 42
  draft.year_class_id = 17
  draft.name = '  Alpha section  '
  assert.deepEqual(savePayload('sections',draft,5,row),{
    year_id:5,code:'A',name:'Alpha section',capacity:null,is_active:true,
  })
  assert.throws(() => savePayload('sections',draft,null,row), /Select an academic year/)
})

test('an academic staff identity does not require a linked account', () => {
  const draft = prepareDraft('staff')
  Object.assign(draft,{name:'Fixture teacher',employee_no:'T-001'})
  assert.deepEqual(savePayload('staff',draft,null),{
    employee_no:'T-001',name:'Fixture teacher',user_id:null,is_teaching_eligible:true,is_active:true,
  })
})

test('relationship choices exclude unrelated sections, inactive records and non-eligible staff', () => {
  const draft = prepareDraft('teacher-assignments')
  draft.year_class_id = 4
  const sectionField = resources['teacher-assignments'].fields.find(field => field.key === 'section_id')
  const staffField = resources['teacher-assignments'].fields.find(field => field.key === 'staff_id')
  const lookups = {
    sections:[{id:1,year_class_id:4,name:'A',is_active:true},{id:2,year_class_id:9,name:'B',is_active:true},{id:3,year_class_id:4,name:'C',is_active:false}],
    staff:[{id:7,name:'Teacher',user_id:null,is_active:true,is_teaching_eligible:true},{id:8,name:'Other',is_active:true,is_teaching_eligible:false}],
  }
  assert.deepEqual(selectionOptions(sectionField,draft,lookups),[{value:1,label:'A'}])
  assert.deepEqual(selectionOptions(staffField,draft,lookups),[{value:7,label:'Teacher'}])
  draft.section_id = 1
  draft.staff_id = 7
  draft.starts_on = '2028-04-01'
  draft.class_subject_id = 22
  assert.deepEqual(savePayload('teacher-assignments',draft,10),{
    year_id:10,year_class_id:4,section_id:1,role:'homeroom',staff_id:7,starts_on:'2028-04-01',
    ends_on:null,is_active:true,class_subject_id:null,
  })
})

test('grading ranges are exact at the shared boundary and a saved version can only be activated or deactivated', () => {
  const bands = [{name:'Developing',min_score:'0',max_score:'49.95'},{name:'Pass',min_score:'49.95',max_score:'100.00'}]
  assert.equal(scoreUnits('49.95'),4995)
  assert.equal(scoreUnits('99.999'),null)
  assert.equal(scoreUnits('100.01'),null)
  assert.equal(gradeRangeError(bands),'')
  assert.match(gradeRangeError([{...bands[0],max_score:'49.94'},bands[1]]),/gap/)
  assert.match(gradeRangeError([bands[0],{...bands[1],max_score:'99.99'}]),/end at 100/)
  const row = {id:3,version:2,code:'GR',name:'Scale',is_active:true,bands}
  const draft = prepareDraft('grading-scales',row)
  draft.bands[0].name = 'New band label'
  draft.is_active = false
  assert.equal(bands[0].name,'Developing')
  assert.deepEqual(savePayload('grading-scales',draft,null,row),{is_active:false})
})

test('activation always carries the defaults captured for review; closing does not change them', () => {
  assert.deepEqual(yearTransitionPayload('activate',null),{expected_current_year_id:null})
  assert.deepEqual(yearTransitionPayload('activate',7),{expected_current_year_id:7})
  assert.equal(yearTransitionPayload('close',7),undefined)
})

test('status filters distinguish current academic years from editable catalog statuses', () => {
  assert.deepEqual(statusesFor('years').map(option => option.value), ['current','planned','open','closed'])
  assert.deepEqual(statusesFor('classes').map(option => option.value), ['active','inactive'])
})

test('same-name class options include visible codes to prevent choosing the wrong offering', () => {
  const yearClassField = resources.sections.fields.find(field => field.key === 'year_class_id')
  const lookups = {
    'year-classes': [{id:20,class_id:10},{id:21,class_id:11}],
    classes: [{id:10,code:'A',name:'Same Name'},{id:11,code:'B',name:'Same Name'}],
  }
  assert.deepEqual(selectionOptions(yearClassField,prepareDraft('sections'),lookups), [
    {value:20,label:'Same Name · A'}, {value:21,label:'Same Name · B'},
  ])
})
