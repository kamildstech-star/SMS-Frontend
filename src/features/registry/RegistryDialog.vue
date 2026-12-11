<script setup lang="ts">
import { nextTick, ref, useId, watch } from 'vue'
const props = defineProps<{open:boolean; title:string; busy?:boolean}>()
const emit = defineEmits<{close:[]}>()
const dialog = ref<HTMLDialogElement>()
const id = useId()
watch(() => props.open, async (open) => {
  await nextTick()
  if (open && props.open && !dialog.value?.open) dialog.value?.showModal()
  if (!open && dialog.value?.open) dialog.value.close()
},{immediate:true})
function cancel(event:Event) {
  event.preventDefault()
  if (!props.busy) emit('close')
}
</script>
<template>
  <dialog ref="dialog" class="registry-dialog" :aria-labelledby="id" @cancel="cancel">
    <template v-if="open">
      <header class="registry-dialog-header">
        <h2 :id="id">{{ title }}</h2>
        <button type="button" class="btn btn-ghost btn-small" :disabled="busy" aria-label="Close dialog" @click="emit('close')">Close</button>
      </header>
      <slot />
    </template>
  </dialog>
</template>
