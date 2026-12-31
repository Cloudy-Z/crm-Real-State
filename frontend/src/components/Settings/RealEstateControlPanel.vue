<template>
  <section
    class="min-w-0 space-y-5 px-4 py-6 text-ink-gray-8 sm:px-6"
    aria-labelledby="policy-title"
  >
    <header class="flex flex-wrap items-start justify-between gap-3">
      <div class="min-w-0 flex-1">
        <p
          class="mb-1 text-xs font-medium uppercase tracking-wide text-ink-gray-5"
        >
          {{ __('Forms & intake') }}
        </p>
        <h2 id="policy-title" class="text-xl font-semibold">
          {{ __('Real Estate Control Panel') }}
        </h2>
        <p class="mt-2 text-sm leading-relaxed text-ink-gray-6">
          {{
            __(
              'Choose what agents see and fill in for each Unit Type. Changes stay in your draft until you review and activate them.',
            )
          }}
        </p>
      </div>
      <Button
        v-if="allowed"
        type="button"
        :label="__('Close settings')"
        variant="ghost"
        @click="closeSettings"
      />
    </header>

    <p
      v-if="!allowed"
      role="alert"
      class="rounded-lg border border-outline-gray-2 p-4 text-sm"
    >
      {{
        __(
          'Only Sales Managers, System Managers and Administrator can edit form policies.',
        )
      }}
    </p>
    <template v-else>
      <div
        v-if="state.loading"
        role="status"
        class="rounded-lg bg-surface-gray-2 p-6 text-sm"
      >
        {{ __('Loading the editable field catalog…') }}
      </div>
      <div
        v-else-if="state.loadError"
        role="alert"
        class="space-y-3 rounded-lg border border-outline-gray-2 p-4 text-sm"
      >
        <p>{{ state.loadError }}</p>
        <Button
          type="button"
          :label="__('Retry loading')"
          @click="loadConfiguration"
        />
      </div>
      <template v-else-if="state.loaded">
        <div
          class="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-outline-gray-2 px-3 py-2"
        >
          <p role="status" class="text-xs text-ink-gray-6">
            {{
              dirty ? __('Unpublished changes') : __('Published configuration')
            }}
            · {{ __('Revision') }} {{ state.revision }}
          </p>
          <div class="flex flex-wrap gap-2">
            <Button
              type="button"
              :label="__('Restore previous')"
              :disabled="state.busy || !state.previousAvailable"
              @click="confirmation = 'restore'"
            />
            <Button
              type="button"
              :label="__('Discard draft')"
              :disabled="state.busy || !dirty"
              @click="confirmation = 'discard'"
            />
            <Button
              type="button"
              :label="__('Review & activate')"
              variant="solid"
              :disabled="state.busy || !dirty || errors.length > 0"
              @click="confirmation = 'review'"
            />
          </div>
        </div>
        <p
          v-if="state.listingPolicyInvalid"
          role="alert"
          data-listing-policy-invalid
          class="rounded-lg border border-outline-gray-2 p-3 text-sm"
        >
          {{
            __(
              'The saved website document policy is invalid. Website readiness is blocked. Recovery defaults are shown below, but nothing has been repaired. Review & activate to publish this policy and recheck listings.',
            )
          }}
        </p>
        <details
          v-if="state.market"
          class="rounded-lg border border-outline-gray-2 p-3"
        >
          <summary class="cursor-pointer text-sm font-medium">
            {{ __('Market and listing rules') }}
          </summary>
          <p class="mt-2 text-xs text-ink-gray-6">
            {{
              __(
                'Applies across all property types. Search defaults affect new requests only. Eligibility changes apply on the next live check.',
              )
            }}
          </p>
          <div class="mt-3 grid gap-3 sm:grid-cols-2">
            <label
              v-for="field in marketFields"
              :key="field.key"
              class="text-sm"
            >
              {{ __(field.label) }}
              <select
                v-model="state.market[field.key]"
                :data-market="field.key"
                :disabled="state.busy"
                class="mt-1 block w-full rounded border-outline-gray-2 bg-surface-gray-2 text-sm"
              >
                <option
                  v-for="[value, label] in field.options"
                  :key="String(value)"
                  :value="value"
                >
                  {{ __(label) }}
                </option>
              </select>
            </label>
          </div>
        </details>
        <ListingPolicyEditor
          v-if="state.listingPolicy"
          v-model="state.listingPolicy"
          :disabled="state.busy"
          :persistedKeys="
            state.publishedListingPolicy?.documents.map((row) => row.key) || []
          "
        />
        <div
          v-if="state.operationError"
          role="alert"
          class="space-y-2 rounded-lg border border-outline-gray-2 p-3 text-sm"
        >
          <p>{{ state.operationError }}</p>
          <p>
            {{
              __(
                'Your draft is kept. If another manager changed the configuration, reload the published version before editing again.',
              )
            }}
          </p>
          <Button
            type="button"
            :label="__('Reload published version')"
            @click="confirmation = 'reload'"
          />
        </div>
        <p v-if="state.notice" role="status" class="text-sm text-ink-gray-6">
          {{ state.notice }}
        </p>

        <fieldset
          :disabled="state.busy"
          class="min-w-0 space-y-4 rounded-lg border border-outline-gray-2 p-4"
        >
          <legend class="px-1 text-sm font-semibold">
            {{ __('1. Choose where the rules apply') }}
          </legend>
          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <PolicySelect
              v-model="state.selection.scope"
              :label="__('Apply to')"
              :options="scopeOptions"
            />
            <PolicyLink
              v-if="state.selection.scope !== 'Global'"
              :key="state.selection.scope"
              v-model="state.selection.target"
              :doctype="
                state.selection.scope === 'Type'
                  ? 'Real Estate Unit Type'
                  : 'Real Estate Unit Category'
              "
              :label="
                state.selection.scope === 'Type'
                  ? __('Unit Type')
                  : __('Unit Category')
              "
            />
            <PolicySelect
              v-model="state.selection.context"
              :label="__('Form context')"
              :options="contextOptions"
            />
            <PolicySelect
              v-model="state.selection.inventory_type"
              :label="__('Inventory source')"
              :options="inventoryOptions"
              :description="
                state.selection.context === 'Owner'
                  ? __(
                      'Owner intake is always Resale. General rules are inherited by Resale.',
                    )
                  : __(
                      'All sources gives a general default; an exact source can override it.',
                    )
              "
            />
          </div>
          <p class="text-xs leading-relaxed text-ink-gray-6">
            {{
              __(
                'Global defaults → Category overrides → Type overrides. Exact inventory rules override general rules at each level. Owner inherits Unit rules, then applies Owner overrides at that level.',
              )
            }}
          </p>
          <p v-if="!selectionReady" role="status" class="text-sm">
            {{
              __(
                'Select a readable Type or Category to begin. Global defaults need no selection.',
              )
            }}
          </p>
        </fieldset>

        <template v-if="selectionReady">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <h3 class="text-base font-semibold">
              {{ __('2. Edit fields') }}
              <span class="text-sm font-normal text-ink-gray-5"
                >· {{ selectionTitle }}</span
              >
            </h3>
            <div class="flex flex-wrap gap-2">
              <Button
                type="button"
                :label="__('Clear overrides')"
                :disabled="state.busy || !selectedCount"
                @click="confirmation = 'clear'"
              />
              <Button
                type="button"
                :label="__('Copy to another type')"
                :disabled="state.busy || !selectedCount"
                @click="beginCopy"
              />
            </div>
          </div>
          <FormControl
            v-model="search"
            :label="__('Find a field')"
            :placeholder="__('Search labels or field names')"
            type="search"
          />
          <p class="text-xs leading-relaxed text-ink-gray-6">
            {{
              __(
                'Inherit uses the next applicable rule or the existing form default. Reset removes every override for that field. Fields remain in their existing sections; order is relative to base ranks 10, 20, 30… within a column or Interest stage.',
              )
            }}
          </p>
          <p
            v-if="state.selection.context === 'Interest'"
            class="rounded-lg bg-surface-gray-2 p-3 text-xs leading-relaxed"
          >
            {{
              __(
                'These rules are shared by all Buyer actions, requirement editing and Smart Match. Classification and Destination stay first. Mixed alternatives use safe common rules; split conflicting branches into separate requirements. Existing saved preferences are never silently deleted.',
              )
            }}
          </p>
          <div
            v-if="errors.length"
            role="alert"
            class="rounded-lg border border-outline-gray-2 p-3 text-sm"
          >
            <p class="font-semibold">
              {{ __('Fix these draft settings before activation') }}
            </p>
            <ul class="mt-2 list-disc space-y-1 pl-5">
              <li v-for="error in errors" :key="error">{{ error }}</li>
            </ul>
          </div>
          <div v-for="group in groups" :key="group.section" class="space-y-2">
            <h4 class="text-sm font-semibold text-ink-gray-6">
              {{ __(group.section || 'Fields') }}
            </h4>
            <article
              v-for="field in group.fields"
              :key="field.key"
              :data-field="field.key"
              class="min-w-0 rounded-lg border border-outline-gray-2 p-3"
            >
              <div class="mb-3 flex items-start justify-between gap-3">
                <div>
                  <h5 class="text-sm font-medium">
                    {{ __(field.label) }}
                    <span class="ml-1 text-xs font-normal text-ink-gray-5">{{
                      hasOverride(currentRule(field.key))
                        ? __('Override')
                        : __('Inherited')
                    }}</span>
                  </h5>
                  <p
                    v-if="field.help"
                    class="mt-1 text-xs leading-relaxed text-ink-gray-6"
                  >
                    {{ __(field.help) }}
                  </p>
                </div>
                <Button
                  type="button"
                  :label="__('Reset')"
                  variant="ghost"
                  :aria-label="__('Reset {0} to inheritance', [field.label])"
                  :disabled="state.busy || !hasOverride(currentRule(field.key))"
                  @click="resetField(field.key)"
                />
              </div>
              <p v-if="field.presentation_only" class="text-xs text-ink-gray-6">
                {{
                  __(
                    'Presentation only. Identity, required answers, labels and field order stay unchanged.',
                  )
                }}
              </p>
              <div v-else class="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <PolicySelect
                  :modelValue="currentRule(field.key).mode"
                  :label="__('Mode for {0}', [field.label])"
                  :options="modeOptions(field)"
                  :disabled="state.busy"
                  @update:modelValue="editField(field.key, { mode: $event })"
                />
                <FormControl
                  :modelValue="currentRule(field.key).label"
                  :label="__('Label for {0}', [field.label])"
                  :placeholder="__('Inherit label: {0}', [field.label])"
                  :maxlength="60"
                  :disabled="state.busy"
                  @update:modelValue="editField(field.key, { label: $event })"
                />
                <FormControl
                  type="number"
                  :modelValue="currentRule(field.key).position || ''"
                  :label="__('Order for {0}', [field.label])"
                  :placeholder="__('Inherit: {0}', [field.position])"
                  min="0"
                  max="999"
                  step="1"
                  :disabled="state.busy"
                  @update:modelValue="
                    editField(field.key, {
                      position: $event === '' ? 0 : Number($event),
                    })
                  "
                />
                <PolicySelect
                  v-if="
                    state.selection.context !== 'Interest' && field.column > 0
                  "
                  :modelValue="currentRule(field.key).column"
                  :label="__('Column for {0}', [field.label])"
                  :options="columnOptions(field)"
                  :disabled="state.busy"
                  @update:modelValue="
                    editField(field.key, { column: Number($event) })
                  "
                />
              </div>
              <PresentationPolicyEditor
                :field="field"
                :rule="currentRule(field.key)"
                :disabled="state.busy"
                @change="editField(field.key, $event)"
              />
            </article>
          </div>
          <p
            v-if="!groups.length"
            role="status"
            class="text-sm text-ink-gray-5"
          >
            {{ __('No editable fields match your search.') }}
          </p>

          <section
            class="space-y-3 rounded-lg border border-outline-gray-2 p-4"
            aria-labelledby="preview-title"
          >
            <div class="flex flex-wrap items-center justify-between gap-2">
              <h3 id="preview-title" class="text-base font-semibold">
                {{ __('3. Preview effective rules') }}
              </h3>
              <Button
                type="button"
                :label="__('Refresh preview')"
                :loading="preview.loading"
                :disabled="state.busy || errors.length > 0"
                @click="refreshPreview"
              />
            </div>
            <p class="text-xs leading-relaxed text-ink-gray-6">
              {{
                __(
                  'This is a server-resolved draft preview, not a saved Unit. Unconfigured fields keep the existing form behavior. Type structure, existing-record protections, permissions, workflow and calculated-field locks still apply in the actual form.',
                )
              }}
            </p>
            <div v-if="state.selection.scope !== 'Type'" class="space-y-3">
              <PolicyLink
                v-model="previewType"
                doctype="Real Estate Unit Type"
                :label="__('Preview with a readable Unit Type')"
                :filters="
                  state.selection.scope === 'Category'
                    ? { unit_category: state.selection.target }
                    : []
                "
              />
              <div class="flex flex-wrap gap-2">
                <Button
                  type="button"
                  :label="__('Add type to preview')"
                  :disabled="
                    !previewType ||
                    previewTypes.includes(previewType) ||
                    state.busy
                  "
                  @click="addPreviewType"
                />
                <Button
                  v-for="type in previewTypes"
                  :key="type"
                  type="button"
                  :label="type + ' ×'"
                  :aria-label="__('Remove {0} from preview', [type])"
                  :disabled="state.busy"
                  @click="
                    previewTypes = previewTypes.filter((item) => item !== type)
                  "
                />
              </div>
              <p
                v-if="state.selection.scope === 'Category'"
                class="text-xs text-ink-gray-6"
              >
                {{
                  __(
                    'The category remains a broad alternative in this preview; to test only a specific type, switch Apply to to Unit Type.',
                  )
                }}
              </p>
            </div>
            <p class="text-xs font-medium">
              {{ __('Type filter') }}: {{ typeFilterSummary }}
            </p>
            <p class="text-xs text-ink-gray-6">
              {{ __('Inventory source') }}:
              {{ previewContext.inventory_type || __('All sources') }}
            </p>
            <p v-if="preview.loading" role="status" class="text-sm">
              {{ __('Resolving draft rules…') }}
            </p>
            <div
              v-else-if="preview.error"
              role="alert"
              class="space-y-2 text-sm"
            >
              <p>{{ preview.error }}</p>
              <Button
                type="button"
                :label="__('Retry preview')"
                @click="refreshPreview"
              />
            </div>
            <p v-else-if="errors.length" role="status" class="text-sm">
              {{ __('Correct the draft settings to preview their effect.') }}
            </p>
            <template v-else-if="preview.result">
              <div class="grid grid-cols-1 gap-2 sm:grid-cols-2" data-preview>
                <div
                  v-for="field in effectiveFields"
                  :key="field.key"
                  :data-preview-field="field.key"
                  class="rounded border border-outline-gray-2 p-3 text-sm"
                  :class="
                    field.mode === 'Hidden'
                      ? 'border-dashed bg-surface-gray-2'
                      : 'bg-surface-modal'
                  "
                >
                  <div
                    class="flex flex-wrap items-center justify-between gap-2"
                  >
                    <span class="font-medium">{{ field.label }}</span
                    ><span class="text-xs">{{
                      field.mode === 'Default'
                        ? __('Existing form default')
                        : __(field.mode)
                    }}</span>
                  </div>
                  <p class="mt-1 text-xs text-ink-gray-5">
                    {{ __(field.section || 'Fields')
                    }}<template v-if="state.selection.context !== 'Interest'">
                      · {{ __('Column') }}
                      {{ field.column || __('default') }}</template
                    >
                    · {{ __('Order') }} {{ field.position || __('default') }}
                  </p>
                  <p
                    v-if="field.widgets?.length"
                    class="mt-1 text-xs text-ink-gray-6"
                  >
                    {{
                      presentationSummary(field, field.key) ||
                      __('Inherited choice style, grid and badges')
                    }}
                  </p>
                  <p
                    v-if="field.mode === 'Hidden'"
                    class="mt-1 text-xs text-ink-gray-6"
                  >
                    {{
                      __('Not shown to agents; listed here for review only.')
                    }}
                  </p>
                </div>
              </div>
              <p v-if="!effectiveFields.length" class="text-sm">
                {{ __('No editable fields in this context.') }}
              </p>
            </template>
          </section>
          <p class="text-xs leading-relaxed text-ink-gray-5">
            {{
              __(
                'Field overrides cannot change pricing formulas, document gates, classification identities, derived values or workflow permissions. The server validates all changes before activation.',
              )
            }}
          </p>
        </template>
      </template>
    </template>

    <Dialog
      v-model="dialogOpen"
      :options="{ title: confirmationTitle, size: 'xl' }"
      :disableOutsideClickToClose="state.busy"
    >
      <template #body-content>
        <div class="space-y-3 text-sm text-ink-gray-7">
          <DialogDescription class="text-xs text-ink-gray-6">{{
            __(
              'Confirm the scope and changes before continuing. Nothing is activated until you confirm activation or restore.',
            )
          }}</DialogDescription>
          <template v-if="confirmation === 'review'">
            <p>
              {{
                __(
                  'Review all draft changes across types, categories, sources and contexts. Activation affects the shared forms; it does not rewrite saved records.',
                )
              }}
            </p>
            <div class="max-h-80 space-y-2 overflow-y-auto">
              <article
                v-if="state.listingPolicyInvalid"
                data-listing-policy-repair
                class="rounded border border-outline-gray-2 p-3"
              >
                <p class="font-medium">
                  {{ __('Repair invalid website document policy') }}
                </p>
                <p class="mt-1 text-xs">
                  {{
                    __(
                      'Replace the invalid saved policy with the policy shown in this draft, using recovery defaults unless you edited them. Activation creates a new revision and rechecks website listings.',
                    )
                  }}
                </p>
              </article>
              <article
                v-for="field in marketChanges"
                :key="field.key"
                class="rounded border border-outline-gray-2 p-3"
              >
                <p class="font-medium">{{ __(field.label) }}</p>
                <p class="mt-1 text-xs">
                  {{ marketLabel(field, state.publishedMarket) }} →
                  {{ marketLabel(field, state.market) }}
                </p>
              </article>
              <article
                v-for="change in listingChanges"
                :key="'listing-' + change.key"
                class="rounded border border-outline-gray-2 p-3"
              >
                <p class="font-medium">
                  {{ __('Website documents') }} · {{ __(change.label) }}
                </p>
                <p class="mt-1 text-xs">
                  {{ __(change.previous) }} → {{ __(change.current) }}
                </p>
              </article>
              <article
                v-for="change in changes"
                :key="ruleIdentity(change.rule)"
                class="rounded border border-outline-gray-2 p-3"
              >
                <p class="font-medium">{{ changeLabel(change.rule) }}</p>
                <p class="mt-1 text-xs">
                  {{ ruleSummary(change.previous) }} →
                  {{ ruleSummary(change.current) }}
                </p>
              </article>
            </div>
            <p class="text-xs">
              {{ __('Expected revision') }}: {{ state.revision }}
            </p>
          </template>
          <template v-else-if="confirmation === 'copy'">
            <p>
              {{
                __(
                  'Copy only the explicit overrides in this context and inventory source. Destination overrides in this slice will be replaced; other contexts and sources stay unchanged. Inherited values are not copied.',
                )
              }}
            </p>
            <PolicyLink
              v-model="copyTarget"
              doctype="Real Estate Unit Type"
              :label="__('Destination Unit Type')"
            />
          </template>
          <p v-else-if="confirmation === 'clear'">
            {{
              __(
                'Remove every override for the selected context and inventory source? This restores inheritance in your draft only; other types and contexts are untouched.',
              )
            }}
          </p>
          <p v-else-if="confirmation === 'restore'">
            {{
              __(
                'Restore the previous published configuration for all types and contexts? This activates it immediately and discards your draft. Saved records are not deleted.',
              )
            }}
          </p>
          <p
            v-else-if="confirmation === 'discard' || confirmation === 'reload'"
          >
            {{
              __(
                'Discard all unpublished changes and use the published configuration?',
              )
            }}
          </p>
          <p v-else-if="confirmation === 'close'">
            {{
              __(
                'You have unpublished changes. Keep the draft for this session, or discard it before closing settings.',
              )
            }}
          </p>
          <p
            v-if="
              state.operationError &&
              ['review', 'restore'].includes(confirmation)
            "
            role="alert"
          >
            {{ state.operationError }}
          </p>
        </div>
      </template>
      <template #actions>
        <div class="flex flex-wrap justify-end gap-2">
          <Button
            type="button"
            :label="__('Cancel')"
            :disabled="state.busy"
            @click="confirmation = ''"
          />
          <Button
            v-if="confirmation === 'close'"
            type="button"
            :label="__('Discard & close')"
            @click="discardAndClose"
          />
          <Button
            type="button"
            :label="confirmationAction"
            variant="solid"
            :loading="state.busy"
            :disabled="!canConfirm"
            @click="confirmAction"
          />
        </div>
      </template>
    </Dialog>
  </section>
</template>

<script setup>
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { Button, Dialog, FormControl, call } from 'frappe-ui'
import { DialogDescription } from 'reka-ui'
import { usersStore } from '@/stores/users'
import {
  showSettings,
  disableSettingModalOutsideClick,
} from '@/composables/settings'
import PolicySelect from './PolicySelect.vue'
import PolicyLink from './PolicyLink.vue'
import PresentationPolicyEditor from './PresentationPolicyEditor.vue'
import ListingPolicyEditor from './ListingPolicyEditor.vue'
import {
  FORM_POLICY_API,
  controlPanelDraft,
  controlPanelRequest,
  canonicalRules,
  ruleIdentity,
  sameSelection,
  inheritedRule,
  hasOverride,
  updateRule,
  clearSelection,
  copySelection,
  ruleChanges,
  validateDraft,
  previewSelection,
  previewFields,
  PRESENTATION_DEFAULTS,
  presentationSummary,
  cloneListingPolicy,
  listingPolicyChanges,
  validateListingDraft,
} from '@/utils/realEstateControlPanel'

const users = usersStore()
const allowed = computed(
  () => users.isManager() || users.getUser()?.name === 'Administrator',
)
const freshState = () => ({
  loaded: false,
  loading: false,
  busy: false,
  loadError: '',
  operationError: '',
  notice: '',
  revision: '',
  rules: [],
  published: [],
  market: null,
  publishedMarket: null,
  listingPolicy: null,
  publishedListingPolicy: null,
  listingPolicyInvalid: false,
  catalog: {},
  previousAvailable: false,
  selection: { scope: 'Type', target: '', inventory_type: '', context: 'Unit' },
})
const state = reactive(controlPanelDraft.value || freshState())
controlPanelDraft.value = state
const preview = reactive({ result: null, loading: false, error: '' })
const search = ref('')
const previewType = ref('')
const previewTypes = ref([])
const copyTarget = ref('')
const confirmation = ref('')
let mounted = true,
  loadSequence = 0,
  previewSequence = 0,
  previewTimer
const scopeOptions = [
  { value: 'Type', label: __('Unit Type') },
  { value: 'Category', label: __('Unit Category') },
  { value: 'Global', label: __('Global defaults') },
]
const contextOptions = [
  { value: 'Unit', label: __('Unit form') },
  { value: 'Owner', label: __('Owner Add Property') },
  { value: 'Interest', label: __('Buyer Interest / Smart Match') },
]
const inventoryOptions = computed(() => [
  { value: '', label: __('All sources (inherited by exact sources)') },
  ...(state.selection.context === 'Owner'
    ? ['Resale']
    : ['Primary', 'Resale', 'International']
  ).map((value) => ({ value, label: __(value) })),
])
const selectionReady = computed(
  () => state.selection.scope === 'Global' || Boolean(state.selection.target),
)
const selectionTitle = computed(
  () => state.selection.target || __('Global defaults'),
)
const selectedCount = computed(
  () =>
    state.rules.filter((rule) => sameSelection(rule, state.selection)).length,
)
const catalog = computed(() => state.catalog[state.selection.context] || [])
const groups = computed(() => {
  const map = new Map()
  for (const field of catalog.value) {
    if (
      search.value &&
      !`${field.label} ${field.key}`
        .toLowerCase()
        .includes(search.value.toLowerCase())
    )
      continue
    if (!map.has(field.section)) map.set(field.section, [])
    map.get(field.section).push(field)
  }
  return [...map].map(([section, fields]) => ({ section, fields }))
})
const changes = computed(() => ruleChanges(state.published, state.rules))
const marketFields = [
  {
    key: 'buy_scope',
    label: 'New domestic purchases',
    options: [
      ['Both', 'Primary and Resale'],
      ['Resale', 'Resale only'],
      ['Primary', 'Primary only'],
    ],
  },
  {
    key: 'resale_rent',
    label: 'Owner rental listings',
    options: [
      [true, 'Allow rental listings'],
      [false, 'Disable new rentals'],
    ],
  },
  {
    key: 'independent_pricing',
    label: 'Dual listing approval',
    options: [
      [true, 'Approve each price independently'],
      [false, 'Require both prices together'],
    ],
  },
  {
    key: 'handover_mode',
    label: 'Ready to Move',
    options: [
      ['Confirmed', 'Require confirmed handover'],
      ['Calendar', 'Automatic at delivery month'],
    ],
  },
  {
    key: 'evidence_review',
    label: 'Listing evidence review',
    options: [
      ['Agent', 'Assigned agent or manager'],
      ['Manager', 'Manager only'],
    ],
  },
]
function marketLabel(field, values) {
  return __(
    field.options.find(([value]) => value === values[field.key])?.[1] ||
      'Unknown',
  )
}
const marketChanges = computed(() =>
  marketFields.filter(
    ({ key }) => state.publishedMarket?.[key] !== state.market?.[key],
  ),
)
const listingChanges = computed(() =>
  listingPolicyChanges(state.publishedListingPolicy, state.listingPolicy),
)
const dirty = computed(
  () =>
    state.listingPolicyInvalid ||
    changes.value.length > 0 ||
    marketChanges.value.length > 0 ||
    listingChanges.value.length > 0,
)
const errors = computed(() => [
  ...validateDraft(state.rules, state.catalog),
  ...validateListingDraft(state.listingPolicy),
])
const previewContext = computed(() =>
  previewSelection(state.selection, previewTypes.value),
)
const typeFilterSummary = computed(() => {
  const types = previewContext.value.unit_types
  const category = previewContext.value.unit_categories
  return (
    [
      ...types,
      ...category.map((name) =>
        __('Category: {0} (all readable types)', [name]),
      ),
    ].join(' · ') || __('All readable types / global defaults')
  )
})
const effectiveFields = computed(() =>
  previewFields(catalog.value, preview.result?.fields),
)
const dialogOpen = computed({
  get: () => Boolean(confirmation.value),
  set: (value) => {
    if (!value && !state.busy) confirmation.value = ''
  },
})
const confirmationTitle = computed(
  () =>
    ({
      review: __('Review & activate'),
      copy: __('Copy to another type'),
      clear: __('Clear overrides'),
      restore: __('Restore previous configuration'),
      discard: __('Discard draft'),
      reload: __('Reload published version'),
      close: __('Unpublished changes'),
    })[confirmation.value] || '',
)
const confirmationAction = computed(
  () =>
    ({
      review: __('Activate configuration'),
      copy: __('Copy overrides'),
      clear: __('Clear this selection'),
      restore: __('Restore previous now'),
      discard: __('Discard draft'),
      reload: __('Reload & discard'),
      close: __('Keep draft & close'),
    })[confirmation.value] || '',
)
const canConfirm = computed(
  () =>
    allowed.value &&
    !state.busy &&
    (confirmation.value !== 'copy' ||
      Boolean(
        copyTarget.value &&
        !(
          state.selection.scope === 'Type' &&
          copyTarget.value === state.selection.target
        ),
      )) &&
    (confirmation.value !== 'review' || (dirty.value && !errors.value.length)),
)

function currentRule(key) {
  return {
    ...PRESENTATION_DEFAULTS,
    ...(state.rules.find(
      (rule) => sameSelection(rule, state.selection) && rule.field_key === key,
    ) || inheritedRule(state.selection, key)),
  }
}
function modeOptions(field) {
  return field.modes.map((value) => ({
    value,
    label: value === 'Default' ? __('Inherit') : __(value),
  }))
}
function columnOptions(field) {
  return [
    { value: 0, label: __('Inherit: column {0}', [field.column]) },
    ...[1, 2, 3].map((value) => ({ value, label: __('Column {0}', [value]) })),
  ]
}
function editField(key, patch) {
  if (!allowed.value || state.busy) return
  state.rules = updateRule(state.rules, state.selection, key, patch)
  state.notice = ''
}
function resetField(key) {
  editField(key, {
    mode: 'Default',
    position: 0,
    column: 0,
    label: '',
    ...PRESENTATION_DEFAULTS,
  })
}
function errorMessage(error, fallback) {
  // Never render server HTML or traceback strings as markup.
  return error?.messages?.[0] || error?.message || fallback
}
function acceptConfiguration(data) {
  if (
    !data ||
    typeof data.revision !== 'string' ||
    !Array.isArray(data.rules) ||
    !data.catalog
  )
    throw new Error(
      __('The server returned an incomplete configuration. Retry loading.'),
    )
  state.revision = data.revision
  state.rules = canonicalRules(data.rules)
  state.published = canonicalRules(data.rules)
  state.market = data.market ? { ...data.market } : null
  state.publishedMarket = data.market ? { ...data.market } : null
  state.listingPolicy = cloneListingPolicy(data.listing_policy)
  state.publishedListingPolicy = cloneListingPolicy(data.listing_policy)
  state.listingPolicyInvalid = data.listing_policy_invalid === true
  state.catalog = data.catalog
  state.previousAvailable = Boolean(data.previous_available)
  state.loaded = true
  state.operationError = ''
}
async function loadConfiguration() {
  if (!allowed.value || state.busy) return
  const sequence = ++loadSequence
  state.loading = true
  state.loadError = ''
  try {
    const data = await call(`${FORM_POLICY_API}.get_configuration`)
    if (!mounted || sequence !== loadSequence || !allowed.value) return
    acceptConfiguration(data)
  } catch (error) {
    if (mounted && sequence === loadSequence)
      state.loadError = errorMessage(
        error,
        __('Unable to load configuration. No changes have been activated.'),
      )
  } finally {
    if (mounted && sequence === loadSequence) state.loading = false
  }
}
async function refreshPreview() {
  clearTimeout(previewTimer)
  const sequence = ++previewSequence
  preview.result = null
  preview.error = ''
  preview.loading = false
  if (
    !allowed.value ||
    !state.loaded ||
    state.loading ||
    !selectionReady.value ||
    errors.value.length
  )
    return
  preview.loading = true
  try {
    const result = await call(`${FORM_POLICY_API}.get_form_schema`, {
      ...previewContext.value,
      preview_rules: canonicalRules(state.rules),
    })
    if (!mounted || sequence !== previewSequence || !allowed.value) return
    if (!result || !result.fields || typeof result.revision !== 'string')
      throw new Error(__('The server returned an incomplete preview.'))
    preview.result = result
  } catch (error) {
    if (mounted && sequence === previewSequence)
      preview.error = errorMessage(
        error,
        __('Unable to preview these rules. Retry before activation.'),
      )
  } finally {
    if (mounted && sequence === previewSequence) preview.loading = false
  }
}
function discardDraft() {
  state.rules = canonicalRules(state.published)
  state.market = state.publishedMarket ? { ...state.publishedMarket } : null
  state.listingPolicy = cloneListingPolicy(state.publishedListingPolicy)
  state.operationError = ''
  state.notice = __('Draft discarded. Published rules are unchanged.')
}
function changeLabel(rule) {
  const field = state.catalog[rule.context]?.find(
    (item) => item.key === rule.field_key,
  )
  return [
    rule.target || __('Global defaults'),
    __(rule.context),
    rule.inventory_type || __('All sources'),
    field?.label || rule.field_key,
  ].join(' · ')
}
function ruleSummary(rule) {
  if (!rule) return __('Inherited')
  return [
    rule.mode === 'Default' ? __('Inherit mode') : __(rule.mode),
    rule.label ? __('Label: {0}', [rule.label]) : '',
    rule.position ? __('Order: {0}', [rule.position]) : '',
    rule.column ? __('Column: {0}', [rule.column]) : '',
    presentationSummary(rule, rule.field_key),
  ]
    .filter(Boolean)
    .join(', ')
}
async function activate(restore = false) {
  if (!allowed.value || state.busy || (!restore && errors.value.length)) return
  state.busy = true
  state.operationError = ''
  try {
    const data = await call(
      `${FORM_POLICY_API}.${restore ? 'restore_configuration' : 'save_configuration'}`,
      restore
        ? { expected_revision: state.revision }
        : {
            rules: canonicalRules(state.rules),
            ...(marketChanges.value.length
              ? { market: { ...state.market } }
              : {}),
            ...(state.listingPolicyInvalid || listingChanges.value.length
              ? { listing_policy: cloneListingPolicy(state.listingPolicy) }
              : {}),
            expected_revision: state.revision,
          },
    )
    if (!mounted || !allowed.value) return
    acceptConfiguration(data)
    confirmation.value = ''
    state.notice = restore
      ? __('Previous configuration restored and activated.')
      : __('Configuration activated. Shared forms now use the published rules.')
  } catch (error) {
    if (mounted)
      state.operationError = errorMessage(
        error,
        __(
          'Activation failed. Your draft is kept and no success has been assumed.',
        ),
      )
  } finally {
    if (mounted) state.busy = false
  }
}
async function confirmAction() {
  if (!canConfirm.value) return
  switch (confirmation.value) {
    case 'review':
      return activate()
    case 'restore':
      return activate(true)
    case 'copy':
      state.rules = copySelection(
        state.rules,
        state.selection,
        copyTarget.value,
      )
      state.notice = __(
        'Overrides copied to {0} in your draft. Review & activate to publish.',
        [copyTarget.value],
      )
      break
    case 'clear':
      state.rules = clearSelection(state.rules, state.selection)
      state.notice = __('This selection now inherits defaults in your draft.')
      break
    case 'discard':
      discardDraft()
      break
    case 'reload':
      confirmation.value = ''
      return loadConfiguration()
    case 'close':
      showSettings.value = false
      break
  }
  confirmation.value = ''
}
function closeSettings() {
  if (state.busy) return
  if (dirty.value) confirmation.value = 'close'
  else showSettings.value = false
}
function beginCopy() {
  copyTarget.value = ''
  confirmation.value = 'copy'
}
function addPreviewType() {
  if (!previewType.value || previewTypes.value.includes(previewType.value))
    return
  previewTypes.value.push(previewType.value)
  previewType.value = ''
}
function discardAndClose() {
  discardDraft()
  showSettings.value = false
  confirmation.value = ''
}
watch(
  () => state.selection.scope,
  () => {
    state.selection.target = ''
    previewTypes.value = []
    previewType.value = ''
    search.value = ''
  },
  { flush: 'sync' },
)
watch(
  () => state.selection.target,
  () => {
    previewTypes.value = []
    previewType.value = ''
  },
)
watch(
  () => state.selection.context,
  (context) => {
    if (
      context === 'Owner' &&
      !['', 'Resale'].includes(state.selection.inventory_type)
    )
      state.selection.inventory_type = ''
  },
)
watch(
  controlPanelRequest,
  (request) => {
    if (!request) return
    // Apply both keys after the scope watcher, including when the panel is already open.
    state.selection.scope = request.unitType ? 'Type' : 'Global'
    queueMicrotask(() => {
      if (mounted) state.selection.target = request.unitType
    })
    controlPanelRequest.value = null
  },
  { immediate: true },
)
watch(
  [
    () => state.rules,
    () => state.selection,
    () => state.loaded,
    () => state.loading,
    previewTypes,
  ],
  () => {
    ++previewSequence
    preview.result = null
    preview.error = ''
    preview.loading = false
    clearTimeout(previewTimer)
    previewTimer = setTimeout(refreshPreview, 250)
  },
  { deep: true, immediate: true },
)
watch(
  [dirty, () => state.busy],
  ([hasChanges, busy]) => {
    disableSettingModalOutsideClick.value = hasChanges || busy
  },
  { immediate: true },
)
watch(
  allowed,
  (value) => {
    if (!value) {
      ++previewSequence
      ++loadSequence
      state.rules = []
      state.published = []
      state.market = null
      state.publishedMarket = null
      state.listingPolicy = null
      state.publishedListingPolicy = null
      state.catalog = {}
      state.loaded = false
      controlPanelDraft.value = null
    } else {
      controlPanelDraft.value = state
      if (!state.loaded) loadConfiguration()
    }
  },
  { immediate: true },
)
onBeforeUnmount(() => {
  mounted = false
  ++loadSequence
  ++previewSequence
  clearTimeout(previewTimer)
  state.loading = false
  state.busy = false
  disableSettingModalOutsideClick.value = false
})
</script>
