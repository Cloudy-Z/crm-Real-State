<template>
  <LayoutHeader v-if="isNew || doc.name">
    <template #left-header>
      <Breadcrumbs :items="breadcrumbs" />
    </template>
    <template #right-header>
      <div class="flex items-center gap-2">
        <Button
          v-if="doctype === 'Real Estate Unit Type' && !isNew && doc.name && (isManager() || getUser()?.name === 'Administrator')"
          type="button"
          :label="__('Configure popup fields')"
          variant="subtle"
          icon-left="settings"
          @click="openRealEstateControlPanel(doc.name)"
        />
        <Button
          v-if="isManager() && !isMobileView"
          :label="__('Edit Layout')"
          variant="subtle"
          icon-left="layout-template"
          @click="showLayoutEditor = true"
        />
        <Button
          v-if="canReleaseLease"
          :label="__('Return to Market')"
          variant="subtle"
          icon-left="rotate-ccw"
          :loading="releasingLease"
          @click="releaseLease"
        />
        <Button
          v-if="!isNew && canDelete"
          :label="__('Delete')"
          variant="subtle"
          theme="red"
          icon-left="trash-2"
          @click="showDeleteModal = true"
        />
        <Button
          :label="isNew ? __('Create') : __('Save')"
          variant="solid"
          :loading="saving"
          :disabled="!canWrite || !layout.data || layout.loading || saving || createLocked || (doctype === 'Real Estate Unit' && (unitTypeState.pending || !!unitTypeState.error || !unitTypeState.schema || dependenciesPending || !!dependenciesError))"
          @click="saveRecord"
        />
      </div>
    </template>
  </LayoutHeader>

  <div
    v-if="isNew || doc.name"
    class="flex h-full min-h-0 flex-1 flex-col overflow-y-auto bg-surface-gray-1"
  >
    <div class="mx-auto flex w-full max-w-7xl flex-col gap-5 p-4 sm:p-6">
      <section class="rounded-xl border bg-surface-white p-5 shadow-sm">
        <div class="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div class="min-w-0">
            <p class="text-sm font-medium text-ink-gray-5">
              {{ __(config.entityLabel) }}
            </p>
            <h1 class="mt-1 truncate text-2xl font-semibold text-ink-gray-9">
              {{ title }}
            </h1>
            <p v-if="!isNew" class="mt-1 text-sm text-ink-gray-5">
              {{ doc.name }}
            </p>
          </div>
          <div
            v-if="summaryRows.length"
            class="grid min-w-0 flex-1 grid-cols-1 gap-2 sm:grid-cols-2 lg:max-w-3xl lg:grid-cols-3"
          >
            <div
              v-for="row in summaryRows"
              :key="row.fieldname"
              class="rounded-lg bg-surface-gray-1 px-3 py-2"
            >
              <p class="text-xs font-medium text-ink-gray-5">
                {{ __(row.label) }}
              </p>
              <p class="mt-1 truncate text-sm text-ink-gray-9">
                {{ formatSummaryValue(row.value, row.fieldname) }}
              </p>
            </div>
          </div>
        </div>
      </section>

      <section
        v-if="showUnitInsights"
        class="grid gap-3 rounded-xl border bg-surface-white p-4 shadow-sm sm:grid-cols-3"
      >
        <div class="rounded-lg bg-surface-gray-1 px-3 py-2">
          <p class="text-xs font-medium text-ink-gray-5">{{ __('Unit views') }}</p>
          <p class="mt-1 text-lg font-semibold text-ink-gray-9">{{ unitInsights?.view_count || 0 }}</p>
        </div>
        <div class="rounded-lg bg-surface-gray-1 px-3 py-2">
          <p class="text-xs font-medium text-ink-gray-5">{{ __('Active interested Buyers') }}</p>
          <p class="mt-1 text-lg font-semibold text-ink-gray-9">{{ unitInsights?.active_buyer_interest_count || 0 }}</p>
        </div>
        <div class="rounded-lg bg-surface-gray-1 px-3 py-2">
          <p class="text-xs font-medium text-ink-gray-5">{{ __('All linked Buyers') }}</p>
          <p class="mt-1 text-lg font-semibold text-ink-gray-9">{{ unitInsights?.total_buyer_interest_count || 0 }}</p>
        </div>
      </section>

      <section v-if="showUnitInsights && unitInsights?.readiness" class="rounded-xl border bg-surface-white p-4 shadow-sm">
        <h2 class="text-base font-semibold text-ink-gray-9">{{ unitInsights.readiness.ready ? __('Ready for inventory') : __('Not ready for inventory') }}</h2>
        <ul v-if="unitInsights.readiness.missing?.length" class="mt-2 list-disc ps-5 text-sm text-ink-gray-7">
          <li v-for="reason in unitInsights.readiness.missing" :key="reason">{{ __(readinessLabel(reason)) }}</li>
        </ul>
        <p class="mt-2 text-xs text-ink-gray-6">{{ __('Commercial readiness is separate from the Listing Documents checklist below. The server rechecks publication eligibility on save.') }}</p>
      </section>
      <section class="rounded-xl border bg-surface-white p-4 shadow-sm sm:p-6">
        <p v-if="doctype === 'Real Estate Unit' && isNew" class="mb-3 text-sm text-ink-gray-6" role="status">{{ __(unitIntakeStage(doc, unitOptions)) }}</p>
        <p v-if="doctype === 'Real Estate Unit' && unitTypeState.pending" class="mb-3 text-sm text-ink-gray-6" role="status">{{ __('Loading property form settings...') }}</p>
        <div v-if="doctype === 'Real Estate Unit' && unitTypeState.error" class="mb-3 flex items-center gap-3" role="alert">
          <p class="text-sm text-ink-gray-6">{{ __(unitTypeState.error) }}</p>
          <Button type="button" :label="__('Retry form settings')" @click="unitTypeSettings.retry(doc)" />
        </div>
        <p v-if="dependenciesPending" class="mb-3 text-sm text-ink-gray-6" role="status">{{ __('Resolving the current property location and Owner defaults…') }}</p>
        <div v-if="dependenciesError" class="mb-3 flex flex-wrap items-center gap-3" role="alert">
          <p class="text-sm text-ink-red-3">{{ __(dependenciesError) }}</p>
          <Button type="button" :label="__('Retry property details')" :disabled="dependenciesPending" @click="unitDependencies.retry(doc)" />
        </div>
        <UnitIntakeLayout v-if="layout.data && doctype === 'Real Estate Unit'" :key="canWrite ? 'write' : 'read'" :tabs="unitTabs" :doc="doc" :progressive="isNew" :typeSettings="unitOptions.typeSettings" :schema="unitOptions.schema" :context="canWrite ? null : fieldLayoutContext" />
        <FieldLayout
          v-else-if="layout.data"
          :key="canWrite ? 'write' : 'read'"
          :tabs="layout.data"
          :data="doc"
          :doctype="doctype"
          :context="canWrite ? null : fieldLayoutContext"
        />
        <div v-else class="py-10 text-center text-sm text-ink-gray-5">
          {{ __('Loading form...') }}
          <div v-if="layout.error" class="mt-3" role="alert">
            <p>{{ __('The form layout could not be loaded. Retry before saving.') }}</p>
            <Button type="button" :label="__('Retry form layout')" @click="layout.reload()" />
          </div>
        </div>
        <ListingDocuments v-if="doctype === 'Real Estate Unit' && layout.data && (!isNew || unitIntakeStep(doc, unitOptions) === 3)" ref="listingSection" :doc="doc" :original="isNew ? {} : document.originalDoc || {}" :typeSettings="unitOptions.typeSettings" :disabled="!canWrite || saving" />
        <ErrorMessage v-if="formError" class="mt-4" :message="__(formError)" />
      </section>

      <section
        v-if="showPhasesPanel"
        class="rounded-xl border bg-surface-white p-4 shadow-sm sm:p-6"
      >
        <div class="flex items-center justify-between gap-3">
          <h2 class="text-base font-semibold text-ink-gray-9">
            {{ __('Phases') }}
            <span class="ml-1 text-sm font-normal text-ink-gray-5">
              ({{ phases.data?.length || 0 }})
            </span>
          </h2>
          <Button
            v-if="doctypePermissions.data?.create"
            :label="__('Add Phase')"
            variant="subtle"
            icon-left="plus"
            @click="addPhase"
          />
        </div>
        <p
          v-if="!phases.data?.length"
          class="mt-3 text-sm text-ink-gray-5"
        >
          {{ __('This Compound has no Phases yet.') }}
        </p>
        <ul v-else class="mt-3 divide-y rounded-lg border">
          <li
            v-for="phase in phases.data"
            :key="phase.name"
            class="flex cursor-pointer items-center justify-between gap-3 px-3 py-2 text-sm hover:bg-surface-gray-1"
            @click="openPhase(phase.name)"
          >
            <span class="truncate text-ink-gray-9">
              {{ phase.project_name || phase.name }}
            </span>
            <span class="shrink-0 text-ink-gray-5">
              {{ phase.status || __('No status') }}
            </span>
          </li>
        </ul>
      </section>
    </div>
  </div>

  <ErrorPage
    v-else-if="errorTitle"
    :errorTitle="errorTitle"
    :errorMessage="errorMessage"
  />

  <DataFieldsModal
    v-if="showLayoutEditor"
    v-model="showLayoutEditor"
    :doctype="doctype"
    @reload="layout.reload"
  />

  <DeleteLinkedDocModal
    v-if="showDeleteModal && !isNew"
    v-model="showDeleteModal"
    :doctype="doctype"
    :docname="recordId"
    :name="config.listRouteName"
  />
</template>

<script setup>
import { isDeliveryField, formatDeliveryMonth } from '@/utils/deliveryMonth'
import DataFieldsModal from '@/components/Modals/DataFieldsModal.vue'
import DeleteLinkedDocModal from '@/components/DeleteLinkedDocModal.vue'
import ErrorPage from '@/components/ErrorPage.vue'
import FieldLayout from '@/components/FieldLayout/FieldLayout.vue'
import UnitIntakeLayout from '@/components/UnitIntakeLayout.vue'
import ListingDocuments from '@/components/ListingDocuments.vue'
import LayoutHeader from '@/components/LayoutHeader.vue'
import { createUnitIntakeDependencies, createUnitTypeSettings, readinessLabel, unitDraftPayload, unitFormTabs, unitIntakeStage, unitIntakeStep, unitLayoutPolicy, unitPolicyValidation } from '@/utils/unitIntake'
import { openRealEstateControlPanel } from '@/utils/realEstateControlPanel'
import { newDocumentPayload, usePopupSubmission } from '@/utils/popupSubmission'
import { isMobileView } from '@/composables/settings'
import { useDocument } from '@/data/document'
import { usersStore } from '@/stores/users'
import {
  newRealEstateDocument,
  realEstateDependentLinkFilters,
  realEstateEntityByDoctype,
} from '@/utils/realEstate'
import { Breadcrumbs, call, createResource, toast, usePageMeta } from 'frappe-ui'
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

const props = defineProps({
  recordId: { type: String, required: true },
})

const route = useRoute()
const router = useRouter()
const { isManager, getUser } = usersStore()

const config = route.meta?.realEstate || realEstateEntityByDoctype(route.meta?.doctype)
const doctype = config.doctype
const isNew = computed(() => props.recordId === 'new')
const docname = isNew.value ? null : props.recordId

const showDeleteModal = ref(false)
const showLayoutEditor = ref(false)
const formError = ref('')
const listingSection = ref(null)
const errorTitle = ref('')
const errorMessage = ref('')

const {
  document,
  permissions,
  error,
  triggerOnBeforeCreate,
  triggerOnValidate,
  checkMandatory,
  triggerOnRender,
} = useDocument(doctype, docname)

const doc = computed(() => document.doc || {})
const unitInsights = ref(null)
const persistedOwner = computed(() => isNew.value ? '' : document.originalDoc?.owner_lead || '')
const unitTypeState = reactive({ settings: null, pending: false, error: '' })
const unitTypeSettings = createUnitTypeSettings(call, unitTypeState)
const dependencyState = reactive({})
const unitDependencies = createUnitIntakeDependencies(call, dependencyState)
const dependenciesPending = computed(() => dependencyState.projectPending || dependencyState.ownerPending)
const dependenciesError = computed(() => dependencyState.projectError || dependencyState.ownerError)
const unitOptions = computed(() => ({
  persistedOwner: persistedOwner.value,
  persistedDoc: isNew.value ? {} : document.originalDoc || {},
  isNew: isNew.value,
  progressive: true,
  canConfirmHandover: isManager() || getUser()?.name === 'Administrator',
  typeSettings: unitTypeSettings.current(doc.value),
  schema: unitTypeSettings.schema(doc.value),
}))
watch(() => [document.doc, doc.value.physical_unit_type, doc.value.unit_category, doc.value.inventory_type], () => {
  if (doctype === 'Real Estate Unit' && document.doc) unitTypeSettings.update(document.doc)
}, { immediate: true, flush: 'sync' })
const viewedUnitNames = new Set()
const showUnitInsights = computed(() =>
  doctype === 'Real Estate Unit' && !isNew.value && Boolean(doc.value?.name),
)

watch(
  () => doc.value?.name,
  async (name) => {
    if (doctype !== 'Real Estate Unit' || !name || viewedUnitNames.has(name)) return
    viewedUnitNames.add(name)
    try {
      // frappe.client.get used by the portal does not write View Log. This
      // endpoint records one unique current-user view and returns live counts.
      unitInsights.value = await call(
        'real_estate_crm_customs.owner_workflow.log_unit_view',
        { unit: name },
      )
    } catch {
      // Reading a Unit must remain possible even if optional analytics fails.
    }
  },
  { immediate: true },
)
const doctypePermissions = createResource({
  url: 'real_estate_crm_customs.api.get_real_estate_doctype_permissions',
  params: { doctype },
  auto: true,
})
const canWrite = computed(() =>
  isNew.value
    ? Boolean(doctypePermissions.data?.create)
    : Boolean(permissions.data?.permissions?.write),
)
const canDelete = computed(
  () => permissions.data?.permissions?.delete || false,
)
let disposed = false
const creation = usePopupSubmission(__('Could not create document'))
const createLocked = computed(() => isNew.value && (creation.saved.value || creation.uncertain.value))
const submitting = ref(false)
const saving = computed(() => submitting.value || document.save?.loading || create.loading)
// A Rented Unit returns to the market only through this manager action.
const releasingLease = ref(false)
const canReleaseLease = computed(
  () =>
    doctype === 'Real Estate Unit' &&
    !isNew.value &&
    doc.value?.status === 'Rented' &&
    isManager(),
)
async function releaseLease() {
  if (releasingLease.value) return
  if (!window.confirm(__('The lease has ended and this Unit is available again?'))) return
  releasingLease.value = true
  try {
    await call('real_estate_crm_customs.api.release_rented_unit', {
      unit: doc.value.name,
    })
    await document.reload()
    toast.success(__('Unit returned to the market as Available.'))
  } catch (err) {
    toast.error(err.messages?.[0] || err.message || __('Could not return the Unit to the market.'))
  } finally {
    releasingLease.value = false
  }
}
const title = computed(() => {
  if (isNew.value) return __('New {0}', [config.entityLabel])
  return doc.value?.[config.primaryField] || doc.value?.name || props.recordId
})

const summaryRows = computed(() =>
  (config.summaryFields || config.secondaryFields || [])
    .filter((fieldname) => doc.value?.[fieldname] !== undefined)
    .map((fieldname) => ({
      fieldname,
      label: config.fieldLabels?.[fieldname] || fieldname,
      value: isDeliveryField(fieldname) ? formatDeliveryMonth(doc.value?.[fieldname]) : doc.value?.[fieldname],
    })),
)

const breadcrumbs = computed(() => [
  {
    label: __(config.label),
    route: {
      name: config.listRouteName,
      params: route.query.viewType
        ? { viewType: route.query.viewType }
        : undefined,
      query: route.query.view ? { view: route.query.view } : undefined,
    },
  },
  {
    label: title.value,
    route: isNew.value
      ? undefined
      : {
          name: config.formRouteName,
          params: { recordId: props.recordId },
        },
  },
])

const layout = createResource({
  url: 'crm.fcrm.doctype.crm_fields_layout.crm_fields_layout.get_fields_layout',
  cache: ['RealEstateDataFields', doctype],
  params: { doctype, type: 'Data Fields' },
  auto: true,
})

const unitTabs = computed(() => unitFormTabs(layout.data, doc.value, unitOptions.value))
watch(() => unitLayoutPolicy(layout.data, doc.value, unitOptions.value), policy => {
  if (doctype === 'Real Estate Unit') document.fieldPolicyOverrides = policy
}, { immediate: true, flush: 'sync' })

const fieldLayoutContext = computed(() => {
  const fieldPropertyOverrides = {
    ...(document.fieldPropertyOverrides || {}),
  }
  if (!canWrite.value) {
    for (const topLevel of layout.data || []) {
      const sections = Array.isArray(topLevel.sections)
        ? topLevel.sections
        : [topLevel]
      for (const section of sections) {
        for (const column of section.columns || []) {
          for (const field of column.fields || []) {
            const fieldname = field.fieldname || field.name || field
            fieldPropertyOverrides[fieldname] = {
              ...(fieldPropertyOverrides[fieldname] || {}),
              read_only: true,
            }
          }
        }
      }
    }
  }
  return { fieldPropertyOverrides, fieldPolicyOverrides: document.fieldPolicyOverrides || {} }
})

const create = createResource({ url: 'frappe.client.insert' })

/**
 * Apply link filters that depend on other fields of this record
 * (Unit Type by Unit Category, Parent Compound limited to Compounds).
 * Existing script overrides for the same field are preserved.
 */
function applyDependentLinkFilters() {
  const dependent = realEstateDependentLinkFilters(doctype, document.doc)
  if (!Object.keys(dependent).length) return
  if (!document.fieldPropertyOverrides) document.fieldPropertyOverrides = {}
  for (const [fieldname, value] of Object.entries(dependent)) {
    const current = document.fieldPropertyOverrides[fieldname] || {}
    if (current.link_filters === value.link_filters) continue
    document.fieldPropertyOverrides[fieldname] = { ...current, ...value }
  }
}

watch(
  () => [
    document.doc?.name,
    document.doc?.unit_category,
    document.doc?.record_type,
    document.doc?.destination,
    document.doc?.developer,
  ],
  applyDependentLinkFilters,
  { immediate: true },
)

// Owner intent is a one-time prefill, never a rewrite of this Unit's selection.
watch(() => document.doc?.inventory_type, (inventory, previous) => {
  if (doctype !== 'Real Estate Unit' || !isNew.value || !previous || inventory === previous) return
  if (inventory === 'Primary') document.doc.owner_lead = ''
  if (inventory !== 'Resale') document.doc.listing_purpose = 'For Sale'
  else if (!document.doc.owner_lead) document.doc.listing_purpose = ''
})
watch(() => document.doc?.owner_lead, () => {
  if (doctype === 'Real Estate Unit' && isNew.value && document.doc) unitDependencies.owner(document.doc)
}, { flush: 'sync' })
watch(() => document.doc?.listing_purpose, purpose => {
  if (purpose) dependencyState.ownerError = ''
})

watch(() => document.doc?.project, (project, previous) => {
  if (doctype !== 'Real Estate Unit' || !document.doc || (!isNew.value && !previous && !document.isDirty)) return
  unitDependencies.project(document.doc, { project: previous })
}, { flush: 'sync' })

// A Unit Type from another category is cleared when the category changes,
// so the saved category always matches the Unit Type (the server enforces it).
// createUnitTypeSettings handles category checks with the same readable,
// active master lookup used by Add Property and ignores stale responses.

const showPhasesPanel = computed(
  () =>
    doctype === 'Real Estate Project' &&
    !isNew.value &&
    Boolean(doc.value?.name) &&
    doc.value?.record_type !== 'Phase',
)

const phases = createResource({
  url: 'frappe.client.get_list',
  makeParams() {
    return {
      doctype: 'Real Estate Project',
      filters: { parent_compound: props.recordId },
      fields: ['name', 'project_name', 'status'],
      order_by: 'project_name asc',
      limit_page_length: 0,
    }
  },
  auto: doctype === 'Real Estate Project' && !isNew.value,
})

function openPhase(name) {
  router.push({ name: config.formRouteName, params: { recordId: name } })
}

function addPhase() {
  router.push({
    name: config.formRouteName,
    params: { recordId: 'new' },
    query: { parent_compound: props.recordId },
  })
}

function formatSummaryValue(value, fieldname) {
  if (fieldname === 'total_selling_price' && !Number(value)) return __('Price not set')
  if (['total_selling_price', 'rental_monthly_rate'].includes(fieldname) && value != null) return value
  if (value === null || value === undefined || value === '') return __('—')
  if (value === 1 || value === true) return __('Yes')
  if (value === 0 || value === false) return __('No')
  return value
}

async function saveRecord() {
  if (saving.value || createLocked.value || disposed) return
  submitting.value = true
  try { await performSaveRecord() }
  catch (reason) { formError.value = reason.messages?.[0] || reason.message || __('Could not save the document. Review the entered values and retry.') }
  finally { submitting.value = false }
}

async function performSaveRecord() {
  formError.value = ''
  if (!layout.data || layout.loading || layout.error) { formError.value = __('The form layout is unavailable. Reload it before saving.'); return }
  if (doctype === 'Real Estate Unit') await unitDependencies.wait()
  if (dependenciesPending.value || dependenciesError.value) { formError.value = dependenciesError.value || __('Wait for the current property details to finish loading.'); return }
  if (doctype === 'Real Estate Unit' && (unitTypeState.pending || unitTypeState.error || !unitTypeSettings.schema(doc.value))) return
  if (!canWrite.value) {
    formError.value = isNew.value
      ? __('You do not have permission to create this document.')
      : __('You do not have permission to update this document.')
    return
  }
  if (doctype === 'Real Estate Unit') {
    if (isNew.value && unitIntakeStep(doc.value, unitOptions.value) < 3) {
      formError.value = __(unitIntakeStage(doc.value, unitOptions.value))
      return
    }
    const listingError = listingSection.value?.validate()
    if (listingError) { formError.value = listingError; return }
    const failures = unitPolicyValidation(layout.data, doc.value, unitOptions.value)
    if (failures.length) { formError.value = failures.join('; '); return }
  }
  if (isNew.value) {
    try {
      await triggerOnBeforeCreate?.()
      await triggerOnValidate?.()
    } catch (err) {
      formError.value =
        err.messages?.[0] || err.message || __('Could not validate document')
      return
    }
    if (doctype === 'Real Estate Unit' && (unitTypeState.pending || !unitTypeSettings.schema(doc.value))) return
    if (doctype === 'Real Estate Unit') {
      const listingError = listingSection.value?.validate()
      if (listingError) { formError.value = listingError; return }
      const failures = unitPolicyValidation(layout.data, doc.value, unitOptions.value)
      if (failures.length) { formError.value = failures.join('; '); return }
    }
    const mandatory = checkMandatory(document.doc)
    if (mandatory) { formError.value = typeof mandatory === 'string' ? mandatory : __('Complete the required fields before creating the Unit.'); return }
    if (disposed) return
    const payload = newDocumentPayload(doctype, doctype === 'Real Estate Unit'
      ? unitDraftPayload(document.doc, layout.data, { ...unitOptions.value, listingDocuments: listingSection.value?.documents || [] })
      : document.doc)
    await creation.submit(
      () => creation.insert(() => create.submit({ doc: payload })),
      async ({ name }) => {
        if (disposed) return
        toast.success(__('{0} created successfully', [config.entityLabel]))
        try {
          const failure = await router.replace({ name: config.formRouteName, params: { recordId: name } })
          if (failure) throw failure
        } catch {
          throw new Error(__('Open {0} from the list. Do not create it again.', [name]))
        }
      },
    )
    if (creation.error.value) formError.value = creation.error.value
    return
  }

  const mandatory = checkMandatory(document.doc)
  if (mandatory) { formError.value = typeof mandatory === 'string' ? mandatory : __('Complete the required fields before saving.'); return }
  await document.save.submit(null, {
    beforeSubmit(params) {
      if (doctype === 'Real Estate Unit') params.fieldname = unitDraftPayload(params.fieldname, layout.data, {
        ...unitOptions.value, persistedDoc: document.originalDoc || {}, listingDocuments: listingSection.value?.documents || [],
      })
    },
    ...(doctype === 'Real Estate Unit' ? { validate() {
      if (unitTypeState.pending || !unitTypeSettings.schema(doc.value)) return __('Retry property form settings before saving.')
      if (dependenciesPending.value || dependenciesError.value) return dependenciesError.value || __('Wait for the current property details to finish loading.')
      const listingError = listingSection.value?.validate()
      if (listingError) return __(listingError)
      return unitPolicyValidation(layout.data, doc.value, unitOptions.value).join('; ')
    } } : {}),
    onSuccess() {
      toast.success(__('{0} updated successfully', [config.entityLabel]))
      document.reload?.()
      if (showUnitInsights.value) call('real_estate_crm_customs.owner_workflow.get_unit_insights', { unit: doc.value.name }).then(result => { unitInsights.value = result }).catch(() => { unitInsights.value = null })
    },
    onError(err) {
      formError.value =
        err.messages?.[0] || err.message || __('Could not update document')
    },
  })
}

watch(error, (err) => {
  if (!err) {
    errorTitle.value = ''
    errorMessage.value = ''
    return
  }
  errorTitle.value = __(
    err.exc_type === 'DoesNotExistError'
      ? 'Document not found'
      : 'Error occurred',
  )
  errorMessage.value = __(err.messages?.[0] || 'An error occurred')
})

usePageMeta(() => ({ title: title.value }))

onMounted(async () => {
  if (isNew.value) {
    document.doc = newRealEstateDocument(config)
    if (doctype === 'Real Estate Unit') document.doc.listing_purpose = document.doc.inventory_type === 'Primary' ? 'For Sale' : ''
    document.fieldPropertyOverrides = {}
    if (doctype === 'Real Estate Project' && route.query.parent_compound) {
      document.doc.record_type = 'Phase'
      document.doc.parent_compound = String(route.query.parent_compound)
    }
  }
  applyDependentLinkFilters()
  await triggerOnRender?.()
})

onBeforeUnmount(() => {
  disposed = true
  unitTypeSettings.invalidate()
  unitDependencies.dispose()
  if (doctype === 'Real Estate Unit') document.fieldPolicyOverrides = {}
  if (!isNew.value) return
  document.doc = newRealEstateDocument(config)
  document.fieldPropertyOverrides = {}
})
</script>
