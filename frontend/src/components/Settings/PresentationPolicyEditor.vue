<template>
  <div
    v-if="field.widgets?.length"
    class="mt-3 space-y-2 border-t border-outline-gray-2 pt-3"
  >
    <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
      <PolicySelect
        :modelValue="rule.widget || ''"
        :label="__('Choice style for {0}', [field.label])"
        :options="widgetOptions"
        :disabled="disabled"
        @update:modelValue="$emit('change', { widget: $event })"
      />
      <PolicySelect
        :modelValue="rule.grid_columns || 0"
        :label="__('Choice grid for {0}', [field.label])"
        :options="gridOptions"
        :disabled="disabled"
        @update:modelValue="$emit('change', { grid_columns: Number($event) })"
      />
      <PolicySelect
        :modelValue="rule.badge || ''"
        :label="__('Badges for {0}', [field.label])"
        :options="badgeOptions"
        :disabled="disabled"
        @update:modelValue="$emit('change', { badge: $event })"
      />
    </div>
    <p class="text-xs leading-relaxed text-ink-gray-6">
      {{
        field.key === 'destination'
          ? __(
              'Destination always uses a card grid. Search adds filtering inside the grid; it never becomes pills or a dropdown.',
            )
          : __(
              'Presentation only: choice style, grid and badges never change values, required answers or permissions. Grid size applies to card-style choices.',
            )
      }}
    </p>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import PolicySelect from './PolicySelect.vue'
import { WIDGET_LABELS } from '@/utils/realEstateControlPanel'
const props = defineProps({
  field: { type: Object, required: true },
  rule: { type: Object, required: true },
  disabled: { type: Boolean, default: false },
})
defineEmits(['change'])
const widgetOptions = computed(() =>
  (props.field.widgets || []).map((value) => ({
    value,
    label:
      value === ''
        ? __('Inherit choice style')
        : props.field.key === 'destination'
          ? __(value === 'search' ? 'Searchable card grid' : 'Card grid')
          : __(WIDGET_LABELS[value]),
  })),
)
const gridOptions = computed(() =>
  (props.field.grid_columns || [0]).map((value) => ({
    value,
    label: value === 0 ? __('Inherit grid size') : __('{0} columns', [value]),
  })),
)
const badgeOptions = computed(() =>
  (props.field.badges || ['']).map((value) => ({
    value,
    label: __(
      { '': 'Inherit badges', show: 'Show badges', hide: 'Hide badges' }[value],
    ),
  })),
)
</script>
