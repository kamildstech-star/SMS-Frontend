<script setup lang="ts">
import {ref,watch} from 'vue'
import Field from '../../components/Field.vue'
const props=defineProps<{start:string;end:string;busy:boolean}>()
const emit=defineEmits<{save:[date:string,reason:string];cancel:[]}>()
const date=ref('')
const reason=ref('')
watch(()=>[props.start,props.end],()=>{date.value='';reason.value=''})
</script>
<template>
 <form class="hr-stack" @submit.prevent="emit('save',date,reason.trim())">
  <fieldset class="hr-stack" :disabled="busy">
   <legend>End service early</legend>
   <p class="hr-muted">Choose the first day no service is provided. Earlier records will remain available.</p>
   <div class="hr-row transport-fields">
    <Field label="First day off service" for-id="transport-close-date" required><input id="transport-close-date" v-model="date" type="date" :min="start" :max="end" required /></Field>
    <Field label="Reason" for-id="transport-close-reason" required><input id="transport-close-reason" v-model.trim="reason" minlength="3" maxlength="500" required /></Field>
   </div>
   <div class="hr-row"><button type="submit" class="btn btn-primary" :disabled="!date||date>=end">End service</button><button type="button" class="btn btn-secondary" @click="emit('cancel')">Cancel</button></div>
  </fieldset>
 </form>
</template>
