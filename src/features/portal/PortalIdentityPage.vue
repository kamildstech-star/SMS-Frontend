<script setup lang="ts">
import {computed,onMounted,ref,watch} from 'vue'
import Alert from '../../components/Alert.vue'
import Field from '../../components/Field.vue'
import PageHeading from '../../components/PageHeading.vue'
import RegistryDialog from '../registry/RegistryDialog.vue'
import {useAttendanceRead} from '../attendance/state'
import {identityList,identityOptions,identityRevoke,identityVerify,portalError} from './api'
import type {Identity,IdentityOptions} from './contracts'
import './portal.css'

const records=useAttendanceRead<Identity[]>(), accounts=useAttendanceRead<IdentityOptions>(), subjects=useAttendanceRead<IdentityOptions>()
const qAccount=ref(''),qRecord=ref('')
const userId=ref<number>(),subjectId=ref<number>()
const account=computed(()=>accounts.value.value?.accounts.find(u=>u.id===userId.value))
const choices=computed(()=>account.value?.kind==='parent'?subjects.value.value?.guardians:account.value?.kind==='student'?subjects.value.value?.students:[])
const subject=computed(()=>choices.value?.find(r=>r.id===subjectId.value))
const mode=ref<'verify'|'revoke'|null>(null),revoking=ref<Identity>()
const reason=ref(''),busy=ref(false),error=ref(''),success=ref('')
function refresh(){return records.load(identityList)}
function searchAccounts(){userId.value=undefined;return accounts.load(s=>identityOptions(qAccount.value.trim(),s))}
function searchRecords(){subjectId.value=undefined;return subjects.load(s=>identityOptions(qRecord.value.trim(),s))}
watch(userId,()=>{subjectId.value=undefined})
onMounted(()=>Promise.all([refresh(),searchAccounts(),searchRecords()]))
function open(next:'verify'|'revoke',row?:Identity){mode.value=next;revoking.value=row;reason.value='';error.value='';success.value=''}
async function save(){
 if(busy.value||!mode.value || (mode.value==='verify' && (!account.value || !subject.value)))return
 const op=mode.value
 busy.value=true;error.value='';success.value=''
 try {
   if(op==='verify'&&account.value&&subject.value)await identityVerify({user_id:account.value.id,[account.value.kind==='parent'?'guardian_id':'student_id']:subject.value.id,reason:reason.value.trim()})
   else if(op==='revoke'&&revoking.value)await identityRevoke(revoking.value.id,reason.value.trim())
   mode.value=null;success.value=op==='verify'?'Verified account link saved.':'Account link revoked.'
   await Promise.all([refresh(),searchAccounts(),searchRecords()])
 }catch(failure){error.value=portalError(failure);await refresh()}
 finally{busy.value=false}
}
</script>
<template>
  <div class="portal-stack">
    <PageHeading section="ADMINISTRATION" title="Portal identities" description="Link a verified account to the appropriate student or guardian record. Check identity outside this screen before continuing." />
    <Alert v-if="success" kind="success">{{ success }}</Alert>
    <section class="panel portal-panel" aria-labelledby="link-family-title">
      <h2 id="link-family-title">Verify an account link</h2>
      <p class="portal-muted">Select a school account with only the built-in Parent or Student role. Parent accounts also require a verified guardian relationship. Do not enter identity documents in these notes.</p>
      <div class="portal-grid">
        <div class="portal-form">
          <form class="portal-form" @submit.prevent="searchAccounts"><Field label="Find a family account" for-id="account-search"><input id="account-search" v-model="qAccount" maxlength="100" :disabled="busy" /></Field><div><button type="submit" class="btn btn-secondary btn-small" :disabled="busy||accounts.busy.value">Search accounts</button></div></form>
          <Alert v-if="accounts.error.value">{{ portalError(accounts.error.value) }}</Alert>
          <Field label="Account" for-id="portal-account"><select id="portal-account" v-model.number="userId" :disabled="busy||accounts.busy.value"><option :value="undefined">Choose an eligible account</option><option v-for="row in accounts.value.value?.accounts" :key="row.id" :value="row.id">{{ row.name }} · {{ row.kind }} #{{ row.id }}</option></select></Field>
        </div>
        <div class="portal-form">
          <form class="portal-form" @submit.prevent="searchRecords"><Field label="Find a student or guardian" for-id="record-search"><input id="record-search" v-model="qRecord" maxlength="100" :disabled="busy||!account" /></Field><div><button type="submit" class="btn btn-secondary btn-small" :disabled="busy||!account||subjects.busy.value">Search records</button></div></form>
          <Alert v-if="subjects.error.value">{{ portalError(subjects.error.value) }}</Alert>
          <Field :label="account?.kind==='parent'?'Guardian record':'Student record'" for-id="portal-record"><select id="portal-record" v-model.number="subjectId" :disabled="busy||!account||subjects.busy.value"><option :value="undefined">Choose a matching record</option><option v-for="row in choices" :key="row.id" :value="row.id">{{ row.name }} · #{{ row.id }}</option></select></Field>
        </div>
      </div>
      <div><button type="button" class="btn btn-primary" :disabled="busy||!account||!subject" @click="open('verify')">Review verified link</button></div>
    </section>
    <section class="panel portal-panel" aria-labelledby="identity-list-title">
      <div class="portal-flex portal-between"><h2 id="identity-list-title">Verified and revoked links</h2><button class="btn btn-secondary btn-small" type="button" :disabled="records.busy.value||busy" @click="refresh">Refresh links</button></div>
      <p v-if="records.busy.value" role="status">Loading account links…</p>
      <Alert v-if="records.error.value">{{ portalError(records.error.value) }}</Alert>
      <p v-if="records.value.value && !records.value.value.length" class="portal-empty">No links recorded.</p>
      <ul v-if="records.value.value" class="portal-list"><li v-for="row in records.value.value" :key="row.id">
        <div class="portal-flex portal-between"><strong>{{ row.user_name }} → {{ row.subject_name }}</strong><span class="portal-state">{{ row.kind }} · {{ row.status }}</span></div>
        <p class="portal-muted">Account #{{ row.user_id }} · Verified {{ row.verified_at?.slice(0,10) }}<template v-if="row.revoked_at"> · Revoked {{ row.revoked_at.slice(0,10) }}</template></p>
        <div v-if="row.status==='active'"><button type="button" class="btn btn-secondary btn-small" :disabled="busy" @click="open('revoke',row)">Revoke this link</button></div>
      </li></ul>
    </section>
    <RegistryDialog :open="!!mode" :title="mode==='verify'?'Confirm verified account link':'Revoke account link'" :busy="busy" @close="mode=null">
      <form class="portal-panel portal-form" @submit.prevent="save">
        <p v-if="mode==='verify' && account && subject">Link <strong>{{ account.name }} (#{{ account.id }})</strong> to <strong>{{ subject.name }} (#{{ subject.id }})</strong>? Confirm that the school has separately verified this identity.</p>
        <p v-if="mode==='revoke' && revoking">Remove <strong>{{ revoking.user_name }}</strong>’s portal access through <strong>{{ revoking.subject_name }}</strong>?</p>
        <Alert v-if="error">{{ error }}</Alert>
        <Field label="Reason" for-id="identity-reason" required><textarea id="identity-reason" v-model="reason" minlength="3" maxlength="500" rows="3" :disabled="busy" required /></Field>
        <button type="submit" class="btn btn-primary" :disabled="busy||reason.trim().length<3">{{ busy?'Saving…':mode==='verify'?'Confirm verified link':'Confirm revoke' }}</button>
      </form>
    </RegistryDialog>
  </div>
</template>
