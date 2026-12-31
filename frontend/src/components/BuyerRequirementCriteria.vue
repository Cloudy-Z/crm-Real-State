<template>
  <fieldset :disabled="readOnly" class="buyer-criteria min-w-0 space-y-4">
    <p
      v-if="legacyCategory"
      class="rounded-lg bg-surface-amber-1 p-3 text-xs text-ink-amber-3"
    >
      {{ __('Historical requirement') }}: {{ legacyCategory }}.
      {{
        __(
          'Its history and saved inventory scope remain unchanged until an explicit requirements edit.',
        )
      }}
    </p>
    <PropertyChoice
      :model-value="modelValue.dealType"
      :label="`${__(field('deal_type').label)} *`"
      :options="dealOptions"
      v-bind="presentation('deal_type', 'segmented')"
      :disabled="locked || readOnly"
      @update:model-value="changeDeal"
    />
    <div class="grid min-w-0 gap-4 md:grid-cols-2">
      <PropertyChoice
        v-if="propertyCriteria"
        class="md:col-span-2"
        :model-value="categories"
        :options="categoryOptions"
        :label="__(field('unit_category').label)"
        v-bind="presentation('unit_category', 'pills')"
        multiple
        clearable
        :loading="loading"
        :disabled="readOnly"
        @update:model-value="changeCategories"
      />
      <PropertyChoice
        class="md:col-span-2"
        :model-value="inventoryLabel"
        :label="__(field('inventory_type').label)"
        :options="inventoryOptions"
        v-bind="presentation('inventory_type', 'segmented')"
        :disabled="locked || readOnly"
        @update:model-value="changeInventory"
      />
      <div v-if="propertyCriteria && categories.length" class="space-y-3 md:col-span-2">
        <p class="criteria-label">{{ __(field('unit_type').label) }}</p>
        <TransitionGroup name="criteria" tag="div" class="space-y-3">
          <div
            v-for="category in categories"
            :key="category"
            class="branch-panel"
          >
            <PropertyChoice
              :model-value="
                typeChoices
                  .filter(
                    (row) => row.unit_category === category && row.unit_type,
                  )
                  .map((row) => row.unit_type)
              "
              :options="typesFor(category)"
              :label="__('Types in {0}', [category])"
              v-bind="presentation('unit_type', 'pills')"
              multiple
              clearable
              :loading="loading"
              :disabled="readOnly"
              @update:model-value="changeTypes(category, $event)"
            />
            <button
              type="button"
              class="broad-choice"
              :aria-pressed="hasBroadType(category)"
              :disabled="readOnly"
              @click="toggleBroadType(category)"
            >
              {{
                hasBroadType(category)
                  ? __('Any type accepted')
                  : __('Also accept any type')
              }}
            </button>
          </div>
        </TransitionGroup>
      </div>
      <PropertyChoice
        v-if="propertyCriteria"
        class="md:col-span-2"
        :model-value="destinations"
        :label="`${__(field('destination').label)} *`"
        :options="destinationOptions"
        v-bind="presentation('destination', 'cards')"
        multiple
        clearable
        :loading="loading"
        :disabled="readOnly"
        @update:model-value="changeDestinations"
      />
      <p v-if="countryConflict" role="alert" class="text-xs text-ink-red-3 md:col-span-2">
        {{ countryConflict }}
      </p>
      <p v-else-if="countryNotice && propertyCountry" role="status" class="text-xs text-ink-amber-3 md:col-span-2">
        {{ countryNotice }}
      </p>
    </div>
    <Transition name="criteria">
      <div v-if="propertyCriteria && showRefinements" class="space-y-3">
        <p class="text-xs text-ink-gray-5">
          {{
            __(
              'Refine only what matters. Leaving an optional preference open keeps broad matches available.',
            )
          }}
        </p>
        <div class="grid min-w-0 gap-4 md:grid-cols-2">
          <div
            v-for="key in visiblePolicyKeys"
            :key="key"
            :data-buyer-policy-field="key"
            :style="{ order: field(key).position }"
            :class="[
              'space-y-2',
              ['developer', 'project'].includes(key) ? 'md:col-span-2' : '',
            ]"
          >
            <p v-if="['developer', 'project', 'delivery_date'].includes(key)" class="criteria-label">
              {{ fieldLabel(key) }}
            </p>
            <template v-if="key === 'developer' || key === 'project'">
              <TransitionGroup name="criteria" tag="div" class="space-y-3">
                <div
                  v-for="destination in destinations"
                  :key="destination"
                  class="branch-panel"
                >
                  <PropertyChoice
                    :model-value="selectedChildren(destination, key)"
                    :options="
                      key === 'developer'
                        ? developersFor(destination)
                        : projectOptionsFor(destination)
                    "
                    :label="
                      key === 'developer'
                        ? __('Developers in {0}', [destination])
                        : __('Compounds / Phases in {0}', [destination])
                    "
                    v-bind="
                      presentation(key, key === 'project' ? 'cards' : 'pills')
                    "
                    multiple
                    clearable
                    :loading="loading"
                    :disabled="readOnly"
                    @update:model-value="
                      key === 'developer'
                        ? changeDevelopers(destination, $event)
                        : changeProjects(destination, $event)
                    "
                  />
                  <button
                    v-if="key === 'developer'"
                    type="button"
                    class="broad-choice"
                    :aria-pressed="hasBroadPlace(destination)"
                    :disabled="readOnly"
                    @click="toggleBroadPlace(destination)"
                  >
                    {{
                      hasBroadPlace(destination)
                        ? __('Anywhere here accepted')
                        : __('Also accept anywhere here')
                    }}
                  </button>
                  <template v-else>
                    <button
                      v-for="developer in selectedChildren(
                        destination,
                        'developer',
                      )"
                      :key="developer"
                      type="button"
                      class="broad-choice mr-2"
                      :aria-pressed="hasBroadDeveloper(destination, developer)"
                      :disabled="readOnly"
                      @click="toggleBroadDeveloper(destination, developer)"
                    >
                      {{ __('Any compound from {0}', [developer]) }}
                    </button>
                    <p class="mt-2 text-xs text-ink-gray-5">
                      {{
                        __(
                          'A developer is optional. You can choose a Compound / Phase directly, or leave this destination open.',
                        )
                      }}
                    </p>
                  </template>
                </div>
              </TransitionGroup>
            </template>
            <PropertyChoice
              v-else-if="key === 'finishing_type'"
              :model-value="modelValue.preferredFinishing || ''"
              :options="finishingOptions"
              :label="fieldLabel(key)"
              v-bind="presentation(key, 'pills')"
              :disabled="readOnly"
              @update:model-value="update({ preferredFinishing: $event })"
            />
            <MonthPicker
              v-else-if="key === 'delivery_date'"
              :label="fieldLabel(key)"
              :value="modelValue.preferredDeliveryDate"
              :disabled="readOnly"
              @change="update({ preferredDeliveryDate: $event })"
            />
            <template v-else-if="key === 'min_beds'">
              <PropertyChoice
                :model-value="modelValue.minBeds ?? ''"
                :options="bedOptions"
                :label="fieldLabel(key)"
                v-bind="presentation(key, 'pills')"
                :disabled="readOnly"
                @update:model-value="update({ minBeds: $event })"
              />
              <label class="criteria-label"
                >{{ __('Custom minimum (optional)')
                }}<input
                  :aria-label="__('Custom minimum beds')"
                  type="number"
                  min="0"
                  step="1"
                  class="criteria-input w-full"
                  :value="modelValue.minBeds"
                  :placeholder="__('Any; zero is allowed')"
                  @input="update({ minBeds: $event.target.value })"
              /></label>
            </template>
            <PropertyChoice
              v-else-if="key === 'nanny'"
              :model-value="modelValue.nanny || 'Any'"
              :options="nannyOptions"
              :label="fieldLabel(key)"
              v-bind="presentation(key, 'segmented')"
              :disabled="readOnly"
              @update:model-value="update({ nanny: $event })"
            />
          </div>
        </div>
      </div>
    </Transition>
    <div v-if="propertyCriteria && (placeChoices.length || preservedHidden.length || mixedCriteria)" class="space-y-2">
      <TransitionGroup name="criteria" tag="div" class="flex flex-wrap gap-2">
        <button
          v-for="(choice, index) in placeChoices"
          :key="JSON.stringify(choice)"
          type="button"
          class="choice-chip"
          :disabled="readOnly"
          :aria-label="
            __('Remove location alternative {0}', [
              [choice.destination, choice.developer, choice.project]
                .filter(Boolean)
                .join(' / '),
            ])
          "
          @click="removePlace(index)"
        >
          {{
            [choice.destination, choice.developer, choice.project]
              .filter(Boolean)
              .join(' / ')
          }}{{
            !choice.developer && !choice.project ? ' / ' + __('Any place') : ''
          }}
          <span aria-hidden="true">×</span>
        </button>
      </TransitionGroup>
      <p v-if="placeChoices.length" class="text-xs text-ink-gray-5">
        {{
          __(
            'Each location is an alternative. A Compound includes its Phases; a Phase includes only itself.',
          )
        }}
      </p>
      <p v-if="mixedCriteria" class="text-xs text-ink-amber-3">
        {{
          __(
            'Mixed types share one set of criteria. Hidden or Required applies only when every alternative agrees; conflicting labels and order inherit defaults. Split requirements to use different criteria for different types or places.',
          )
        }}
      </p>
      <p v-if="preservedHidden.length" class="text-xs text-ink-amber-3">
        {{
          __(
            'Saved hidden preferences are still active in matching and will be retained. Change classification and explicitly clear them if they no longer apply.',
          )
        }}
      </p>
      <button
        v-if="preservedHidden.length && classificationChanged"
        type="button"
        class="broad-choice"
        :disabled="readOnly"
        @click="update(clearHiddenBuyerDraft(modelValue, policy))"
      >
        {{
          __(
            'Explicitly clear hidden preferences for the changed classification',
          )
        }}
      </button>
    </div>
    <p v-if="policyLoading" class="text-xs text-ink-gray-5" role="status">
      {{ __('Loading Buyer field settings…') }}
    </p>
    <p v-if="policyError" role="alert" class="text-xs text-ink-red-3">
      {{ policyError }}
      <button type="button" class="broad-choice" @click="loadPolicy">
        {{ __('Retry field settings') }}
      </button>
    </p>
    <p v-if="error" role="alert" class="text-xs text-ink-red-3">
      {{ error }}
      <button type="button" class="broad-choice" @click="loadOptions">
        {{ __('Retry linked choices') }}
      </button>
    </p>
  </fieldset>
</template>

<script setup>
import MonthPicker from '@/components/Controls/MonthPicker.vue'
import PropertyChoice from '@/components/Controls/PropertyChoice.vue'
import {
  addTypeChoice,
  addPlaceChoice,
  typeChoicesFrom,
  placeChoicesFrom,
  buyerInventoryLabel,
  latestChoiceLoader,
  buyerPolicyParams,
  buyerPolicyField,
  buyerPolicyMissing,
  clearHiddenBuyerDraft,
  hiddenBuyerCriteria,
  latestBuyerPolicyLoader,
  buyerChoicePresentation,
  setBuyerCategories,
  setBuyerTypes,
  setBuyerDestinations,
  setBuyerDevelopers,
  setBuyerProjects,
  buyerDraftForPolicy,
  buyerPayloadForPolicy,
} from '@/utils/buyerCriteria'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { call } from 'frappe-ui'

const props = defineProps({
  modelValue: { type: Object, required: true },
  locked: { type: Boolean, default: false },
  readOnly: { type: Boolean, default: false },
  legacyCategory: { type: String, default: '' },
  persisted: { type: Boolean, default: false },
  finishingTypes: {
    type: Array,
    default: () => [
      'Core & Shell',
      'Semi-Finished',
      'Fully Finished',
      'Ultra Super Lux',
    ],
  },
})
const emit = defineEmits(['update:modelValue'])
const policy = ref({ fields: {}, type_settings: [] })
const policyLoading = ref(true)
const policyError = ref('')
const policyReady = ref(false)
const initialClassification = ref(null)
const classificationChanged = computed(
  () =>
    initialClassification.value !== null &&
    JSON.stringify(buyerPolicyParams(props.modelValue)) !==
      initialClassification.value,
)
const preservedHidden = computed(() =>
  props.persisted ? hiddenBuyerCriteria(props.modelValue, policy.value) : [],
)
const mixedCriteria = computed(() => {
  const params = buyerPolicyParams(props.modelValue)
  return (
    params.unit_types.length + params.unit_categories.length > 1 ||
    params.unit_categories.length > 0 ||
    policy.value.type_settings.length > 1
  )
})
const field = (key) => buyerPolicyField(policy.value, key)
const fieldLabel = (key) =>
  `${__(field(key).label)}${field(key).mode === 'Required' ? ' *' : ''}`
const presentation = (key, widget) => {
  const result = buyerChoicePresentation(policy.value, key, { widget })
  // Destination always has tactile cards; search may add a search box, never a list.
  if (key === 'destination' && result.widget !== 'search')
    result.widget = 'cards'
  return result
}
const detailKeys = [
  'developer',
  'project',
  'finishing_type',
  'delivery_date',
  'min_beds',
  'nanny',
]
const visiblePolicyKeys = computed(() =>
  detailKeys
    .filter(
      (key) =>
        field(key).mode !== 'Hidden' &&
        (!['developer', 'project'].includes(key) || destinations.value.length),
    )
    .sort((a, b) => field(a).position - field(b).position),
)
const showRefinements = computed(
  () =>
    destinations.value.length ||
    props.persisted ||
    props.modelValue.preferredFinishing ||
    props.modelValue.preferredDeliveryDate ||
    props.modelValue.minBeds === 0 ||
    props.modelValue.minBeds ||
    props.modelValue.nanny === 'Required',
)
const policyLoad = latestBuyerPolicyLoader(call)
let policyVersion = 0
let marketInitialized = false
let marketTouched = false
async function loadPolicy() {
  const request = ++policyVersion
  policyLoading.value = true
  policyReady.value = false
  policyError.value = ''
  try {
    const result = await policyLoad(props.modelValue)
    if (!result || request !== policyVersion) return
    policy.value = result
    if (
      !marketInitialized &&
      !marketTouched &&
      !props.persisted &&
      !props.readOnly &&
      props.modelValue.dealType !== 'Rent' &&
      props.modelValue.interestCategory !== 'International'
    )
      update({ inventorySearchScope: result.market?.buy_scope || 'Both' })
    marketInitialized = true
    if (initialClassification.value === null)
      initialClassification.value = JSON.stringify(
        buyerPolicyParams(props.modelValue),
      )
    policyReady.value = true
    if (!props.persisted) {
      const patch = clearHiddenBuyerDraft(props.modelValue, result)
      if (
        Object.entries(patch).some(
          ([key, value]) =>
            JSON.stringify(props.modelValue[key]) !== JSON.stringify(value),
        )
      )
        update(patch)
    }
  } catch (err) {
    if (request === policyVersion)
      policyError.value =
        err.messages?.[0] ||
        err.message ||
        __('Could not load Buyer field settings. Retry before saving.')
  } finally {
    if (request === policyVersion) policyLoading.value = false
  }
}
function criteriaDraft() {
  return buyerDraftForPolicy(props.modelValue, policy.value, props.persisted)
}
function criteriaPayload(payload) {
  const result = buyerPayloadForPolicy(payload, policy.value, props.persisted)
  if (!propertyCriteria.value) {
    const propertyFields = [
      'type_choices',
      'place_choices',
      'min_beds',
      'nanny',
      'preferred_destination',
      'preferred_unit_category',
      'preferred_unit_type',
      'preferred_compound',
      'preferred_developer',
      'preferred_finishing_type',
      'preferred_delivery_date',
      'buyer_budget',
      'rent_budget',
      'down_payment_budget',
      'monthly_installment_budget',
      'budget_currency',
    ]
    return Object.fromEntries(
      Object.entries(result).filter(([key]) => !propertyFields.includes(key)),
    )
  }
  return result
}
function validateForSave() {
  if (!propertyCriteria.value) return ''
  if (countryConflict.value) return countryConflict.value
  if (!policyReady.value || policyLoading.value || policyError.value)
    return __(
      'Reload Buyer field settings before saving. Your draft is retained.',
    )
  const missing = buyerPolicyMissing(criteriaDraft(), policy.value)
  return missing.length
    ? __('Complete required Buyer criteria: {0}', [
        missing.map((label) => __(label)).join(', '),
      ])
    : ''
}
defineExpose({ validateForSave, loadPolicy, criteriaDraft, criteriaPayload })

const emptyOptions = () => ({
  types: [],
  developers: [],
  projects: [],
  destinations: [],
  categories: [],
})
const options = ref(emptyOptions())
const loading = ref(false)
const error = ref('')
const typeChoices = computed(() => typeChoicesFrom(props.modelValue))
const placeChoices = computed(() => placeChoicesFrom(props.modelValue))
const categories = computed(() => [
  ...new Set(typeChoices.value.map((row) => row.unit_category).filter(Boolean)),
])
const destinations = computed(() => [
  ...new Set(placeChoices.value.map((row) => row.destination).filter(Boolean)),
])
const inventoryLabel = computed(() => buyerInventoryLabel(props.modelValue))
const dealOptions = computed(() => [
  { value: 'Buy', label: __('Buy') },
  ...(policy.value.market?.resale_rent !== false ||
  props.modelValue.dealType === 'Rent'
    ? [{ value: 'Rent', label: __('Rent') }]
    : []),
])
const inventoryOptions = computed(() =>
  (props.modelValue.dealType === 'Rent'
    ? ['Rent']
    : ['Domestic', 'International']
  ).map((value) => ({ value, label: __(value) })),
)
const propertyCriteria = computed(
  () =>
    inventoryLabel.value !== 'International' ||
    props.modelValue.internationalType === 'Real Estate',
)
const propertyCountry = computed(() =>
  inventoryLabel.value === 'International' && propertyCriteria.value
    ? props.modelValue.internationalCountry || ''
    : '',
)
const originalCountry = props.modelValue.internationalCountry || ''
const countryNotice = ref('')
const conflictingPlaces = computed(() => {
  if (!propertyCountry.value) return []
  // An archived or permission-filtered Destination is unknown, not evidence of
  // a mismatch. Keep it for the authoritative check on the server.
  const known = new Map(options.value.destinations.map((row) => [row.name, row.country]))
  return destinations.value.filter((name) => known.get(name) && known.get(name) !== propertyCountry.value)
})
const countryConflict = computed(() => conflictingPlaces.value.length
  ? __('Choose destinations in the selected country. Check: {0}', [conflictingPlaces.value.join(', ')])
  : '')
const withSaved = (items, names) => [
  ...items,
  ...names
    .filter((name) => !items.some((item) => item.value === name))
    .map((name) => ({ value: name, label: name, badge: __('Saved choice') })),
]
const categoryOptions = computed(() =>
  withSaved(
    options.value.categories.map((item) => ({
      value: item.name,
      label: item.name,
    })),
    categories.value,
  ),
)
const destinationOptions = computed(() =>
  withSaved(
    options.value.destinations
      .filter(
        (item) =>
          inventoryLabel.value !== 'International' ||
          !props.modelValue.internationalCountry ||
          item.country === props.modelValue.internationalCountry,
      )
      .map((item) => ({
        value: item.name,
        label: item.name,
        badge: item.destination_code,
        description: item.country,
      })),
    destinations.value,
  ),
)
const typesFor = (category) =>
  withSaved(
    options.value.types
      .filter((item) => item.unit_category === category)
      .map((item) => ({ value: item.name, label: item.name })),
    typeChoices.value
      .filter((row) => row.unit_category === category && row.unit_type)
      .map((row) => row.unit_type),
  )
const selectedChildren = (destination, key) => [
  ...new Set(
    placeChoices.value
      .filter((row) => row.destination === destination && row[key])
      .map((row) => row[key]),
  ),
]
const developersFor = (destination) =>
  withSaved(
    options.value.developers
      .filter((item) => item.destination === destination)
      .map((item) => ({ value: item.name, label: item.name })),
    selectedChildren(destination, 'developer'),
  )
function projectsFor(destination) {
  const branches = placeChoices.value.filter(
    (row) => row.destination === destination,
  )
  return options.value.projects.filter(
    (project) =>
      project.destination === destination &&
      branches.some(
        (row) => !row.developer || row.developer === project.developer,
      ),
  )
}
const projectOptionsFor = (destination) =>
  withSaved(
    projectsFor(destination).map((item) => ({
      value: item.name,
      label: item.name,
      badge: item.record_type,
      description:
        item.record_type === 'Phase' ? item.parent_compound : item.developer,
    })),
    selectedChildren(destination, 'project'),
  )
const finishingOptions = computed(() => [
  { value: '', label: __('Any') },
  ...withSaved(
    props.finishingTypes.map((value) => ({ value, label: __(value) })),
    props.modelValue.preferredFinishing
      ? [props.modelValue.preferredFinishing]
      : [],
  ),
])
const bedOptions = computed(() =>
  [
    { value: '', label: __('Any') },
    ...[0, 1, 2, 3, 4, 5].map((value) => ({
      value: String(value),
      label: `${value}+`,
    })),
    ...(!['', null, undefined].includes(props.modelValue.minBeds) &&
    Number(props.modelValue.minBeds) > 5
      ? [
          {
            value: String(props.modelValue.minBeds),
            label: `${props.modelValue.minBeds}+`,
          },
        ]
      : []),
  ].map((item) => ({
    ...item,
    value:
      item.value !== '' && typeof props.modelValue.minBeds === 'number'
        ? Number(item.value)
        : item.value,
  })),
)
const nannyOptions = [
  { value: 'Any', label: __('Any') },
  { value: 'Required', label: __('Required') },
]
const update = (patch) => {
  if (!props.readOnly)
    emit('update:modelValue', { ...props.modelValue, ...patch })
}
function changeDeal(dealType) {
  if (props.locked || props.readOnly) return
  marketTouched = true
  update({
    dealType,
    interestCategory:
      dealType === 'Rent'
        ? 'Resale'
        : props.modelValue.interestCategory === 'International'
          ? 'International'
          : 'Resale',
    inventorySearchScope:
      dealType === 'Rent' ? 'Resale' : policy.value.market?.buy_scope || 'Both',
  })
}
function changeInventory(value) {
  if (props.locked || props.readOnly) return
  marketTouched = true
  update({
    interestCategory: value === 'International' ? 'International' : 'Resale',
    inventorySearchScope:
      value === 'International'
        ? 'International'
        : policy.value.market?.buy_scope || 'Both',
    dealType: value === 'Rent' ? 'Rent' : 'Buy',
  })
}
const pendingCategories = new Set()
function changeCategories(values) {
  for (const category of values)
    if (!props.persisted && !categories.value.includes(category))
      pendingCategories.add(category)
  for (const category of pendingCategories)
    if (!values.includes(category)) pendingCategories.delete(category)
  update({ typeChoices: setBuyerCategories(typeChoices.value, values) })
}
function changeTypes(category, values) {
  pendingCategories.delete(category)
  update({ typeChoices: setBuyerTypes(typeChoices.value, category, values) })
}
const hasBroadType = (category) =>
  typeChoices.value.some(
    (row) => row.unit_category === category && !row.unit_type,
  )
function toggleBroadType(category) {
  pendingCategories.delete(category)
  const specific = typeChoices.value.some(
    (row) => row.unit_category === category && row.unit_type,
  )
  update({
    typeChoices:
      hasBroadType(category) && specific
        ? typeChoices.value.filter(
            (row) => row.unit_category !== category || row.unit_type,
          )
        : addTypeChoice(
            typeChoices.value,
            { unit_category: category, unit_type: '' },
            true,
          ),
  })
}
function changeDestinations(values) {
  countryNotice.value = ''
  update({ placeChoices: setBuyerDestinations(placeChoices.value, values) })
}
watch(propertyCountry, () => { countryNotice.value = '' })
watch(conflictingPlaces, (places) => {
  if (!places.length || props.readOnly || props.locked ||
      (props.persisted && propertyCountry.value === originalCountry)) return
  changeDestinations(destinations.value.filter((name) => !places.includes(name)))
  countryNotice.value = __('Removed destinations outside the selected country: {0}', [places.join(', ')])
})
function changeDevelopers(destination, values) {
  update({
    placeChoices: setBuyerDevelopers(placeChoices.value, destination, values),
  })
}
function changeProjects(destination, values) {
  update({
    placeChoices: setBuyerProjects(
      placeChoices.value,
      destination,
      values,
      options.value.projects,
    ),
  })
}
const hasBroadPlace = (destination) =>
  placeChoices.value.some(
    (row) => row.destination === destination && !row.developer && !row.project,
  )
const hasBroadDeveloper = (destination, developer) =>
  placeChoices.value.some(
    (row) =>
      row.destination === destination &&
      row.developer === developer &&
      !row.project,
  )
function toggleBroadPlace(destination) {
  const specific = placeChoices.value.some(
    (row) => row.destination === destination && (row.developer || row.project),
  )
  update({
    placeChoices:
      hasBroadPlace(destination) && specific
        ? placeChoices.value.filter(
            (row) =>
              row.destination !== destination || row.developer || row.project,
          )
        : addPlaceChoice(
            placeChoices.value,
            { destination, developer: '', project: '' },
            true,
          ),
  })
}
function toggleBroadDeveloper(destination, developer) {
  const specific = placeChoices.value.some(
    (row) =>
      row.destination === destination &&
      row.developer === developer &&
      row.project,
  )
  update({
    placeChoices:
      hasBroadDeveloper(destination, developer) && specific
        ? placeChoices.value.filter(
            (row) =>
              row.destination !== destination ||
              row.developer !== developer ||
              row.project,
          )
        : addPlaceChoice(
            placeChoices.value,
            { destination, developer, project: '' },
            true,
          ),
  })
}
function removePlace(index) {
  update({ placeChoices: placeChoices.value.filter((_, i) => i !== index) })
}
const load = latestChoiceLoader(call)
let version = 0
async function loadOptions() {
  const request = ++version
  loading.value = true
  error.value = ''
  options.value = emptyOptions()
  try {
    const result = await load({
      destinations: destinations.value,
      developers: [],
      unit_categories: categories.value,
    })
    if (!result || request !== version) return
    options.value = Object.fromEntries(
      Object.keys(emptyOptions()).map((key) => [
        key,
        Array.isArray(result[key]) ? result[key] : [],
      ]),
    )
    // Only an explicit fresh parent click may auto-select its sole valid child.
    // Never narrow optional geography: a lone developer is not proof that
    // standalone properties do not exist in this Destination.
    let rows = typeChoices.value
    for (const category of pendingCategories) {
      const types = options.value.types.filter(
        (item) => item.unit_category === category,
      )
      if (
        categories.value.includes(category) &&
        types.length === 1 &&
        field('unit_type').mode !== 'Hidden'
      )
        rows = setBuyerTypes(rows, category, [types[0].name])
    }
    pendingCategories.clear()
    if (JSON.stringify(rows) !== JSON.stringify(typeChoices.value))
      update({ typeChoices: rows })
  } catch (err) {
    if (request === version)
      error.value =
        err.messages?.[0] ||
        err.message ||
        __('Could not load linked choices. Your selections are retained.')
  } finally {
    if (request === version) loading.value = false
  }
}
watch(
  () => JSON.stringify([destinations.value, categories.value]),
  loadOptions,
  { immediate: true },
)
watch(() => JSON.stringify(buyerPolicyParams(props.modelValue)), loadPolicy, {
  immediate: true,
})
onBeforeUnmount(() => {
  policyVersion += 1
  version += 1
})
</script>

<style scoped>
.criteria-label {
  @apply flex flex-col gap-1 text-xs font-medium text-ink-gray-6;
}
.criteria-input {
  @apply h-10 min-w-0 rounded-lg border border-outline-gray-2 bg-surface-white px-3 text-sm text-ink-gray-8 focus:border-[--outline-blue-2] focus:outline-none focus:ring-2 focus:ring-[--outline-blue-1];
}
.branch-panel {
  @apply min-w-0 rounded-xl border border-outline-gray-2 bg-surface-gray-1 p-3;
}
.broad-choice {
  @apply mt-2 rounded-md px-1 py-1 text-xs text-ink-blue-3 underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[--outline-blue-2] disabled:opacity-50;
}
.choice-chip {
  @apply rounded-full border border-[--outline-blue-1] bg-surface-blue-1 px-3 py-1.5 text-xs text-ink-blue-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[--outline-blue-2] disabled:opacity-50;
}
.criteria-enter-active,
.criteria-leave-active,
.criteria-move {
  transition:
    opacity 180ms,
    transform 180ms;
}
.criteria-enter-from,
.criteria-leave-to {
  opacity: 0;
  transform: translateY(6px);
}
@media (prefers-reduced-motion: reduce) {
  .criteria-enter-active,
  .criteria-leave-active,
  .criteria-move {
    transition: none;
    transform: none;
  }
}
</style>
