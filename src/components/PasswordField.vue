<script setup lang="ts">
import { ref } from 'vue'
import Field from './Field.vue'
import Icon from './Icon.vue'
defineProps<{ id: string; label: string; hint?: string; error?: string; required?: boolean; autocomplete?: string; disabled?: boolean }>()
const model = defineModel<string>({ required:true })
const visible = ref(false)
</script>

<template>
  <Field :label="label" :for-id="id" :hint="hint" :error="error" :required="required" v-slot="{description}">
    <div class="input-icon">
      <input v-model="model" :id="id" :type="visible ? 'text' : 'password'" :required="required" :aria-invalid="!!error"
        :aria-describedby="description" :autocomplete="autocomplete || 'new-password'" :disabled="disabled" maxlength="128" />
      <button class="icon-btn" type="button" :aria-label="visible ? 'Hide password' : 'Show password'" :disabled="disabled" @click="visible = !visible"><Icon :name="visible ? 'eyeOff' : 'eye'" :size="18" /></button>
    </div>
  </Field>
</template>
