<template>
  <div>
    <input
      type="month"
      min="0001-01"
      max="9999-12"
      class="form-input w-full rounded border border-outline-gray-2 px-2 py-1.5 text-sm"
      :value="deliveryMonthValue(value)"
      :aria-label="label || __('Month / Year')"
      :disabled="disabled"
      @input="$emit('change', $event.target.value)"
    />
    <p v-if="value" class="mt-1 text-xs text-ink-gray-5">{{ formatDeliveryMonth(value) }}</p>
  </div>
</template>

<script setup>
import { deliveryMonthValue, formatDeliveryMonth } from '@/utils/deliveryMonth'
defineProps({ value: { type: [String, Number], default: '' }, label: { type: String, default: '' }, disabled: Boolean })
defineEmits(['change'])
</script>
