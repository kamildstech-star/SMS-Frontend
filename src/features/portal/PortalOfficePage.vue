<script setup lang="ts">
import {computed,onMounted,reactive,ref} from 'vue'
import Alert from '../../components/Alert.vue'
import Field from '../../components/Field.vue'
import PageHeading from '../../components/PageHeading.vue'
import RegistryDialog from '../registry/RegistryDialog.vue'
import {useAttendanceRead} from '../attendance/state'
import {portalError,read,write} from './api'
import type {Care,Notice} from './contracts'
import PortalNotificationOperations from './PortalNotificationOperations.vue'
import './portal.css'

type Section={id:number;name:string;class_name:string}
const active=ref<'requests'|'announcements'|'notifications'>('requests')
const queue=useAttendanceRead<Care[]>(), notices=useAttendanceRead<Notice[]>(), sections=useAttendanceRead<Section[]>()
const filter=ref('pending')
const form=reactive({title:'',body:'',audience:'family' as Notice['audience'],section_id:undefined as number|undefined})
const selected=ref<Care>(), mode=ref<'publish'|'reply'|null>(null)
const response=ref(''),decision=ref<'approved'|'declined'|'responded'>('responded')
const busy=ref(false),error=ref(''),success=ref('')
const section=computed(()=>sections.value.value?.find(s=>s.id===form.section_id))
function loadCare(){return queue.load(s=>read<Care[]>('/portal-office/care?'+new URLSearchParams(filter.value?{status:filter.value}:{}),s))}
function loadNotice(){return notices.load(s=>read<Notice[]>('/portal-office/announcements',s))}
function loadOptions(){return sections.load(s=>read<Section[]>('/portal-office/announcement-options',s))}
function change(which:typeof active.value){active.value=which;error.value='';success.value='';if(which==='requests')void loadCare();else if(which==='announcements')void Promise.all([loadNotice(),loadOptions()])}
onMounted(loadCare)
function reply(row:Care){
 selected.value=row
 decision.value=row.kind==='message'?'responded':'approved'
 response.value='';mode.value='reply';error.value='';success.value=''
}
function confirmNotice(){mode.value='publish';error.value='';success.value=''}
async function submit(){
 if(busy.value||!mode.value)return
 busy.value=true;error.value='';success.value=''
 try{
  if(mode.value==='publish'){
   if(form.section_id&&!section.value)throw new Error('The selected target is no longer available.')
   await write<Notice>('/portal-office/announcements','POST',{title:form.title.trim(),body:form.body.trim(),audience:form.audience,...(form.section_id?{section_id:form.section_id}:{})})
   form.title='';form.body='';form.section_id=undefined;success.value='Announcement published inside the school portal.'
   await loadNotice()
  }else if(selected.value){
   await write<Care>('/portal-office/care/'+selected.value.id,'PATCH',{status:decision.value,staff_response:response.value.trim(),expected_version:selected.value.version})
   success.value='School response saved.';await loadCare()
  }
  mode.value=null
 }catch(failure){error.value=portalError(failure);if(mode.value==='reply')await loadCare();else await loadNotice()}
 finally{busy.value=false}
}
</script>
<template>
  <div class="portal-stack">
    <PageHeading section="COMMUNICATION" title="Family communications" description="Review family requests and publish school announcements inside the portal. No external messages are sent." />
    <div class="portal-flex" role="group" aria-label="Office communication view"><button type="button" class="btn btn-secondary" :aria-pressed="active==='requests'" @click="change('requests')">Family requests</button><button type="button" class="btn btn-secondary" :aria-pressed="active==='announcements'" @click="change('announcements')">Announcements</button><button type="button" class="btn btn-secondary" :aria-pressed="active==='notifications'" @click="change('notifications')">In-app delivery</button></div>
    <Alert v-if="success" kind="success">{{ success }}</Alert>
    <section v-if="active==='requests'" class="panel portal-panel" aria-label="Family request queue">
      <div class="portal-flex portal-between"><h2>Family request queue</h2><button type="button" class="btn btn-secondary btn-small" :disabled="queue.busy.value||busy" @click="loadCare">Refresh requests</button></div>
      <Field label="Status filter" for-id="office-care-filter"><select id="office-care-filter" v-model="filter" :disabled="busy" @change="loadCare"><option value="">All requests</option><option value="pending">Pending</option><option value="approved">Approved</option><option value="declined">Declined</option><option value="responded">Responded</option></select></Field>
      <p v-if="queue.busy.value" role="status">Loading family requests…</p><Alert v-if="queue.error.value">{{ portalError(queue.error.value) }}</Alert>
      <p v-if="queue.value.value && !queue.value.value.length" class="portal-empty">No requests match this view.</p>
      <ul v-if="queue.value.value" class="portal-list"><li v-for="row in queue.value.value" :key="row.id">
        <div class="portal-flex portal-between"><strong>{{ row.subject }}</strong><span class="portal-state">{{ row.kind }} · {{ row.status }}</span></div>
        <p class="portal-muted">{{ row.student_name||'Student #'+row.student_id }} · {{ row.created_at?.slice(0,10) }}<template v-if="row.starts_on"> · {{ row.starts_on }}<template v-if="row.ends_on"> to {{ row.ends_on }}</template></template></p>
        <p class="portal-prose">{{ row.message }}</p><p v-if="row.staff_response" class="portal-prose"><strong>Reply:</strong> {{ row.staff_response }}</p>
        <div v-if="row.status==='pending'"><button type="button" class="btn btn-secondary btn-small" :disabled="busy" @click="reply(row)">Review request</button></div>
      </li></ul>
    </section>
    <template v-else-if="active==='announcements'">
      <section class="panel portal-panel" aria-label="New school announcement">
        <h2>New announcement</h2>
        <Alert v-if="sections.error.value">{{ portalError(sections.error.value) }} <button class="text-link" type="button" @click="loadOptions">Retry available sections</button></Alert>
        <form class="portal-form" @submit.prevent="confirmNotice">
          <div class="portal-grid">
            <Field label="Audience" for-id="notice-audience"><select id="notice-audience" v-model="form.audience" :disabled="busy"><option value="family">Parents and students</option><option value="staff">Staff</option><option value="all">Staff and families</option></select></Field>
            <Field label="Section" for-id="notice-section"><select id="notice-section" v-model.number="form.section_id" :disabled="busy||sections.busy.value||!!sections.error.value"><option :value="undefined">All authorized sections</option><option v-for="row in sections.value.value" :key="row.id" :value="row.id">{{ row.class_name }} · {{ row.name }}</option></select></Field>
          </div>
          <Field label="Title" for-id="notice-title" required><input id="notice-title" v-model="form.title" maxlength="140" :disabled="busy" required /></Field>
          <Field label="Announcement" for-id="notice-body" required><textarea id="notice-body" v-model="form.body" maxlength="4000" rows="5" :disabled="busy" required /></Field>
          <div><button type="submit" class="btn btn-primary" :disabled="busy||sections.busy.value||!!sections.error.value">Review announcement</button></div>
        </form>
      </section>
      <section class="panel portal-panel" aria-label="Published announcements">
        <h2>Published announcements</h2><p v-if="notices.busy.value" role="status">Loading announcements…</p>
        <Alert v-if="notices.error.value">{{ portalError(notices.error.value) }} <button type="button" class="text-link" @click="loadNotice">Retry</button></Alert>
        <p v-if="notices.value.value && !notices.value.value.length" class="portal-empty">No announcements published.</p>
        <ul v-if="notices.value.value" class="portal-list"><li v-for="row in notices.value.value" :key="row.id"><h3>{{ row.title }}</h3><p class="portal-muted">{{ row.published_at?.slice(0,10) }} · {{ row.audience }}<template v-if="row.section_id"> · Section #{{ row.section_id }}</template></p><p class="portal-prose">{{ row.body }}</p></li></ul>
      </section>
    </template>
    <PortalNotificationOperations v-else />
    <RegistryDialog :open="!!mode" :title="mode==='publish'?'Confirm publish':'Respond to family request'" :busy="busy" @close="mode=null">
      <form class="portal-panel portal-form" @submit.prevent="submit">
        <Alert v-if="error">{{ error }}</Alert>
        <template v-if="mode==='publish'">
          <p>Publish <strong>{{ form.title }}</strong> for <strong>{{ {family:'parents and students',staff:'staff',all:'staff and families'}[form.audience] }}</strong><template v-if="section"> in {{ section.class_name }} · {{ section.name }}</template><template v-else> across the school</template>?</p>
          <p class="portal-prose">{{ form.body }}</p>
        </template>
        <template v-else-if="selected">
          <p>{{ selected.subject }} · Student #{{ selected.student_id }}</p>
          <Field label="Decision" for-id="office-care-decision"><select id="office-care-decision" v-model="decision"><option v-if="selected.kind==='message'" value="responded">Respond</option><option v-else value="approved">Approve</option><option value="declined">Decline</option></select></Field>
          <Field label="Reply" for-id="office-care-response" required><textarea id="office-care-response" v-model="response" maxlength="1500" rows="4" :disabled="busy" required /></Field>
        </template>
        <button type="submit" class="btn btn-primary" :disabled="busy">{{ busy?'Saving…':mode==='publish'?'Publish announcement':'Save school response' }}</button>
      </form>
    </RegistryDialog>
  </div>
</template>
