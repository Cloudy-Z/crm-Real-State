<template>
  <div class="property-choice min-w-0 space-y-2" :aria-busy="loading">
    <div
      v-if="label || (clearable && selectedValues.length)"
      class="flex items-center justify-between gap-3"
    >
      <p v-if="label" :id="labelId" class="text-xs font-medium text-ink-gray-7">
        {{ label }}
      </p>
      <button
        v-if="clearable && selectedValues.length"
        type="button"
        class="choice-clear"
        :disabled="disabled || loading"
        :aria-label="__('Clear {0}', [label || __('selection')])"
        @click="clear"
      >
        {{ __('Clear') }}
      </button>
    </div>
    <input
      v-if="widget === 'search' || options.length > 8"
      v-model="query"
      type="search"
      class="h-10 w-full rounded-lg border border-outline-gray-2 bg-surface-white px-3 text-sm text-ink-gray-8 focus:border-[--outline-blue-2] focus:outline-none focus:ring-2 focus:ring-[--outline-blue-1]"
      :aria-label="__('Search {0}', [label || __('options')])"
      :placeholder="__('Search options…')"
      :disabled="disabled || loading"
      @keydown.enter.prevent.stop
      @keydown.down.prevent="focusFirst"
      @keydown.esc.prevent.stop="query = ''"
    />
    <div
      v-if="loading"
      class="choice-grid"
      :style="gridStyle"
      role="status"
      :aria-label="__('Loading choices')"
    >
      <div
        v-for="index in gridColumns"
        :key="index"
        class="choice-skeleton h-20 rounded-xl bg-surface-gray-2"
        aria-hidden="true"
      />
      <span class="sr-only">{{ __('Loading choices…') }}</span>
    </div>
    <TransitionGroup
      v-else
      ref="choices"
      name="choice"
      tag="div"
      role="group"
      :aria-labelledby="label ? labelId : undefined"
      :aria-label="label ? undefined : __('Property choices')"
      :class="[
        'choice-options',
        options.length > 8 ? 'choice-scroll' : '',
        cardLayout ? 'choice-grid' : 'flex flex-wrap gap-2',
        widget === 'segmented' ? 'rounded-xl bg-surface-gray-2 p-1' : '',
      ]"
      :style="gridStyle"
    >
      <button
        v-for="option in visibleOptions"
        :key="valueKey(option.value)"
        type="button"
        data-choice-option
        :data-choice-value="String(option.value)"
        :aria-pressed="isSelected(option.value)"
        :disabled="disabled || option.disabled"
        :class="[
          'choice-option',
          cardLayout
            ? 'choice-card'
            : widget === 'segmented'
              ? 'choice-segment'
              : 'choice-pill',
          isSelected(option.value) ? 'choice-active' : 'choice-idle',
        ]"
        @click="toggle(option)"
        @keydown="navigate"
      >
        <span class="flex min-w-0 items-center justify-between gap-2">
          <span class="min-w-0 break-words font-medium">{{ option.label }}</span>
          <span
            v-if="isSelected(option.value)"
            class="choice-check"
            aria-hidden="true"
            >✓</span
          >
        </span>
        <span
          v-if="badge && option.badge !== undefined && option.badge !== ''"
          class="mt-1 inline-flex rounded-md bg-surface-gray-1 px-1.5 py-0.5 text-[11px] text-ink-gray-6"
          >{{ option.badge }}</span
        >
        <span
          v-if="badge && option.description"
          class="mt-1 block text-xs font-normal text-ink-gray-6"
          >{{ option.description }}</span
        >
      </button>
    </TransitionGroup>
    <p
      v-if="!loading && !visibleOptions.length"
      class="rounded-lg border border-dashed border-outline-gray-2 p-3 text-xs text-ink-gray-5"
      role="status"
    >
      {{
        query
          ? __('No matching choices. Try another search.')
          : __('No choices available.')
      }}
    </p>
    <TransitionGroup
      v-if="multiple && selectedValues.length"
      name="choice"
      tag="div"
      class="flex flex-wrap gap-1.5"
      :aria-label="__('Selected choices')"
    >
      <button
        v-for="value in selectedValues"
        :key="valueKey(value)"
        type="button"
        class="choice-chip"
        :disabled="disabled || loading || optionFor(value)?.disabled"
        :aria-label="
          __('Remove {0}', [optionFor(value)?.label ?? String(value)])
        "
        @click="remove(value)"
      >
        {{ optionFor(value)?.label ?? String(value) }}
        <span aria-hidden="true">×</span>
      </button>
    </TransitionGroup>
  </div>
</template>

<script setup>
import { computed, ref, useId, watch } from 'vue'

const props = defineProps({
  modelValue: { type: [String, Number, Boolean, Array], default: null },
  options: { type: Array, default: () => [] },
  widget: {
    type: String,
    default: 'cards',
    validator: (value) =>
      ['cards', 'pills', 'segmented', 'search'].includes(value),
  },
  gridColumns: {
    type: Number,
    default: 3,
    validator: (value) => Number.isInteger(value) && value >= 1 && value <= 4,
  },
  badge: { type: Boolean, default: true },
  multiple: { type: Boolean, default: false },
  label: { type: String, default: '' },
  disabled: { type: Boolean, default: false },
  loading: { type: Boolean, default: false },
  clearable: { type: Boolean, default: false },
})
const emit = defineEmits(['update:modelValue'])
const labelId = `property-choice-${useId()}`
const query = ref('')
const choices = ref(null)
watch(() => props.options.length, (count) => {
  if (count <= 8 && props.widget !== 'search') query.value = ''
})
const valueKey = (value) => `${typeof value}:${String(value)}`
const selectedValues = computed(() =>
  props.multiple
    ? Array.isArray(props.modelValue)
      ? props.modelValue
      : []
    : props.modelValue === null || props.modelValue === undefined
      ? []
      : [props.modelValue],
)
const cardLayout = computed(() => ['cards', 'search'].includes(props.widget))
const gridStyle = computed(() => ({
  '--choice-columns': props.gridColumns,
  '--choice-small-columns': Math.min(props.gridColumns, 2),
}))
const optionFor = (value) =>
  props.options.find((option) => Object.is(option.value, value))
const isSelected = (value) =>
  selectedValues.value.some((item) => Object.is(item, value))
const visibleOptions = computed(() => {
  const search = query.value.trim().toLocaleLowerCase()
  return props.options.filter(
    (option) =>
      !search ||
      [option.label, ...(props.badge ? [option.badge, option.description] : [])]
        .join(' ')
        .toLocaleLowerCase()
        .includes(search),
  )
})
function toggle(option) {
  if (props.disabled || props.loading || option.disabled) return
  if (props.multiple)
    emit(
      'update:modelValue',
      isSelected(option.value)
        ? selectedValues.value.filter(
            (value) => !Object.is(value, option.value),
          )
        : [...selectedValues.value, option.value],
    )
  else
    emit(
      'update:modelValue',
      isSelected(option.value) && props.clearable ? null : option.value,
    )
}
function remove(value) {
  if (props.disabled || props.loading || optionFor(value)?.disabled) return
  emit(
    'update:modelValue',
    selectedValues.value.filter((item) => !Object.is(item, value)),
  )
}
function clear() {
  if (props.disabled || props.loading) return
  const locked = selectedValues.value.filter(
    (value) => optionFor(value)?.disabled,
  )
  if (props.multiple) emit('update:modelValue', locked)
  else if (!locked.length) emit('update:modelValue', null)
}
const buttons = () => [
  ...(choices.value?.$el?.querySelectorAll(
    '[data-choice-option]:not(:disabled)',
  ) || []),
]
function focusFirst() {
  buttons()[0]?.focus()
}
function navigate(event) {
  if (
    ![
      'ArrowLeft',
      'ArrowRight',
      'ArrowUp',
      'ArrowDown',
      'Home',
      'End',
    ].includes(event.key)
  )
    return
  const available = buttons()
  if (!available.length) return
  event.preventDefault()
  const index = available.indexOf(event.currentTarget)
  const delta = ['ArrowLeft', 'ArrowUp'].includes(event.key) ? -1 : 1
  const next =
    event.key === 'Home'
      ? 0
      : event.key === 'End'
        ? available.length - 1
        : (index + delta + available.length) % available.length
  available[next]?.focus()
}
</script>

<style scoped>
.property-choice {
  width: 100%;
  container-type: inline-size;
}
.choice-scroll {
  max-height: min(21rem, 42vh);
  overflow-y: auto;
  padding: 0.25rem;
  scroll-padding-block: 0.25rem;
}
.choice-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0.625rem;
}
@container (min-width: 19rem) {
  .choice-grid {
    grid-template-columns: repeat(var(--choice-small-columns), minmax(0, 1fr));
  }
}
@container (min-width: 38rem) {
  .choice-grid {
    grid-template-columns: repeat(var(--choice-columns), minmax(0, 1fr));
  }
}
.choice-option {
  @apply min-w-0 border text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[--outline-blue-2] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50;
  transition:
    background-color 160ms,
    border-color 160ms,
    box-shadow 160ms,
    transform 160ms;
}
.choice-card {
  @apply rounded-xl p-3;
}
.choice-pill {
  @apply rounded-full px-3 py-2;
}
.choice-segment {
  @apply flex-1 rounded-lg px-3 py-2 text-center;
  flex-basis: 6rem;
}
.choice-idle {
  @apply border-outline-gray-2 bg-surface-white text-ink-gray-7;
}
.choice-active {
  @apply border-[--outline-blue-2] bg-surface-blue-1 text-ink-blue-3 ring-1 ring-[--outline-blue-1];
}
.choice-option:not(:disabled):hover {
  transform: translateY(-1px);
  box-shadow: 0 3px 8px rgb(0 0 0 / 0.07);
}
.choice-option:not(:disabled):active {
  transform: translateY(0);
}
.choice-check {
  @apply flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-surface-blue-3 text-[10px] text-ink-white;
}
.choice-chip {
  max-width: 100%;
  overflow-wrap: anywhere;
  @apply rounded-full border border-[--outline-blue-1] bg-surface-blue-1 px-2.5 py-1 text-xs text-ink-blue-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[--outline-blue-2] disabled:opacity-50;
}
.choice-clear {
  @apply shrink-0 rounded px-1 py-1 text-xs text-ink-gray-6 underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[--outline-blue-2] disabled:opacity-50;
}
.choice-enter-active,
.choice-leave-active,
.choice-move {
  transition:
    opacity 160ms,
    transform 160ms;
}
.choice-enter-from,
.choice-leave-to {
  opacity: 0;
  transform: translateY(4px);
}
.choice-skeleton {
  animation: choice-pulse 1.4s ease-in-out infinite;
}
@keyframes choice-pulse {
  50% {
    opacity: 0.45;
  }
}
@media (prefers-reduced-motion: reduce) {
  .property-choice *,
  .choice-enter-active,
  .choice-leave-active,
  .choice-move {
    animation: none !important;
    transition: none !important;
    transform: none !important;
  }
}
</style>
