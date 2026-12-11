<script setup lang="ts">
import RegistryField from './RegistryField.vue'
defineProps<{prefix:string;error?:unknown;readonly?:boolean}>()
const model = defineModel<{name:string;date_of_birth:string;contact_phone:string;email:string;address:string;notes:string}>({required:true})
</script>
<template>
  <div class="registry-fields">
    <RegistryField v-model="model.name" :id="prefix+'-name'" label="Full name" field="name" required :max="160" :error="error" :readonly="readonly" />
    <RegistryField v-model="model.date_of_birth" :id="prefix+'-date-of-birth'" label="Date of birth" field="date_of_birth" type="date" required :error="error" :readonly="readonly" />
    <RegistryField v-model="model.contact_phone" :id="prefix+'-contact-phone'" label="Contact phone" field="contact_phone" type="tel" :max="32" :error="error" :readonly="readonly" />
    <RegistryField v-model="model.email" :id="prefix+'-email'" label="Contact email" field="email" type="email" :max="254" :error="error" :readonly="readonly" />
    <RegistryField v-model="model.address" :id="prefix+'-address'" class="registry-span" label="Address" field="address" type="textarea" :max="500" :error="error" :readonly="readonly" />
    <RegistryField v-model="model.notes" :id="prefix+'-notes'" class="registry-span" label="Notes" field="notes" type="textarea" :max="1000" :error="error" :readonly="readonly" />
  </div>
</template>
