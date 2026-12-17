<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { useSession } from '../stores/session'
import { availableError } from '../services/request'
import Icon from '../components/Icon.vue'
import Alert from '../components/Alert.vue'
import '../features/portal/portal.css'

const router=useRouter(), session=useSession()
const busy=ref(false), error=ref('')
async function signOut() {
  if (busy.value) return
  busy.value=true;error.value=''
  try {await session.logout();await router.replace('/login')}
  catch (failure) {error.value=availableError(failure,'Could not sign out. Please try again.')}
  finally {busy.value=false}
}
</script>
<template>
  <a class="skip-link" href="#family-main">Skip to main content</a>
  <div class="portal-shell">
    <header class="portal-bar">
      <div class="portal-bar-inner">
        <RouterLink :to="{name:'family-portal'}" class="portal-logo"><span class="brand-emblem"><Icon name="school" :size="22" /></span>
          <span><strong>{{ session.user?.school.name || 'School Management' }}</strong><small>Family portal</small></span>
        </RouterLink>
        <div class="portal-flex"><span class="portal-muted">{{ session.user?.name }}</span><button type="button" class="btn btn-secondary" :disabled="busy" @click="signOut">{{ busy?'Signing out…':'Sign out' }}</button></div>
      </div>
    </header>
    <main id="family-main" class="portal-main" tabindex="-1"><Alert v-if="error">{{ error }}</Alert><RouterView /></main>
  </div>
</template>
