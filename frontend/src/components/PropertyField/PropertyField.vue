<template>
  <div class="property-field min-w-0 space-y-2">
    <PropertyChoice
      :modelValue="model === '' ? null : model"
      :options="options"
      :widget="field.fieldname === 'destination' ? 'search' : presentation.widget"
      :gridColumns="presentation.gridColumns"
      :badge="presentation.badge"
      :multiple="field.fieldname === 'listing_purpose'"
      :label="`${__(field.label || field.fieldname)}${required ? ' *' : ''}`"
      :disabled="disabled || (isLink && Boolean(error))"
      :loading="pending"
      :clearable="!required && field.fieldtype !== 'Check'"
      @update:modelValue="change"
    />
    <label v-if="field.fieldtype === 'Int'" class="block text-xs text-ink-gray-5">
      {{ __('Or enter any whole number (including zero)') }}
      <input
        :value="model"
        type="text"
        inputmode="numeric"
        class="mt-1 block w-full rounded border border-outline-gray-2 bg-surface-white px-3 py-2 text-sm text-ink-gray-9"
        :disabled="disabled"
        :aria-label="__('Custom {0}', [field.label || field.fieldname])"
        :aria-invalid="Boolean(integerError)"
        @change="changeInteger($event.target.value)"
        @keydown.enter.prevent
      />
    </label>
    <p v-if="integerError" role="alert" class="text-xs text-ink-red-3">{{ __(integerError) }}</p>
    <div v-if="error" class="space-y-1 text-xs text-ink-red-3" role="alert">
      <p>{{ __('Property choices could not be loaded or are not permitted. Your current value is preserved.') }}</p>
      <button type="button" class="rounded border border-outline-gray-2 px-2 py-1 text-ink-gray-7" :disabled="pending || disabled" @click="reload(true)">
        {{ __('Retry choices') }}
      </button>
    </div>
    <p v-else-if="isLink && !pending && !available.length" class="text-xs text-ink-gray-5" role="status">
      {{ ['developer', 'project'].includes(field.fieldname) && !doc.destination ? __('Choose a Destination to see available choices.') : __('No permitted choices match the current filters.') }}
    </p>
    <p v-if="field.fieldname === 'listing_purpose'" class="text-xs text-ink-gray-5">{{ __('Select at least one. Sale and rent prices are approved independently.') }}</p>
    <p v-else-if="field.description" class="text-xs text-ink-gray-5">{{ __(field.description) }}</p>
  </div>
</template>

<script setup>
import PropertyChoice from '@/components/Controls/PropertyChoice.vue'
import { computed, inject, onBeforeUnmount, ref, watch } from 'vue'
import { call } from 'frappe-ui'
import {
  PROPERTY_CHOICES_KEY, createPropertyChoiceStore, hasValue,
  propertyModel, propertyValue, propertyPresentation, staticPropertyOptions,
} from './helpers'

const props = defineProps({
  field: { type: Object, required: true },
  doc: { type: Object, required: true },
})
const emit = defineEmits(['change'])
const store = inject(PROPERTY_CHOICES_KEY, null) || createPropertyChoiceStore(call)
const pending = ref(false)
const error = ref('')
const available = ref([])
const integerError = ref('')
const isLink = computed(() => props.field.fieldtype === 'Link')
const disabled = computed(() => Boolean(props.field.read_only) || props.field.fieldtype === 'Read Only' || props.field.visible === false || Boolean(props.field.hidden))
const required = computed(() => Boolean(props.field.reqd || (props.field.mandatory_depends_on && props.field.mandatory_via_depends_on)))
const model = computed(() => propertyModel(props.field, props.doc[props.field.fieldname]))
const presentation = computed(() => propertyPresentation(props.field))
const options = computed(() => {
  const choices = isLink.value ? available.value : staticPropertyOptions(props.field, props.doc[props.field.fieldname])
  const values = Array.isArray(model.value) ? model.value : [model.value]
  const missing = values.filter(value => hasValue(value) && !choices.some(option => option.value === value))
  // Saved/disabled choices remain legible, not silently converted or erased.
  return [...choices, ...missing.map(value => ({ value, label: String(value), disabled: true, description: __('Current value — not available in these choices') }))]
})
let sequence = 0
async function reload(force = false) {
  const request = ++sequence
  if (!isLink.value || props.field.visible === false || props.field.hidden) { pending.value = false; return }
  pending.value = true
  error.value = ''
  available.value = []
  try {
    const result = await store.options(props.field, props.doc, force)
    if (request === sequence) available.value = result
  } catch (err) {
    if (request === sequence) error.value = err.message || 'Unavailable'
  } finally {
    if (request === sequence) pending.value = false
  }
}
watch(() => JSON.stringify([
  props.field.fieldname, props.field.fieldtype, props.field.options,
  props.field.filters, props.field.visible, props.field.hidden,
  props.doc.destination, props.doc.unit_category,
  props.field.fieldname === 'project' ? props.doc.developer : '',
]), () => { if (isLink.value) reload() }, { immediate: true, flush: 'sync' })

function change(value) {
  if (disabled.value || (isLink.value && (pending.value || error.value))) return
  if (isLink.value && hasValue(value) && !available.value.some(option => option.value === value && !option.disabled)) return
  if (required.value && !hasValue(value) && props.field.fieldname !== 'listing_purpose') return
  integerError.value = ''
  emit('change', propertyValue(props.field, value ?? '', props.doc[props.field.fieldname]))
}
function changeInteger(raw) {
  if (disabled.value) return
  const value = raw.trim()
  if (!value && !required.value) { change(''); return }
  if (!/^\d+$/.test(value) || !Number.isSafeInteger(Number(value))) {
    integerError.value = 'Enter zero or a positive whole number.'
    return
  }
  change(Number(value))
}
onBeforeUnmount(() => { ++sequence })
</script>
