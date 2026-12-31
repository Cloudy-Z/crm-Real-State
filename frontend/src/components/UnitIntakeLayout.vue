<template>
  <div class="unit-intake-layout">
    <ol v-if="progressive" class="mb-4 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4" :aria-label="__('Property intake progress')">
      <li v-for="(label, index) in steps" :key="label" class="rounded-lg border px-3 py-2 transition-colors" :class="index <= stage ? 'border-outline-blue-2 bg-surface-blue-1 text-ink-blue-3' : 'border-outline-gray-1 text-ink-gray-5'" :aria-current="index === stage ? 'step' : undefined">
        <span class="me-1 font-semibold">{{ index + 1 }}.</span>{{ __(label) }}
      </li>
    </ol>
    <TransitionGroup name="intake" tag="div" class="space-y-4">
      <FieldLayout v-for="entry in entries" :key="entry.key" class="intake-section" :tabs="entry.tabs" :data="doc" :doctype="doctype" :context="context" />
    </TransitionGroup>
    <section v-if="progressive && stage === 3 && doc.listing_purpose !== 'For Rent'" class="mt-4 rounded-lg bg-surface-gray-1 p-3">
      <h3 class="text-sm font-medium text-ink-gray-9">{{ __('Live price preview') }}</h3>
      <p class="mt-1 text-xs text-ink-gray-6">{{ __('Estimate only. The server recalculates saved totals; pricing may remain unset.') }}</p>
      <p v-if="financials.error" class="mt-2 text-xs text-ink-red-3" role="alert">{{ __(financials.error) }}</p>
      <dl v-else class="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-live="polite">
        <div v-for="(value, key) in financials.totals" :key="key">
          <dt class="text-xs text-ink-gray-5">{{ __(totalLabels[key]) }}</dt><dd class="mt-1 text-sm font-medium text-ink-gray-9">{{ value == null ? __('Not set') : formatAmount(value) }}</dd>
        </div>
      </dl>
    </section>
  </div>
</template>
<script setup>
import { computed } from 'vue'
import FieldLayout from '@/components/FieldLayout/FieldLayout.vue'
import { unitFinancialPreview } from '@/utils/unitFinancialPreview'
import { unitIntakeStep } from '@/utils/unitIntake'
const props = defineProps({ tabs: { type: Array, default: () => [] }, doc: { type: Object, required: true }, doctype: { type: String, default: 'Real Estate Unit' }, context: { type: Object, default: null }, progressive: { type: Boolean, default: false }, typeSettings: { type: Object, default: null }, schema: { type: Object, default: null } })
const steps = ['Classification', 'Location', 'Property details', 'Pricing & documents']
const stage = computed(() => unitIntakeStep(props.doc, props))
const financials = computed(() => unitFinancialPreview(props.doc))
const totalLabels = { total_at_contract: 'Original / Total at Contract', over_gross: 'Gross Over', down_payment: 'Down Payment', total_selling_price: 'Total Selling Price', total_maintenance: 'Total Maintenance' }
const formatAmount = value => new Intl.NumberFormat(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)
const entries = computed(() => {
  if (!props.progressive) return [{ key: 'historical', tabs: props.tabs }]
  return props.tabs.filter(tab => !tab.hidden).flatMap((tab, tabIndex) =>
    (tab.sections || []).flatMap((section, index) => {
      if (section.hidden) return []
      const columns = section.columns.filter(column => column.fields.some(field => !field.hidden && (!field.read_only || props.doc[field.fieldname] != null)))
      if (!columns.length) return []
      return [{ key: `${tab.name || tabIndex}:${section.name || index}`, tabs: [{ ...tab, label: '', sections: [{ ...section, columns }] }] }]
    }),
  )
})
</script>
<style scoped>
.intake-section { min-width: 0; }
.intake-enter-active { animation: intake-section-in .2s ease; }
@keyframes intake-section-in { from { opacity: 0; transform: translateY(8px); } }
@media (prefers-reduced-motion: reduce) { .intake-enter-active { animation: none; } }
</style>
