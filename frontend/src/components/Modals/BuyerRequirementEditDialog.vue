<template>
  <Dialog
    v-model="show"
    :options="{ title: __('Edit Buyer Requirements'), size: '4xl' }"
  >
    <template #body-content>
      <form class="space-y-4" @submit.prevent="save">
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
          <label class="edit-label"
            >{{ __('International Category')
            }}<select
              v-model="draft.internationalType"
              class="edit-input"
              required
            >
              <option value="">{{ __('Select') }}</option>
              <option
                v-for="kind in ['Stocks', 'Charity Work', 'Real Estate']"
                :key="kind"
                :value="kind"
              >
                {{ __(kind) }}
              </option>
            </select></label
          >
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
          <label
            v-if="
              draft.dealType !== 'Rent' &&
              draft.interestCategory !== 'International'
            "
            class="edit-label"
            >{{ __('Saved inventory scope — explicit amendment')
            }}<select v-model="draft.inventorySearchScope" class="edit-input">
              <option
                v-for="scope in INVENTORY_SEARCH_SCOPES"
                :key="scope"
                :value="scope"
              >
                {{ __(scope) }}
              </option>
            </select></label
          >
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
          <Button type="button" :label="__('Cancel')" @click="show = false" />
          <Button
            type="submit"
            :label="__('Save Requirements')"
            variant="solid"
            :loading="saving"
          />
        </div>
      </form>
    </template>
  </Dialog>
</template>

<script setup>
import { isDeliveryMonth } from '@/utils/deliveryMonth'
import BuyerRequirementCriteria from '@/components/BuyerRequirementCriteria.vue'
import CurrencyBudgetInput from '@/components/Controls/CurrencyBudgetInput.vue'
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
  Object.assign(draft, values)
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
  if (saving.value) return
  error.value = ''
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
  if (draft.typeChoices.some((row) => !row.unit_category)) {
    error.value = __('Resolve each type to its canonical Unit Category.')
    return
  }
  if (draft.minBeds !== '' && normalizeMinBeds(draft.minBeds) === null) {
    error.value = __('Minimum beds must be a whole number, zero or greater.')
    return
  }
  if (
    draft.preferredDeliveryDate &&
    !isDeliveryMonth(draft.preferredDeliveryDate)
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
    !isValidCurrencyAmount(amounts[0], { required: requiredBudget }) ||
    amounts.some((amount) => !isValidCurrencyAmount(amount))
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
          ...buildInterestCriteriaPayload(draft),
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
