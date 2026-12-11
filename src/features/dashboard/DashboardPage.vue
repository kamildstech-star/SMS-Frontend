<script setup lang="ts">
import { computed } from 'vue'
import { useSession } from '../../stores/session'
import Icon from '../../components/Icon.vue'
import PageHeading from '../../components/PageHeading.vue'

const session = useSession()
const firstName = computed(() => session.user?.name.trim().split(/\s+/, 1)[0] || 'staff member')
const modules = computed(() => [
  {title:'Users', to:'/users', detail:'Create staff accounts, check account status and assign roles.', icon:'users', tone:'indigo', allowed:session.can('users.view')},
  {title:'Roles & permissions', to:'/roles', detail:'Review and manage what different staff roles can access.', icon:'key', tone:'plum', allowed:session.can('roles.view')},
  {title:'Global settings', to:'/settings', detail:'Review your school’s identity, time zone and currency.', icon:'settings', tone:'teal', allowed:session.can('settings.view')},
  {title:'My profile', to:'/profile', detail:'Review your sign-in email and update your display name.', icon:'user', tone:'indigo', allowed:true},
].filter(item => item.allowed))
</script>

<template>
  <PageHeading section="WORKSPACE" title="Overview" description="Find the tools available to your school account." />
  <section class="welcome-block">
    <div>
      <p class="eyebrow">STAFF WORKSPACE</p>
      <h2>Welcome, {{ firstName }}.</h2>
      <p>You’re signed in to {{ session.user?.school?.name || 'your school' }}.</p>
    </div>
    <span class="welcome-emblem" aria-hidden="true"><Icon name="school" :size="68" /></span>
  </section>
  <section aria-labelledby="dash-tools" class="section-block">
    <h2 id="dash-tools" class="section-title">Workspace tools</h2>
    <div class="module-grid">
      <RouterLink v-for="module in modules" :key="module.to" class="panel module-card" :to="module.to">
        <span :class="['module-icon', 'tone-' + module.tone]"><Icon :name="module.icon" /></span>
        <div><h3>{{ module.title }}</h3><p>{{ module.detail }}</p></div>
        <Icon name="arrow" class="module-arrow" :size="18" />
      </RouterLink>
    </div>
  </section>
</template>
