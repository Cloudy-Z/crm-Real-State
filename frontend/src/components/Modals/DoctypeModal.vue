<template>
  <Dialog v-model="dialogShow" :disable-outside-click-to-close="loading" :options="{ size: 'xl' }">
    <template #body>
      <div class="bg-surface-modal px-4 pb-6 pt-5 sm:px-6">
        <div class="mb-5 flex items-center justify-between">
          <div class="flex gap-2 items-center">
            <h3 class="text-2xl font-semibold leading-6 text-ink-gray-9">
              {{
                editMode
                  ? __('Edit ' + (doctypeTitle || doctype))
                  : __('Create ' + (doctypeTitle || doctype))
              }}
            </h3>
          </div>
          <div class="flex items-center gap-1">
            <CustomActions
              v-if="document.actions?.length"
              :actions="document.actions"
              :close="() => (dialogShow = false)"
            />
            <Button
              v-if="isManager() && !isMobileView"
              variant="ghost"
              class="w-7"
              :tooltip="__('Edit Fields Layout')"
              :icon="EditIcon"
              :disabled="loading"
              @click="openQuickEntryModal"
            />
            <Button
              variant="ghost"
              class="w-7"
              icon="x"
              :disabled="loading"
              @click="dialogShow = false"
            />
          </div>
        </div>
        <div>
          <FieldLayout
            v-if="layout.data"
            :tabs="layout.data"
            :data="doc"
            :doctype="doctype"
          />
          <ErrorMessage v-if="error" role="alert" class="mt-4" :message="__(error)" />
        </div>
      </div>
      <div class="px-4 pb-7 pt-4 sm:px-6">
        <div class="flex flex-row-reverse gap-2">
          <Button
            variant="solid"
            :label="editMode ? __('Update') : __('Create')"
            :loading="loading || (editMode ? document.save?.loading : _create.loading)"
            :disabled="loading || saved || uncertain || !doctype"
            @click="editMode ? update() : create()"
          />
        </div>
      </div>
    </template>
  </Dialog>
</template>

<script setup>
import EditIcon from '@/components/Icons/EditIcon.vue'
import FieldLayout from '@/components/FieldLayout/FieldLayout.vue'
import CustomActions from '@/components/CustomActions.vue'
import { useDocument } from '@/data/document'
import { globalStore } from '@/stores/global'
import { usersStore } from '@/stores/users'
import { showQuickEntryModal, quickEntryProps } from '@/composables/modals'
import { isMobileView } from '@/composables/settings'
import { setupCustomizations } from '@/utils'
import { call, createResource, toast } from 'frappe-ui'
import {
  newDocumentDraft,
  newDocumentPayload,
  popupErrorMessage,
  resolvePopupDoctype,
  usePopupDialogModel,
  usePopupSubmission,
} from '@/utils/popupSubmission'
import { reactive, computed, watch, nextTick, onMounted } from 'vue'
import { useRouter } from 'vue-router'

const props = defineProps({
  doctypeTitle: { type: String, default: '' },
  doctype: { type: String, default: '' },
  docname: { type: String, default: '' },
  defaults: { type: Object, default: () => ({}) },
})

const show = defineModel({ type: Boolean })

const emit = defineEmits(['afterInsert', 'afterUpdate'])

const router = useRouter()

const { isManager } = usersStore()
const { $dialog, $socket } = globalStore()

const doctype = resolvePopupDoctype(props.doctype)
const { document, scripts, triggerOnRender, triggerOnBeforeCreate } =
  doctype
    ? useDocument(doctype, props.docname || null)
    : { document: reactive({ doc: {} }), scripts: {} }

const doc = computed(() => document.doc || {})

const layout = createResource({
  url: 'crm.fcrm.doctype.crm_fields_layout.crm_fields_layout.get_fields_layout',
  cache: ['Quick Entry', doctype],
  params: { doctype, type: 'Quick Entry' },
  auto: Boolean(doctype),
})

const editMode = computed(() => Boolean(props.docname))
const { loading, error, saved, uncertain, reset, insert, submit } = usePopupSubmission(
  editMode.value ? __('Could not update document') : __('Could not create document'),
)
const dialogShow = usePopupDialogModel(show, loading)

const _create = createResource({
  url: 'frappe.client.insert',
})

async function create() {
  return submit(
    async () => {
      if (!doctype) throw new Error(__('Select a document type before creating'))
      await triggerOnBeforeCreate?.()
      const doc = newDocumentPayload(doctype, document.doc)
      return insert(() => _create.submit({ doc }))
    },
    (d) => {
      show.value = false
      document.doc = newDocumentDraft(doctype)
      emit('afterInsert', d)
    },
  )
}

async function update() {
  return submit(
    () => document.save.submit(null, {
      onError: (err) => {
        error.value = popupErrorMessage(err, __('Could not update document'))
      },
    }),
    (d) => {
      show.value = false
      emit('afterUpdate', d)
    },
  )
}

function openQuickEntryModal() {
  if (loading.value) return
  showQuickEntryModal.value = true
  quickEntryProps.value = { doctype: props.doctype }
  nextTick(() => (dialogShow.value = false))
}

watch(
  () => document.doc,
  async (_doc) => {
    try {
      if (scripts.data?.length) {
        await setupCustomizations(scripts.data, {
          doc: _doc,
          $dialog,
          $socket,
          router,
          toast,
          call,
        })
      }
    } catch (err) {
      error.value = popupErrorMessage(err, __('Could not prepare document'))
    }
  },
  { once: true },
)

watch(show, (open) => {
  if (!open || !reset()) return
  if (!doctype) {
    error.value = __('Select a document type before creating')
  } else if (!editMode.value) {
    document.doc = newDocumentDraft(doctype, props.defaults)
  }
}, { immediate: true, flush: 'sync' })

onMounted(async () => {
  if (editMode.value) {
    document.doc = { ...document.doc, ...props.defaults }
  }
  try {
    await triggerOnRender?.()
  } catch (err) {
    error.value = popupErrorMessage(err, __('Could not prepare document'))
  }
})
</script>
