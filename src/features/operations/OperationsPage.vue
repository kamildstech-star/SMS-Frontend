<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import PageHeading from '../../components/PageHeading.vue'
import { useSession } from '../../stores/session'
import DisciplinePanel from './DisciplinePanel.vue'
import EventsPanel from './EventsPanel.vue'
import ExpensesPanel from './ExpensesPanel.vue'
import '../hr/hr.css'

const session = useSession()
const tabs = [
  {id:'events', label:'School events', permission:'operations.view'},
  {id:'expenses', label:'Operating expenses', permission:'operations.expenses.view'},
  {id:'discipline', label:'Restricted discipline', permission:'operations.discipline.view'},
] as const
const available = computed(() => tabs.filter(t => session.can(t.permission)))
const selected = ref<(typeof tabs)[number]['id']>()
watch(available, tabs => { if (!tabs.some(t => t.id === selected.value)) selected.value = tabs[0]?.id }, { immediate: true })
</script>

<template>
  <PageHeading section="SCHOOL OPERATIONS" title="School operations" description="Manage staff events, independently reviewed operating expenses and separately granted discipline records." />
  <div class="hr-stack">
    <nav class="hr-row hr-actions" aria-label="Operations sections">
      <button v-for="tab in available" :key="tab.id" type="button" class="btn"
        :class="selected === tab.id ? 'btn-primary' : 'btn-secondary'" :aria-pressed="selected === tab.id" @click="selected = tab.id">
        {{ tab.label }}
      </button>
    </nav>
    <EventsPanel v-if="selected === 'events'" />
    <ExpensesPanel v-if="session.can('operations.expenses.view')" v-show="selected === 'expenses'" />
    <DisciplinePanel v-if="selected === 'discipline'" />
  </div>
</template>
