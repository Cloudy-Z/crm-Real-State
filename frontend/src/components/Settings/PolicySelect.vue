<template>
  <label class="block min-w-0 space-y-1.5 text-xs text-ink-gray-5">
    <span>{{ label }}</span>
    <select
      :value="modelValue"
      :disabled="disabled"
      :aria-label="label"
      class="block min-h-8 w-full rounded border border-outline-gray-2 bg-surface-gray-2 px-2 text-sm text-ink-gray-8 focus:outline-none focus:ring-2 focus:ring-outline-gray-3 disabled:cursor-not-allowed disabled:opacity-50"
      @change="$emit('update:modelValue', $event.target.value)"
    >
      <option
        v-for="option in choices"
        :key="option.value"
        :value="option.value"
      >
        {{ option.label }}
      </option>
    </select>
    <span v-if="description" class="block leading-relaxed">{{
      description
    }}</span>
  </label>
</template>

<script setup>
import { computed } from 'vue'
const props = defineProps({
  label: { type: String, required: true },
  modelValue: { type: [String, Number], default: '' },
  options: { type: Array, required: true },
  description: { type: String, default: '' },
  disabled: { type: Boolean, default: false },
})
defineEmits(['update:modelValue'])
const choices = computed(() =>
  props.options.map((option) =>
    typeof option === 'string' ? { value: option, label: __(option) } : option,
  ),
)
</script>
