<script setup lang="ts">
import {computed,ref} from 'vue'
import PageHeading from '../../components/PageHeading.vue'
import { useSession } from '../../stores/session'
import TransportAllocations from './TransportAllocations.vue'
import TransportCatalog from './TransportCatalog.vue'
import TransportFinance from './TransportFinance.vue'
import TransportRuns from './TransportRuns.vue'
import '../hr/hr.css'
import './transport.css'
import type {Kind} from './contracts'
const session=useSession()
const tabs=[
 ['vehicles','Vehicles'],['drivers','Drivers'],['routes','Routes'],['stops','Stops'],
 ['runs','Route runs'],['allocations','Student allocations'],['finance','Fee reconciliation'],
] as const
type View=Kind|'runs'|'allocations'|'finance'
const selected=ref<View>('vehicles')
const manage=computed(()=>session.can('transport.manage'))
const finance=computed(()=>session.can('transport.reconcile')&&session.can('fees.view'))
const visible=computed(()=>tabs.filter(([key])=>key!=='finance'||finance.value))
const catalogs:Kind[]=['vehicles','drivers','routes','stops']
</script>
<template>
 <PageHeading section="SCHOOL OPERATIONS" title="Transport" description="Plan vehicle and driver service, maintain ordered stops, and assign active enrollments to passenger seats." />
 <div class="hr-stack transport-page">
  <nav class="panel hr-card transport-tabs" aria-label="Transport workspace">
   <button v-for="[key,label] in visible" :key="key" type="button" class="btn" :class="selected===key?'btn-primary':'btn-secondary'" :aria-pressed="selected===key" @click="selected=key">{{label}}</button>
  </nav>
  <TransportCatalog v-if="catalogs.includes(selected as Kind)" :key="selected" :kind="selected as Kind" :manage="manage" />
  <TransportRuns v-else-if="selected==='runs'" :manage="manage" />
  <TransportAllocations v-else-if="selected==='allocations'" :manage="manage" />
  <TransportFinance v-else-if="selected==='finance' && finance" />
 </div>
</template>
