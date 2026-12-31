<template>
  <CreateDocumentModal
    v-if="showCreateDocumentModal || creatingDocument"
    :key="createDocumentDoctype"
    v-model="showCreateDocumentModal"
    :doctype="createDocumentDoctype"
    :data="createDocumentData"
    @callback="onDocumentCreated"
    @saving="onDocumentSaving"
  />
  <QuickEntryModal
    v-if="showQuickEntryModal"
    v-model="showQuickEntryModal"
    v-bind="quickEntryProps"
  />
  <ChangePasswordModal
    v-if="showChangePasswordModal"
    v-model="showChangePasswordModal"
  />
  <AboutModal v-model="showAboutModal" />
  <FieldLayoutDialogContainer />
</template>
<script setup>
import FieldLayoutDialogContainer from '@/components/Modals/FieldLayoutDialogContainer.vue'
import ChangePasswordModal from '@/components/Modals/ChangePasswordModal.vue'
import CreateDocumentModal from '@/components/Modals/CreateDocumentModal.vue'
import QuickEntryModal from '@/components/Modals/QuickEntryModal.vue'
import AboutModal from '@/components/Modals/AboutModal.vue'
import { toast } from 'frappe-ui'
import { ref } from 'vue'
import { popupErrorMessage } from '@/utils/popupSubmission'
import {
  showCreateDocumentModal,
  createDocumentDoctype,
  createDocumentData,
  createDocumentCallback,
} from '@/composables/document'
import {
  showQuickEntryModal,
  quickEntryProps,
  showAboutModal,
  showChangePasswordModal,
} from '@/composables/modals'

const creatingDocument = ref(false)
let pendingCallback = null

function onDocumentSaving(saving) {
  creatingDocument.value = saving
  if (saving) pendingCallback = createDocumentCallback.value
}

async function onDocumentCreated(data) {
  const callback = creatingDocument.value ? pendingCallback : createDocumentCallback.value
  pendingCallback = null
  if (createDocumentCallback.value === callback) createDocumentCallback.value = null
  if (typeof callback !== 'function') return
  try {
    await callback(data)
  } catch (err) {
    toast.error(__('Document saved, but a follow-up failed: {0}', [
      popupErrorMessage(err, __('Could not complete callback')),
    ]))
  }
}
</script>
