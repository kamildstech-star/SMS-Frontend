<script setup lang="ts">
import { computed } from 'vue'
import { dateInSchoolWeek, weekdays } from './model'
import type { Slot } from './contracts'

const props = defineProps<{slots: Slot[]; anchor: string; actionable?: boolean; dateBounds?: {starts_on:string; ends_on:string}}>()
const rows = computed(() => [...props.slots].sort((a,b) => a.weekday-b.weekday || a.starts_at.localeCompare(b.starts_at) || a.id-b.id))
function occurrence(slot: Slot) { return slot.occurrence_on ?? dateInSchoolWeek(props.anchor, slot.weekday) }
function withinWeekContext(slot: Slot) {
  const day = occurrence(slot)
  return day !== '' && (!props.dateBounds || day >= props.dateBounds.starts_on && day < props.dateBounds.ends_on)
}
</script>

<template>
  <p v-if="!rows.length" class="teach-muted">No teaching slots match this view.</p>
  <div v-else class="teach-scroll" role="region" aria-label="Weekly timetable" tabindex="0">
    <table class="teach-table">
      <caption class="teach-visually-hidden">Teaching slots for the selected week</caption>
      <thead><tr><th scope="col">Day</th><th scope="col">Period and time</th><th scope="col">Class and subject</th><th scope="col">Teacher</th><th scope="col">Room</th><th v-if="actionable" scope="col" class="teach-no-print">Actions</th></tr></thead>
      <tbody>
        <tr v-for="slot in rows" :key="slot.id">
          <th scope="row">{{ weekdays[slot.weekday-1] }}<small v-if="withinWeekContext(slot)">{{ occurrence(slot) }}</small></th>
          <td>{{ slot.period_name }}<small>{{ slot.starts_at.slice(0,5) }} to {{ slot.ends_at.slice(0,5) }}</small></td>
          <td>{{ slot.subject_name }}<small>{{ slot.class_name }} · {{ slot.section_name }}</small></td>
          <td v-if="slot.substitution">{{ slot.substitution.teacher_name }}<small>Substituting for {{ slot.teacher_name }} on {{ slot.substitution.on }}</small></td>
          <td v-else>{{ slot.teacher_name }}</td>
          <td>{{ slot.room_name }}</td>
          <td v-if="actionable" class="teach-no-print"><slot name="actions" :row="slot" :on="withinWeekContext(slot) ? occurrence(slot) : ''" /></td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
