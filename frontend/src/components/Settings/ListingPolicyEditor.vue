<template>
  <details
    class="min-w-0 rounded-lg border border-outline-gray-2 p-3"
    data-listing-policy
  >
    <summary class="cursor-pointer text-sm font-medium">
      {{ __('Website listing documents') }}
    </summary>
    <p class="mt-2 text-xs leading-relaxed text-ink-gray-6">
      {{
        __(
          'These rules apply to website publication, not saving an internal draft. Review & activate publishes them with the same revision as form and market rules. Private files and commercial eligibility are still checked by the server.',
        )
      }}
    </p>
    <fieldset :disabled="disabled" class="mt-3 min-w-0 space-y-3">
      <legend class="text-sm font-medium">
        {{ __('1. Map delivery statuses') }}
      </legend>
      <p class="text-xs text-ink-gray-6">
        {{
          __(
            'Use the derived delivery status from the active handover mode, not Availability or the contract date. A forecast is not confirmed handover.',
          )
        }}
      </p>
      <div v-for="group in mappingGroups" :key="group.key" class="space-y-2">
        <p class="text-xs font-medium">{{ __(group.label) }}</p>
        <div class="flex flex-wrap gap-2">
          <button
            v-for="status in LISTING_STATUSES"
            :key="status"
            type="button"
            :aria-label="__('{0}: {1}', [group.label, status])"
            :aria-pressed="modelValue[group.key].includes(status)"
            :disabled="disabled"
            class="rounded-full border border-outline-gray-2 px-2.5 py-1 text-xs focus:outline-none focus:ring-2 focus:ring-outline-gray-3 disabled:opacity-50"
            :class="
              modelValue[group.key].includes(status)
                ? 'bg-surface-gray-3 font-medium text-ink-gray-9'
                : 'bg-surface-modal text-ink-gray-6'
            "
            @click="toggleStatus(group.key, status)"
          >
            {{ __(status) }}
          </button>
        </div>
      </div>
      <PolicySelect
        :modelValue="modelValue.precedence"
        :label="__('When a status is in both groups')"
        :options="precedenceOptions"
        :disabled="disabled"
        @update:modelValue="patchPolicy({ precedence: $event })"
      />
      <p class="text-xs text-ink-gray-6" role="status">
        {{
          overlap.length
            ? __('Overlap: {0}. {1}', [overlap.join(', '), overlapSummary])
            : __(
                'No status overlaps. Only the selected delivery group applies.',
              )
        }}
      </p>
    </fieldset>

    <fieldset :disabled="disabled" class="mt-4 min-w-0 space-y-2">
      <legend class="text-sm font-medium">
        {{ __('2. Choose the documents') }}
      </legend>
      <p class="text-xs text-ink-gray-6">
        {{
          __(
            'Rename labels without changing document identity. Disable a rule to stop asking for it. Only new, unpublished custom documents can be removed.',
          )
        }}
      </p>
      <details
        v-for="row in modelValue.documents"
        :key="row.key"
        :data-document="row.key"
        class="min-w-0 rounded border border-outline-gray-2 p-3"
      >
        <summary class="cursor-pointer text-sm font-medium">
          {{ row.label || __('New document') }}
          <span class="ml-1 text-xs font-normal text-ink-gray-6">{{
            row.trigger === 'never'
              ? __('Disabled')
              : row.severity === 'required'
                ? __('Required for website')
                : __('Warning')
          }}</span>
        </summary>
        <div class="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <FormControl
            :modelValue="row.label"
            :label="__('Document label: {0}', [row.key])"
            :maxlength="100"
            :disabled="disabled"
            @update:modelValue="patchDocument(row.key, { label: $event })"
          />
          <PolicySelect
            :modelValue="row.trigger"
            :label="__('Ask for {0} when', [row.label])"
            :options="triggerOptions"
            :disabled="disabled"
            @update:modelValue="patchDocument(row.key, { trigger: $event })"
          />
          <PolicySelect
            :modelValue="row.severity"
            :label="__('If {0} is missing', [row.label])"
            :options="severityOptions"
            :disabled="disabled"
            @update:modelValue="patchDocument(row.key, { severity: $event })"
          />
          <label class="flex items-center gap-2 text-xs text-ink-gray-7">
            <input
              type="checkbox"
              :checked="row.exclude_empty_land"
              :disabled="disabled"
              :aria-label="
                __('Exclude confirmed empty land for {0}', [row.label])
              "
              @change="
                patchDocument(row.key, {
                  exclude_empty_land: $event.target.checked,
                })
              "
            />
            {{ __('Skip on confirmed empty land') }}
          </label>
        </div>
        <div class="mt-3 space-y-2">
          <p class="text-xs text-ink-gray-6">
            {{ __('Exclude these Unit Types (optional)') }}
          </p>
          <div class="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div class="min-w-0 flex-1">
              <PolicyLink
                v-model="typeDrafts[row.key]"
                doctype="Real Estate Unit Type"
                :label="__('Exclude Unit Type for {0}', [row.label])"
                :disabled="disabled"
              />
            </div>
            <Button
              type="button"
              :label="__('Add exclusion')"
              :aria-label="__('Add Unit Type exclusion for {0}', [row.label])"
              :disabled="
                disabled ||
                !typeDrafts[row.key] ||
                row.exclude_types.includes(typeDrafts[row.key])
              "
              @click="addExclusion(row)"
            />
          </div>
          <div class="flex flex-wrap gap-2">
            <button
              v-for="type in row.exclude_types"
              :key="type"
              type="button"
              :disabled="disabled"
              :aria-label="
                __('Remove {0} exclusion for {1}', [type, row.label])
              "
              class="rounded-full border border-outline-gray-2 px-2.5 py-1 text-xs disabled:opacity-50"
              @click="
                patchDocument(row.key, {
                  exclude_types: row.exclude_types.filter(
                    (item) => item !== type,
                  ),
                })
              "
            >
              {{ type }} ×
            </button>
          </div>
          <p class="text-xs leading-relaxed text-ink-gray-6">
            {{ __(listingDocumentSummary(row)) }}
          </p>
          <Button
            v-if="
              !LISTING_BUILTINS.includes(row.key) &&
              !persistedKeys.includes(row.key)
            "
            type="button"
            :label="__('Remove new document')"
            :aria-label="__('Remove new document {0}', [row.label])"
            :disabled="disabled"
            @click="
              patchPolicy({
                documents: modelValue.documents.filter(
                  (item) => item.key !== row.key,
                ),
              })
            "
          />
        </div>
      </details>
      <div
        class="flex flex-col gap-2 rounded bg-surface-gray-2 p-3 sm:flex-row sm:items-end"
      >
        <div class="min-w-0 flex-1">
          <FormControl
            v-model="newLabel"
            :label="__('New document label')"
            :maxlength="100"
            :disabled="disabled"
          />
        </div>
        <Button
          type="button"
          :label="__('Add document')"
          :disabled="
            disabled ||
            !newLabel.trim() ||
            modelValue.documents.length >= LISTING_MAX_DOCUMENTS
          "
          @click="addDocument"
        />
      </div>
    </fieldset>
    <div
      v-if="errors.length"
      role="alert"
      class="mt-3 rounded border border-outline-gray-2 p-3 text-xs"
    >
      <p class="font-medium">
        {{ __('Fix listing policy before activation') }}
      </p>
      <ul class="mt-1 list-disc space-y-1 pl-4">
        <li v-for="error in errors" :key="error">{{ __(error) }}</li>
      </ul>
    </div>

    <section
      class="mt-4 space-y-3 rounded bg-surface-gray-2 p-3"
      aria-labelledby="listing-preview-title"
    >
      <h4 id="listing-preview-title" class="text-sm font-medium">
        {{ __('3. Try a listing example') }}
      </h4>
      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <PolicySelect
          v-model="sample.status"
          :label="__('Example delivery status')"
          :options="sampleStatuses"
          :disabled="disabled"
        />
        <PolicyLink
          v-model="sample.unitType"
          doctype="Real Estate Unit Type"
          :label="__('Example Unit Type (optional)')"
          :disabled="disabled"
        />
        <label class="flex items-center gap-2 text-xs"
          ><input
            v-model="sample.outstanding"
            type="checkbox"
            :disabled="disabled"
          />{{ __('Has remaining installments') }}</label
        >
        <label class="flex items-center gap-2 text-xs"
          ><input
            v-model="sample.emptyLand"
            type="checkbox"
            :disabled="disabled"
          />{{ __('Confirmed empty land') }}</label
        >
      </div>
      <p class="text-xs leading-relaxed text-ink-gray-6">
        {{
          __(
            'This example assumes documents are missing. Unknown balances are not proof of installments. An unmapped or unknown delivery status does not imply Ready to Move. It is a policy illustration, not permission to publish.',
          )
        }}
      </p>
      <ul v-if="!errors.length" class="space-y-1 text-xs" data-listing-preview>
        <li
          v-for="row in preview"
          :key="row.key"
          :class="
            row.active ? 'font-medium text-ink-gray-9' : 'text-ink-gray-6'
          "
        >
          {{ row.label }} — {{ __(row.reason) }}
        </li>
      </ul>
    </section>
  </details>
</template>

<script setup>
import { computed, reactive, ref } from 'vue'
import { Button, FormControl } from 'frappe-ui'
import PolicySelect from './PolicySelect.vue'
import PolicyLink from './PolicyLink.vue'
import {
  LISTING_STATUSES,
  LISTING_BUILTINS,
  LISTING_TRIGGERS,
  LISTING_MAX_DOCUMENTS,
  LISTING_RESERVED_KEYS,
  cloneListingPolicy,
  validateListingDraft,
  listingDocumentSummary,
  previewListingPolicy,
} from '@/utils/realEstateControlPanel'
const props = defineProps({
  modelValue: { type: Object, required: true },
  disabled: { type: Boolean, default: false },
  persistedKeys: { type: Array, default: () => [] },
})
const emit = defineEmits(['update:modelValue'])
const newLabel = ref('')
const typeDrafts = reactive({})
const sample = reactive({
  status: 'Ready to Move',
  outstanding: false,
  emptyLand: false,
  unitType: '',
})
const mappingGroups = [
  { key: 'rtm_statuses', label: 'Ready to Move group' },
  { key: 'pending_statuses', label: 'Awaiting handover group' },
]
const precedenceOptions = [
  { value: 'rtm', label: __('Ready to Move wins') },
  { value: 'pending', label: __('Awaiting handover wins') },
  { value: 'both', label: __('Require both groups') },
]
const severityOptions = [
  { value: 'required', label: __('Block website listing') },
  { value: 'warning', label: __('Show warning only') },
]
const triggerOptions = LISTING_TRIGGERS.map(([value, label]) => ({
  value,
  label: __(label),
}))
const sampleStatuses = [
  { value: '', label: __('Unknown / unmapped') },
  ...LISTING_STATUSES.map((value) => ({ value, label: __(value) })),
]
const overlap = computed(() =>
  props.modelValue.rtm_statuses.filter((status) =>
    props.modelValue.pending_statuses.includes(status),
  ),
)
const overlapSummary = computed(() =>
  __(
    {
      rtm: 'Only Ready to Move documents apply.',
      pending: 'Only awaiting handover documents apply.',
      both: 'Documents from both groups apply.',
    }[props.modelValue.precedence] || 'Choose an overlap rule.',
  ),
)
const errors = computed(() => validateListingDraft(props.modelValue))
const preview = computed(() =>
  errors.value.length ? [] : previewListingPolicy(props.modelValue, sample),
)
function patchPolicy(patch) {
  if (props.disabled) return
  emit('update:modelValue', {
    ...cloneListingPolicy(props.modelValue),
    ...patch,
  })
}
function patchDocument(key, patch) {
  patchPolicy({
    documents: props.modelValue.documents.map((row) =>
      row.key === key ? { ...row, ...patch } : row,
    ),
  })
}
function toggleStatus(key, status) {
  const statuses = props.modelValue[key]
  patchPolicy({
    [key]: statuses.includes(status)
      ? statuses.filter((item) => item !== status)
      : [...statuses, status],
  })
}
function addExclusion(row) {
  const name = typeDrafts[row.key]
  if (!name || row.exclude_types.includes(name) || props.disabled) return
  patchDocument(row.key, { exclude_types: [...row.exclude_types, name] })
  typeDrafts[row.key] = ''
}
function addDocument() {
  const label = newLabel.value.trim()
  if (
    !label ||
    props.disabled ||
    props.modelValue.documents.length >= LISTING_MAX_DOCUMENTS
  )
    return
  const base = label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 50)
  const prefix = /^[a-z]/.test(base) ? base : `document_${base}`.slice(0, 50)
  const safePrefix = LISTING_RESERVED_KEYS.includes(prefix)
    ? `document_${prefix}`
    : prefix
  let key = safePrefix || 'document',
    index = 2
  while (props.modelValue.documents.some((row) => row.key === key))
    key = `${safePrefix}_${index++}`
  patchPolicy({
    documents: [
      ...props.modelValue.documents,
      {
        key,
        label,
        trigger: 'never',
        exclude_empty_land: false,
        exclude_types: [],
        severity: 'required',
      },
    ],
  })
  newLabel.value = ''
}
</script>
