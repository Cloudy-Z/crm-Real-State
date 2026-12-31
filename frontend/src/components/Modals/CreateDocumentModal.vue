<template>
  <Dialog v-model="dialogShow" :disable-outside-click-to-close="loading" :options="dialogOptions">
    <template #body>
      <div class="bg-surface-modal px-4 pb-6 pt-5 sm:px-6">
        <div class="mb-5 flex items-center justify-between">
          <div>
            <h3 class="text-2xl font-semibold leading-6 text-ink-gray-9">
              {{ __(dialogOptions.title) || __('Untitled') }}
            </h3>
          </div>
          <div class="flex items-center gap-1">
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
        <div v-if="tabs.data">
          <FieldLayout :tabs="tabs.data" :data="_data.doc" :doctype="doctype" />
        </div>
        <ErrorMessage v-if="error" role="alert" class="mt-2" :message="error" />
      </div>
      <div class="px-4 pb-7 pt-4 sm:px-6">
        <div class="space-y-2">
          <Button
            v-for="action in dialogOptions.actions"
            :key="action.label"
            class="w-full"
            v-bind="action"
            :label="__(action.label)"
            :loading="loading"
            :disabled="loading || saved || uncertain || !doctype"
          />
        </div>
      </div>
    </template>
  </Dialog>
</template>

<script setup>
import FieldLayout from '@/components/FieldLayout/FieldLayout.vue'
import EditIcon from '@/components/Icons/EditIcon.vue'
import { usersStore } from '@/stores/users'
import { getMeta } from '@/stores/meta'
import { useDocument } from '@/data/document'
import { isMobileView } from '@/composables/settings'
import { showQuickEntryModal, quickEntryProps } from '@/composables/modals'
import { createResource, ErrorMessage, call } from 'frappe-ui'
import {
  newDocumentDraft,
  newDocumentPayload,
  resolvePopupDoctype,
  usePopupDialogModel,
  usePopupSubmission,
} from '@/utils/popupSubmission'
import { reactive, nextTick, watch, computed } from 'vue'

const props = defineProps({
  doctype: { type: String, required: true },
  data: { type: [Object, String], default: () => ({}) },
})

const emit = defineEmits(['callback', 'saving'])

const { isManager } = usersStore()

const show = defineModel({ type: Boolean })

const { loading, error, saved, uncertain, reset, insert, submit } = usePopupSubmission(
  __('Could not create document'),
)
const dialogShow = usePopupDialogModel(show, loading)
watch(loading, (saving) => emit('saving', saving), { flush: 'sync' })
const doctype = resolvePopupDoctype(props.doctype)

const { document: _data, triggerOnBeforeCreate } = doctype
  ? useDocument(doctype)
  : { document: reactive({ doc: {} }) }
const { doctypeMeta } = doctype ? getMeta(doctype) : { doctypeMeta: null }

const dialogOptions = computed(() => {
  let titleDoctype = doctype

  if (titleDoctype.startsWith('CRM ') || titleDoctype.startsWith('FCRM ')) {
    titleDoctype = titleDoctype.replace(/^(CRM |FCRM )/, '')
  }

  let title = __('New {0}', [titleDoctype])
  let size = 'xl'
  let actions = [
    {
      label: __('Create'),
      variant: 'solid',
      onClick: () => create(),
    },
  ]

  return { title, size, actions }
})

const tabs = createResource({
  url: 'crm.fcrm.doctype.crm_fields_layout.crm_fields_layout.get_fields_layout',
  cache: ['QuickEntry', doctype],
  params: { doctype, type: 'Quick Entry' },
  auto: Boolean(doctype),
})

watch(
  [tabs, () => doctypeMeta?.value],
  () => {
    if (!tabs.data || !doctypeMeta?.value) return

    if (doctypeMeta.value?.autoname?.toLowerCase() === 'prompt') {
      let hasNewNameField = tabs.data.some((tab) =>
        tab.sections.some((section) =>
          section.columns.some((column) =>
            column.fields.some((field) => field.fieldname === '__newname'),
          ),
        ),
      )

      if (!hasNewNameField) {
        tabs.data[0]?.sections[0]?.columns[0]?.fields.unshift({
          fieldname: '__newname',
          label: __('Name'),
          fieldtype: 'Data',
          reqd: 1,
        })
      }
    }
  },
  { immediate: true, deep: true },
)

async function create() {
  return submit(
    async () => {
      if (!doctype) throw new Error(__('Select a document type before creating'))
      await triggerOnBeforeCreate?.()
      const doc = newDocumentPayload(doctype, _data.doc)
      return insert(() => call('frappe.client.insert', { doc }))
    },
    (doc) => {
      show.value = false
      _data.doc = newDocumentDraft(doctype)
      emit('callback', doc)
    },
  )
}

function seedTextDefault(meta) {
  if (!meta || typeof props.data !== 'string' || !props.data) return
  const fieldname = meta.autoname?.startsWith('field:')
    ? meta.autoname.slice(6)
    : meta.autoname === 'prompt'
      ? '__newname'
      : meta.title_field
  if (fieldname && !_data.doc[fieldname]) _data.doc[fieldname] = props.data
}

watch(
  show,
  (open) => {
    if (!open || !reset()) return
    if (!doctype) {
      error.value = __('Select a document type before creating')
      return
    }
    _data.doc = newDocumentDraft(
      doctype,
      typeof props.data === 'object' ? props.data : {},
    )
    seedTextDefault(doctypeMeta?.value)
  },
  { immediate: true, flush: 'sync' },
)

watch(() => doctypeMeta?.value, seedTextDefault)

function openQuickEntryModal() {
  if (loading.value) return
  showQuickEntryModal.value = true
  quickEntryProps.value = { doctype }
  nextTick(() => (dialogShow.value = false))
}
</script>
