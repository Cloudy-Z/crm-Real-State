<template>
  <Dialog :modelValue="show" :options="{ size: size }" @update:modelValue="requestVisibility">
    <template #body>
      <div class="bg-surface-modal px-4 pb-6 pt-5 sm:px-6">
        <div class="mb-5 flex items-center justify-between">
          <div>
            <h3 class="text-2xl font-semibold leading-6 text-ink-gray-9">
              {{ __(title) }}
            </h3>
          </div>
          <div class="flex items-center gap-1">
            <Button
              variant="ghost"
              class="w-7"
              icon="x"
              type="button"
              :disabled="submissionPending"
              @click="handleCancel"
            />
          </div>
        </div>
        <p v-if="dependencyState?.pending" class="mb-3 text-sm text-ink-gray-6" role="status">{{ __('Loading property form settings...') }}</p>
        <div v-if="dependencyState?.error" class="mb-3 flex items-center gap-3" role="alert">
          <p class="text-sm text-ink-gray-6">{{ __(dependencyState.error) }}</p>
          <Button v-if="onRetry" type="button" :label="__('Retry form settings')" :disabled="dependencyPending > 0" @click="retryDependencies" />
        </div>
        <p v-if="getGuidance" class="mb-3 text-sm text-ink-gray-6" role="status">{{ __(getGuidance(localDoc)) }}</p>
        <div v-if="layoutError" class="mb-3 flex flex-wrap items-center gap-2" role="alert">
          <p class="text-sm text-ink-red-3">{{ layoutError }}</p>
          <Button v-if="layoutResource" type="button" :label="__('Retry form layout')" :disabled="loading" @click="retryLayout" />
        </div>
        <div v-if="resolvedTabs" :class="unitIntake ? 'max-h-[59dvh] overflow-y-auto overscroll-contain pr-1' : ''" :inert="submissionPending || undefined">
          <UnitIntakeLayout v-if="unitIntake" :tabs="resolvedTabs" :doc="localDoc" :doctype="doctype" :context="fieldLayoutContext" progressive :typeSettings="getTypeSettings?.(localDoc) || null" :schema="dependencyState?.schema" />
          <FieldLayout
            v-else
            :tabs="resolvedTabs"
            :data="localDoc"
            :doctype="doctype || ''"
            :context="fieldLayoutContext"
          />
          <ListingDocuments v-if="listingDocuments && detailsReady" ref="listingSection" :doc="localDoc" :original="defaults" :typeSettings="getTypeSettings?.(localDoc) || null" :ownerIntake="unitIntake" />
        </div>
        <div v-else-if="loading" class="grid gap-3 py-4 sm:grid-cols-3" role="status">
          <span class="sr-only">{{ __('Loading...') }}</span>
          <div v-for="index in 3" :key="index" class="h-20 rounded-xl bg-surface-gray-2 motion-safe:animate-pulse" />
        </div>
        <ErrorMessage class="mt-2" :message="error" />
      </div>
      <div class="px-4 pb-7 pt-4 sm:px-6">
        <div class="space-y-2">
          <Button
            v-for="(action, idx) in resolvedActions"
            :key="action.label + idx"
            class="w-full"
            type="button"
            :label="__(action.label)"
            :variant="action.variant"
            :theme="action.theme"
            :icon="action.icon"
            :loading="action.loading"
            :disabled="submissionPending || (!action.cancel && (loading || !resolvedTabs || !!layoutError || dependencyPending > 0 || !!dependencyState?.pending || !!dependencyState?.error))"
            @click="action.onClick"
          />
        </div>
      </div>
    </template>
  </Dialog>
</template>

<script setup>
import FieldLayout from '@/components/FieldLayout/FieldLayout.vue'
import UnitIntakeLayout from '@/components/UnitIntakeLayout.vue'
import ListingDocuments from '@/components/ListingDocuments.vue'
import { unitIntakeStep } from '@/utils/unitIntake'
import { dialogSnapshot } from '@/utils/renderFieldLayoutDialog'
import { findMissingMandatory } from '@/utils/fieldTransforms'
import { getMeta } from '@/stores/meta'
import { Dialog, ErrorMessage, createResource } from 'frappe-ui'
import { ref, reactive, computed, watch } from 'vue'

const props = defineProps({
  title: { type: String, default: 'Dialog' },
  doctype: { type: String, default: '' },
  tabs: { type: Array, default: null },
  fields: { type: [Array, Function], default: null },
  fieldnames: { type: Array, default: null },
  defaults: { type: Object, default: () => ({}) },
  required: { type: Array, default: () => [] },
  size: { type: String, default: 'xl' },
  actions: { type: Array, default: null },
  onSubmit: { type: Function, default: null },
  onCancel: { type: Function, default: null },
  onChange: { type: Function, default: null },
  transformTabs: { type: Function, default: null },
  getFieldPolicy: { type: Function, default: null },
  dependencyState: { type: Object, default: null },
  onRetry: { type: Function, default: null },
  getGuidance: { type: Function, default: null },
  unitIntake: { type: Boolean, default: false },
  listingDocuments: { type: Boolean, default: false },
  getTypeSettings: { type: Function, default: null },
  submitLabel: { type: String, default: 'Submit' },
  cancelLabel: { type: String, default: null },
})

const emit = defineEmits(['resolve'])

const show = ref(true)
const error = ref('')
const loading = ref(false)
const layoutError = ref('')
const dependencyPending = ref(0)
const listingSection = ref(null)
const submissionPending = ref(false)
let resolved = false

function submit(result) {
  if (resolved) return
  resolved = true
  emit('resolve', result)
}

function cancel() {
  if (resolved) return
  resolved = true
  props.onCancel?.()
  emit('resolve', null)
}

const localDoc = reactive(dialogSnapshot(props.defaults))
const detailsReady = computed(() => !props.unitIntake || unitIntakeStep(localDoc, {
  typeSettings: props.getTypeSettings?.(localDoc), schema: props.dependencyState?.schema,
}) === 3)

function submissionData() {
  return dialogSnapshot({ ...localDoc, ...(listingSection.value?.payload() || {}) })
}

const fieldLayoutContext = reactive({
  fieldPropertyOverrides: {},
  fieldHtmlMap: {},
  fieldPolicyOverrides: computed(() => props.getFieldPolicy?.(baseTabs.value || [], localDoc) || {}),
})

watch(() => ({ ...localDoc }), async (_values, previous) => {
  if (!props.onChange || !show.value) return
  dependencyPending.value += 1
  try {
    await props.onChange(localDoc, previous || {})
  } catch (err) {
    error.value = err.messages?.[0] || err.message || __('Could not update dependent fields.')
  } finally {
    dependencyPending.value -= 1
  }
}, { immediate: true })

async function retryDependencies() {
  if (!props.onRetry || dependencyPending.value > 0) return
  dependencyPending.value += 1
  try { await props.onRetry(localDoc) }
  catch (reason) { error.value = reason.message || __('Could not reload form settings.') }
  finally { dependencyPending.value -= 1 }
}

// ── Layout resolution ──
// Priority: tabs > fields > doctype+fieldnames > doctype (Quick Entry)

function wrapFieldsInTab(fields) {
  return [
    {
      name: '_tab',
      label: '',
      sections: [
        {
          name: '_section',
          label: '',
          columns: [{ name: '_column', fields }],
        },
      ],
    },
  ]
}

function applyRequiredFlags(tabs, requiredFieldnames) {
  if (!requiredFieldnames || requiredFieldnames.length === 0) return tabs
  const reqSet = new Set(requiredFieldnames)
  return tabs.map((tab) => ({
    ...tab,
    sections: (tab.sections || []).map((section) => ({
      ...section,
      columns: (section.columns || []).map((column) => ({
        ...column,
        fields: (column.fields || []).map((field) =>
          reqSet.has(field.fieldname) ? { ...field, reqd: 1 } : field,
        ),
      })),
    })),
  }))
}

const fetchedTabs = ref(null)
let layoutResource = null
function validTabs(tabs) {
  return Array.isArray(tabs) && tabs.every(tab => Array.isArray(tab.sections) && tab.sections.every(section => Array.isArray(section.columns) && section.columns.every(column => Array.isArray(column.fields))))
}
function retryLayout() {
  if (!layoutResource || loading.value) return
  layoutError.value = ''; loading.value = true
  layoutResource.reload()
}

if (props.tabs || props.fields) {
  // Static layout — nothing to fetch
} else if (props.doctype && props.fieldnames) {
  loading.value = true
  const { doctypeMeta } = getMeta(props.doctype)
  watch(
    doctypeMeta,
    (meta) => {
      if (!meta) return
      if (!Array.isArray(meta.fields) || props.fieldnames.some(fn => !meta.fields.some(field => field.fieldname === fn))) {
        loading.value = false; layoutError.value = __('Some requested fields are unavailable. Reopen the form after refreshing its metadata.'); return
      }
      const fields = props.fieldnames
        .map((fn) => {
          const f = meta.fields.find((field) => field.fieldname === fn)
          return f ? { ...f } : null
        })
        .filter(Boolean)
      fetchedTabs.value = wrapFieldsInTab(fields)
      loading.value = false
    },
    { immediate: true },
  )
} else if (props.doctype) {
  loading.value = true
  layoutResource = createResource({
    url: 'crm.fcrm.doctype.crm_fields_layout.crm_fields_layout.get_fields_layout',
    params: { doctype: props.doctype, type: 'Quick Entry' },
    auto: true,
    onSuccess: (data) => {
      if (!validTabs(data) || !data.length) { loading.value = false; layoutError.value = __('The form layout is unavailable. Retry loading it before submitting.'); return }
      fetchedTabs.value = data
      loading.value = false
      layoutError.value = ''
    },
    onError: (reason) => {
      loading.value = false
      layoutError.value = reason.messages?.[0] || reason.message || __('Failed to load the form layout. Retry before submitting.')
    },
  })
}

const baseTabs = computed(() => {
  const fields = typeof props.fields === 'function' ? props.fields(localDoc) : props.fields
  let tabs = props.tabs || (fields ? wrapFieldsInTab(fields) : null)
  if (!tabs) tabs = fetchedTabs.value
  if (!validTabs(tabs)) return null
  return applyRequiredFlags(tabs, props.required)
})
const resolvedTabs = computed(() => {
  let tabs = baseTabs.value
  if (!tabs) return null
  if (props.transformTabs) tabs = props.transformTabs(tabs, localDoc)
  return validTabs(tabs) ? tabs : null
})

// ── Validation ──

function validate() {
  if (loading.value || !resolvedTabs.value || layoutError.value) { error.value = layoutError.value || __('Wait for the form layout to load before submitting.'); return false }
  if (dependencyPending.value > 0 || props.dependencyState?.pending || props.dependencyState?.error) return false
  if (!detailsReady.value) { error.value = __(props.getGuidance?.(localDoc) || 'Complete the required property details first.'); return false }
  error.value = ''
  const allFields = []
  for (const tab of resolvedTabs.value || []) {
    if (tab.hidden) continue
    for (const sec of tab.sections || []) {
      if (sec.hidden) continue
      for (const col of sec.columns || []) {
        for (const f of col.fields || []) allFields.push(f)
      }
    }
  }

  let doctypesMeta = {}
  if (props.doctype) {
    doctypesMeta = getMeta(props.doctype)?.doctypesMeta || {}
  }

  const propertyOverrides = { ...fieldLayoutContext.fieldPropertyOverrides }
  for (const [key, policy] of Object.entries(fieldLayoutContext.fieldPolicyOverrides)) {
    propertyOverrides[key] = { ...(propertyOverrides[key] || {}), ...policy }
  }
  const missing = findMissingMandatory(allFields, localDoc, {
    propertyOverrides,
    doctypesMeta,
  })
  if (missing.length > 0) {
    error.value = __('Mandatory fields required: {0}', [missing.join(', ')])
    return false
  }
  const listingError = listingSection.value?.validate()
  if (listingError) { error.value = __(listingError); return false }
  return true
}

// ── Close handlers ──

function handleCancel() {
  if (submissionPending.value) return
  show.value = false
  cancel()
}

function requestVisibility(value) {
  if (!value && submissionPending.value) return
  show.value = value
}

// Catches overlay click / escape key close
watch(show, (val) => {
  if (!val) cancel()
})

// ── Actions ──

const actionLoadingMap = reactive({})

const resolvedActions = computed(() => {
  // Custom actions — full control, onSubmit ignored
  if (props.actions) {
    return props.actions.map((action, idx) => ({
      label: action.label || '',
      variant: action.variant,
      theme: action.theme,
      icon: action.icon,
      loading: actionLoadingMap[idx] || false,
      onClick: async () => {
        if (resolved || !show.value || submissionPending.value) return
        if (action.onClick) {
          submissionPending.value = true
          actionLoadingMap[idx] = true
          try {
            await action.onClick({
              data: submissionData(),
              close: (result) => {
                show.value = false
                submit(result !== undefined ? result : submissionData())
              },
              validate,
            })
          } catch (reason) {
            error.value = reason.messages?.[0] || reason.message || __('An error occurred')
          } finally {
            actionLoadingMap[idx] = false
            submissionPending.value = false
          }
        } else {
          // Action without onClick — default: validate + close
          if (!validate()) return
          show.value = false
          submit(submissionData())
        }
      },
    }))
  }

  // Default buttons — Submit (always) + Cancel (if cancelLabel provided)
  const buttons = [
    {
      label: props.submitLabel,
      variant: 'solid',
      loading: actionLoadingMap[0] || false,
      onClick: async () => {
        if (resolved || !show.value || submissionPending.value) return
        if (!validate()) return
        const data = submissionData()
        if (props.onSubmit) {
          submissionPending.value = true
          actionLoadingMap[0] = true
          try {
            await props.onSubmit(data, { listingDocuments: listingSection.value?.documents || [] })
          } catch (e) {
            error.value = e.messages?.[0] || e.message || __('An error occurred')
            return // stay open
          } finally {
            actionLoadingMap[0] = false
            submissionPending.value = false
          }
        }
        show.value = false
        submit(data)
      },
    },
  ]

  if (props.cancelLabel) {
    buttons.push({
      label: props.cancelLabel,
      loading: false,
      cancel: true,
      onClick: () => {
        if (submissionPending.value || resolved) return
        show.value = false
        cancel()
      },
    })
  }

  return buttons
})
</script>
