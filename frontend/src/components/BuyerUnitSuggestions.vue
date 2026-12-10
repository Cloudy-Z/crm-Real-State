<template>
  <section
    v-if="interest.workflow_status === 'Requested' && interest.is_active"
    class="mb-4 rounded-lg border border-outline-blue-1 bg-surface-blue-1 p-3"
  >
    <div class="flex items-start justify-between gap-3">
      <div>
        <p class="text-sm font-medium text-ink-blue-3">
          {{ __('Internal Unit Suggestions') }}
        </p>
        <p class="mt-1 text-xs text-ink-gray-6">
          {{
            __(
              'Suggestions are not offers or linked Units. Review in Match Requested Unit; only final Submit can fulfill this request.',
            )
          }}
        </p>
      </div>
      <Button
        type="button"
        :label="__('Refresh')"
        :loading="loading"
        @click="loadSuggestions"
      />
    </div>
    <p v-if="error" role="alert" class="mt-2 text-xs text-ink-red-3">
      {{ error }}
    </p>
    <p
      v-else-if="!loading && !suggestions.length"
      class="mt-2 text-xs text-ink-gray-6"
    >
      {{ __('No current suggestions. Manual Smart Match remains available.') }}
    </p>
    <div
      v-for="suggestion in suggestions"
      :key="`${suggestion.interest}-${suggestion.unit}`"
      class="mt-3 rounded border border-outline-gray-2 bg-surface-white p-3"
    >
      <div class="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          class="text-sm font-medium text-ink-blue-3 underline"
          @click="$emit('open-unit', suggestion.unit)"
        >
          {{ suggestion.unit_number || suggestion.unit }}
        </button>
        <span class="text-xs">{{ suggestion.score }}%</span>
        <Button
          type="button"
          :label="__('Review in guided action')"
          :disabled="!canReview"
          @click="$emit('select', suggestion)"
        />
      </div>
      <p
        v-for="reason in suggestion.reasons || []"
        :key="`reason-${reason}`"
        class="mt-1 text-xs text-ink-green-3"
      >
        {{ reason }}
      </p>
      <p
        v-for="gap in suggestion.gaps || []"
        :key="`gap-${gap}`"
        class="mt-1 text-xs text-ink-amber-3"
      >
        {{ gap }}
      </p>
    </div>
  </section>
</template>

<script setup>
import { Button, call } from 'frappe-ui'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
const props = defineProps({
  leadId: { type: String, default: '' },
  interest: { type: Object, required: true },
  reviewInAction: { type: Boolean, default: false },
})
defineEmits(['select', 'open-unit'])
const loading = ref(false)
const error = ref('')
const suggestions = ref([])
const canReview = computed(
  () =>
    props.reviewInAction ||
    (!props.interest.current_action &&
      (props.interest.allowed_actions || []).some(
        (action) =>
          action.action_type === 'Add Interest' &&
          action.purpose === 'Match Requested Unit',
      )),
)
let version = 0
async function loadSuggestions() {
  const request = ++version
  suggestions.value = []
  if (
    !props.leadId ||
    props.interest.workflow_status !== 'Requested' ||
    !props.interest.is_active
  )
    return
  loading.value = true
  error.value = ''
  try {
    const result = await call(
      'real_estate_crm_customs.reverse_matching.get_suggestions',
      { lead: props.leadId, interest: props.interest.name },
    )
    if (request !== version) return
    suggestions.value = (Array.isArray(result) ? result : []).filter(
      (item) => item.interest === props.interest.name && item.unit,
    )
  } catch (err) {
    if (request === version)
      error.value =
        err.messages?.[0] ||
        err.message ||
        __('Could not load suggestions. Manual Smart Match is still available.')
  } finally {
    if (request === version) loading.value = false
  }
}
watch(
  () => [
    props.leadId,
    props.interest.name,
    props.interest.workflow_status,
    props.interest.modified,
  ],
  loadSuggestions,
  { immediate: true },
)
onBeforeUnmount(() => {
  version += 1
})
</script>
