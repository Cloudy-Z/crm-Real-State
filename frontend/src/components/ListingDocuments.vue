<template>
  <section class="mt-5 rounded-xl border border-outline-gray-2 bg-surface-white p-4" :aria-labelledby="headingId">
    <div class="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
      <div>
        <h2 :id="headingId" class="text-base font-semibold text-ink-gray-9">{{ __('Listing Documents') }}</h2>
        <p class="mt-1 max-w-2xl text-xs leading-5 text-ink-gray-6">{{ __('Requirements follow the active Control Panel policy. Save internally at any time; document checks apply to website publication, not internal matching.') }}</p>
      </div>
      <label class="flex shrink-0 items-center gap-2 rounded-lg bg-surface-gray-1 px-3 py-2 text-sm font-medium">
        <input type="checkbox" role="switch" :checked="isChecked(doc.list_on_website)" :disabled="disabled" @change="data.list_on_website = $event.target.checked ? 1 : 0" />
        {{ __('List on Website') }}
      </label>
    </div>
    <p v-if="ownerIntake || doc.owner_lead" class="mt-2 text-xs text-ink-gray-6">{{ __('Owner approval, verified legal evidence and commercial readiness are required before website listing. Complete the Owner workflow first; the server checks eligibility on save.') }}</p>
    <p v-if="existingListed" class="mt-2 rounded-lg bg-surface-orange-1 px-3 py-2 text-xs text-ink-orange-3">{{ __('If saved changes make this listing invalid, the server will remove it from the website. Existing files remain stored; review the current requirements before relisting.') }}</p>
    <p v-if="doc.website_unlisted_reason && !isChecked(doc.list_on_website)" class="mt-2 rounded-lg bg-surface-orange-1 px-3 py-2 text-xs text-ink-orange-3" role="status">{{ __('Website listing paused: {0}', [doc.website_unlisted_reason]) }}</p>
    <div v-if="state.policyPending || state.pending" class="mt-3" role="status" aria-live="polite">
      <p class="text-xs text-ink-gray-5">{{ __('Checking current listing requirements…') }}</p>
      <div v-if="!state.policy && !state.preview" class="mt-2 grid animate-pulse gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-hidden="true"><div v-for="index in 3" :key="index" class="h-24 rounded-lg bg-surface-gray-2" /></div>
    </div>
    <div v-if="state.error || state.policyError" class="mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-surface-gray-1 p-3" role="alert">
      <span class="text-xs text-ink-red-3">{{ __(state.error || state.policyError) }}</span>
      <Button type="button" :label="__('Retry document check')" :disabled="state.policyPending && state.pending" @click="retry" />
    </div>
    <div class="mt-3 grid items-start gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <ListingDocumentUpload
        v-for="document in documents" :key="`${doc.name || 'draft'}:${document.key}`" class="listing-document" :document="document" :disabled="disabled"
        @uploaded="value => attach(document, value)" @state="value => uploadStates[document.key] = value" />
    </div>
    <p v-if="!documents.length && !state.pending && !state.policyPending && !state.error && !state.policyError" class="mt-2 text-xs text-ink-gray-6">{{ __('No listing documents apply to the current inputs.') }}</p>
    <div v-if="state.preview" class="mt-3 space-y-2 text-xs" aria-live="polite">
      <p :class="state.preview.missing.length ? 'text-ink-orange-3' : 'text-ink-gray-7'">{{ state.preview.missing.length ? __('Missing required documents: {0}', [state.preview.missing.join(', ')]) : __('Required documents complete') }}</p>
      <ul v-if="state.preview.warnings.length" class="list-disc space-y-1 ps-4 text-ink-gray-6"><li v-for="label in state.preview.warnings" :key="label">{{ __('Document warning: {0}', [label]) }}</li></ul>
      <div v-if="state.preview.blockers.length" class="rounded bg-surface-gray-1 p-2 text-ink-gray-6">
        <p class="font-medium">{{ __('Commercial checks · reviewed by the server on save') }}</p>
        <ul class="mt-1 list-disc ps-4"><li v-for="reason in state.preview.blockers" :key="reason">{{ __(readinessLabel(reason)) }}</li></ul>
      </div>
    </div>
    <p v-if="publicationError" class="mt-3 rounded-lg bg-surface-orange-1 px-3 py-2 text-xs text-ink-orange-3" role="alert">{{ __(publicationError) }}</p>
  </section>
</template>
<script setup>
import { computed, onBeforeUnmount, reactive, useId, watch } from 'vue'
import { Button, call } from 'frappe-ui'
import ListingDocumentUpload from '@/components/ListingDocumentUpload.vue'
import { readinessLabel } from '@/utils/unitIntake'
import { applicableListingDocuments, createListingPreview, isChecked, listingEvidencePayload, listingPreviewValues, listingPublicationError } from '@/utils/websiteListing'
const props = defineProps({
  doc: { type: Object, required: true }, original: { type: Object, default: () => ({}) },
  typeSettings: { type: Object, default: null }, disabled: { type: Boolean, default: false },
  ownerIntake: { type: Boolean, default: false },
})
// Shared form model is intentionally reactive; changes are staged, not saved.
const data = computed(() => props.doc)
const headingId = `listing-documents-${useId()}`
const state = reactive({}), uploadStates = reactive({})
const preview = createListingPreview(call, state)
const existingListed = computed(() => isChecked(props.original.list_on_website))
const localDocuments = computed(() => applicableListingDocuments(props.doc, state.policy, props.typeSettings))
const documents = computed(() => state.preview?.documents || localDocuments.value)
const uploads = computed(() => documents.value.map(document => uploadStates[document.key] || {}))
const publicationError = computed(() => listingPublicationError(props.doc, state, { existingListed: existingListed.value, uploadPending: uploads.value.some(row => row.pending), uploadErrors: uploads.value.some(row => row.error) }))
watch(() => JSON.stringify([listingPreviewValues(props.doc), props.doc.delivery_legacy_ready, props.typeSettings]), () => preview.update(props.doc), { immediate: true, flush: 'sync' })
preview.loadPolicy()
function retry() { preview.retry(props.doc) }
function attach(document, value) {
  // A late upload cannot add evidence after a classification/policy change.
  if (props.disabled || !documents.value.some(row => row.key === document.key && row.custom === document.custom)) return
  if (document.custom) {
    const rows = (props.doc.website_documents || []).map(row => ({ ...row }))
    const index = rows.findIndex(row => row.document_key === document.key)
    if (index >= 0) rows[index] = { ...rows[index], file: value }
    else rows.push({ document_key: document.key, file: value })
    data.value.website_documents = rows
  } else data.value[document.key] = value
  preview.update(props.doc, { force: true })
}
function payload() { return listingEvidencePayload(props.doc, props.original, documents.value) }
function validate() {
  const error = publicationError.value
  if (error && (state.error || !state.preview)) retry()
  return error
}
// Readiness never displays, serializes or logs filenames/private URLs.
defineExpose({ payload, validate, documents, retry })
onBeforeUnmount(() => preview.dispose())
</script>
<style scoped>
.listing-document { animation: listing-document-in .18s ease; }
@keyframes listing-document-in { from { opacity: 0; transform: translateY(6px); } }
@media (prefers-reduced-motion: reduce) { .listing-document { animation: none; } }
</style>
