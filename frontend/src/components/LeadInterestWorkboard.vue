<template>
  <div class="space-y-4">
    <div v-if="rows.length" class="flex flex-wrap gap-2 text-xs font-medium">
      <span class="rounded bg-surface-gray-2 px-2 py-1">{{ __('Open interests') }}: {{ totals.open }}</span>
      <span v-if="totals.matched" class="rounded bg-surface-blue-1 px-2 py-1 text-ink-blue-3">{{ __('Matched · offer pending') }}: {{ totals.matched }}</span>
      <span v-if="totals.sent" class="rounded bg-surface-gray-2 px-2 py-1">{{ __('Awaiting feedback') }}: {{ totals.sent }}</span>
      <span v-if="totals.won" class="rounded bg-surface-green-1 px-2 py-1 text-ink-green-3">{{ __('Signed deals') }}: {{ totals.won }}</span>
    </div>
    <div
      v-for="interest in rows"
      :key="interest.name"
      class="rounded-xl border border-outline-gray-2 bg-surface-white p-4"
    >
      <div
        class="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between"
      >
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-2">
            <h4 class="truncate font-semibold text-ink-gray-9">
              {{ interest.label }}
            </h4>
            <span
              class="rounded-full px-2.5 py-1 text-xs font-semibold"
              :class="statusClass(interest.workflow_status)"
            >
              {{ __(interest.workflow_status || 'Unknown') }}
            </span>
            <span
              v-if="interest.record_type !== 'Inventory Unit'"
              class="rounded-full bg-surface-amber-1 px-2.5 py-1 text-xs text-ink-amber-3"
            >
              {{ __(interest.record_type || 'Request') }}
            </span>
          </div>
          <p class="mt-1 text-xs text-ink-gray-5">
            {{ interest.name }}
            <template v-if="interest.unit">
              ·
              <button
                type="button"
                class="font-medium text-ink-blue-3 hover:underline"
                @click="$emit('open-unit', interest.unit)"
              >
                {{ interest.unit }}
              </button>
            </template>
          </p>
        </div>

        <div class="flex flex-wrap gap-2">
          <template v-if="interest.is_active && interest.current_action">
            <Button
              type="button"
              :label="currentActionLabel(interest.current_action)"
              variant="solid"
              @click="$emit('execute-action', interest.current_action)"
            />
            <Button
              type="button"
              :label="__('Cancel Action')"
              variant="subtle"
              @click="$emit('cancel-action', interest.current_action)"
            />
          </template>
          <template v-else-if="interest.is_active">
            <Button
              v-for="action in interest.allowed_actions || []"
              :key="`${interest.name}-${action.action_type}-${action.purpose}`"
              type="button"
              :label="action.label"
              :variant="
                action.action_type === 'Offer Decision' ? 'solid' : 'subtle'
              "
              @click="$emit('plan-action', action)"
            />
          </template>
          <Button
            v-if="
              interest.workflow_status === 'Requested' &&
              !interest.current_action
            "
            type="button"
            :label="__('Edit Requirements')"
            variant="subtle"
            @click="$emit('edit', interest)"
          />
          <Button
            v-if="interest.is_active && !interest.deletion_request_status"
            type="button"
            :label="__('Request Deletion')"
            variant="subtle"
            @click="$emit('request-delete', interest)"
          />
          <template
            v-if="
              canReview &&
              interest.is_active &&
              interest.deletion_request_status === 'Pending Manager Approval'
            "
          >
            <Button
              type="button"
              :label="__('Approve Deletion')"
              variant="subtle"
              @click="$emit('review', interest, 'Approve')"
            />
            <Button
              type="button"
              :label="__('Reject Deletion')"
              variant="subtle"
              @click="$emit('review', interest, 'Reject')"
            />
          </template>
        </div>
      </div>

      <div class="mt-4 grid gap-3 text-sm md:grid-cols-2 xl:grid-cols-4">
        <Fact
          :label="__('Inventory Type')"
          :value="buyerInventoryLabel(interest)"
        />
        <Fact
          :label="__('Unit / Request')"
          :value="
            interest.unit || interest.request_notes || __('Requested Unit')
          "
        />
        <Fact
          :label="__('Requested Destination')"
          :value="choiceLabels(interest).places || interest.requested_area"
        />
        <Fact
          :label="__('Requested Type')"
          :value="choiceLabels(interest).types"
        />
        <Fact :label="__('Category')" :value="interest.deal_type || 'Buy'" />
        <Fact
          v-if="interest.deal_type === 'Rent'"
          :label="__('Maximum Monthly Rent')"
          :value="
            formatPrice(
              requirementAmount(interest, 'requested_rent_budget'),
              interest.budget_currency,
            )
          "
        />
        <template v-else>
          <Fact
            :label="__('Requested Budget')"
            :value="
              formatPrice(
                requirementAmount(interest, 'requested_budget'),
                interest.budget_currency,
              )
            "
          />
          <Fact
            :label="__('Down Payment Budget')"
            :value="
              formatPrice(
                requirementAmount(interest, 'requested_down_payment_budget'),
                interest.budget_currency,
              )
            "
          />
          <Fact
            :label="__('Monthly Installment Budget / month')"
            :value="
              formatPrice(
                requirementAmount(
                  interest,
                  'requested_monthly_installment_budget',
                ),
                interest.budget_currency,
              )
            "
          />
        </template>
        <Fact
          :label="__('Minimum Beds')"
          :value="interest.min_beds ?? interest.requested_min_beds ?? '—'"
        />
        <Fact
          :label="__('Nanny')"
          :value="interest.nanny || interest.requested_nanny || 'Any'"
        />
        <Fact
          :label="__('Delivery Deadline')"
          :value="formatDeliveryMonth(interest.requested_delivery_date)"
        />
        <Fact :label="__('Compound')" :value="interest.requested_project" />
        <Fact :label="__('Developer')" :value="interest.requested_developer" />
        <Fact
          :label="__('Finishing')"
          :value="interest.requested_finishing_type"
        />
      </div>

      <BuyerUnitSuggestions
        v-if="
          leadId &&
          interest.workflow_status === 'Requested' &&
          interest.is_active
        "
        class="mt-4"
        :lead-id="leadId"
        :interest="interest"
        @select="reviewSuggestion(interest, $event)"
        @open-unit="$emit('open-unit', $event)"
      />
      <p
        v-if="interest.workflow_status === 'Closing'"
        class="mt-4 rounded-lg bg-surface-amber-1 p-3 text-sm text-ink-amber-3"
      >
        {{
          __(
            'Contract signing is in progress. The Unit is reserved; this deal is not Closed Won yet.',
          )
        }}
      </p>
      <div
        v-if="interest.workflow_status === 'Closed Won'"
        class="mt-4 rounded-lg bg-surface-green-1 p-3 text-sm text-ink-green-3"
      >
        <p class="font-semibold">{{ __('Signed deal — Closed Won') }}</p>
        <p>{{ __('Contract Reference') }}: {{ interest.contract_reference }}</p>
        <p>{{ __('Signed Date') }}: {{ interest.contract_signed_date }}</p>
        <p class="text-xs">
          {{ __('Recorded by') }}: {{ interest.contract_recorded_by }} ·
          {{ interest.closed_won_at }}
        </p>
        <a
          v-if="safeContractUrl(interest.signed_contract)"
          :href="safeContractUrl(interest.signed_contract)"
          target="_blank"
          rel="noopener noreferrer"
          class="mt-2 inline-block font-medium underline"
          >{{ __('Open signed contract') }}</a
        >
      </div>

      <div
        v-if="interest.current_action"
        class="mt-4 rounded-lg border border-outline-blue-1 bg-surface-blue-1 p-3"
      >
        <p class="text-sm font-medium text-ink-blue-3">
          {{ __('Current Action') }}:
          {{ __(interest.current_action.action_type) }} —
          {{ __(interest.current_action.purpose || '') }}
        </p>
        <p class="mt-1 text-xs text-ink-gray-6">
          {{ __(interest.current_action.workflow_status) }} ·
          {{ interest.current_action.scheduled_start || __('No date') }}
        </p>
      </div>

      <details v-if="interest.transitions?.length" class="mt-4">
        <summary class="cursor-pointer text-sm font-medium text-ink-gray-7">
          {{ __('Recent Interest History') }}
        </summary>
        <div class="mt-2 space-y-2">
          <div
            v-for="(transition, index) in interest.transitions"
            :key="`${interest.name}-${index}`"
            class="flex flex-col gap-1 rounded-lg bg-surface-gray-1 px-3 py-2 text-xs text-ink-gray-6 md:flex-row md:items-center md:justify-between"
          >
            <span>
              {{ transition.from_status || __('Created') }} →
              <strong>{{ transition.to_status }}</strong>
              <template v-if="transition.outcome">
                · {{ transition.outcome }}
              </template>
            </span>
            <span>{{ transition.transitioned_on }}</span>
          </div>
        </div>
      </details>
    </div>
  </div>
</template>

<script setup>
import { formatDeliveryMonth } from '@/utils/deliveryMonth'
import BuyerUnitSuggestions from '@/components/BuyerUnitSuggestions.vue'
import {
  buyerInventoryLabel,
  choiceLabels,
  suggestionReviewAction,
} from '@/utils/buyerCriteria'
import {
  formatCurrencyAmount,
  requirementAmount,
} from '@/utils/interestWorkflow'
import { Button } from 'frappe-ui'
import { computed, defineComponent, h } from 'vue'

const props = defineProps({
  rows: { type: Array, default: () => [] },
  leadId: { type: String, default: '' },
  canReview: { type: Boolean, default: false },
})

// Count only readable rows returned by the scoped workboard.
const totals = computed(() => {
  const counts = { open: 0, matched: 0, sent: 0, won: 0 }
  for (const row of props.rows) {
    if (Number(row.is_active)) {
      counts.open++
      if (row.workflow_status === 'Matched') counts.matched++
      if (['Offer Sent', 'Offer Viewed'].includes(row.workflow_status)) counts.sent++
    } else if (row.workflow_status === 'Closed Won' && row.contract_reference && row.contract_signed_date && row.contract_recorded_by && row.closed_won_at) counts.won++
  }
  return counts
})

const emit = defineEmits([
  'execute-action',
  'plan-action',
  'cancel-action',
  'edit',
  'request-delete',
  'review',
  'open-unit',
])

const Fact = defineComponent({
  props: {
    label: { type: String, required: true },
    value: { type: [String, Number], default: '' },
  },
  setup(factProps) {
    return () =>
      h('div', { class: 'rounded-lg bg-surface-gray-1 px-3 py-2' }, [
        h('p', { class: 'text-xs text-ink-gray-5' }, factProps.label),
        h(
          'p',
          { class: 'mt-1 break-words font-medium text-ink-gray-8' },
          factProps.value === null ||
            factProps.value === undefined ||
            factProps.value === ''
            ? __('—')
            : factProps.value,
        ),
      ])
  },
})

function reviewSuggestion(interest, suggestion) {
  const action = suggestionReviewAction(interest, suggestion)
  if (action) emit('plan-action', action)
}

function currentActionLabel(action) {
  if (action.workflow_status === 'In Progress')
    return __('Record {0} Result', [__(action.action_type)])
  return __('Do {0} Now', [__(action.action_type)])
}

function statusClass(status) {
  if (['Closed Won', 'Shown - Interested', 'Fulfilled'].includes(status))
    return 'bg-surface-green-1 text-ink-green-3'
  if (status === 'Closing') return 'bg-surface-amber-1 text-ink-amber-3'
  if (['Offer Accepted', 'Negotiating', 'Showing Scheduled'].includes(status))
    return 'bg-surface-blue-1 text-ink-blue-3'
  if (['Offer Sent', 'Offer Viewed'].includes(status))
    return 'bg-surface-blue-1 text-ink-blue-3'
  if (['Rejected', 'Superseded', 'Cancelled'].includes(status))
    return 'bg-surface-red-1 text-ink-red-3'
  if (status === 'Requested') return 'bg-surface-amber-1 text-ink-amber-3'
  return 'bg-surface-gray-2 text-ink-gray-7'
}

function formatPrice(value, currency) {
  return formatCurrencyAmount(value, currency)
}

function safeContractUrl(value) {
  return typeof value === 'string' &&
    (/^\/(?:private\/)?files\//.test(value) || /^https:\/\//.test(value))
    ? value
    : null
}
</script>
