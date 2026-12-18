<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import Alert from '../../components/Alert.vue'
import Field from '../../components/Field.vue'
import PageHeading from '../../components/PageHeading.vue'
import { useSession } from '../../stores/session'
import RecordPages from '../hr/RecordPages.vue'
import RecordState from '../hr/RecordState.vue'
import { getData, sendData, useAction, useQuery, useTable } from '../hr/shared'
import '../hr/hr.css'

type Book = { id:number; title:string; author:string; isbn:string|null; category:string|null; is_active:boolean; version:number }
type Incident = 'lost'|'damaged'
type Copy = { id:number; condition_status:'good'|Incident; book_id:number; book_title:string; accession:string; shelf:string|null; is_active:boolean; available:boolean; loan_id:number|null; version:number }
type Loan = { id:number; book_title:string; copy_accession:string; borrower_name:string; borrower_reference:string; borrower_kind:'student'|'staff'; issued_on:string; due_on:string; returned_on:string|null; assessed_fine_paisa:number|null; late_days:number; closed_on:string|null; incident_reason:string|null; assessed_incident_paisa:number|null; restored_on:string|null; restoration_reason:string|null; status:'open'|'overdue'|'returned'|Incident }
type Borrower = { id:number; name:string; reference:string }
type Policy = { version:number; loan_days:number; daily_fine_paisa:number; fine_cap_paisa:number; student_open_limit:number|null; staff_open_limit:number|null; lost_charge_paisa:number|null; damaged_charge_paisa:number|null }
type Tab = 'loans'|'books'|'copies'|'policy'

const session=useSession()
const tab=ref<Tab>('loans')
const sections:{value:Tab; label:string}[]=[{value:'loans',label:'Circulation'},{value:'books',label:'Catalog'},{value:'copies',label:'Copies'},{value:'policy',label:'Borrowing policy'}]
const notice=useAction()
const search=reactive({books:'',copies:'',loans:'',borrowers:'',available:'',titles:''})
const filter=ref('')
const kind=ref<'student'|'staff'>('student')
const bookTable=useTable<Book>('/library/books',()=>({q:search.books}),false)
const copyTable=useTable<Copy>('/library/copies',()=>({q:search.copies}),false)
const loanTable=useTable<Loan>('/library/loans',()=>({q:search.loans,status:filter.value}),false)
const borrowers=useTable<Borrower>('/library/borrowers',()=>({kind:kind.value,q:search.borrowers}),false)
const available=useTable<Copy>('/library/copies',()=>({status:'available',q:search.available}),false)
const titles=useTable<Book>('/library/books',()=>({status:'active',q:search.titles}),false)
const policyForm=reactive({days:'',daily:'',cap:'',studentLimit:'',staffLimit:'',lost:'',damaged:''})
const policy=useQuery<Policy|null>(async signal=>{
  const value=await getData<Policy|null>('/library/policy',signal)
  if (!signal.aborted) Object.assign(policyForm,{days:value?String(value.loan_days):'',daily:moneyInput(value?.daily_fine_paisa),
    cap:moneyInput(value?.fine_cap_paisa),studentLimit:value?.student_open_limit??'',staffLimit:value?.staff_open_limit??'',
    lost:moneyInput(value?.lost_charge_paisa),damaged:moneyInput(value?.damaged_charge_paisa)})
  return value
},false)
const bookForm=reactive({id:0,version:0,title:'',author:'',isbn:'',category:'',active:true})
const copyForm=reactive({id:0,version:0,book:0,accession:'',shelf:'',active:true})
const pickedCopy=ref<Copy>()
const pickedBorrower=ref<Borrower>()
const returnLoan=ref<Loan>()
const incident=ref<{loan:Loan; condition:Incident; reason:string}>()
const restoration=ref<{copy:Copy; reason:string}>()
let replay:{ copy:number; kind:string; borrower:number; key:string }|undefined

function switchTab(value:Tab) {
  tab.value=value
  notice.clear()
  returnLoan.value=undefined
  incident.value=undefined
  restoration.value=undefined
  if(value==='loans') {
    void loanTable.first()
    if(session.can('library.manage')) {void borrowers.first();void available.first();void policy.load()}
  } else if(value==='books') void bookTable.first()
  else if(value==='copies') {
    void copyTable.first()
    if (session.can('library.manage')) void titles.first()
  } else void policy.load()
}
onMounted(()=>switchTab('loans'))

function resetBook() { Object.assign(bookForm,{id:0,version:0,title:'',author:'',isbn:'',category:'',active:true}) }
function editBook(row:Book) { Object.assign(bookForm,{id:row.id,version:row.version,title:row.title,author:row.author,isbn:row.isbn??'',category:row.category??'',active:row.is_active}) }
async function saveBook() {
  const id=bookForm.id
  await notice.run(async()=>{
    await sendData<Book>(id?`/library/books/${id}`:'/library/books',id?'PATCH':'POST',{
      title:bookForm.title.trim(),author:bookForm.author.trim(),isbn:bookForm.isbn.trim()||null,category:bookForm.category.trim()||null,
      is_active:bookForm.active,...(id?{expected_version:bookForm.version}:{})
    })
    resetBook()
    await bookTable.first()
  },id?'Catalog entry saved.':'Title added.')
}

function resetCopy() { Object.assign(copyForm,{id:0,version:0,book:0,accession:'',shelf:'',active:true}) }
function editCopy(row:Copy) { Object.assign(copyForm,{id:row.id,version:row.version,book:row.book_id,accession:row.accession,shelf:row.shelf??'',active:row.is_active}) }
async function saveCopy() {
  const id=copyForm.id
  await notice.run(async()=>{
    await sendData<Copy>(id?`/library/copies/${id}`:'/library/copies',id?'PATCH':'POST',{
      shelf:copyForm.shelf.trim()||null,is_active:copyForm.active,
      ...(id?{expected_version:copyForm.version}:{book_id:copyForm.book,accession:copyForm.accession.trim()})
    })
    resetCopy()
    await copyTable.first()
  },id?'Copy updated.':'Individual copy registered.')
}

function findBorrowers() { pickedBorrower.value=undefined; void borrowers.first() }
function findCopies() { pickedCopy.value=undefined; void available.first() }
function findTitles() { if(!copyForm.id)copyForm.book=0; void titles.first() }

async function issue() {
  const copy=pickedCopy.value, borrower=pickedBorrower.value, selectedKind=kind.value
  if (!copy||!borrower) return
  await notice.run(async()=>{
    if (!replay||replay.copy!==copy.id||replay.kind!==selectedKind||replay.borrower!==borrower.id) {
      replay={copy:copy.id,kind:selectedKind,borrower:borrower.id,key:crypto.randomUUID()}
    }
    await sendData<Loan>('/library/loans','POST',{copy_id:copy.id,borrower_kind:selectedKind,borrower_id:borrower.id,client_key:replay.key})
    replay=undefined
    pickedCopy.value=undefined
    pickedBorrower.value=undefined
    await Promise.all([loanTable.first(),available.first()])
  },'Loan issued. The due date is shown in circulation.')
}

async function finish() {
  const item=returnLoan.value
  if(!item)return
  await notice.run(async()=>{
    await sendData<Loan>(`/library/loans/${item.id}/return`,'POST',{})
    returnLoan.value=undefined
    await Promise.all([loanTable.first(),available.first()])
  },'Return recorded. Any assessed fine is shown in the loan history.')
}

function openIncident(loan:Loan) {
  returnLoan.value=undefined
  incident.value={loan,condition:'damaged',reason:''}
}
async function reportIncident() {
  const item=incident.value
  if (!item)return
  await notice.run(async()=>{
    await sendData<Loan>(`/library/loans/${item.loan.id}/incident`,'POST',{condition:item.condition,reason:item.reason.trim()})
    incident.value=undefined
    await Promise.all([loanTable.first(),available.first()])
  },'Incident recorded. The copy is unavailable until recovered or cleared for reuse.')
}
async function restoreCopy() {
  const item=restoration.value
  if (!item)return
  await notice.run(async()=>{
    await sendData<Copy>(`/library/copies/${item.copy.id}/restore`,'POST',{expected_version:item.copy.version,reason:item.reason.trim()})
    restoration.value=undefined
    await copyTable.first()
  },'Copy condition restored. The prior incident stays in loan history.')
}
function moneyInput(value:number|null|undefined) { return value==null?'':(value/100).toFixed(2) }
function loanStatus(row:Loan) {
  if(row.status==='overdue')return `Overdue · ${row.late_days} days`
  if(row.status==='returned')return `Returned ${row.returned_on}`
  if(row.status==='damaged')return `Returned damaged ${row.closed_on}`
  if(row.status==='lost')return `Reported lost ${row.closed_on}`
  return 'On loan'
}

function paisa(raw:string|number) {
  raw=String(raw)
  if(!/^\d{1,7}(?:\.\d{1,2})?$/.test(raw)) throw new Error('Money amounts must be in PKR with no more than two decimal places.')
  const [whole,fraction='']=raw.split('.')
  return 100*Number(whole)+Number(fraction.padEnd(2,'0'))
}
function money(value:number|null) { return value===null?'Not assessed':`PKR ${(value/100).toFixed(2)}` }
async function savePolicy() {
  if (policy.value.value===undefined||policy.error.value) return
  await notice.run(async()=>{
    await sendData<Policy>('/library/policy','PUT',{expected_version:policy.value.value?.version??0,loan_days:Number(policyForm.days),
      daily_fine_paisa:paisa(policyForm.daily),fine_cap_paisa:paisa(policyForm.cap),
      student_open_limit:Number(policyForm.studentLimit),staff_open_limit:Number(policyForm.staffLimit),
      lost_charge_paisa:paisa(policyForm.lost),damaged_charge_paisa:paisa(policyForm.damaged)})
    await policy.load()
  },'New policy version saved. Existing loan terms are unchanged.')
}
</script>
<template>
  <PageHeading section="SCHOOL OPERATIONS" title="Library" description="Manage the catalog, issue and return individual copies, and follow up on overdue loans." />
  <div class="hr-stack">
    <nav class="library-actions" aria-label="Library views">
      <button v-for="item in sections" :key="item.value" type="button" class="btn" :class="tab===item.value?'btn-primary':'btn-secondary'" :aria-current="tab===item.value?'page':undefined" :disabled="notice.busy.value" @click="switchTab(item.value)">{{item.label}}</button>
    </nav>
    <Alert v-if="notice.error.value">{{notice.error.value}}</Alert>
    <Alert v-if="notice.notice.value" kind="success">{{notice.notice.value}}</Alert>

    <template v-if="tab==='loans'">
      <section v-if="session.can('library.manage')" class="panel hr-card hr-stack" aria-labelledby="library-issue">
        <h2 id="library-issue">Issue a copy</h2>
        <p v-if="policy.value.value!==undefined && !policy.value.value?.student_open_limit" class="hr-muted">Configure the school’s loan limits before issuing a copy.</p>
        <div class="library-grid">
          <div class="hr-stack">
            <form class="library-actions" @submit.prevent="findCopies">
              <Field label="Find available copy" for-id="library-find-copy"><input id="library-find-copy" v-model="search.available" placeholder="Title or accession"/></Field>
              <button type="submit" class="btn btn-secondary">Search copies</button>
            </form>
            <RecordState :loading="available.loading.value" :error="available.error.value" :empty="!available.rows.value.length" empty-label="No available copies." @retry="available.first"/>
            <ul v-if="available.rows.value.length" class="library-picker" aria-label="Available copies">
              <li v-for="row in available.rows.value" :key="row.id"><button class="btn btn-secondary" :aria-pressed="pickedCopy?.id===row.id" type="button" @click="pickedCopy=row">{{row.accession}} · {{row.book_title}}</button></li>
            </ul>
            <RecordPages v-if="available.meta.value" :meta="available.meta.value" @move="available.move"/>
          </div>
          <div class="hr-stack">
            <form class="library-actions" @submit.prevent="findBorrowers">
              <Field label="Borrower type" for-id="library-borrower-type"><select id="library-borrower-type" v-model="kind" @change="findBorrowers"><option value="student">Student</option><option value="staff">Staff</option></select></Field>
              <Field label="Find active borrower" for-id="library-find-borrower"><input id="library-find-borrower" v-model="search.borrowers" placeholder="Name or reference"/></Field>
              <button type="submit" class="btn btn-secondary">Search borrowers</button>
            </form>
            <RecordState :loading="borrowers.loading.value" :error="borrowers.error.value" :empty="!borrowers.rows.value.length" empty-label="No active borrowers." @retry="borrowers.first"/>
            <ul v-if="borrowers.rows.value.length" class="library-picker" aria-label="Active borrowers">
              <li v-for="row in borrowers.rows.value" :key="row.id"><button class="btn btn-secondary" :aria-pressed="pickedBorrower?.id===row.id" type="button" @click="pickedBorrower=row">{{row.name}} · {{row.reference}}</button></li>
            </ul>
            <RecordPages v-if="borrowers.meta.value" :meta="borrowers.meta.value" @move="borrowers.move"/>
          </div>
        </div>
        <p class="hr-muted">Copy: {{pickedCopy?.accession??'Not selected'}}. Borrower: {{pickedBorrower?.name??'Not selected'}}.</p>
        <div><button type="button" class="btn btn-primary" :disabled="notice.busy.value||!pickedCopy||!pickedBorrower||!policy.value.value?.student_open_limit" @click="issue">Issue selected copy</button></div>
      </section>

      <section class="panel hr-card hr-stack" aria-labelledby="library-loans">
        <h2 id="library-loans">Loan register</h2>
        <form class="library-actions" @submit.prevent="loanTable.first">
          <Field label="Search loans" for-id="library-loan-query"><input id="library-loan-query" v-model="search.loans" placeholder="Accession, title or borrower"/></Field>
          <Field label="Loan status" for-id="library-loan-status"><select id="library-loan-status" v-model="filter" @change="loanTable.first"><option value="">All loans</option><option value="open">Not returned</option><option value="overdue">Overdue</option><option value="returned">Returned</option><option value="lost">Lost</option><option value="damaged">Returned damaged</option></select></Field>
          <button type="submit" class="btn btn-secondary">Apply filter</button>
        </form>
        <RecordState :loading="loanTable.loading.value" :error="loanTable.error.value" :empty="!loanTable.rows.value.length" empty-label="No matching loans." @retry="loanTable.first"/>
        <div v-if="returnLoan" class="library-confirm" role="group" aria-label="Confirm return">
          <p>Record return of <strong>{{returnLoan.copy_accession}}</strong> from {{returnLoan.borrower_name}} today? The system will assess any late fine using this loan’s original policy.</p>
          <button type="button" class="btn btn-primary" :disabled="notice.busy.value" @click="finish">Confirm return</button>
          <button type="button" class="btn btn-secondary" :disabled="notice.busy.value" @click="returnLoan=undefined">Cancel</button>
        </div>
        <form v-if="incident" class="library-confirm" aria-label="Report loan incident" @submit.prevent="reportIncident">
          <p>Close the loan for <strong>{{incident.loan.copy_accession}}</strong>. This removes the copy from circulation. Any assessment is recorded, not collected.</p>
          <Field label="Incident outcome" for-id="library-incident-condition" required><select id="library-incident-condition" v-model="incident.condition" required>
            <option value="damaged">Returned damaged</option><option value="lost">Reported lost</option>
          </select></Field>
          <Field label="Incident reason" for-id="library-incident-reason" required><input id="library-incident-reason" v-model="incident.reason" maxlength="500" required/></Field>
          <button type="submit" class="btn btn-primary" :disabled="notice.busy.value">Confirm incident</button>
          <button type="button" class="btn btn-secondary" :disabled="notice.busy.value" @click="incident=undefined">Cancel</button>
        </form>
        <div v-if="loanTable.rows.value.length" class="library-table" tabindex="0" aria-label="Loans table">
          <table class="data-table">
            <thead><tr><th scope="col">Copy and title</th><th scope="col">Borrower</th><th scope="col">Due date</th><th scope="col">Status</th><th scope="col">Assessed fine</th><th scope="col">Action</th></tr></thead>
            <tbody><tr v-for="row in loanTable.rows.value" :key="row.id">
              <td><strong>{{row.copy_accession}}</strong><br/>{{row.book_title}}</td><td>{{row.borrower_name}}<br/>{{row.borrower_reference}}</td><td>{{row.due_on}}</td>
              <td>{{loanStatus(row)}}<p v-if="row.incident_reason" class="hr-meta">{{row.incident_reason}}</p>
                <p v-if="row.restored_on" class="hr-meta">Copy restored {{row.restored_on}}<template v-if="row.restoration_reason"> · {{row.restoration_reason}}</template></p></td>
              <td>{{money(row.assessed_fine_paisa)}}<p v-if="row.status==='damaged'||row.status==='lost'" class="hr-meta">Incident: {{money(row.assessed_incident_paisa)}}</p></td>
              <td><div v-if="(row.status==='open'||row.status==='overdue')&&session.can('library.manage')" class="library-actions">
                <button type="button" class="btn btn-secondary" :disabled="notice.busy.value" @click="incident=undefined;returnLoan=row">Record return</button>
                <button type="button" class="btn btn-secondary" :disabled="notice.busy.value" @click="openIncident(row)">Report lost or damaged</button>
              </div><span v-else>—</span></td>
            </tr></tbody>
          </table>
        </div>
        <RecordPages v-if="loanTable.meta.value" :meta="loanTable.meta.value" @move="loanTable.move"/>
      </section>
    </template>

    <section v-else-if="tab==='books'" class="panel hr-card hr-stack" aria-labelledby="library-catalog">
      <h2 id="library-catalog">Title catalog</h2>
      <form v-if="session.can('library.manage')" class="hr-stack" @submit.prevent="saveBook">
        <fieldset class="library-grid" :disabled="notice.busy.value">
          <legend>{{bookForm.id?'Edit title':'Add a title'}}</legend>
          <Field label="Title" for-id="library-book-title" required><input id="library-book-title" v-model="bookForm.title" maxlength="200" required/></Field>
          <Field label="Author" for-id="library-book-author" required><input id="library-book-author" v-model="bookForm.author" maxlength="160" required/></Field>
          <Field label="ISBN" for-id="library-book-isbn"><input id="library-book-isbn" v-model="bookForm.isbn" maxlength="32"/></Field>
          <Field label="Category" for-id="library-book-category"><input id="library-book-category" v-model="bookForm.category" maxlength="100"/></Field>
          <label><input type="checkbox" v-model="bookForm.active"/> Allow borrowing</label>
        </fieldset>
        <div class="library-actions"><button type="submit" class="btn btn-primary" :disabled="notice.busy.value">{{bookForm.id?'Save title':'Add title'}}</button><button v-if="bookForm.id" type="button" class="btn btn-secondary" @click="resetBook">Cancel edit</button></div>
      </form>
      <form class="library-actions" @submit.prevent="bookTable.first"><Field label="Search catalog" for-id="library-book-query"><input id="library-book-query" v-model="search.books" placeholder="Title, author, ISBN or category"/></Field><button type="submit" class="btn btn-secondary">Search catalog</button></form>
      <RecordState :loading="bookTable.loading.value" :error="bookTable.error.value" :empty="!bookTable.rows.value.length" empty-label="No matching titles." @retry="bookTable.first"/>
      <div v-if="bookTable.rows.value.length" class="library-table" tabindex="0" aria-label="Catalog table">
        <table class="data-table"><thead><tr><th scope="col">Title</th><th scope="col">Author</th><th scope="col">ISBN</th><th scope="col">Category</th><th scope="col">Status</th><th scope="col">Action</th></tr></thead>
          <tbody><tr v-for="row in bookTable.rows.value" :key="row.id"><td>{{row.title}}</td><td>{{row.author}}</td><td>{{row.isbn||'—'}}</td><td>{{row.category||'—'}}</td><td>{{row.is_active?'Active':'Archived'}}</td><td><button v-if="session.can('library.manage')" type="button" class="btn btn-secondary" @click="editBook(row)">Edit</button></td></tr></tbody>
        </table>
      </div>
      <RecordPages v-if="bookTable.meta.value" :meta="bookTable.meta.value" @move="bookTable.move"/>
    </section>

    <section v-else-if="tab==='copies'" class="panel hr-card hr-stack" aria-labelledby="library-copies">
      <h2 id="library-copies">Individual copies</h2>
      <template v-if="session.can('library.manage')">
        <form v-if="!copyForm.id" class="library-actions" @submit.prevent="findTitles"><Field label="Find a title" for-id="library-title-query"><input id="library-title-query" v-model="search.titles" placeholder="Filter the title dropdown"/></Field><button type="submit" class="btn btn-secondary">Search titles</button></form>
        <RecordState v-if="!copyForm.id" :loading="titles.loading.value" :error="titles.error.value" :empty="!titles.rows.value.length" empty-label="Add an active title in the catalog first." @retry="findTitles"/>
        <form class="hr-stack" @submit.prevent="saveCopy">
          <fieldset class="library-grid" :disabled="notice.busy.value">
            <legend>{{copyForm.id?'Edit copy':'Register a copy'}}</legend>
            <Field v-if="!copyForm.id" label="Catalog title" for-id="library-copy-title" required><select id="library-copy-title" v-model.number="copyForm.book" required><option :value="0" disabled>Choose a title</option><option v-for="row in titles.rows.value" :key="row.id" :value="row.id">{{row.title}} · {{row.author}}</option></select></Field>
            <Field label="Accession" for-id="library-copy-accession" hint="Unique label used to identify the physical copy." required><input id="library-copy-accession" v-model="copyForm.accession" :disabled="!!copyForm.id" pattern="[A-Za-z0-9][A-Za-z0-9._\-]*" maxlength="40" required/></Field>
            <Field label="Shelf or location" for-id="library-copy-shelf"><input id="library-copy-shelf" v-model="copyForm.shelf" maxlength="80"/></Field>
            <label><input type="checkbox" v-model="copyForm.active"/> Active copy</label>
          </fieldset>
          <div class="library-actions"><button type="submit" class="btn btn-primary" :disabled="notice.busy.value||!copyForm.book">{{copyForm.id?'Save copy':'Register copy'}}</button><button v-if="copyForm.id" type="button" class="btn btn-secondary" @click="resetCopy">Cancel edit</button></div>
        </form>
        <RecordPages v-if="!copyForm.id&&titles.meta.value" :meta="titles.meta.value" @move="titles.move"/>
      </template>
      <form class="library-actions" @submit.prevent="copyTable.first"><Field label="Search copies" for-id="library-copy-query"><input id="library-copy-query" v-model="search.copies" placeholder="Accession, title or shelf"/></Field><button type="submit" class="btn btn-secondary">Search copies</button></form>
      <RecordState :loading="copyTable.loading.value" :error="copyTable.error.value" :empty="!copyTable.rows.value.length" empty-label="No matching copies." @retry="copyTable.first"/>
      <form v-if="restoration" class="library-confirm" aria-label="Restore copy condition" @submit.prevent="restoreCopy">
        <p>Confirm <strong>{{restoration.copy.accession}}</strong> was recovered or repaired and is suitable for reuse. This does not erase the incident or adjust any assessment.</p>
        <Field label="Recovery or repair reason" for-id="library-restore-reason" required><input id="library-restore-reason" v-model="restoration.reason" maxlength="500" required/></Field>
        <button type="submit" class="btn btn-primary" :disabled="notice.busy.value">Confirm restoration</button>
        <button type="button" class="btn btn-secondary" :disabled="notice.busy.value" @click="restoration=undefined">Cancel</button>
      </form>
      <div v-if="copyTable.rows.value.length" class="library-table" tabindex="0" aria-label="Copies table">
        <table class="data-table"><thead><tr><th scope="col">Accession</th><th scope="col">Title</th><th scope="col">Shelf</th><th scope="col">Status</th><th scope="col">Action</th></tr></thead>
          <tbody><tr v-for="row in copyTable.rows.value" :key="row.id"><td>{{row.accession}}</td><td>{{row.book_title}}</td><td>{{row.shelf||'—'}}</td><td>{{row.condition_status==='lost'?'Lost':row.condition_status==='damaged'?'Damaged':row.available?'Available':row.loan_id?'On loan':row.is_active?'Title archived':'Retired'}}</td><td><div v-if="session.can('library.manage')" class="library-actions">
            <button type="button" class="btn btn-secondary" @click="restoration=undefined;editCopy(row)">Edit</button>
            <button v-if="row.condition_status!=='good'" type="button" class="btn btn-secondary" :disabled="notice.busy.value" @click="restoration={copy:row,reason:''}">Restore copy</button>
          </div></td></tr></tbody>
        </table>
      </div>
      <RecordPages v-if="copyTable.meta.value" :meta="copyTable.meta.value" @move="copyTable.move"/>
    </section>

    <section v-else class="panel hr-card hr-stack" aria-labelledby="library-policy">
      <h2 id="library-policy">Borrowing policy</h2>
      <p class="hr-muted">Set the school’s loan terms, simultaneous borrowing limits and incident assessments explicitly. Enter zero where no incident charge applies. Both late-fine amounts must be zero to disable late fines. Assessments do not change the fee ledger.</p>
      <RecordState :loading="policy.loading.value" :error="policy.error.value" :empty="policy.value.value===null" empty-label="No policy configured." @retry="policy.load"/>
      <p v-if="policy.value.value">Version {{policy.value.value.version}} · {{policy.value.value.loan_days}} calendar days · {{money(policy.value.value.daily_fine_paisa)}} per late day · cap {{money(policy.value.value.fine_cap_paisa)}}.
        <template v-if="policy.value.value.student_open_limit"> Open limits: {{policy.value.value.student_open_limit}} student, {{policy.value.value.staff_open_limit}} staff.
          Incident assessments: lost {{money(policy.value.value.lost_charge_paisa)}}, damaged {{money(policy.value.value.damaged_charge_paisa)}}.</template>
        <template v-else> Publish an updated policy before issuing new loans.</template></p>
      <form v-if="session.can('library.policy.manage')&&policy.value.value!==undefined" class="hr-stack" @submit.prevent="savePolicy">
        <fieldset class="library-grid" :disabled="notice.busy.value">
          <Field label="Loan days" for-id="library-policy-days" required><input id="library-policy-days" v-model="policyForm.days" inputmode="numeric" type="number" min="1" max="365" step="1" required/></Field>
          <Field label="Daily late fine (PKR)" for-id="library-policy-daily" required><input id="library-policy-daily" v-model="policyForm.daily" inputmode="decimal" required/></Field>
          <Field label="Maximum fine per loan (PKR)" for-id="library-policy-cap" required><input id="library-policy-cap" v-model="policyForm.cap" inputmode="decimal" required/></Field>
          <Field label="Open loans per student" for-id="library-policy-student-limit" required><input id="library-policy-student-limit" v-model="policyForm.studentLimit" type="number" min="1" max="1000" step="1" required/></Field>
          <Field label="Open loans per staff borrower" for-id="library-policy-staff-limit" required><input id="library-policy-staff-limit" v-model="policyForm.staffLimit" type="number" min="1" max="1000" step="1" required/></Field>
          <Field label="Lost copy assessment (PKR)" for-id="library-policy-lost" required><input id="library-policy-lost" v-model="policyForm.lost" inputmode="decimal" required/></Field>
          <Field label="Damaged copy assessment (PKR)" for-id="library-policy-damaged" required><input id="library-policy-damaged" v-model="policyForm.damaged" inputmode="decimal" required/></Field>
        </fieldset>
        <div><button type="submit" class="btn btn-primary" :disabled="notice.busy.value">Save new policy version</button></div>
      </form>
    </section>
  </div>
</template>
<style scoped>
.library-actions{display:flex;flex-wrap:wrap;align-items:flex-end;gap:.65rem}
.library-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,16rem),1fr));gap:.8rem}
.library-picker{display:flex;flex-wrap:wrap;gap:.35rem;padding:0;list-style:none}
.library-picker .btn{white-space:normal;text-align:left;overflow-wrap:anywhere}
.library-picker button[aria-pressed=true]{outline:2px solid currentColor;outline-offset:2px}
.library-table{overflow:auto;max-width:100%}
.library-table table{min-width:40rem}
.library-confirm{display:flex;flex-wrap:wrap;align-items:center;gap:.65rem;border:1px solid var(--border,#cbd5e1);border-radius:.5rem;padding:.8rem}
.library-confirm p{flex-basis:100%}
</style>
