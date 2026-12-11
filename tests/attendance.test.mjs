import test from 'node:test'
import assert from 'node:assert/strict'
import { applyBulk, changedMarks, countMarks, safeId, validDay } from '../src/features/attendance/model.ts'

const rows = [
  { id:2, status:null, note:null, approved_leave:false },
  { id:3, status:'absent', note:'Saved absence', approved_leave:false },
  { id:4, status:null, note:null, approved_leave:true },
  { id:5, status:'late', note:'Saved note', approved_leave:false },
  { id:null, status:null, note:null, approved_leave:false },
]

test('bulk present preserves saved and unsaved marks and skips approved leave', () => {
  const edits={ 5:{status:'leave',note:'Manually chosen'} }
  const bulk=applyBulk(rows,edits,new Set(), 'present',true)
  assert.deepEqual(bulk,{2:{status:'present',note:null},5:{status:'leave',note:'Manually chosen'}})
  assert.deepEqual(edits,{5:{status:'leave',note:'Manually chosen'}})
  assert.deepEqual(countMarks(rows,bulk),{present:1,absent:1,late:0,leave:1,unmarked:2})
})

test('selected bulk marks use only exact selected ids and never carry an unrelated note',()=>{
  const edits=applyBulk(rows,{},new Set([3,4,99]),'late',false)
  assert.deepEqual(changedMarks(rows,edits),[
    {id:3,status:'late',note:null},{id:4,status:'late',note:null},
  ])
})

test('draft payloads include only real changed records and omit empty or cleared notes',()=>{
  assert.deepEqual(changedMarks(rows,{
    2:{status:null,note:'Ignore'},
    3:{status:'absent',note:'  Saved absence  '},
    4:{status:'leave',note:'  Verified  '},
    5:{status:null,note:'Old'},
    99:{status:'present',note:null},
  }),[{id:4,status:'leave',note:'Verified'},{id:5,status:null,note:null}])
})

test('scope keys and days cannot be silently coerced to different ids or dates',()=>{
  for(const bad of ['0','-4','1e3','//fixture.test','9007199254740992',9,['1']]) assert.equal(safeId(bad),undefined)
  assert.equal(safeId('27'),27)
  for(const bad of ['','2026-1-02','2026-02-29','2026-04-31','2026-08-01T00:00:00Z','0000-01-01']) assert.equal(validDay(bad),false)
  assert.equal(validDay('2024-02-29'),true)
})
