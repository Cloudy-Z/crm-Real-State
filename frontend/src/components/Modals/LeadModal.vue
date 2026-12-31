<template>
  <Dialog v-model="dialogShow" :disable-outside-click-to-close="isLeadCreating" :options="{ size: '3xl' }">
    <template #body>
      <div class="bg-surface-modal px-4 pb-6 pt-5 sm:px-6">
        <div class="mb-5 flex items-center justify-between">
          <div>
            <h3 class="text-2xl font-semibold leading-6 text-ink-gray-9">
              {{ __('Create Lead') }}
            </h3>
          </div>
          <div class="flex items-center gap-1">
            <Button
              v-if="isManager() && !isMobileView"
              variant="ghost"
              class="w-7"
              :tooltip="__('Edit Fields Layout')"
              :icon="EditIcon"
              :disabled="isLeadCreating"
              @click="openQuickEntryModal"
            />
            <Button
              variant="ghost"
              class="w-7"
              icon="x"
              :disabled="isLeadCreating"
              @click="dialogShow = false"
            />
          </div>
        </div>
        <div>
          <FieldLayout v-if="tabs.data" :tabs="tabs.data" :data="lead.doc" />
          <ErrorMessage v-if="error" role="alert" class="mt-4" :message="__(error)" />
        </div>
      </div>
      <div class="px-4 pb-7 pt-4 sm:px-6">
        <div class="flex flex-row-reverse gap-2">
          <Button
            variant="solid"
            :label="__('Create')"
            :loading="isLeadCreating"
            :disabled="isLeadCreating || saved || uncertain"
            @click="createNewLead"
          />
        </div>
      </div>
    </template>
  </Dialog>
</template>

<script setup>
import EditIcon from '@/components/Icons/EditIcon.vue'
import FieldLayout from '@/components/FieldLayout/FieldLayout.vue'
import { usersStore } from '@/stores/users'
import { statusesStore } from '@/stores/statuses'
import { sessionStore } from '@/stores/session'
import { isMobileView } from '@/composables/settings'
import { showQuickEntryModal, quickEntryProps } from '@/composables/modals'
import { useOnboarding, useTelemetry } from 'frappe-ui/frappe'
import { createResource, toast } from 'frappe-ui'
import { useDocument } from '@/data/document'
import {
  BUYER_ROLE,
  LEAD_ROLES,
  canonicalLeadRoleOrDefault,
} from '@/utils/leadRole'
import {
  newDocumentDraft,
  newDocumentPayload,
  popupErrorMessage,
  usePopupDialogModel,
  usePopupSubmission,
} from '@/utils/popupSubmission'
import { computed, watch, nextTick } from 'vue'
import { isNavigationFailure, NavigationFailureType, useRouter } from 'vue-router'

const props = defineProps({
  defaults: { type: Object, default: () => ({}) },
})

const { user } = sessionStore()
const { getUser, isManager } = usersStore()
const { getLeadStatus, statusOptions } = statusesStore()
const { updateOnboardingStep } = useOnboarding('frappecrm')

const show = defineModel({ type: Boolean })
const router = useRouter()
const { loading: isLeadCreating, error, saved, uncertain, reset, insert, submit } = usePopupSubmission(
  __('Could not create lead'),
)
const dialogShow = usePopupDialogModel(show, isLeadCreating)

const { document: lead, triggerOnBeforeCreate } = useDocument('CRM Lead')

const { capture } = useTelemetry()

const leadStatuses = computed(() => statusOptions('lead'))

watch(show, (open) => {
  if (!open || !reset()) return
  lead.doc = newDocumentDraft('CRM Lead', {
    no_of_employees: '1-10',
    ...props.defaults,
    party_type: canonicalLeadRoleOrDefault(props.defaults.party_type || BUYER_ROLE),
  })
  if (!lead.doc.lead_owner) lead.doc.lead_owner = getUser()?.name
  seedStatus()
}, { immediate: true, flush: 'sync' })

function seedStatus() {
  if (!lead.doc.status && leadStatuses.value[0]?.value) {
    lead.doc.status = leadStatuses.value[0].value
  }
}

watch(leadStatuses, seedStatus)

const tabs = createResource({
  url: 'crm.fcrm.doctype.crm_fields_layout.crm_fields_layout.get_fields_layout',
  cache: ['QuickEntry', 'CRM Lead'],
  params: { doctype: 'CRM Lead', type: 'Quick Entry' },
  auto: true,
  transform: (_tabs) => {
    _tabs.forEach((tab) => {
      tab.sections.forEach((section) => {
        section.columns.forEach((column) => {
          column.fields.forEach((field) => {
            if (field.fieldname == 'status') {
              field.fieldtype = 'Select'
              field.options = leadStatuses.value
              field.prefix = lead.doc.status ? getLeadStatus(lead.doc.status)?.color : undefined
            }

            if (field.fieldtype === 'Table' && lead.doc[field.fieldname] == null) {
              lead.doc[field.fieldname] = []
            }
          })
        })
      })
    })
    return _tabs
  },
})

const createLead = createResource({
  url: 'frappe.client.insert',
})

async function createNewLead() {
  return submit(
    async () => {
      if (lead.doc.website && !lead.doc.website.startsWith('http')) {
        lead.doc.website = 'https://' + lead.doc.website
      }
      await triggerOnBeforeCreate?.()
      const validation = validateLead()
      if (validation) throw new Error(validation)
      const doc = newDocumentPayload('CRM Lead', lead.doc)
      return insert(() => createLead.submit({ doc }))
    },
    async (data) => {
      show.value = false
      lead.doc = newDocumentDraft('CRM Lead')
      try {
        capture('lead_created')
        const failure = await router.push({ name: 'Lead', params: { leadId: data.name } })
        if (isNavigationFailure(failure) && !isNavigationFailure(failure, NavigationFailureType.duplicated)) {
          throw failure
        }
        await updateOnboardingStep('create_first_lead', true, false, () => {
          localStorage.setItem('firstLead' + user, data.name)
        })
      } catch (err) {
        toast.error(__('Lead {0} was saved, but a follow-up failed: {1}. Open this saved Lead instead of creating it again.', [
          data.name, popupErrorMessage(err, __('Could not open saved Lead')),
        ]), { duration: 0 })
        throw err
      }
    },
  )
}

function validateLead() {
  if (!lead.doc.first_name?.trim()) return __('First Name is mandatory')
  if (!LEAD_ROLES.includes(lead.doc.party_type)) return __('Party Role must be Buyer or Owner')
  if (lead.doc.annual_revenue) {
    if (typeof lead.doc.annual_revenue === 'string') {
      lead.doc.annual_revenue = lead.doc.annual_revenue.replace(/,/g, '')
    }
    if (!Number.isFinite(Number(lead.doc.annual_revenue))) {
      return __('Annual Revenue should be a number')
    }
  }
  if (lead.doc.mobile_no && isNaN(String(lead.doc.mobile_no).replace(/[-+() ]/g, ''))) {
    return __('Mobile No. should be a number')
  }
  if (lead.doc.email && !lead.doc.email.includes('@')) return __('Invalid email address')
  if (!lead.doc.status) return __('Status is required')
}

function openQuickEntryModal() {
  if (isLeadCreating.value) return
  showQuickEntryModal.value = true
  quickEntryProps.value = { doctype: 'CRM Lead' }
  nextTick(() => (dialogShow.value = false))
}
</script>
