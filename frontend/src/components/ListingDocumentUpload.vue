<template>
  <div class="rounded-lg border p-3" :class="error ? 'border-red-300' : 'border-outline-gray-2'" :data-document-key="document.key">
    <div class="mb-2 flex flex-wrap items-center justify-between gap-2">
      <span class="text-sm font-medium text-ink-gray-9">{{ document.label }}</span>
      <span class="rounded px-2 py-0.5 text-xs" :class="document.severity === 'required' ? 'bg-surface-orange-1 text-ink-orange-3' : 'bg-surface-gray-2 text-ink-gray-6'">
        {{ document.severity === 'required' ? __('Required for Website') : __('Warning only') }}
      </span>
    </div>
    <input :id="inputId" ref="picker" class="sr-only" type="file" :disabled="disabled || pending" :aria-label="__('Upload {0}', [document.label])" @change="selectFile" />
    <button
      type="button" class="flex min-h-20 w-full flex-col items-center justify-center gap-1 rounded-md border border-dashed px-3 py-3 text-center text-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500"
      :class="dragging ? 'border-blue-400 bg-blue-50' : 'border-outline-gray-2 bg-surface-gray-1 hover:bg-surface-gray-2'"
      :disabled="disabled || pending" :aria-describedby="error ? `${inputId}-error` : undefined" :aria-busy="pending"
      @click="picker?.click()" @dragover.prevent="dragging = !disabled && !pending" @dragleave.prevent="dragging = false" @drop.prevent="dropFile">
      <span>{{ pending ? __('Uploading privately…') : document.attached ? __('Attached · Click or drop to replace') : __('Click or drop a document here') }}</span>
      <span class="text-xs text-ink-gray-5">{{ __('Private upload · saved with this Unit') }}</span>
    </button>
    <div v-if="error" :id="`${inputId}-error`" class="mt-2 text-xs text-ink-red-3" role="alert">
      {{ error }}
      <button v-if="lastFile" type="button" class="ms-2 underline" :disabled="disabled || pending" @click="upload(lastFile)">{{ __('Retry upload') }}</button>
    </div>
  </div>
</template>
<script setup>
import { onBeforeUnmount, ref, useId } from 'vue'
import { uploadPrivateListingFile } from '@/utils/websiteListing'
const props = defineProps({ document: { type: Object, required: true }, disabled: { type: Boolean, default: false } })
const emit = defineEmits(['uploaded', 'state'])
const picker = ref(null), dragging = ref(false), pending = ref(false), error = ref('')
const inputId = `listing-upload-${useId()}`
let lastFile, controller, active = true
function selectFile(event) { const file = event.target.files?.[0]; event.target.value = ''; if (file) upload(file) }
function dropFile(event) {
  dragging.value = false
  if (props.disabled || pending.value) return
  if (event.dataTransfer?.files?.length !== 1) { error.value = __('Choose one document at a time.'); emit('state', { pending: false, error: true }); return }
  upload(event.dataTransfer.files[0])
}
async function upload(file) {
  if (!active || props.disabled || pending.value) return
  lastFile = file; controller = new AbortController()
  pending.value = true; error.value = ''; emit('state', { pending: true, error: false })
  const timer = setTimeout(() => controller.abort(), 60000)
  try {
    const value = await uploadPrivateListingFile(file, { signal: controller.signal })
    if (!active || props.disabled) return
    emit('uploaded', value)
  } catch (reason) {
    if (active) error.value = reason.name === 'AbortError' ? __('Upload timed out. Check your connection and retry.') : reason.message || __('Upload failed. Retry the file.')
  } finally {
    clearTimeout(timer)
    if (active) { pending.value = false; emit('state', { pending: false, error: Boolean(error.value) }) }
  }
}
onBeforeUnmount(() => { active = false; controller?.abort(); emit('state', { pending: false, error: false }) })
</script>
