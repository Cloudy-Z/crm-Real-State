<template>
  <Dialog v-model="show" :options="{ size: '5xl' }">
    <template #body-title>
      <div>
        <div class="flex flex-wrap items-center gap-2">
          <h3 class="text-2xl font-semibold leading-6 text-ink-gray-9">
            {{ __('Select Property') }}
          </h3>
          <span
            class="rounded-full bg-surface-blue-2 px-2.5 py-1 text-xs font-medium text-ink-blue-3"
          >
            {{ __(localCategory) }}
          </span>
        </div>
        <p class="mt-1 text-sm text-ink-gray-6">
          {{
            __(
              'Compare properties by destination, compound, type, total gross and finishing. SKU is shown only as a reference.',
            )
          }}
        </p>
      </div>
    </template>

    <template #body-content>
      <div class="flex flex-col gap-4">
        <div
          class="rounded-xl border border-outline-blue-1 bg-surface-blue-1 p-4"
        >
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div class="flex items-center gap-2">
                <span
                  class="rounded-full bg-surface-blue-3 px-2.5 py-1 text-xs font-semibold text-ink-white"
                >
                  {{ __('Smart Match') }}
                </span>
                <span class="text-xs text-ink-gray-6">
                  {{ matchProfile.source || __('Lead Preferences') }}
                </span>
              </div>
              <p class="mt-2 text-sm font-medium text-ink-gray-8">
                {{
                  smartMatchActive
                    ? __(
                        'Closest properties are ranked first. A difference lowers the score but does not hide the property.',
                      )
                    : __(
                        'No saved property preferences were found. Add or adjust criteria below to create a ranked match.',
                      )
                }}
              </p>
            </div>
            <span class="text-xs font-medium text-ink-gray-6">
              {{ matchCriteria.length }} {{ __('active criteria') }}
            </span>
          </div>
          <div v-if="matchCriteria.length" class="mt-3 flex flex-wrap gap-2">
            <span
              v-for="criterion in matchCriteria"
              :key="criterion.label"
              class="rounded-full border border-outline-blue-1 bg-surface-white px-2.5 py-1 text-xs text-ink-gray-7"
            >
              {{ criterion.label }}: {{ criterion.value }}
            </span>
          </div>
        </div>

        <fieldset :disabled="submitting" class="min-w-0 rounded-lg bg-surface-gray-1 p-3">
          <BuyerRequirementCriteria
            ref="buyerCriteria"
            :persisted="Boolean(interestId)"
            :read-only="Boolean(interestId)"
            :locked="Boolean(interestId)"
            :model-value="draft"
            :finishing-types="filterOptions.finishingTypes"
            @update:model-value="applyCriteria"
          />
          <div class="mt-4">
            <label class="picker-label"
              >{{ __('Search')
              }}<input
                v-model="search"
                type="search"
                class="picker-input"
                @keydown.enter.prevent.stop
                @keyup.enter.prevent="fetchUnits()"
              /></label>
          </div>
          <fieldset :disabled="Boolean(interestId)" class="min-w-0 mt-4 grid gap-3 md:grid-cols-2">
            <PropertyChoice
              v-if="interestId && draft.interestCategory !== 'International'"
              v-model="draft.inventorySearchScope"
              widget="segmented"
              :label="__('Smart Match Scope (domestic only)')"
              :options="searchScopes.map((value) => ({ value, label: __(value) }))"
              :disabled="isRent || Boolean(interestId)"
            />
            <template v-if="draft.interestCategory === 'International'">
              <PropertyChoice v-model="draft.internationalType" widget="pills" :label="__('International Category')" :options="['Real Estate', 'Stocks', 'Charity Work'].map((value) => ({ value, label: __(value) }))" :disabled="Boolean(interestId)" />
              <LinkControl
                v-model="draft.internationalCountry"
                doctype="Country"
                :label="__('Country (required)')"
              />
            </template>
            <CurrencyBudgetInput
              v-if="propertyCriteria && isRent"
              v-model="draft.rentBudget"
              :label="__('Maximum Monthly Rent')"
              :currency="activeCurrency"
            />
            <template v-else-if="propertyCriteria">
              <CurrencyBudgetInput
                v-model="draft.buyerBudget"
                :label="__('Maximum Total Budget')"
                :currency="activeCurrency"
              />
              <CurrencyBudgetInput
                v-model="draft.downPaymentBudget"
                :label="__('Maximum Down Payment')"
                :currency="activeCurrency"
              />
              <CurrencyBudgetInput
                v-model="draft.monthlyInstallmentBudget"
                :label="__('Maximum Monthly Installment')"
                :currency="activeCurrency"
              />
            </template>
            <LinkControl
              v-if="propertyCriteria"
              v-model="draft.budgetCurrency"
              doctype="Currency"
              :label="__('Budget Currency')"
            />
          </fieldset>
          <p v-if="interestId" class="mt-2 text-xs text-ink-gray-6">
            {{ __('Matching uses saved criteria. Edit the unlocked request first to change them.') }}
          </p>

          <div class="mt-3 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p class="text-xs text-ink-gray-5">
                {{ categoryHint }}
              </p>
              <PropertyChoice v-model="strictFilters" class="mt-2" widget="segmented" :label="__('Matching approach')" :options="[{ value: false, label: __('Smart alternatives') }, { value: true, label: __('Exact filters only') }]" />
              <p class="mt-1 text-xs text-ink-gray-5">
                {{
                  strictFilters
                    ? __(
                        'Only properties that pass every filter will be shown.',
                      )
                    : __(
                        'Criteria change ranking; near alternatives stay visible.',
                      )
                }}
              </p>
            </div>
            <div class="flex gap-2">
              <Button
                type="button"
                :label="__('Reset to Pending Requirements')"
                variant="subtle"
                @click="resetToLeadProfile"
              />
              <Button
                type="button"
                :label="__('Update Matches')"
                variant="solid"
                :loading="loading"
                @click="fetchUnits"
              />
            </div>
          </div>
        </fieldset>

        <p v-if="matchError" role="alert" class="rounded-lg bg-surface-red-1 p-3 text-sm text-ink-red-3">{{ matchError }} <button type="button" class="underline" @click="fetchUnits()">{{ __('Retry matches') }}</button></p>

        <div v-if="loading" class="py-12 text-center text-sm text-ink-gray-6">
          {{ __('Loading matching properties...') }}
        </div>

        <div
          v-else-if="!units.length"
          class="rounded-lg border border-dashed border-outline-gray-2 px-4 py-12 text-center"
        >
          <p class="font-medium text-ink-gray-8">
            {{ __('No matching available properties') }}
          </p>
          <p class="mt-1 text-sm text-ink-gray-5">
            {{ __('Clear one or more filters and search again.') }}
          </p>
        </div>

        <div
          v-else
          class="grid max-h-[460px] grid-cols-1 gap-3 overflow-auto pr-1 lg:grid-cols-2"
        >
          <div
            v-for="unit in units"
            :key="unit.name"
            role="button"
            tabindex="0"
            class="rounded-xl border p-4 text-left transition duration-150 hover:border-outline-gray-4 hover:bg-surface-gray-1 active:scale-[0.99]"
            :class="
              isSelected(unit)
                ? 'border-outline-blue-2 bg-surface-blue-1 ring-1 ring-outline-blue-1'
                : 'border-outline-gray-2 bg-surface-white'
            "
            :aria-pressed="isSelected(unit)"
            @click="toggleUnit(unit)"
            @keydown.enter.self.prevent="toggleUnit(unit)"
            @keydown.space.self.prevent="toggleUnit(unit)"
          >
            <p v-if="unit.delivery_date" class="mb-2 text-xs text-ink-gray-6">
              {{ __('Expected Delivery') }}: {{ formatDeliveryMonth(unit.delivery_date) }} · {{ unit.delivery_status || '—' }}
            </p>
            <div class="flex items-start justify-between gap-3">
              <div class="min-w-0">
                <p class="truncate text-base font-semibold text-ink-gray-9">
                  {{
                    unit.destination_label ||
                    unit.destination ||
                    unit.location ||
                    __('Destination not set')
                  }}
                </p>
                <p class="mt-0.5 truncate text-sm font-medium text-ink-gray-7">
                  {{
                    unit.project_label || unit.project || __('Compound not set')
                  }}
                </p>
              </div>
              <div class="shrink-0 text-right">
                <span
                  v-if="
                    unit.match_score !== null && unit.match_score !== undefined
                  "
                  class="inline-flex rounded-full px-2.5 py-1 text-xs font-semibold"
                  :class="matchScoreClass(unit.match_score)"
                >
                  {{ unit.match_score }}% {{ __(unit.match_level) }}
                </span>
                <p class="mt-1 text-base font-semibold text-ink-gray-9">
                  {{
                    formatPrice(
                      unit.effective_price ?? unit.total_gross ?? unit.price,
                    )
                  }}
                </p>
                <p class="text-xs text-ink-gray-5">
                  {{ __(unit.price_source || 'Total Gross') }}
                </p>
              </div>
            </div>

            <div
              class="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 rounded-lg bg-surface-gray-1 p-3 text-sm"
            >
              <UnitFact
                :label="__('Unit Type')"
                :value="unit.physical_unit_type || unit.unit_type"
              />
              <UnitFact :label="__('Developer')" :value="unit.developer" />
              <UnitFact :label="__('Finishing')" :value="unit.finishing_type" />
              <UnitFact
                :label="__('Floor')"
                :value="displayFloor(unit.floor)"
              />
              <UnitFact
                :label="__('Compound Status')"
                :value="unit.project_status"
              />
              <UnitFact :label="__('Availability')" :value="unit.status" />
              <UnitFact :label="__('Bedrooms')" :value="unit.bedrooms" />
              <UnitFact :label="__('Bathrooms')" :value="unit.bathrooms" />
            </div>

            <div
              v-if="unit.match_reasons?.length || unit.match_gaps?.length"
              class="mt-3 flex flex-wrap gap-1.5"
            >
              <span
                v-for="reason in unit.match_reasons"
                :key="`reason-${reason}`"
                class="rounded-full bg-surface-green-1 px-2 py-1 text-xs text-ink-green-3"
              >
                {{ reason }}
              </span>
              <span
                v-for="gap in unit.match_gaps"
                :key="`gap-${gap}`"
                class="rounded-full bg-surface-amber-1 px-2 py-1 text-xs text-ink-amber-3"
              >
                {{ gap }}
              </span>
            </div>

            <div class="mt-3 flex flex-wrap gap-1.5">
              <span
                v-for="comparison in unitComparisons(unit)"
                :key="comparison.key"
                class="rounded-full px-2 py-1 text-xs font-medium"
                :class="comparison.className"
              >
                {{ comparison.label }}: {{ __(comparison.value) }}
              </span>
            </div>

            <div class="mt-3 flex items-center justify-between gap-3">
              <span class="text-xs text-ink-gray-5">
                {{ __('Reference') }}:
                {{ unit.unit_number || unit.sku || unit.name }}
              </span>
              <div class="flex items-center gap-2">
                <Button
                  type="button"
                  :label="__('Open Unit')"
                  variant="ghosted"
                  @click.stop="openUnit(unit)"
                />
                <span
                  class="rounded-full px-2 py-1 text-xs font-medium"
                  :class="
                    isSelected(unit)
                      ? 'bg-surface-blue-3 text-ink-white'
                      : 'bg-surface-gray-2 text-ink-gray-7'
                  "
                >
                  {{ isSelected(unit) ? __('Selected') : __('Select') }}
                </span>
              </div>
            </div>
          </div>
        </div>

        <div
          class="flex flex-wrap items-center justify-between gap-3 border-t pt-4"
        >
          <div class="text-sm text-ink-gray-6">
            {{ units.length }}
            {{ __('eligible property(s), ranked by proximity') }} ·
            {{ selectedUnits.length }} {{ __('selected') }}
          </div>
          <div class="flex gap-2">
            <Button
              type="button"
              :label="__('Cancel')"
              variant="subtle"
              @click="closeDialog"
            />
            <Button
              type="button"
              :label="
                selectionMode === 'single'
                  ? __('Use Selected Property')
                  : __('Add Selected Properties')
              "
              variant="solid"
              :disabled="!selectedUnits.length"
              :loading="submitting"
              @click="submitSelection"
            />
          </div>
        </div>
      </div>
    </template>
  </Dialog>
</template>

<script setup>
import { formatDeliveryMonth } from '@/utils/deliveryMonth'
import BuyerRequirementCriteria from '@/components/BuyerRequirementCriteria.vue'
import CurrencyBudgetInput from '@/components/Controls/CurrencyBudgetInput.vue'
import LinkControl from '@/components/Controls/Link.vue'
import PropertyChoice from '@/components/Controls/PropertyChoice.vue'
import {
  INVENTORY_SEARCH_SCOPES,
  buildInterestCriteriaPayload,
  formatCurrencyAmount,
  requestSnapshot,
  scopeForCategory,
  selectedUnitIsCompatible,
} from '@/utils/interestWorkflow'
import {
  buyerInventoryLabel,
  choiceLabels,
  linkedCriteriaPayload,
  normalizeMinBeds,
} from '@/utils/buyerCriteria'
import {
  computed,
  defineComponent,
  h,
  onBeforeUnmount,
  reactive,
  ref,
  watch,
} from 'vue'
import { Button, Dialog, call, toast } from 'frappe-ui'
import { useRouter } from 'vue-router'

const UnitFact = defineComponent({
  props: {
    label: { type: String, required: true },
    value: { type: [String, Number], default: null },
  },
  setup: (props) => () =>
    h('div', { class: 'min-w-0' }, [
      h('p', { class: 'text-xs text-ink-gray-5' }, props.label),
      h(
        'p',
        { class: 'mt-0.5 truncate font-medium text-ink-gray-8' },
        props.value === null || props.value === undefined || props.value === ''
          ? '—'
          : String(props.value),
      ),
    ]),
})
const props = defineProps({
  leadId: { type: String, required: true },
  interestId: { type: String, default: '' },
  interestCategory: { type: String, default: 'Resale' },
  inventorySearchScope: { type: String, default: 'Both' },
  includeUnit: { type: String, default: '' },
  initialCriteria: { type: Object, default: () => ({}) },
  pendingDraft: { type: Object, default: null },
  selectionMode: {
    type: String,
    default: 'single',
    validator: (value) => ['single', 'multiple'].includes(value),
  },
})
const emit = defineEmits(['selected', 'cancelled', 'criteria-change'])
const show = defineModel({ type: Boolean, default: false })
const router = useRouter()
const loading = ref(false)
const submitting = ref(false)
const matchError = ref('')
const units = ref([])
const selectedUnits = ref([])
const selectedRecords = ref(new Map())
const matchProfile = ref({})
const smartMatchActive = ref(false)
const strictFilters = ref(false)
const currency = ref('')
const search = ref('')
const committed = ref(false)
const draft = reactive({ typeChoices: [], placeChoices: [] })
const buyerCriteria = ref(null)
const filterOptions = reactive({
  finishingTypes: [
    'Core & Shell',
    'Semi-Finished',
    'Fully Finished',
    'Ultra Super Lux',
  ],
})
const searchScopes = INVENTORY_SEARCH_SCOPES
const localCategory = computed(() => buyerInventoryLabel(draft))
const isRent = computed(() => draft.dealType === 'Rent')
const propertyCriteria = computed(() => draft.interestCategory !== 'International' || draft.internationalType === 'Real Estate')
const activeCurrency = computed(() => draft.budgetCurrency || currency.value)
const categoryHint = computed(() =>
  isRent.value
    ? __('Rent searches eligible Resale rental inventory only.')
    : draft.interestCategory === 'International'
      ? __('International Real Estate requires verified country and geography.')
      : __(
          'Both searches domestic Resale and Primary only. Each Unit keeps its actual origin.',
        ),
)
const matchCriteria = computed(() => {
  const labels = choiceLabels(draft)
  return [
    { label: __('Types'), value: labels.types },
    { label: __('Places'), value: labels.places },
    { label: __('Category'), value: draft.dealType },
    { label: __('Minimum Beds'), value: draft.minBeds },
    { label: __('Nanny'), value: draft.nanny },
  ].filter(
    (item) =>
      item.value !== '' && item.value !== null && item.value !== undefined,
  )
})
let matchRequest = 0
let optionRequest = 0
let initializing = false
function applyCriteria(value) {
  if (!props.interestId && !submitting.value) Object.assign(draft, value)
}
function applySource(source = {}) {
  const snapshot = requestSnapshot(source)
  Object.assign(draft, snapshot, {
    interestCategory:
      source.interestCategory ||
      source.interest_category ||
      props.interestCategory,
    internationalType:
      source.internationalType || source.international_type || '',
    internationalCountry:
      source.internationalCountry || source.international_country || '',
  })
  // Pending dialog values use camelCase. Preserve explicitly empty arrays and
  // zero Currency values rather than merging them with a saved profile.
  for (const key of Object.keys(snapshot))
    if (Object.prototype.hasOwnProperty.call(source, key))
      draft[key] = source[key]
  draft.inventorySearchScope = scopeForCategory(
    draft.interestCategory,
    draft.inventorySearchScope || props.inventorySearchScope,
    draft.dealType,
  )
}
function isSelected(unit) {
  return selectedUnits.value.includes(unit.name)
}
function toggleUnit(unit) {
  if (submitting.value || committed.value) return
  selectedRecords.value.set(unit.name, unit)
  if (props.selectionMode === 'single') {
    selectedUnits.value = [unit.name]
    return
  }
  selectedUnits.value = isSelected(unit)
    ? selectedUnits.value.filter((name) => name !== unit.name)
    : [...selectedUnits.value, unit.name]
}
function openUnit(unit) {
  const href = router.resolve({
    name: 'Real Estate Unit',
    params: { recordId: unit.name },
  }).href
  window.open(href, '_blank', 'noopener')
}
function formatPrice(value, valueCurrency = activeCurrency.value) {
  return formatCurrencyAmount(value, valueCurrency)
}
function displayFloor(value) {
  return value ?? '—'
}
function matchScoreClass(score) {
  if (score >= 85) return 'bg-surface-green-2 text-ink-green-3'
  if (score >= 65) return 'bg-surface-blue-2 text-ink-blue-3'
  if (score >= 40) return 'bg-surface-amber-1 text-ink-amber-3'
  return 'bg-surface-gray-2 text-ink-gray-7'
}
function unitComparisons(unit) {
  const affordability = unit.affordability || {}
  return [
    ['total_budget', __('Total')],
    ['down_payment', __('Upfront')],
    ['monthly_installment', __('Monthly')],
    ['delivery', __('Delivery')],
  ].map(([key, label]) => ({
    key,
    label,
    value: affordability[key] || __('Comparison unavailable'),
    className: ['Within budget', 'Within deadline'].includes(affordability[key])
      ? 'bg-surface-green-1 text-ink-green-3'
      : 'bg-surface-gray-2 text-ink-gray-7',
  }))
}
function clearIncompatibleSelections() {
  selectedUnits.value = selectedUnits.value.filter((name) => {
    const record = selectedRecords.value.get(name)
    return !record || selectedUnitIsCompatible(record, draft)
  })
}
async function fetchFilterOptions() {
  const request = ++optionRequest
  try {
    const result = await call(
      'real_estate_crm_customs.api.get_property_match_filter_options',
      {
        interest_category: draft.interestCategory,
        inventory_search_scope: draft.inventorySearchScope,
        deal_type: draft.dealType,
      },
    )
    if (request !== optionRequest || !show.value) return
    if (result?.finishing_types?.length)
      filterOptions.finishingTypes = result.finishing_types
    if (result?.currency) currency.value = result.currency
  } catch {
    /* Linked master options are loaded separately by the editor. */
  }
}
async function fetchUnits({ hydrateProfile = false } = {}) {
  const request = ++matchRequest
  matchError.value = ''
  if (
    draft.interestCategory === 'International' &&
    draft.internationalType !== 'Real Estate'
  ) {
    units.value = []
    loading.value = false
    return
  }
  const criteriaDraft = buyerCriteria.value?.criteriaDraft() || draft
  if (
    criteriaDraft.minBeds !== '' &&
    criteriaDraft.minBeds !== undefined && criteriaDraft.minBeds !== null &&
    normalizeMinBeds(criteriaDraft.minBeds) === null
  ) {
    matchError.value = __('Minimum beds must be a whole number, zero or greater.')
    loading.value = false
    toast.error(matchError.value)
    return
  }
  loading.value = true
  const criteria = hydrateProfile || props.interestId
    ? {}
    : {
        ...linkedCriteriaPayload(criteriaDraft),
        min_beds: normalizeMinBeds(criteriaDraft.minBeds) ?? '',
        international_type: draft.internationalType || '',
        international_country: draft.internationalCountry || '',
        finishing_type: criteriaDraft.preferredFinishing || '',
        max_price: isRent.value ? null : (draft.buyerBudget ?? ''),
        rent_budget: isRent.value ? (draft.rentBudget ?? '') : null,
        down_payment_budget: isRent.value
          ? null
          : (draft.downPaymentBudget ?? ''),
        monthly_installment_budget: isRent.value
          ? null
          : (draft.monthlyInstallmentBudget ?? ''),
        delivery_date: criteriaDraft.preferredDeliveryDate || '',
        budget_currency: activeCurrency.value || null,
      }
  try {
    const result = await call(
      'real_estate_crm_customs.api.get_smart_matched_units',
      {
        lead: props.leadId,
        interest: props.interestId || null,
        interest_category: draft.interestCategory,
        inventory_search_scope: props.interestId ? null : scopeForCategory(
          draft.interestCategory,
          draft.inventorySearchScope,
          draft.dealType,
        ),
        ...(hydrateProfile || props.interestId ? {} : { deal_type: draft.dealType }),
        ...(buyerCriteria.value?.criteriaPayload(criteria) || criteria),
        search: search.value || null,
        include_unit: props.includeUnit || null,
        strict_filters: strictFilters.value ? 1 : 0,
      },
    )
    if (request !== matchRequest || !show.value) return
    units.value = result?.units || []
    matchProfile.value = result?.profile_alias || result?.profile || {}
    smartMatchActive.value = Boolean(
      result?.criteria_exists ?? result?.smart_match_active,
    )
    if (result?.currency) currency.value = result.currency
    if (hydrateProfile) applySource(matchProfile.value)
    for (const unit of units.value)
      if (selectedUnits.value.includes(unit.name))
        selectedRecords.value.set(unit.name, unit)
  } catch (error) {
    if (request !== matchRequest || !show.value) return
    units.value = []
    matchError.value =
      error.messages?.[0] ||
        error.message ||
        __('Could not load matching properties. Your criteria are retained.')
    toast.error(matchError.value)
  } finally {
    if (request === matchRequest) loading.value = false
  }
}
async function resetToLeadProfile() {
  await initializePicker()
}
async function initializePicker() {
  initializing = true
  search.value = ''
  matchError.value = ''
  strictFilters.value = false
  const source = props.interestId ? props.initialCriteria : (props.pendingDraft ?? props.initialCriteria)
  applySource(source)
  await fetchFilterOptions()
  if (!show.value) { initializing = false; return }
  await fetchUnits({
    hydrateProfile: !props.pendingDraft && !Object.keys(source).length,
  })
  initializing = false
}
function submitSelection() {
  if (submitting.value || committed.value || !show.value) return
  const records = selectedUnits.value
    .map((name) => selectedRecords.value.get(name))
    .filter(Boolean)
  if (!records.length) return
  submitting.value = true
  // Only hand the pending choice back; never mutate Interests in a picker.
  emit('criteria-change', {
    ...(buyerCriteria.value?.criteriaPayload(buildInterestCriteriaPayload(buyerCriteria.value?.criteriaDraft() || draft)) || buildInterestCriteriaPayload(draft)),
    international_type: draft.internationalType,
    international_country: draft.internationalCountry,
  })
  emit('selected', props.selectionMode === 'single' ? records[0] : records)
  committed.value = true
  show.value = false
  submitting.value = false
}
function closeDialog() {
  show.value = false
}
watch(
  () =>
    JSON.stringify([
      draft.typeChoices,
      draft.placeChoices,
      draft.inventorySearchScope,
      draft.minBeds,
      draft.nanny,
      draft.dealType,
      draft.interestCategory,
      draft.internationalType,
      draft.internationalCountry,
      draft.buyerBudget,
      draft.rentBudget,
      draft.downPaymentBudget,
      draft.monthlyInstallmentBudget,
      draft.preferredDeliveryDate,
      draft.preferredFinishing,
      draft.budgetCurrency,
    ]),
  () => {
    if (!initializing) {
      matchRequest += 1
      loading.value = false
      clearIncompatibleSelections()
    }
  },
)
watch(
  () => draft.dealType,
  (value, previous) => {
    if (initializing || !previous || value === previous) return
    selectedUnits.value = []
    selectedRecords.value = new Map()
    if (value === 'Rent') draft.inventorySearchScope = 'Resale'
    fetchFilterOptions()
  },
)
watch(
  show,
  (value, previous) => {
    if (value) {
      committed.value = false
      selectedUnits.value = props.includeUnit ? [props.includeUnit] : []
      selectedRecords.value = new Map()
      initializePicker()
    } else {
      matchRequest += 1
      optionRequest += 1
      if (previous && !committed.value) emit('cancelled')
    }
  },
  { immediate: true },
)
onBeforeUnmount(() => {
  matchRequest += 1
  optionRequest += 1
})
</script>

<style scoped>
.picker-label {
  @apply flex flex-col gap-1 text-xs font-medium text-ink-gray-6;
}
.picker-input {
  @apply h-9 rounded border border-outline-gray-2 bg-surface-white px-3 text-sm text-ink-gray-8;
}
@media (prefers-reduced-motion: reduce) {
  .transition { transition: none; }
  [role='button']:active { transform: none; }
}
</style>
