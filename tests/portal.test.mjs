import test from 'node:test'
import assert from 'node:assert/strict'
import {fileProblem,portalChild,portalTab,safePortalFilename} from '../src/features/portal/model.ts'

test('a portal child route selects only a verified record on the latest list',()=>{
  assert.equal(portalChild('2',[2,5]),2)
  assert.equal(portalChild('1',[2,5]),undefined)
  assert.equal(portalChild(['2'],[2,5]),undefined)
  assert.equal(portalChild('2/3',[2,3]),undefined)
  assert.equal(portalChild('5',[2]),undefined)
})

test('family screen selector accepts only family views',()=>{
  assert.equal(portalTab('requests'),'requests')
  assert.equal(portalTab('notifications'),'notifications')
  assert.equal(portalTab('roles'),'overview')
  assert.equal(portalTab(['notices']),'overview')
})

test('student uploads accept only declared formats within size and never use a path as a name',()=>{
  assert.equal(fileProblem({type:'application/pdf',size:1024}),'')
  assert(fileProblem({type:'text/html',size:1024}))
  assert(fileProblem({type:'image/png',size:5*1024*1024+1}))
  assert(fileProblem({type:'image/png',size:0}))
  assert.equal(safePortalFilename('../../display.pdf'),'_.._display.pdf')
})
