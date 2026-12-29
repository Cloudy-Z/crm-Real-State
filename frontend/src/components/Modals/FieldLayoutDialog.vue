<template>
  <Dialog v-model="show" :options="{ size: size }">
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
        <div v-if="resolvedTabs">
          <FieldLayout
            :tabs="resolvedTabs"
            :data="localDoc"
            :doctype="doctype || ''"
            :context="fieldLayoutContext"
          />
          <ErrorMessage class="mt-2" :message="error" />
        </div>
        <div v-else-if="loading" class="py-8 text-center text-ink-gray-5">
          {{ __('Loading...') }}
        </div>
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
            :disabled="dependencyPending > 0 || !!dependencyState?.pending || !!dependencyState?.error"
            @click="action.onClick"
          />
        </div>
      </div>
    </template>
  </Dialog>
</template>

<script setup>
import FieldLayout from '@/components/FieldLayout/FieldLayout.vue'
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
  submitLabel: { type: String, default: 'Submit' },
  cancelLabel: { type: String, default: null },
})

const emit = defineEmits(['resolve'])

const show = ref(true)
const error = ref('')
const loading = ref(false)
const dependencyPending = ref(0)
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

const localDoc = reactive({ ...props.defaults })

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

if (props.tabs || props.fields) {
  // Static layout — nothing to fetch
} else if (props.doctype && props.fieldnames) {
  loading.value = true
  const { doctypeMeta } = getMeta(props.doctype)
  watch(
    doctypeMeta,
    (meta) => {
      if (!meta) return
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
  createResource({
    url: 'crm.fcrm.doctype.crm_fields_layout.crm_fields_layout.get_fields_layout',
    params: { doctype: props.doctype, type: 'Quick Entry' },
    auto: true,
    onSuccess: (data) => {
      fetchedTabs.value = data
      loading.value = false
    },
    onError: () => {
      loading.value = false
      error.value = __('Failed to load fields layout')
    },
  })
}

const baseTabs = computed(() => {
  const fields = typeof props.fields === 'function' ? props.fields(localDoc) : props.fields
  let tabs = props.tabs || (fields ? wrapFieldsInTab(fields) : null)
  if (!tabs) tabs = fetchedTabs.value
  if (!tabs) return null
  return applyRequiredFlags(tabs, props.required)
})
const resolvedTabs = computed(() => {
  let tabs = baseTabs.value
  if (!tabs) return null
  if (props.transformTabs) tabs = props.transformTabs(tabs, localDoc)
  return tabs
})

// ── Validation ──

function validate() {
  if (dependencyPending.value > 0 || props.dependencyState?.pending || props.dependencyState?.error) return false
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
  return true
}

// ── Close handlers ──

function handleCancel() {
  show.value = false
  cancel()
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
        if (action.onClick) {
          actionLoadingMap[idx] = true
          try {
            await action.onClick({
              data: { ...localDoc },
              close: (result) => {
                show.value = false
                submit(result !== undefined ? result : { ...localDoc })
              },
              validate,
            })
          } finally {
            actionLoadingMap[idx] = false
          }
        } else {
          // Action without onClick — default: validate + close
          if (!validate()) return
          show.value = false
          submit({ ...localDoc })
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
        if (!validate()) return
        const data = { ...localDoc }
        if (props.onSubmit) {
          actionLoadingMap[0] = true
          try {
            await props.onSubmit(data)
          } catch (e) {
            error.value = e.message || __('An error occurred')
            return // stay open
          } finally {
            actionLoadingMap[0] = false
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
      onClick: () => {
        show.value = false
        cancel()
      },
    })
  }

  return buttons
})
</script>
