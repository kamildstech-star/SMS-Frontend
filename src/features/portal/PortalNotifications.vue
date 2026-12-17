<script setup lang="ts">
import {onMounted,onBeforeUnmount,ref} from 'vue'
import Alert from '../../components/Alert.vue'
import {useAttendanceRead} from '../attendance/state'
import {inbox,markInboxRead,portalError,preferences,savePreference} from './api'
import type {InboxItem,Preferences} from './contracts'
const prefs=useAttendanceRead<Preferences>(), items=useAttendanceRead<InboxItem[]>()
const enabled=ref(false),busy=ref(false),error=ref(''),saved=ref('')
let alive=true
onBeforeUnmount(()=>{alive=false})
async function load(){
 await Promise.all([prefs.load(preferences),items.load(inbox)])
 if(prefs.value.value) enabled.value=prefs.value.value.in_app
}
onMounted(load)
async function save(){
 if(busy.value)return
 busy.value=true;error.value='';saved.value=''
 try{await savePreference(enabled.value);if(alive){saved.value='Notification preference saved.';await load()}}
 catch(e){if(alive){error.value=portalError(e);await load()}}
 finally{if(alive)busy.value=false}
}
async function mark(id:number){
 if(busy.value)return
 busy.value=true;error.value='';saved.value=''
 try{await markInboxRead(id);if(alive)await items.load(inbox)}
 catch(e){if(alive){error.value=portalError(e);await items.load(inbox)}}
 finally{if(alive)busy.value=false}
}
</script>
<template>
 <section class="panel portal-panel" aria-labelledby="portal-inbox">
   <h2 id="portal-inbox">Notifications</h2>
   <Alert v-if="error">{{ error }}</Alert><Alert v-if="saved" kind="success">{{ saved }}</Alert>
   <Alert v-if="prefs.error.value || items.error.value">{{ portalError(prefs.error.value||items.error.value) }} <button type="button" class="text-link" @click="load">Retry notifications</button></Alert>
   <p v-if="prefs.busy.value || items.busy.value" role="status">Loading notifications…</p>
   <form v-if="prefs.value.value" class="portal-form" @submit.prevent="save">
     <label class="portal-flex"><input v-model="enabled" type="checkbox" :disabled="busy" /> Receive in-app notifications</label>
     <p class="portal-muted">Email, SMS and external messaging are disabled. Published announcements stay visible even when in-app notifications are off.</p>
     <div><button type="submit" class="btn btn-secondary" :disabled="busy||enabled===prefs.value.value.in_app">Save preference</button></div>
   </form>
   <p v-if="items.value.value && !items.value.value.length" class="portal-empty">No notifications to show.</p>
   <ul v-if="items.value.value" class="portal-list"><li v-for="item in items.value.value" :key="item.id">
     <div class="portal-flex portal-between"><h3>{{ item.title }}</h3><button v-if="!item.read_at" type="button" class="btn btn-secondary btn-small" :disabled="busy" @click="mark(item.id)">Mark as read</button><span v-else class="portal-state">Read</span></div>
     <p class="portal-muted">{{ item.published_at?.slice(0,10) }}</p><p class="portal-prose">{{ item.body }}</p>
   </li></ul>
 </section>
</template>
