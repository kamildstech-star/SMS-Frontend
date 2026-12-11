import test from 'node:test'
import assert from 'node:assert/strict'
import { api } from '../src/services/request.ts'

test('file uploads keep session CSRF and let the browser set the multipart boundary', async () => {
  const original = { fetch:globalThis.fetch, document:globalThis.document }
  const payload = new FormData()
  payload.append('mode','preview')
  payload.append('file',new File(['name\nSynthetic Student\n'],'fixture.csv',{type:'text/csv'}))
  globalThis.document = {cookie:'XSRF-TOKEN=synthetic%3D'}
  globalThis.fetch = async (path, opts) => {
    assert.equal(path,'/api/v1/students/import')
    assert.equal(opts.body,payload)
    assert.equal(opts.headers.get('Content-Type'),null)
    assert.equal(opts.headers.get('X-XSRF-TOKEN'),'synthetic=')
    assert.equal(opts.credentials,'same-origin')
    return Response.json({data:{valid:true}})
  }
  try {
    assert.deepEqual(await api('/api/v1/students/import','POST',payload),{data:{valid:true}})
  } finally {
    Object.assign(globalThis,original)
  }
})

test('document fetch requires an attachment response and preserves normal forbidden errors', async () => {
  const original = { fetch:globalThis.fetch, document:globalThis.document }
  globalThis.document = {cookie:''}
  const route='/api/v1/students/1/documents/2/download'
  try {
    globalThis.fetch = async () => new Response('fixture bytes',{headers:{'Content-Disposition':'attachment; filename="fixture.pdf"'}})
    assert.equal(await (await api(route,'GET',undefined,{download:true})).text(),'fixture bytes')
    globalThis.fetch = async () => new Response('not an attachment')
    await assert.rejects(api(route,'GET',undefined,{download:true}),{status:502})
    globalThis.fetch = async () => Response.json({message:'Forbidden'}, {status:403})
    await assert.rejects(api(route,'GET',undefined,{download:true}),{status:403})
  } finally {
    Object.assign(globalThis,original)
  }
})
