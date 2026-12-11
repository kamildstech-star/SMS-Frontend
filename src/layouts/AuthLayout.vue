<script setup lang="ts">
import Icon from '../components/Icon.vue'
</script>

<template>
  <main class="auth-page">
    <div class="auth-story">
      <div class="story-grid" aria-hidden="true"></div>
      <div class="auth-brand">
        <span class="brand-emblem"><Icon name="school" :size="24" /></span>
        <div><b>School Management</b><span>STAFF PORTAL</span></div>
      </div>
      <div class="auth-story-content">
        <p class="eyebrow">SCHOOL WORKSPACE</p>
        <div class="auth-story-title">One place to<br />run your school<span>.</span></div>
        <p>Manage your staff accounts, access permissions and school settings from one private workspace.</p>
        <div class="auth-story-badge"><Icon name="shield" :size="17" /> Access is managed by your school.</div>
      </div>
      <footer>School Management System <span>·</span> Administration</footer>
    </div>
    <section class="auth-content" aria-label="Staff account access">
      <div class="auth-brand auth-brand-mobile">
        <span class="brand-emblem"><Icon name="school" :size="22" /></span>
        <b>School Management</b>
      </div>
      <div class="auth-card"><RouterView /></div>
    </section>
  </main>
</template>
