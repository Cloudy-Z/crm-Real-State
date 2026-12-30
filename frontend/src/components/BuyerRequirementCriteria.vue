<template>
  <fieldset :disabled="readOnly" class="min-w-0 space-y-4">
    <p
      v-if="legacyCategory"
      class="rounded bg-surface-amber-1 p-3 text-xs text-ink-amber-3"
    >
      {{ __('Historical requirement') }}: {{ legacyCategory }}.
      {{
        __(
          'Its history and saved inventory scope remain unchanged until an explicit requirements edit.',
        )
      }}
    </p>
    <label class="criteria-label">
      {{ __('Category') }} *
      <select
        :value="modelValue.dealType"
        class="criteria-input"
        :disabled="locked"
        @change="changeDeal($event.target.value)"
      >
        <option value="Buy">{{ __('Buy') }}</option>
        <option v-if="policy.market?.resale_rent !== false || modelValue.dealType === 'Rent'" value="Rent">{{ __('Rent') }}</option>
      </select>
    </label>
    <div class="grid gap-4 md:grid-cols-2">
      <div v-if="propertyCriteria" class="space-y-2 md:col-span-2">
        <LinkControl
          :model-value="''"
          doctype="Real Estate Unit Category"
          :label="__('1. Unit Category — add acceptable categories')"
          @update:model-value="addCategory"
        />
        <div class="flex flex-wrap gap-2">
          <button
            v-for="category in categories"
            :key="category"
            type="button"
            class="choice-chip"
            :aria-label="__('Remove category {0}', [category])"
            @click="removeCategory(category)"
          >
            {{ category }} ×
          </button>
        </div>
      </div>
      <label class="criteria-label md:col-span-2">
        {{ __('2. Market') }}
        <select
          :value="inventoryLabel"
          class="criteria-input"
          :disabled="locked"
          @change="changeInventory($event.target.value)"
        >
          <option
            v-for="inventory in inventoryOptions"
            :key="inventory"
            :value="inventory"
          >
            {{ __(inventory) }}
          </option>
        </select>
      </label>
      <div v-if="propertyCriteria" class="space-y-2 md:col-span-2">
        <p class="criteria-label">
          {{ __('3. Unit Type — linked alternatives') }}
        </p>
        <div
          v-for="category in categories"
          :key="category"
          class="flex flex-wrap items-center gap-2"
        >
          <span class="text-xs">{{ category }}</span>
          <select
            class="criteria-input flex-1"
            :value="''"
            :aria-label="__('Add type in {0}', [category])"
            @change="addType(category, $event)"
          >
            <option value="">
              {{ __('Add type or leave category open') }}
            </option>
            <option
              v-for="type in options.types.filter(
                (item) => item.unit_category === category,
              )"
              :key="type.name"
              :value="type.name"
            >
              {{ type.name }}
            </option>
          </select>
          <button
            type="button"
            class="text-xs underline"
            @click="addOpenCategory(category)"
          >
            {{ __('Also accept any type') }}
          </button>
        </div>
        <div class="flex flex-wrap gap-2">
          <button
            v-for="(choice, index) in typeChoices"
            :key="JSON.stringify(choice)"
            type="button"
            class="choice-chip"
            @click="removeType(index)"
          >
            {{ choice.unit_category }} /
            {{ choice.unit_type || __('Any type') }} ×
          </button>
        </div>
      </div>
      <template v-if="propertyCriteria">
        <div class="space-y-2 md:col-span-2">
          <LinkControl
            :model-value="''"
            doctype="Real Estate Destination"
            :label="
              __('4. Destination — add acceptable destinations (required)')
            "
            @update:model-value="addDestination"
          />
          <div class="flex flex-wrap gap-2">
            <button
              v-for="destination in destinations"
              :key="destination"
              type="button"
              class="choice-chip"
              @click="removePlaceParent(destination)"
            >
              {{ destination }} ×
            </button>
          </div>
        </div>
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
          <p class="criteria-label">
            {{ __(field(key).label)
            }}{{ field(key).mode === 'Required' ? ' *' : '' }}
          </p>
          <template v-if="key === 'developer' || key === 'project'">
            <div
              v-for="destination in destinations"
              :key="destination"
              class="flex flex-wrap items-center gap-2"
            >
              <span class="text-xs">{{ destination }}</span>
              <select
                :value="''"
                class="criteria-input flex-1"
                :aria-label="
                  key === 'developer'
                    ? __('Add developer in {0}', [destination])
                    : __('Add compound in {0}', [destination])
                "
                @change="
                  key === 'developer'
                    ? addDeveloper(destination, $event)
                    : addProject(destination, $event)
                "
              >
                <option value="">
                  {{
                    key === 'developer'
                      ? __('Add developer or leave destination open')
                      : __('Add Compound / Phase')
                  }}
                </option>
                <template v-if="key === 'developer'">
                  <option
                    v-for="developer in options.developers.filter(
                      (item) => item.destination === destination,
                    )"
                    :key="developer.name"
                    :value="developer.name"
                  >
                    {{ developer.name }}
                  </option>
                </template>
                <template v-else>
                  <option
                    v-for="project in projectsFor(destination)"
                    :key="project.name"
                    :value="project.name"
                  >
                    {{ project.name
                    }}{{
                      project.record_type === 'Phase'
                        ? ` (${project.parent_compound})`
                        : ''
                    }}
                  </option>
                </template>
              </select>
              <button
                v-if="key === 'developer'"
                type="button"
                class="text-xs underline"
                @click="addOpenDestination(destination)"
              >
                {{ __('Also accept anywhere here') }}
              </button>
            </div>
          </template>
          <select
            v-else-if="key === 'finishing_type'"
            :aria-label="__(field(key).label)"
            :value="modelValue.preferredFinishing"
            class="criteria-input w-full"
            @change="update({ preferredFinishing: $event.target.value })"
          >
            <option value="">{{ __('Any') }}</option>
            <option
              v-for="finishing in finishingTypes"
              :key="finishing"
              :value="finishing"
            >
              {{ __(finishing) }}
            </option>
          </select>
          <MonthPicker
            v-else-if="key === 'delivery_date'"
            :label="__(field(key).label)"
            :value="modelValue.preferredDeliveryDate"
            @change="update({ preferredDeliveryDate: $event })"
          />
          <input
            v-else-if="key === 'min_beds'"
            :aria-label="__(field(key).label)"
            type="number"
            min="0"
            step="1"
            class="criteria-input w-full"
            :value="modelValue.minBeds"
            :placeholder="__('Any; zero is allowed')"
            @input="update({ minBeds: $event.target.value })"
          />
          <select
            v-else-if="key === 'nanny'"
            :aria-label="__(field(key).label)"
            class="criteria-input w-full"
            :value="modelValue.nanny || 'Any'"
            @change="update({ nanny: $event.target.value })"
          >
            <option value="Any">{{ __('Any') }}</option>
            <option value="Required">{{ __('Required') }}</option>
          </select>
        </div>
        <div class="space-y-2 md:col-span-2" style="order: 1000">
          <div class="flex flex-wrap gap-2">
            <button
              v-for="(choice, index) in placeChoices"
              :key="JSON.stringify(choice)"
              type="button"
              class="choice-chip"
              @click="removePlace(index)"
            >
              {{
                [choice.destination, choice.developer, choice.project]
                  .filter(Boolean)
                  .join(' / ')
              }}{{
                !choice.developer && !choice.project
                  ? ' / ' + __('Any place')
                  : ''
              }}
              ×
            </button>
          </div>
          <p class="text-xs text-ink-gray-5">
            {{
              __(
                'Each chip is an OR alternative. A Compound includes its Phases; a Phase includes only itself. Use separate requirements for different types in different places.',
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
            class="text-xs underline"
            @click="update(clearHiddenBuyerDraft(modelValue, policy))"
          >
            {{
              __(
                'Explicitly clear hidden preferences for the changed classification',
              )
            }}
          </button>
        </div>
      </template>
    </div>
    <p v-if="policyLoading" class="text-xs text-ink-gray-5">
      {{ __('Loading Buyer field settings…') }}
    </p>
    <p v-if="policyError" role="alert" class="text-xs text-ink-red-3">
      {{ policyError }}
      <button type="button" class="underline" @click="loadPolicy">
        {{ __('Retry field settings') }}
      </button>
    </p>
    <p v-if="loading" class="text-xs text-ink-gray-5">
      {{ __('Loading linked choices…') }}
    </p>
    <p v-if="error" role="alert" class="text-xs text-ink-red-3">{{ error }}</p>
  </fieldset>
</template>

<script setup>
import MonthPicker from '@/components/Controls/MonthPicker.vue'
import LinkControl from '@/components/Controls/Link.vue'
import {
  addTypeChoice,
  addPlaceChoice,
  typeChoicesFrom,
  placeChoicesFrom,
  removeTypeCategory,
  removeDestination,
  buyerInventoryLabel,
  latestChoiceLoader,
  BUYER_POLICY_FIELDS,
  buyerPolicyParams,
  buyerPolicyField,
  buyerPolicyMissing,
  clearHiddenBuyerDraft,
  hiddenBuyerCriteria,
  latestBuyerPolicyLoader,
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
const visiblePolicyKeys = computed(() =>
  Object.keys(BUYER_POLICY_FIELDS)
    .filter((key) => field(key).mode !== 'Hidden')
    .sort((a, b) => field(a).position - field(b).position),
)
const policyLoad = latestBuyerPolicyLoader(call)
let policyVersion = 0
async function loadPolicy() {
  const request = ++policyVersion
  policyLoading.value = true
  policyReady.value = false
  policyError.value = ''
  policy.value = { fields: {}, type_settings: [] }
  try {
    const result = await policyLoad(props.modelValue)
    if (!result || request !== policyVersion) return
    policy.value = result
    if (!props.persisted && !props.readOnly && props.modelValue.dealType !== 'Rent' &&
        props.modelValue.interestCategory !== 'International') {
      const scope = result.market?.buy_scope || 'Both'
      if (props.modelValue.inventorySearchScope !== scope)
        update({ inventorySearchScope: scope })
    }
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
function validateForSave() {
  if (!propertyCriteria.value) return ''
  if (!policyReady.value || policyLoading.value || policyError.value)
    return __(
      'Reload Buyer field settings before saving. Your draft is retained.',
    )
  const missing = buyerPolicyMissing(props.modelValue, policy.value)
  return missing.length
    ? __('Complete required Buyer criteria: {0}', [
        missing.map((label) => __(label)).join(', '),
      ])
    : ''
}
defineExpose({ validateForSave, loadPolicy })

const options = ref({ types: [], developers: [], projects: [] })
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
const inventoryOptions = computed(() =>
  props.modelValue.dealType === 'Rent'
    ? ['Rent']
    : ['Domestic', 'International'],
)
const propertyCriteria = computed(
  () =>
    inventoryLabel.value !== 'International' ||
    props.modelValue.internationalType === 'Real Estate',
)
const update = (patch) => {
  if (!props.readOnly) emit('update:modelValue', { ...props.modelValue, ...patch })
}
function changeDeal(dealType) {
  update({
    dealType,
    interestCategory:
      dealType === 'Rent'
        ? 'Resale'
        : props.modelValue.interestCategory === 'International'
          ? 'International'
          : 'Resale',
    inventorySearchScope:
      dealType === 'Rent' ? 'Resale' : (policy.value.market?.buy_scope || 'Both'),
  })
}
function changeInventory(value) {
  update({
    interestCategory: value === 'International' ? 'International' : 'Resale',
    inventorySearchScope: value === 'International' ? 'International' : (policy.value.market?.buy_scope || 'Both'),
    dealType: value === 'Rent' ? 'Rent' : 'Buy',
  })
}
function addCategory(category) {
  if (category)
    update({
      typeChoices: addTypeChoice(typeChoices.value, {
        unit_category: category,
        unit_type: '',
      }),
    })
}
function addOpenCategory(category) {
  update({
    typeChoices: addTypeChoice(
      typeChoices.value,
      { unit_category: category, unit_type: '' },
      true,
    ),
  })
}
function removeCategory(category) {
  update({ typeChoices: removeTypeCategory(typeChoices.value, category) })
}
function addType(category, event) {
  if (
    !options.value.types.some(
      (item) =>
        item.name === event.target.value && item.unit_category === category,
    )
  )
    return
  update({
    typeChoices: addTypeChoice(typeChoices.value, {
      unit_category: category,
      unit_type: event.target.value,
    }),
  })
  event.target.value = ''
}
function removeType(index) {
  update({ typeChoices: typeChoices.value.filter((_, i) => i !== index) })
}
function addDestination(destination) {
  if (destination)
    update({
      placeChoices: addPlaceChoice(placeChoices.value, {
        destination,
        developer: '',
        project: '',
      }),
    })
}
function addOpenDestination(destination) {
  update({
    placeChoices: addPlaceChoice(
      placeChoices.value,
      { destination, developer: '', project: '' },
      true,
    ),
  })
}
function removePlaceParent(destination) {
  update({ placeChoices: removeDestination(placeChoices.value, destination) })
}
function removePlace(index) {
  update({ placeChoices: placeChoices.value.filter((_, i) => i !== index) })
}
function addDeveloper(destination, event) {
  if (
    !options.value.developers.some(
      (item) =>
        item.name === event.target.value && item.destination === destination,
    )
  )
    return
  const keepBroader = placeChoices.value.some(
    (row) =>
      row.destination === destination &&
      row.developer === event.target.value &&
      row.project,
  )
  update({
    placeChoices: addPlaceChoice(
      placeChoices.value,
      {
        destination,
        developer: event.target.value,
        project: '',
      },
      keepBroader,
    ),
  })
  event.target.value = ''
}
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
function addProject(destination, event) {
  const project = projectsFor(destination).find(
    (item) => item.name === event.target.value,
  )
  if (!project) return
  update({
    placeChoices: addPlaceChoice(placeChoices.value, {
      destination: project.destination,
      developer: project.developer || '',
      project: project.name,
    }),
  })
  event.target.value = ''
}
const load = latestChoiceLoader(call)
let version = 0
watch(
  () => JSON.stringify([destinations.value, categories.value]),
  async () => {
    const request = ++version
    loading.value = true
    error.value = ''
    try {
      // Fetch all accessible children for selected parents. Narrow developers per
      // branch locally, not as a global filter that could erase sibling branches.
      const result = await load({
        destinations: destinations.value,
        developers: [],
        unit_categories: categories.value,
      })
      if (result && request === version)
        options.value = {
          types: result.types || [],
          projects: result.projects || [],
          developers: result.developers || [],
        }
    } catch (err) {
      if (request === version) {
        options.value = { types: [], projects: [], developers: [] }
        error.value =
          err.messages?.[0] ||
          err.message ||
          __(
            'Could not load linked choices. Retry by changing a parent selection.',
          )
      }
    } finally {
      if (request === version) loading.value = false
    }
  },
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
  @apply h-9 min-w-0 rounded border border-outline-gray-2 bg-surface-white px-3 text-sm text-ink-gray-8;
}
.choice-chip {
  @apply rounded-full bg-surface-blue-2 px-3 py-1 text-xs text-ink-blue-3;
}
</style>
