<template>
  <Dialog
    v-model="show"
    :options="{ title: __('Edit Buyer Requirements'), size: '4xl' }"
  >
    <template #body-content>
      <form class="space-y-4" @submit.prevent="save">
        <fieldset :disabled="saving" class="min-w-0 space-y-4">
        <p class="text-xs text-ink-gray-6">
          {{
            __(
              'Editing an unlocked Requested Interest only. Changes are saved together; no inventory is linked or offer sent.',
            )
          }}
        </p>
        <BuyerRequirementCriteria
          ref="buyerCriteria"
          persisted
          :model-value="draft"
          locked
          :legacy-category="
            interest?.interest_category === 'Brokerage Request'
              ? 'Brokerage Request'
              : ''
          "
          @update:model-value="applyCriteria"
        />
        <div
          v-if="draft.interestCategory === 'International'"
          class="grid gap-3 md:grid-cols-2"
        >
          <PropertyChoice v-model="draft.internationalType" widget="pills" :label="__('International Category')" :options="['Stocks', 'Charity Work', 'Real Estate'].map((value) => ({ value, label: __(value) }))" />
          <LinkControl
            v-model="draft.internationalCountry"
            doctype="Country"
            :label="__('Country (required)')"
          />
          <label class="edit-label md:col-span-2"
            >{{ __('International Details')
            }}<textarea
              v-model="draft.internationalDetails"
              class="edit-input h-auto"
              rows="3"
            />
          </label>
        </div>
        <div v-if="propertyCriteria" class="grid gap-3 md:grid-cols-2">
          <CurrencyBudgetInput
            v-if="draft.dealType === 'Rent'"
            v-model="draft.rentBudget"
            :label="__('Maximum Monthly Rent')"
            :currency="draft.budgetCurrency"
          />
          <template v-else>
            <CurrencyBudgetInput
              v-model="draft.buyerBudget"
              :label="__('Maximum Total Budget')"
              :currency="draft.budgetCurrency"
            />
            <CurrencyBudgetInput
              v-model="draft.downPaymentBudget"
              :label="__('Maximum Down Payment')"
              :currency="draft.budgetCurrency"
            />
            <CurrencyBudgetInput
              v-model="draft.monthlyInstallmentBudget"
              :label="__('Maximum Monthly Installment')"
              :currency="draft.budgetCurrency"
            />
          </template>
          <LinkControl
            v-model="draft.budgetCurrency"
            doctype="Currency"
            :label="__('Budget Currency')"
          />
          <PropertyChoice
            v-if="
              draft.dealType !== 'Rent' &&
              draft.interestCategory !== 'International'
            "
            v-model="draft.inventorySearchScope"
            widget="segmented"
            :label="__('Saved inventory scope — explicit amendment')"
            :options="INVENTORY_SEARCH_SCOPES.map((value) => ({ value, label: __(value) }))"
          />
        </div>
        <label class="edit-label"
          >{{ __('Optional request details')
          }}<textarea
            v-model="draft.requestNotes"
            class="edit-input h-auto"
            rows="3"
          />
        </label>
        <p v-if="error" role="alert" class="text-sm text-ink-red-3">
          {{ error }}
        </p>
        <div class="flex justify-end gap-2">
          <Button type="button" :label="__('Cancel')" :disabled="saving" @click="show = false" />
          <Button
            type="submit"
            :label="__('Save Requirements')"
            variant="solid"
            :loading="saving"
            :disabled="saving"
          />
        </div>
        </fieldset>
      </form>
    </template>
  </Dialog>
</template>

<script setup>
import { isDeliveryMonth } from '@/utils/deliveryMonth'
import BuyerRequirementCriteria from '@/components/BuyerRequirementCriteria.vue'
import CurrencyBudgetInput from '@/components/Controls/CurrencyBudgetInput.vue'
import PropertyChoice from '@/components/Controls/PropertyChoice.vue'
import LinkControl from '@/components/Controls/Link.vue'
import {
  buildInterestCriteriaPayload,
  INVENTORY_SEARCH_SCOPES,
  isPropertyRequirement,
  isValidCurrencyAmount,
  requestSnapshot,
  scopeForCategory,
} from '@/utils/interestWorkflow'
import { normalizeMinBeds } from '@/utils/buyerCriteria'
import { Button, Dialog, call } from 'frappe-ui'
import { computed, reactive, ref, watch } from 'vue'
const props = defineProps({
  leadId: { type: String, required: true },
  interest: { type: Object, default: null },
})
const emit = defineEmits(['saved'])
const show = defineModel({ type: Boolean, default: false })
const draft = reactive({ typeChoices: [], placeChoices: [] })
const buyerCriteria = ref(null)
const saving = ref(false)
const error = ref('')
const propertyCriteria = computed(() =>
  isPropertyRequirement(draft.interestCategory, draft.internationalType),
)
function applyCriteria(values) {
  if (!saving.value) Object.assign(draft, values)
}
watch(
  show,
  (value) => {
    if (!value || !props.interest) return
    const source = props.interest
    const snapshot = requestSnapshot(source)
    Object.assign(draft, snapshot, {
      interestCategory: source.interest_category,
      inventorySearchScope: scopeForCategory(
        source.interest_category,
        snapshot.inventorySearchScope,
        snapshot.dealType,
      ),
      internationalType: source.international_type || '',
      internationalCountry: source.international_country || '',
      internationalDetails: source.international_details || '',
      requestNotes: source.request_notes || '',
    })
    error.value = ''
  },
  { immediate: true },
)
async function save() {
  if (saving.value || !show.value) return
  error.value = ''
  const criteria = buyerCriteria.value?.criteriaDraft() || draft
  if (
    !props.interest ||
    props.interest.workflow_status !== 'Requested' ||
    props.interest.current_action ||
    props.interest.deletion_request_status === 'Pending Manager Approval'
  ) {
    error.value = __('Only an unlocked Requested Interest can be edited.')
    return
  }
  if (
    propertyCriteria.value &&
    (!draft.placeChoices.length ||
      draft.placeChoices.some((row) => !row.destination))
  ) {
    error.value = __('Choose at least one linked Destination.')
    return
  }
  if (propertyCriteria.value && draft.typeChoices.some((row) => !row.unit_category)) {
    error.value = __('Resolve each type to its canonical Unit Category.')
    return
  }
  if (propertyCriteria.value && criteria.minBeds !== '' && criteria.minBeds !== null && criteria.minBeds !== undefined && normalizeMinBeds(criteria.minBeds) === null) {
    error.value = __('Minimum beds must be a whole number, zero or greater.')
    return
  }
  if (
    propertyCriteria.value && criteria.preferredDeliveryDate &&
    !isDeliveryMonth(criteria.preferredDeliveryDate)
  ) {
    error.value = __('Select a valid delivery month (YYYY-MM).')
    return
  }
  const amounts =
    draft.dealType === 'Rent'
      ? [draft.rentBudget]
      : [
          draft.buyerBudget,
          draft.downPaymentBudget,
          draft.monthlyInstallmentBudget,
        ]
  const requiredBudget = ['Resale', 'Primary'].includes(
    props.interest.interest_category,
  )
  if (
    propertyCriteria.value && (
    !isValidCurrencyAmount(amounts[0], { required: requiredBudget }) ||
    amounts.some((amount) => !isValidCurrencyAmount(amount))
    )
  ) {
    error.value = __('Budgets must be zero or positive amounts.')
    return
  }
  if (
    draft.interestCategory === 'International' &&
    (!draft.internationalType || !draft.internationalCountry)
  ) {
    error.value = __('International category and country are required.')
    return
  }
  if (propertyCriteria.value) {
    const policyError =
      buyerCriteria.value?.validateForSave() ||
      (!buyerCriteria.value
        ? __('Reload Buyer field settings before saving.')
        : '')
    if (policyError) {
      error.value = policyError
      return
    }
  }
  saving.value = true
  try {
    const result = await call(
      'real_estate_crm_customs.api.update_interest_record',
      {
        lead: props.leadId,
        row_name: props.interest.name || props.interest.interest_row_name,
        interest_data: JSON.stringify({
          ...(buyerCriteria.value?.criteriaPayload(buildInterestCriteriaPayload(criteria)) || buildInterestCriteriaPayload(criteria)),
          interest_category: props.interest.interest_category,
          request_notes: draft.requestNotes || null,
          international_type: draft.internationalType || null,
          international_country: draft.internationalCountry || null,
          international_details: draft.internationalDetails || null,
        }),
      },
    )
    emit('saved', result)
    show.value = false
  } catch (err) {
    error.value =
      err.messages?.[0] ||
      err.message ||
      __('Could not save requirements. Your draft remains open.')
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
.edit-label {
  @apply flex flex-col gap-1 text-xs font-medium text-ink-gray-6;
}
.edit-input {
  @apply h-9 rounded border border-outline-gray-2 bg-surface-white px-3 py-2 text-sm text-ink-gray-8;
}
</style>
