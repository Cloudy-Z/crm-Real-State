<template>
  <div class="min-w-0">
    <Link
      :modelValue="modelValue"
      :doctype="doctype"
      :filters="filters"
      :label="label"
      :disabled="disabled"
      @update:modelValue="$emit('update:modelValue', $event)"
    >
      <template #target="{ togglePopover }">
        <button
          type="button"
          aria-haspopup="listbox"
          :aria-label="label"
          :disabled="disabled"
          class="flex min-h-8 w-full items-center justify-between gap-2 rounded border border-outline-gray-2 bg-surface-gray-2 px-2 text-left text-sm text-ink-gray-8 focus:outline-none focus:ring-2 focus:ring-outline-gray-3 disabled:cursor-not-allowed disabled:opacity-50"
          @click="togglePopover"
          @keydown.down.prevent="togglePopover"
        >
          <span class="truncate">{{ modelValue || __('Search by name') }}</span>
          <span aria-hidden="true" class="text-ink-gray-5">⌄</span>
        </button>
      </template>
    </Link>
  </div>
</template>

<script setup>
import Link from '@/components/Controls/Link.vue'
defineProps({
  label: { type: String, required: true },
  doctype: { type: String, required: true },
  modelValue: { type: String, default: '' },
  filters: { type: [Array, Object], default: () => [] },
  disabled: { type: Boolean, default: false },
})
defineEmits(['update:modelValue'])
</script>
