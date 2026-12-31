<template>
  <LayoutHeader v-if="compactLead">
    <header class="flex h-10.5 min-w-0 items-center justify-between gap-2 py-2 pl-2">
      <div class="min-w-0 truncate"><Breadcrumbs :items="breadcrumbs" /></div>
      <Button
        v-if="doc?.status" class="shrink-0" :label="statusLabel(doc.status)" iconRight="lock"
        :tooltip="__('Status is updated automatically by workflow actions')">
        <template #prefix><IndicatorIcon :class="getLeadStatus(doc.status)?.color" /></template>
      </Button>
    </header>
  </LayoutHeader>
  <LayoutHeader v-else>
    <template #left-header>
      <Breadcrumbs :items="breadcrumbs">
        <template #prefix="{ item }">
          <Icon v-if="item.icon" :icon="item.icon" class="mr-2 h-4" />
        </template>
      </Breadcrumbs>
    </template>
    <template v-if="!errorTitle" #right-header>
      <CustomActions
        v-if="document._actions?.length"
        :actions="document._actions"
      />
      <CustomActions
        v-if="document.actions?.length"
        :actions="document.actions"
      />
      <AssignTo v-model="assignees.data" doctype="CRM Lead" :docname="leadId" />
      <Tooltip
        v-if="doc?.status"
        :text="__('Status is updated automatically by workflow actions')"
      >
        <Button :label="statusLabel(doc.status)" iconRight="lock">
          <template #prefix>
            <IndicatorIcon :class="getLeadStatus(doc.status)?.color" />
          </template>
        </Button>
      </Tooltip>
      <Button
        :label="__('Convert to Deal')"
        variant="solid"
        @click="showConvertToDealModal = true"
      />
    </template>
  </LayoutHeader>
  <div v-if="compactLead && doc.name" class="flex min-h-12 shrink-0 flex-wrap items-center justify-between gap-2 border-b px-3 py-2">
    <AssignTo v-model="assignees.data" doctype="CRM Lead" :docname="leadId" />
    <div class="flex flex-wrap items-center gap-2">
      <CustomActions v-if="document._actions?.length" :actions="document._actions" />
      <CustomActions v-if="document.actions?.length" :actions="document.actions" />
      <Button :label="__('Convert')" variant="solid" @click="showConvertToDealModal = true" />
    </div>
  </div>
  <div v-if="doc.name" class="flex h-full min-h-0 min-w-0 overflow-hidden">
    <Tabs
      v-model="tabIndex"
      :tabs="tabs"
      class="flex min-w-0 flex-1 overflow-hidden flex-col [&_[role='tab']]:px-0 [&_[role='tab']]:shrink-0 [&_[role='tablist']]:px-3 md:[&_[role='tablist']]:px-5 [&_[role='tablist']::-webkit-scrollbar]:h-0 [&_[role='tablist']]:min-h-[45px] [&_[role='tablist']]:gap-7.5 [&_[role='tabpanel']:not([hidden])]:flex [&_[role='tabpanel']:not([hidden])]:grow [&_[role='tabpanel']]:min-w-0"
    >
      <template #tab-panel>
        <div v-if="activeTabName === 'Details'" class="flex min-w-0 flex-1 flex-col overflow-auto">
          <div class="flex flex-wrap gap-2 border-b p-3">
            <Button :label="__('Call Lead')" :iconLeft="PhoneIcon" @click="triggerLeadCall" />
            <Button :label="__('WhatsApp')" :iconLeft="WhatsAppIcon" @click="openWhatsAppDirect" />
          </div>
          <SLASection v-if="doc.sla_status" v-model="doc" @updateField="updateField" />
          <SidePanelLayout
            v-if="sections.data" :sections="sections.data" doctype="CRM Lead" :docname="leadId"
            @reload="sections.reload" @beforeFieldChange="beforeStatusChange" @afterFieldChange="reloadResources" />
        </div>
        <div
          v-else-if="activeTabName === 'Properties'"
          class="flex min-w-0 flex-1 flex-col overflow-hidden"
        >
          <div
            class="flex flex-wrap items-center justify-between gap-3 border-b px-3 py-3 md:flex-nowrap md:px-5"
          >
            <div>
              <div class="text-base font-medium text-ink-gray-9">
                {{ linkedPropertiesTitle }}
              </div>
              <div class="text-sm text-ink-gray-6">
                {{ linkedPropertiesDescription }}
              </div>
            </div>
            <div v-if="isOwnerLead" class="flex shrink-0 gap-2">
              <Button
                :label="__('Add Property')"
                variant="solid"
                :disabled="!canAddOwnerProperty"
                @click="addOwnerProperty()"
              />
              <Button
                :label="__('Assign Existing')"
                variant="subtle"
                @click="assignPropertyUnitToOwner"
              />
            </div>
          </div>
          <div class="min-w-0 flex-1 overflow-auto p-3 md:p-5">
            <div
              v-if="!hasCanonicalPartyRole"
              class="mb-5 rounded border border-outline-orange-1 bg-surface-orange-1 p-4 text-sm text-ink-orange-3"
            >
              {{
                __(
                  'Select Buyer or Owner in the Party Role field. No buyer interest or owner property workflow is available until the role is valid.',
                )
              }}
            </div>
            <div v-if="isBuyerLead" class="mb-5 flex flex-col gap-4">
              <div class="flex flex-wrap items-center justify-between gap-3">
                <div
                  v-if="doc.lead_age"
                  class="rounded bg-surface-gray-2 px-3 py-1.5 text-xs font-medium text-ink-gray-7"
                >
                  {{ __('Lead Age') }}: {{ doc.lead_age }}
                </div>
                <Button
                  :label="__('WhatsApp Message')"
                  variant="subtle"
                  @click="openWhatsAppWithSubject"
                />
              </div>
              <span v-if="doc.investor" class="w-fit rounded bg-surface-blue-1 px-2 py-1 text-xs font-medium text-ink-blue-3">{{ __('Investor') }}</span>
              <LeadActionWeb
                :context="actionContext.data || {}"
                :loading="actionContext.loading"
                @execute-action="openUnifiedAction"
                @complete-action="openUnifiedAction"
                @plan-action="openUnifiedAction"
                @cancel-action="openUnifiedCancellation"
              />

              <!-- Card 2: Flags (No-Answer Tracking) -->
              <div
                class="rounded border border-outline-gray-1 bg-surface-white p-4"
              >
                <div class="mb-3">
                  <div class="text-sm font-medium text-ink-gray-9">
                    {{ __('Call Tracking Flags') }}
                  </div>
                </div>
                <div class="grid gap-3 text-sm md:grid-cols-3 xl:grid-cols-5">
                  <div
                    v-for="item in callFlagsRows"
                    :key="item.label"
                    class="rounded bg-surface-gray-1 p-3"
                  >
                    <div class="text-xs text-ink-gray-5">{{ item.label }}</div>
                    <div class="mt-1 font-medium text-ink-gray-9">
                      {{ item.value || __('—') }}
                    </div>
                  </div>
                </div>
              </div>

              <LeadProgressGraph
                :progress="leadProgress.data || {}"
                :loading="leadProgress.loading"
              />

              <!-- Card 4: Workflow-only inventory and request history -->
              <div
                class="rounded border border-outline-gray-1 bg-surface-white p-4"
              >
                <div
                  class="mb-3 flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between"
                >
                  <div>
                    <div class="text-sm font-medium text-ink-gray-9">
                      {{ __('Linked Units & Requests') }}
                    </div>
                    <div class="text-xs text-ink-gray-6">
                      {{
                        __(
                          'Create interests only through the Action Web cycle. Existing requests remain available for managed editing.',
                        )
                      }}
                    </div>
                  </div>
                  <div class="flex flex-wrap gap-2">
                    <Button
                      :label="__('Edit Existing')"
                      variant="subtle"
                      @click="openExistingInterestEditor"
                    />
                  </div>
                </div>
              </div>
            </div>
            <!-- Independent Buyer Interest Workboard / Owner Properties -->
            <template v-if="isBuyerLead">
              <div
                v-if="actionContext.loading"
                class="rounded border border-outline-gray-1 p-5 text-sm text-ink-gray-6"
              >
                {{ __('Loading independent interest workflows...') }}
              </div>
              <div
                v-else-if="!interestWorkboardRows.length"
                class="rounded border border-outline-gray-1 p-5 text-sm text-ink-gray-6"
              >
                {{ __('No Lead Interests have been recorded yet.') }}
              </div>
              <LeadInterestWorkboard
                v-else
                :rows="interestWorkboardRows"
                :lead-id="leadId"
                :can-review="canReviewInterestDeletion"
                @execute-action="openUnifiedAction"
                @plan-action="openUnifiedAction"
                @cancel-action="openUnifiedCancellation"
                @edit="editInterestRecord"
                @request-delete="requestInterestDeletion"
                @review="reviewInterestDeletion"
                @open-unit="openUnitRecord"
              />
            </template>
            <div v-if="isOwnerLead" class="mb-5">
              <OwnerListingWorkflow
                :context="ownerWorkflow.data || {}"
                :loading="ownerWorkflow.loading"
                @run-action="runOwnerWorkflowAction"
                @reschedule-action="rescheduleOwnerWorkflowAction"
                @open-unit="openUnitRecord"
              />
            </div>
            <div
              v-if="isOwnerLead && linkedProperties.loading"
              class="rounded border border-outline-gray-1 p-5 text-sm text-ink-gray-6"
            >
              {{ __('Loading linked properties...') }}
            </div>
            <div
              v-if="isOwnerLead && !linkedProperties.loading && !visibleLinkedPropertyRows.length"
              class="rounded border border-outline-gray-1 p-5 text-sm text-ink-gray-6"
            >
              {{ linkedPropertiesEmptyText }}
            </div>
            <div
              v-if="isOwnerLead && !linkedProperties.loading && visibleLinkedPropertyRows.length"
              class="overflow-x-auto rounded border border-outline-gray-1"
            >
              <table class="w-full text-left text-sm">
                <thead class="border-b bg-surface-gray-1 text-ink-gray-6">
                  <tr>
                    <th class="px-4 py-3 font-medium">
                      {{ __('Unit Number / SKU') }}
                    </th>
                    <th class="px-4 py-3 font-medium">
                      {{ __('Property Title / Unit') }}
                    </th>
                    <th class="px-4 py-3 font-medium">
                      {{ __('Compound') }}
                    </th>
                    <th class="px-4 py-3 font-medium">{{ __('Developer') }}</th>
                    <th class="px-4 py-3 font-medium">{{ __('Unit Type') }}</th>
                    <th class="px-4 py-3 font-medium">
                      {{ __('Finishing Type') }}
                    </th>
                    <th class="px-4 py-3 font-medium">
                      {{ __('Total Selling Price') }}
                    </th>
                    <th class="px-4 py-3 font-medium">{{ __('Status') }}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr
                    v-for="row in visibleLinkedPropertyRows"
                    :key="row.name"
                    class="border-b last:border-b-0"
                  >
                    <td class="px-4 py-3 text-ink-gray-9">
                      <button
                        v-if="row.name"
                        type="button"
                        class="font-medium text-ink-blue-3 hover:underline"
                        @click="openUnitRecord(row.name)"
                      >
                        {{ row.unit_number || row.sku || row.name }}
                      </button>
                      <template v-else>{{ __('—') }}</template>
                    </td>
                    <td class="px-4 py-3 text-ink-gray-8">
                      {{ row.property_title || row.name || __('—') }}
                    </td>
                    <td class="px-4 py-3 text-ink-gray-8">
                      {{ row.project || __('—') }}
                    </td>
                    <td class="px-4 py-3 text-ink-gray-8">
                      {{ row.developer || __('—') }}
                    </td>
                    <td class="px-4 py-3 text-ink-gray-8">
                      {{ row.physical_unit_type || row.unit_type || __('—') }}
                    </td>
                    <td class="px-4 py-3 text-ink-gray-8">
                      {{ row.finishing_type || __('—') }}
                    </td>
                    <td class="px-4 py-3 text-ink-gray-8">
                      {{
                        formatPrice(
                          row.total_selling_price || row.total_gross || null,
                        )
                      }}
                    </td>
                    <td class="px-4 py-3 text-ink-gray-8">
                      {{ row.status || __('—') }}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
        <LeadSmartEvents
          v-else-if="activeTabName === 'Events'"
          ref="smartEvents"
          :lead-id="leadId"
        />
        <div
          v-else-if="activeTabName === 'Comments'"
          class="flex flex-1 flex-col overflow-hidden"
        >
          <div
            class="mx-5 mt-4 rounded border border-outline-gray-1 bg-surface-gray-1 p-4"
          >
            <div
              class="text-xs font-medium uppercase tracking-wide text-ink-gray-5"
            >
              {{ __('Latest Status-changing Action') }}
            </div>
            <div
              v-if="lastStatusAction"
              class="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm"
            >
              <span class="font-semibold text-ink-gray-9">{{
                lastStatusAction.action
              }}</span>
              <span class="text-ink-gray-6">{{ lastStatusAction.status }}</span>
              <span class="text-xs text-ink-gray-5">{{
                formatDateTime(lastStatusAction.transitioned_on)
              }}</span>
            </div>
            <div v-else class="mt-2 text-sm text-ink-gray-5">
              {{ __('No status-changing action has been recorded yet.') }}
            </div>
          </div>
          <Activities
            ref="activities"
            v-model:reload="reload"
            v-model:tabIndex="tabIndex"
            doctype="CRM Lead"
            :docname="leadId"
            :tabs="tabs"
            @beforeSave="beforeStatusChange"
            @afterSave="reloadResources"
          />
        </div>
        <Activities
          v-else
          ref="activities"
          v-model:reload="reload"
          v-model:tabIndex="tabIndex"
          doctype="CRM Lead"
          :docname="leadId"
          :tabs="tabs"
          @beforeSave="beforeStatusChange"
          @afterSave="reloadResources"
        />
      </template>
    </Tabs>
    <Resizer v-if="!compactLead" class="flex flex-col justify-between border-l" side="right">
      <div
        class="flex h-[45px] cursor-copy items-center border-b px-5 py-2.5 text-lg font-medium text-ink-gray-9"
        @click="copyToClipboard(leadId)"
      >
        {{ __(leadId) }}
      </div>
      <FileUploader
        :validateFile="validateIsImageFile"
        @success="(file) => updateField('image', file.file_url)"
      >
        <template #default="{ openFileSelector }">
          <div class="flex items-center justify-start gap-5 border-b p-5">
            <div class="group relative size-12">
              <Avatar
                size="3xl"
                class="size-12"
                :label="title"
                :image="doc.image"
              />
              <component
                :is="doc.image ? Dropdown : 'div'"
                v-bind="
                  doc.image
                    ? {
                        options: [
                          {
                            icon: 'upload',
                            label: doc.image
                              ? __('Change Image')
                              : __('Upload Image'),
                            onClick: openFileSelector,
                          },
                          {
                            icon: 'trash-2',
                            label: __('Remove Image'),
                            onClick: () => updateField('image', ''),
                          },
                        ],
                      }
                    : { onClick: openFileSelector }
                "
                class="!absolute bottom-0 left-0 right-0"
              >
                <div
                  class="z-1 absolute bottom-0.5 left-0 right-0.5 flex h-9 cursor-pointer items-center justify-center rounded-b-full bg-black bg-opacity-40 pt-3 opacity-0 duration-300 ease-in-out group-hover:opacity-100"
                  style="
                    -webkit-clip-path: inset(12px 0 0 0);
                    clip-path: inset(12px 0 0 0);
                  "
                >
                  <CameraIcon class="size-4 cursor-pointer text-white" />
                </div>
              </component>
            </div>
            <div class="flex flex-col gap-2.5 truncate">
              <Tooltip :text="doc.lead_name || __('Set First Name')">
                <div class="truncate text-2xl font-medium text-ink-gray-9">
                  {{ title }}
                </div>
              </Tooltip>
              <div class="flex gap-1.5">
                <Button
                  :tooltip="__('Open WhatsApp Chat')"
                  :icon="WhatsAppIcon"
                  @click="openWhatsAppDirect"
                />
                <Button
                  :tooltip="__('Call Lead')"
                  :icon="PhoneIcon"
                  @click="triggerLeadCall"
                />
                <Button
                  :tooltip="__('Attach a File')"
                  :icon="AttachmentIcon"
                  @click="showFilesUploader = true"
                />
                <Button
                  v-if="canDelete"
                  :tooltip="__('Delete')"
                  variant="subtle"
                  theme="red"
                  icon="trash-2"
                  @click="deleteLead"
                />
              </div>
              <ErrorMessage :message="__(error)" />
            </div>
          </div>
        </template>
      </FileUploader>
      <SLASection
        v-if="doc.sla_status"
        v-model="doc"
        @updateField="updateField"
      />
      <div
        v-if="sections.data"
        class="flex flex-1 flex-col justify-between overflow-hidden"
      >
        <SidePanelLayout
          :sections="sections.data"
          doctype="CRM Lead"
          :docname="leadId"
          @reload="sections.reload"
          @beforeFieldChange="beforeStatusChange"
          @afterFieldChange="reloadResources"
        />
      </div>
    </Resizer>
  </div>
  <ErrorPage
    v-else-if="errorTitle"
    :errorTitle="errorTitle"
    :errorMessage="errorMessage"
  />
  <ConvertToDealModal
    v-if="showConvertToDealModal"
    v-model="showConvertToDealModal"
    :lead="doc"
  />
  <FilesUploader
    v-model="showFilesUploader"
    doctype="CRM Lead"
    :docname="leadId"
    @after="
      () => {
        activities?.all_activities?.reload()
        changeTabTo('attachments')
      }
    "
  />
  <DeleteLinkedDocModal
    v-if="showDeleteLinkedDocModal"
    v-model="showDeleteLinkedDocModal"
    :doctype="'CRM Lead'"
    :docname="leadId"
    name="Leads"
  />
  <LeadUnifiedActionDialog
    :key="unifiedAction?.name || 'new-action'"
    v-model="showUnifiedActionDialog"
    :lead-id="leadId"
    :action="unifiedAction"
    :context="actionContext.data || {}"
    :lead="doc"
    :force-immediate="unifiedForceImmediate"
    :initial-cancel="unifiedInitialCancel"
    @start-call="executePhoneCall"
    @submitted="handleUnifiedActionSubmitted"
  />
  <BuyerRequirementEditDialog
    v-model="showBuyerRequirementEdit"
    :lead-id="leadId"
    :interest="editingBuyerRequirement"
    @saved="reloadActionWeb"
  />
  <UnitSelectionDialog
    v-model="showInterestUnitPicker"
    :lead-id="leadId"
    :interest-id="interestUnitInterest"
    :interest-category="interestUnitCategory"
    :inventory-search-scope="interestUnitScope"
    :include-unit="interestUnitCurrent"
    :initial-criteria="interestUnitCriteria"
    :selection-mode="interestUnitSelectionMode"
    @selected="resolveInterestUnitSelection"
    @cancelled="cancelInterestUnitSelection"
  />
  <LostReasonModal
    v-if="showLostReasonModal"
    v-model="showLostReasonModal"
    doctype="CRM Lead"
    :document="document"
  />
</template>
<script setup>
import { isDeliveryMonth } from '@/utils/deliveryMonth'
import DeleteLinkedDocModal from '@/components/DeleteLinkedDocModal.vue'
import ErrorPage from '@/components/ErrorPage.vue'
import Icon from '@/components/Icon.vue'
import Resizer from '@/components/Resizer.vue'
import ActivityIcon from '@/components/Icons/ActivityIcon.vue'
import CommentIcon from '@/components/Icons/CommentIcon.vue'
import DetailsIcon from '@/components/Icons/DetailsIcon.vue'
import EmailIcon from '@/components/Icons/EmailIcon.vue'
import TaskIcon from '@/components/Icons/TaskIcon.vue'
import NoteIcon from '@/components/Icons/NoteIcon.vue'
import EventIcon from '@/components/Icons/EventIcon.vue'
import PhoneIcon from '@/components/Icons/PhoneIcon.vue'
import IndicatorIcon from '@/components/Icons/IndicatorIcon.vue'
import CameraIcon from '@/components/Icons/CameraIcon.vue'
import LinkIcon from '@/components/Icons/LinkIcon.vue'
import AttachmentIcon from '@/components/Icons/AttachmentIcon.vue'
import WhatsAppIcon from '@/components/Icons/WhatsAppIcon.vue'
import LostReasonModal from '@/components/Modals/LostReasonModal.vue'
import LayoutHeader from '@/components/LayoutHeader.vue'
import Activities from '@/components/Activities/Activities.vue'
import AssignTo from '@/components/AssignTo.vue'
import FilesUploader from '@/components/FilesUploader/FilesUploader.vue'
import SidePanelLayout from '@/components/SidePanelLayout.vue'
import SLASection from '@/components/SLASection.vue'
import CustomActions from '@/components/CustomActions.vue'
import ConvertToDealModal from '@/components/Modals/ConvertToDealModal.vue'
import UnitSelectionDialog from '@/components/Modals/UnitSelectionDialog.vue'
import BuyerRequirementEditDialog from '@/components/Modals/BuyerRequirementEditDialog.vue'
import LeadProgressGraph from '@/components/LeadProgressGraph.vue'
import LeadSmartEvents from '@/components/LeadSmartEvents.vue'
import LeadInterestWorkboard from '@/components/LeadInterestWorkboard.vue'
import LeadActionWeb from '@/components/LeadActionWeb.vue'
import OwnerListingWorkflow from '@/components/OwnerListingWorkflow.vue'
import LeadUnifiedActionDialog from '@/components/LeadUnifiedActionDialog.vue'
import {
  setupCustomizations,
  copyToClipboard,
  validateIsImageFile,
  isTranslatable,
} from '@/utils'
import { getView } from '@/utils/view'
import { createUnitTypeSettings, ownerIntakePayload, syncUnitProject, unitFormTabs, unitIntakeStage, unitLayoutPolicy, unitPolicyValidation } from '@/utils/unitIntake'
import { renderFieldLayoutDialog } from '@/utils/renderFieldLayoutDialog'
import {
  DEAL_RENT,
  DEAL_TYPES,
  canRentCategory,
  compoundFilters,
  isPropertyRequirement,
  isValidCurrencyAmount,
  normalizeDealType,
  requirementDialogDependencies,
  requestSnapshot,
  immediateSuccessor,
  scopeForCategory,
} from '@/utils/interestWorkflow'
import {
  isBuyerLead as isBuyerLeadRecord,
  isOwnerLead as isOwnerLeadRecord,
  normalizeLeadListRouteName,
} from '@/utils/leadRole'
import { getSettings } from '@/stores/settings'
import { globalStore } from '@/stores/global'
import { statusesStore } from '@/stores/statuses'
import { getMeta } from '@/stores/meta'
import { useDocument } from '@/data/document'
import { callEnabled } from '@/composables/telephony'
import {
  createResource,
  FileUploader,
  Dropdown,
  Tooltip,
  Avatar,
  Tabs,
  Breadcrumbs,
  call,
  usePageMeta,
  toast,
} from 'frappe-ui'
import { ref, reactive, computed, watch, onMounted, nextTick } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useActiveTabManager } from '@/composables/useActiveTabManager'
import { useMediaQuery } from '@vueuse/core'
import { whatsappEnabled } from '@/composables/whatsapp'

const compactLead = useMediaQuery('(max-width: 767px)')
const { brand } = getSettings()
const { $dialog, $socket, makeCall } = globalStore()
const { getLeadStatus } = statusesStore()
const { doctypeMeta } = getMeta('CRM Lead')

const route = useRoute()
const router = useRouter()

const props = defineProps({
  leadId: { type: String, required: true },
})

const reload = ref(false)
const activities = ref(null)
const smartEvents = ref(null)
const errorTitle = ref('')
const errorMessage = ref('')
const showDeleteLinkedDocModal = ref(false)
const showConvertToDealModal = ref(false)
const showFilesUploader = ref(false)
const showInterestUnitPicker = ref(false)
const showBuyerRequirementEdit = ref(false)
const editingBuyerRequirement = ref(null)
const showUnifiedActionDialog = ref(false)
const unifiedAction = ref(null)
const unifiedForceImmediate = ref(false)
const unifiedInitialCancel = ref(false)
const interestUnitCategory = ref('Resale')
const interestUnitInterest = ref('')
const interestUnitCurrent = ref('')
const interestUnitCriteria = ref({})
const interestUnitScope = ref('Both')
const interestUnitSelectionMode = ref('multiple')
const interestUnitResolver = ref(null)

const { triggerOnRender, assignees, permissions, document, scripts, error } =
  useDocument('CRM Lead', props.leadId)

const canDelete = computed(() => permissions.data?.permissions?.delete || false)

const doc = computed(() => document.doc || {})
const isBuyerLead = computed(() => isBuyerLeadRecord(doc.value))
const isOwnerLead = computed(() => isOwnerLeadRecord(doc.value))
const hasCanonicalPartyRole = computed(
  () => isBuyerLead.value || isOwnerLead.value,
)

onMounted(async () => {
  if (document.doc) await triggerOnRender()
})

watch(error, (err) => {
  if (err) {
    errorTitle.value = __(
      err.exc_type == 'DoesNotExistError'
        ? 'Document not found'
        : 'Error occurred',
    )
    errorMessage.value = __(err.messages?.[0] || 'An error occurred')
  } else {
    errorTitle.value = ''
    errorMessage.value = ''
  }
})

watch(
  () => document.doc,
  async (_doc) => {
    if (scripts.data?.length) {
      let s = await setupCustomizations(scripts.data, {
        doc: _doc,
        $dialog,
        $socket,
        router,
        toast,
        updateField,
        createToast: toast.create,
        deleteDoc: deleteLead,
        call,
      })
      document._actions = s.actions || []
      document._statuses = s.statuses || []
    }
  },
  { once: true },
)

const breadcrumbs = computed(() => {
  const listRoute = normalizeLeadListRouteName(route.query.listRoute)
  let items = [{ label: __(listRoute), route: { name: listRoute } }]

  if (route.query.view || route.query.viewType) {
    let view = getView(route.query.view, route.query.viewType, 'CRM Lead')
    if (view) {
      items.push({
        label: __(view.label),
        icon: view.icon,
        route: {
          name: listRoute,
          params: { viewType: route.query.viewType },
          query: { view: route.query.view },
        },
      })
    }
  }

  items.push({
    label: title.value,
    route: {
      name: 'Lead',
      params: { leadId: props.leadId },
      query: route.query,
    },
  })
  return items
})

const title = computed(() => {
  let t = doctypeMeta.value?.title_field || 'name'
  return doc.value?.[t] || props.leadId
})

usePageMeta(() => {
  return { title: title.value, icon: brand.favicon }
})

const tabs = computed(() => {
  const shared = [
    {
      name: 'Data',
      label: __('Data'),
      icon: DetailsIcon,
    },
    {
      name: 'Properties',
      label: isBuyerLead.value
        ? __('Interest')
        : isOwnerLead.value
          ? __('Properties')
          : __('Party Role Required'),
      icon: LinkIcon,
    },
    {
      name: 'Events',
      label: __('Event'),
      icon: EventIcon,
    },
    {
      name: 'Comments',
      label: __('Comments'),
      icon: CommentIcon,
    },
    {
      name: 'Activity',
      label: __('Activity'),
      icon: ActivityIcon,
    },
  ]
  if (!compactLead.value) return shared
  // Keep all native mobile destinations. Lead workflow and Event tabs use the
  // exact desktop components, not alternate submission or permission paths.
  return [
    { name: 'Details', label: __('Details'), icon: DetailsIcon },
    ...shared.filter((tab) => tab.name !== 'Data'),
    { name: 'Emails', label: __('Emails'), icon: EmailIcon },
    shared.find((tab) => tab.name === 'Data'),
    { name: 'Calls', label: __('Calls'), icon: PhoneIcon },
    { name: 'Tasks', label: __('Tasks'), icon: TaskIcon },
    { name: 'Notes', label: __('Notes'), icon: NoteIcon },
    { name: 'Attachments', label: __('Attachments'), icon: AttachmentIcon },
    ...(whatsappEnabled.value ? [{ name: 'WhatsApp', label: __('WhatsApp'), icon: WhatsAppIcon }] : []),
  ]
})

const { tabIndex, changeTabTo } = useActiveTabManager(tabs, 'lastLeadTab')

const activeTabName = computed(() => tabs.value[tabIndex.value]?.name)

// ---------------------------------------------------------------------------
// Resources
// ---------------------------------------------------------------------------
const linkedProperties = createResource({
  url: 'real_estate_crm_customs.api.get_lead_linked_units',
  cache: ['leadLinkedProperties', props.leadId],
  params: { lead: props.leadId },
  auto: true,
})

const linkedPropertyRows = computed(() => linkedProperties.data || [])

const leadProgress = createResource({
  url: 'real_estate_crm_customs.api.get_lead_progress',
  cache: ['leadProgress', props.leadId],
  params: { lead: props.leadId },
  auto: true,
})

const interestWorkflow = createResource({
  url: 'real_estate_crm_customs.api.get_interest_workflow_context',
  cache: ['interestWorkflow', props.leadId],
  params: { lead: props.leadId },
  auto: true,
})

const actionContext = createResource({
  url: 'real_estate_crm_customs.api.get_lead_action_context',
  cache: ['leadActionContext', props.leadId],
  params: { lead: props.leadId },
  auto: true,
})

const ownerWorkflow = createResource({
  url: 'real_estate_crm_customs.owner_workflow.get_owner_workflow_context',
  cache: ['ownerWorkflowContext', props.leadId],
  params: { lead: props.leadId },
  auto: false,
})

async function reloadOwnerWorkflow() {
  if (!isOwnerLead.value) return
  await ownerWorkflow.reload()
}

watch(isOwnerLead, (isOwner) => {
  if (isOwner) reloadOwnerWorkflow()
}, { immediate: true })

const lastStatusAction = computed(
  () => leadProgress.data?.last_status_action || null,
)
const canReviewInterestDeletion = computed(
  () => interestWorkflow.data?.can_review_deletions || false,
)
const interestWorkboardRows = computed(
  () => actionContext.data?.interest_workboard || [],
)

const visibleLinkedPropertyRows = computed(() => {
  if (isOwnerLead.value) {
    return linkedPropertyRows.value.filter(
      (row) => row.owner_lead === props.leadId,
    )
  }
  if (!isBuyerLead.value) return []
  return linkedPropertyRows.value.filter(
    (row) => !['Owner Unit', 'Seller Unit'].includes(row.relationship),
  )
})

const linkedPropertiesTitle = computed(() =>
  isBuyerLead.value
    ? __('Interest')
    : isOwnerLead.value
      ? __('Properties')
      : __('Party Role Required'),
)

const linkedPropertiesDescription = computed(() =>
  isBuyerLead.value
    ? __('Buyer interest details plus one or many selected inventory units.')
    : isOwnerLead.value
      ? __(
        'Owner property list: identity, location, type, price and availability.',
        )
      : __('Select Buyer or Owner in Party Role before using real-estate workflows.'),
)

const linkedPropertiesEmptyText = computed(() =>
  isBuyerLead.value
    ? __('No interested units linked to this buyer lead yet.')
    : isOwnerLead.value
      ? __('No owner properties assigned to this lead yet.')
      : __('Party Role is required.'),
)

const sections = createResource({
  url: 'crm.fcrm.doctype.crm_fields_layout.crm_fields_layout.get_sidepanel_sections',
  cache: ['sidePanelSections', 'CRM Lead'],
  params: { doctype: 'CRM Lead' },
  auto: true,
})

// ---------------------------------------------------------------------------
// Computed Rows
// ---------------------------------------------------------------------------
const callFlagsRows = computed(() => [
  {
    label: __('Interest Status'),
    value: doc.value.interest_status || __('\u2014'),
  },
  {
    label: __('Current No-Answer Streak'),
    value: doc.value.no_answer_consecutive_count || 0,
  },
  {
    label: __('Total No-Answer History'),
    value: doc.value.no_answer_total_count || 0,
  },
  {
    label: __('Last Call Outcome'),
    value: doc.value.last_call_outcome || __('\u2014'),
  },
])

// ---------------------------------------------------------------------------
// Format Helpers
// ---------------------------------------------------------------------------
function formatPrice(value) {
  if (value === null || value === undefined || value === '') return __('—')
  return value
}

// ---------------------------------------------------------------------------
// State Update Helper
// ---------------------------------------------------------------------------
function updateLeadActionState(result) {
  if (!result) return
  ;[
    'status',
    'no_answer_consecutive_count',
    'no_answer_total_count',
    'last_call_outcome',
    'last_call_at',
    'is_primary_buyer',
    'interest_status',
    'previous_status',
  ].forEach((fieldname) => {
    if (Object.hasOwn(result, fieldname)) {
      doc.value[fieldname] = result[fieldname]
    }
  })
}

// ---------------------------------------------------------------------------
// 1. WhatsApp with Subject (Gated Action)
// ---------------------------------------------------------------------------
async function openWhatsAppWithSubject() {
  let values = await renderFieldLayoutDialog({
    title: __('WhatsApp Message — Enter Subject'),
    fields: [
      {
        fieldname: 'subject',
        fieldtype: 'Small Text',
        label: __('Message Subject / Content'),
        reqd: 1,
        default: __(
          'Hello, this is a follow-up regarding your real estate inquiry.',
        ),
      },
    ],
    submitLabel: __('Open WhatsApp'),
  })

  if (!values?.subject) return

  try {
    const result = await call(
      'real_estate_crm_customs.api.record_whatsapp_subject',
      {
        lead: props.leadId,
        subject: values.subject,
      },
    )
    activities.value?.all_activities?.reload?.()
    if (result?.whatsapp_url) {
      window.open(result.whatsapp_url, '_blank')
    }
    toast.success(__('WhatsApp message recorded and chat opened'))
  } catch (err) {
    toast.error(
      err.messages?.[0] ||
        err.message ||
        __('Error recording WhatsApp message'),
    )
  }
}

// Direct WhatsApp (sidebar button — no subject recording)
function openWhatsAppDirect() {
  const number = doc.value.whatsapp_number || doc.value.mobile_no
  if (!number) {
    toast.error(
      __('Please set a WhatsApp number or mobile number for this lead'),
    )
    return
  }
  // Phone fieldtype stores as +CC-XXXXXXXXXX (e.g. +20-1070009839)
  // Strip non-digit chars for wa.me URL (needs just digits with country code)
  const fullPhone = number.replace(/[^\d]/g, '')
  window.open(`https://wa.me/${fullPhone}`, '_blank')
}

// ---------------------------------------------------------------------------
// 2. Call (trigger phone call)
// ---------------------------------------------------------------------------
async function triggerLeadCall() {
  const currentAction = actionContext.data?.current_action
  if (!currentAction) {
    const callDefinition = (actionContext.data?.allowed_actions || []).find(
      (definition) => definition.action_type === 'Call',
    )
    if (callDefinition) {
      openUnifiedAction(callDefinition, { forceImmediate: true })
      return
    }
  }
  if (!currentAction || currentAction.action_type !== 'Call') {
    toast.info(__('Complete the current required action before calling.'))
    return
  }
  openUnifiedAction(currentAction, { forceImmediate: true })
}

function executePhoneCall() {
  const number = doc.value.mobile_no || doc.value.whatsapp_number
  if (!number) {
    toast.error(__('Please set a mobile number for this lead'))
    return
  }
  // Phone fieldtype stores as +CC-XXXXXXXXXX (e.g. +20-1070009839)
  // For tel: URI, replace hyphen with nothing to get +CCXXXXXXXXXX
  const fullPhone = number.replace(/-/g, '')
  if (callEnabled.value) {
    makeCall(fullPhone)
    return
  }
  window.location.assign(`tel:${fullPhone}`)
}

// ---------------------------------------------------------------------------
// 3. Unified Action Web — one form, one final submission
// ---------------------------------------------------------------------------
function openUnifiedAction(action, { forceImmediate = false } = {}) {
  if (!isBuyerLead.value) {
    toast.error(__('Buyer workflow actions require Party Role = Buyer.'))
    return
  }
  if (!action?.action_type) {
    toast.error(
      __('The selected action is no longer available. Reload and retry.'),
    )
    return
  }
  unifiedAction.value = { ...action }
  unifiedForceImmediate.value = forceImmediate
  unifiedInitialCancel.value = false
  showUnifiedActionDialog.value = true
}

function openUnifiedCancellation(action) {
  if (!isBuyerLead.value) {
    toast.error(__('Buyer workflow actions require Party Role = Buyer.'))
    return
  }
  if (!action?.action_type) return
  unifiedAction.value = { ...action }
  unifiedForceImmediate.value = false
  unifiedInitialCancel.value = true
  showUnifiedActionDialog.value = true
}

async function handleUnifiedActionSubmitted(result) {
  updateLeadActionState(result)
  const refreshed = await reloadActionWeb()
  if (result?.prepared) {
    toast.info(__('WhatsApp offer prepared, not Sent. Send it in WhatsApp and explicitly confirm.'))
  } else if (result?.idempotent) {
    toast.info(__('Recovered the previously saved action. Changes made after that submission were not applied.'))
  } else if (result?.action?.dispatch_status === 'Sent') {
    toast.success(__('Offer marked Sent by your explicit confirmation; delivery and viewing are not verified.'))
  } else if (result?.successor_action?.event) {
    toast.success(__('Action saved. The follow-up is scheduled in Lead Events.'))
  } else if (result?.event) {
    toast.success(__('Action scheduled and linked to the Lead Event view.'))
  } else {
    toast.success(__('Action and all related Lead data were saved together.'))
  }

  const successor = immediateSuccessor(result)
  if (refreshed && successor) {
    await nextTick()
    // Do Now opens the result form, not a second plan. An asynchronous tel:
    // redirect steals the first click and could redial on an idempotent replay.
    // Only the explicit Start Call gesture should invoke the device or provider.
    openUnifiedAction(successor, { forceImmediate: true })
  }
}

// ---------------------------------------------------------------------------
// 4. Interest Determination Dialog (editing only; creation is Action Web-only)
// ---------------------------------------------------------------------------
function selectInterestUnits(
  category,
  { interest = '', currentUnit = '', criteria = {}, multiple = true } = {},
) {
  if (interestUnitResolver.value) interestUnitResolver.value(null)
  const snapshot = requestSnapshot({ ...criteria, ...(interest ? { name: interest, interest_category: category } : {}) })
  interestUnitCategory.value = category
  interestUnitInterest.value = interest || ''
  interestUnitCurrent.value = currentUnit || ''
  interestUnitCriteria.value = {
    ...criteria,
    deal_type: criteria.deal_type ?? snapshot.dealType ?? 'Buy',
    preferred_unit_category:
      criteria.preferred_unit_category ?? snapshot.preferredUnitCategory ?? '',
    rent_budget: criteria.rent_budget ?? snapshot.rentBudget ?? '',
    buyer_budget: criteria.buyer_budget ?? snapshot.buyerBudget ?? '',
    down_payment_budget:
      criteria.down_payment_budget ?? snapshot.downPaymentBudget ?? '',
    monthly_installment_budget:
      criteria.monthly_installment_budget ??
      snapshot.monthlyInstallmentBudget ??
      '',
    preferred_delivery_date:
      criteria.preferred_delivery_date ?? snapshot.preferredDeliveryDate ?? '',
    budget_currency: criteria.budget_currency ?? snapshot.budgetCurrency ?? '',
    inventory_search_scope:
      criteria.inventory_search_scope ?? snapshot.inventorySearchScope ?? '',
  }
  interestUnitScope.value = scopeForCategory(
    category,
    interestUnitCriteria.value.inventory_search_scope,
    interestUnitCriteria.value.deal_type,
  )
  interestUnitSelectionMode.value = multiple ? 'multiple' : 'single'
  showInterestUnitPicker.value = true
  return new Promise((resolve) => {
    interestUnitResolver.value = resolve
  })
}

function resolveInterestUnitSelection(unit) {
  const resolve = interestUnitResolver.value
  interestUnitResolver.value = null
  if (resolve) resolve(unit || null)
}

function cancelInterestUnitSelection() {
  const resolve = interestUnitResolver.value
  interestUnitResolver.value = null
  if (resolve) resolve(null)
}

function openUnitRecord(unit) {
  if (!unit) return
  router.push({
    name: 'Real Estate Unit',
    params: { recordId: unit },
  })
}

// Unit Category narrows the Unit Type link to the types of that category.
function unitTypeLinkFilters(unitCategory) {
  return unitCategory ? { unit_category: unitCategory } : {}
}

function requestInterestFields(category, { editing = false, defaults = {} } = {}) {
  const snapshot = requestSnapshot(defaults)
  const renting = normalizeDealType(defaults.deal_type, category) === DEAL_RENT
  const budgetFields = renting
    ? [
        {
          fieldname: 'rent_budget',
          fieldtype: 'Currency',
          label: __('Maximum Monthly Rent'),
          options: 'budget_currency',
        },
      ]
    : [
        {
          fieldname: 'buyer_budget',
          fieldtype: 'Currency',
          label: __('Maximum Total Budget'),
          reqd: 0,
        },
        {
          fieldname: 'down_payment_budget',
          fieldtype: 'Currency',
          label: __('Maximum Down Payment Budget'),
        },
        {
          fieldname: 'monthly_installment_budget',
          fieldtype: 'Currency',
          label: __('Maximum Monthly Installment Budget (per month)'),
        },
      ]
  const requestFields = [
    ...(canRentCategory(category)
      ? [
          {
            fieldname: 'deal_type',
            fieldtype: 'Select',
            label: __('Deal Type'),
            options: DEAL_TYPES.join('\n'),
            reqd: 1,
          },
        ]
      : []),
    {
      fieldname: 'preferred_destination',
      fieldtype: 'Link',
      label: __('Preferred Destination'),
      options: 'Real Estate Destination',
      reqd: isPropertyRequirement(category, defaults.international_type) ? 1 : 0,
    },
    {
      fieldname: 'preferred_unit_category',
      fieldtype: 'Link',
      label: __('Preferred Unit Category'),
      options: 'Real Estate Unit Category',
    },
    {
      fieldname: 'preferred_unit_type',
      fieldtype: 'Link',
      label: __('Preferred Unit Type'),
      options: 'Real Estate Unit Type',
      link_filters: unitTypeLinkFilters(defaults.preferred_unit_category),
    },
    ...budgetFields,
    {
      fieldname: 'preferred_delivery_date',
      fieldtype: 'Data',
      label: __('Latest Acceptable Delivery Month'),
    },
    {
      fieldname: 'inventory_search_scope',
      fieldtype: 'Select',
      label: __('Inventory Search Scope'),
      options: '\nResale\nPrimary\nBoth',
    },
    {
      fieldname: 'budget_currency',
      fieldtype: 'Link',
      label: __('Budget Currency'),
      options: 'Currency',
    },
    {
      fieldname: 'preferred_developer',
      fieldtype: 'Link',
      label: __('Preferred Developer'),
      options: 'Property Developer',
    },
    {
      fieldname: 'preferred_compound',
      fieldtype: 'Link',
      label: __('Preferred Compound'),
      options: 'Real Estate Project',
      link_filters: compoundFilters(
        snapshot.preferredDestination,
        snapshot.preferredDeveloper,
      ),
    },
  ]
  if (category === 'Brokerage Request') {
    return [
      {
        fieldname: 'request_notes',
        fieldtype: 'Small Text',
        label: __('Brokerage Requirements'),
        reqd: 1,
      },
      ...(editing
        ? [
            {
              fieldname: 'request_status',
              fieldtype: 'Select',
              label: __('Request Status'),
              options: '\nOpen',
              read_only: 1,
            },
          ]
        : []),
      ...requestFields,
    ]
  }
  return [
    {
      fieldname: 'international_type',
      fieldtype: 'Select',
      label: __('International Category'),
      options: '\nStocks\nCharity Work\nReal Estate',
      reqd: 1,
    },
    {
      fieldname: 'international_country',
      fieldtype: 'Link',
      label: __('Country'),
      options: 'Country',
      reqd: 1,
    },
    {
      fieldname: 'international_details',
      fieldtype: 'Small Text',
      label: __('International Request Details'),
    },
    ...requestFields.map((field) => ({
      ...field,
      depends_on: "eval:doc.international_type=='Real Estate'",
    })),
  ]
}

async function loadInterestRequirementOptions(category, inventorySearchScope = '', dealType = 'Buy') {
  try {
    return (
      (await call(
        'real_estate_crm_customs.api.get_property_match_filter_options',
        {
          interest_category: category,
          inventory_search_scope: inventorySearchScope || null,
          deal_type: normalizeDealType(dealType, category),
        },
      )) || {}
    )
  } catch {
    return {}
  }
}

function validateRequirementAmounts(values, category) {
  const renting = normalizeDealType(values.deal_type, category) === DEAL_RENT
  const inventory = ['Resale', 'Primary'].includes(category)
  const amountFields = renting
    ? ['rent_budget']
    : ['buyer_budget', 'down_payment_budget', 'monthly_installment_budget']
  const requiredField = renting ? 'rent_budget' : 'buyer_budget'
  for (const field of amountFields) {
    if (!isValidCurrencyAmount(values[field], { required: inventory && field === requiredField }))
      throw new Error(__('Budget amounts must be zero or positive.'))
  }
  if (values.preferred_delivery_date && !isDeliveryMonth(values.preferred_delivery_date))
    throw new Error(__('Select a valid delivery month (YYYY-MM).'))
  if (amountFields.some((field) => values[field] !== null && values[field] !== undefined && values[field] !== '') && !values.budget_currency)
    throw new Error(__('Select Budget Currency or configure FCRM Settings currency.'))
}

async function collectInventoryInterestRequirements(category, defaults = {}) {
  const snapshot = requestSnapshot(defaults)
  const dealType = normalizeDealType(snapshot.dealType, category)
  const inventorySearchScope = scopeForCategory(category, snapshot.inventorySearchScope, dealType)
  const options = await loadInterestRequirementOptions(category, inventorySearchScope, dealType)
  const finishing = [...new Set([snapshot.preferredFinishing, ...(options.finishing_types || [])].filter(Boolean))]
  return renderFieldLayoutDialog({
    title: __('Edit Requested Requirements — {0}', [category]),
    size: 'lg',
    defaults: {
      deal_type: dealType,
      preferred_destination: snapshot.preferredDestination,
      preferred_unit_category: snapshot.preferredUnitCategory,
      preferred_unit_type: snapshot.preferredUnitType,
      preferred_developer: snapshot.preferredDeveloper,
      preferred_compound: snapshot.preferredProject,
      preferred_finishing_type: snapshot.preferredFinishing,
      preferred_delivery_date: snapshot.preferredDeliveryDate,
      rent_budget: snapshot.rentBudget,
      buyer_budget: snapshot.buyerBudget,
      down_payment_budget: snapshot.downPaymentBudget,
      monthly_installment_budget: snapshot.monthlyInstallmentBudget,
      inventory_search_scope: inventorySearchScope,
      budget_currency: snapshot.budgetCurrency || options.currency || '',
    },
    fields: (values) => [
      ...(canRentCategory(category)
        ? [{ fieldname: 'deal_type', fieldtype: 'Select', label: __('Deal Type'), options: DEAL_TYPES.join('\n'), reqd: 1 }]
        : []),
      { fieldname: 'preferred_destination', fieldtype: 'Link', label: __('Preferred Destination'), options: 'Real Estate Destination', reqd: 1 },
      { fieldname: 'preferred_unit_category', fieldtype: 'Link', label: __('Preferred Unit Category'), options: 'Real Estate Unit Category' },
      { fieldname: 'preferred_unit_type', fieldtype: 'Link', label: __('Preferred Unit Type'), options: 'Real Estate Unit Type', reqd: 1, link_filters: unitTypeLinkFilters(values.preferred_unit_category) },
      ...(normalizeDealType(values.deal_type, category) === DEAL_RENT
        ? [{ fieldname: 'rent_budget', fieldtype: 'Currency', label: __('Maximum Monthly Rent'), options: 'budget_currency', reqd: 1 }]
        : [
            { fieldname: 'buyer_budget', fieldtype: 'Currency', label: __('Maximum Total Budget'), options: 'budget_currency', reqd: 1 },
            { fieldname: 'down_payment_budget', fieldtype: 'Currency', label: __('Maximum Down Payment Budget'), options: 'budget_currency' },
            { fieldname: 'monthly_installment_budget', fieldtype: 'Currency', label: __('Maximum Monthly Installment Budget (per month)'), options: 'budget_currency' },
          ]),
      { fieldname: 'budget_currency', fieldtype: 'Link', label: __('Budget Currency'), options: 'Currency', reqd: 1 },
      // Rent requests always search Owner-listed Resale Units.
      ...(normalizeDealType(values.deal_type, category) === DEAL_RENT
        ? []
        : [{ fieldname: 'inventory_search_scope', fieldtype: 'Select', label: __('Inventory Search Scope'), options: '\nResale\nPrimary\nBoth' }]),
      { fieldname: 'preferred_delivery_date', fieldtype: 'Data', label: __('Latest Acceptable Delivery Month') },
      { fieldname: 'preferred_developer', fieldtype: 'Link', label: __('Preferred Developer'), options: 'Property Developer' },
      { fieldname: 'preferred_compound', fieldtype: 'Link', label: __('Preferred Compound'), options: 'Real Estate Project', link_filters: compoundFilters(values.preferred_destination, values.preferred_developer) },
      { fieldname: 'preferred_finishing_type', fieldtype: 'Select', label: __('Preferred Finishing'), options: `\n${finishing.join('\n')}` },
    ],
    onChange: withUnitCategoryDependency(
      requirementDialogDependencies(call),
      options.unit_type_categories || {},
    ),
    onSubmit: (values) => validateRequirementAmounts(values, category),
    submitLabel: __('Save Requirements'),
  })
}

// Clear a Unit Type that does not belong to a newly chosen Unit Category.
function withUnitCategoryDependency(onChange, typeCategories = {}) {
  return async (values, previous = {}) => {
    if (
      values.preferred_unit_category !== previous.preferred_unit_category &&
      values.preferred_unit_category &&
      values.preferred_unit_type &&
      typeCategories[values.preferred_unit_type] &&
      typeCategories[values.preferred_unit_type] !== values.preferred_unit_category
    )
      values.preferred_unit_type = ''
    return onChange(values, previous)
  }
}

async function collectRequestInterest(
  category,
  defaults = {},
  { editing = false } = {},
) {
  return renderFieldLayoutDialog({
    title:
      category === 'International'
        ? __('International Request')
        : __('Brokerage Request'),
    size: 'lg',
    defaults,
    fields: (values) => requestInterestFields(category, { editing, defaults: values }),
    onChange: requirementDialogDependencies(call),
    onSubmit: (values) => validateRequirementAmounts(values, category),
    submitLabel: __('Save Requirements'),
  })
}

// ---------------------------------------------------------------------------
// Interest row editing and deletion approval
// ---------------------------------------------------------------------------
async function openExistingInterestEditor() {
  const rows = visibleLinkedPropertyRows.value.filter(
    (row) => row.interest_row_name,
  )
  if (!rows.length) {
    toast.info(__('No existing interest record is available to edit.'))
    return false
  }
  const labels = rows.map((row) => interestOptionLabel(row))
  const values = await renderFieldLayoutDialog({
    title: __('Select Interest to Edit'),
    fields: [
      {
        fieldname: 'selection',
        fieldtype: 'Select',
        label: __('Interest Record'),
        options: `\n${labels.join('\n')}`,
        reqd: 1,
      },
    ],
    submitLabel: __('Edit'),
  })
  if (!values?.selection) return false
  const index = labels.indexOf(values.selection)
  return index >= 0 ? editInterestRecord(rows[index]) : false
}

async function editInterestRecord(row) {
  const category = row.interest_category
  if (!category) return false
  if (
    row.workflow_status !== 'Requested' ||
    row.current_action ||
    row.deletion_request_status === 'Pending Manager Approval'
  ) {
    toast.info(
      __('Only unlocked Requested interests can be edited. Workflow changes remain available through Action Web.'),
    )
    return false
  }

  if (isPropertyRequirement(category, row.international_type) || category === 'International') {
    editingBuyerRequirement.value = row
    showBuyerRequirementEdit.value = true
    return true
  }

  let values = {
    interest_category: category,
  }
  const snapshot = requestSnapshot(row)
  if (['Resale', 'Primary'].includes(category)) {
    const requirements = await collectInventoryInterestRequirements(category, {
      deal_type: row.deal_type,
      preferred_destination: row.requested_destination,
      preferred_area: row.requested_area,
      preferred_unit_category: row.requested_unit_category,
      preferred_unit_type: row.requested_unit_type,
      rent_budget: row.requested_rent_budget,
      preferred_developer: row.requested_developer,
      preferred_compound: row.requested_project,
      preferred_finishing_type: row.requested_finishing_type,
      buyer_budget: row.requested_budget,
      down_payment_budget: row.requested_down_payment_budget,
      monthly_installment_budget: row.requested_monthly_installment_budget,
      preferred_delivery_date: row.requested_delivery_date,
      inventory_search_scope: row.inventory_search_scope,
      budget_currency: row.budget_currency,
    })
    if (!requirements) return false
    const isRequested =
      row.record_type !== 'Inventory Unit' &&
      row.interest_record_type !== 'Inventory Unit'
    if (isRequested) {
      values = { ...values, ...requirements, requested_unit: 1 }
    } else {
      const currentUnit = row.unit || ''
      const selectedUnit = await selectInterestUnits(category, {
        interest: row.name,
        currentUnit,
        criteria: requirements,
        multiple: false,
      })
      if (!selectedUnit) return false
      values = { ...values, ...requirements, unit: selectedUnit.name }
    }
  } else {
    const requestValues = await collectRequestInterest(
      category,
      {
        request_notes: row.request_notes,
        request_status: row.request_status || 'Open',
        international_type: row.international_type,
        international_country: row.international_country,
        international_details: row.international_details,
        deal_type: normalizeDealType(snapshot.dealType, category),
        preferred_destination: snapshot.preferredDestination,
        preferred_area: row.requested_area || '',
        preferred_unit_category: snapshot.preferredUnitCategory,
        preferred_unit_type: snapshot.preferredUnitType,
        rent_budget: snapshot.rentBudget,
        preferred_developer: snapshot.preferredDeveloper,
        preferred_compound: snapshot.preferredProject,
        preferred_finishing_type: snapshot.preferredFinishing,
        preferred_delivery_date: snapshot.preferredDeliveryDate,
        buyer_budget: snapshot.buyerBudget,
        down_payment_budget: snapshot.downPaymentBudget,
        monthly_installment_budget: snapshot.monthlyInstallmentBudget,
        inventory_search_scope: scopeForCategory(
          category,
          snapshot.inventorySearchScope,
          snapshot.dealType,
        ),
        budget_currency: snapshot.budgetCurrency,
      },
      { editing: true },
    )
    if (!requestValues) return false
    values = { ...values, ...requestValues }
  }

  try {
    await call('real_estate_crm_customs.api.update_interest_record', {
      lead: props.leadId,
      row_name: row.name || row.interest_row_name,
      interest_data: JSON.stringify(values),
    })
    reloadActionWeb()
    toast.success(
      ['Resale', 'Primary'].includes(category)
        ? __(
            'Selected property updated. Its details remain linked to inventory.',
          )
        : __('Interest request updated.'),
    )
    return true
  } catch (err) {
    toast.error(
      err.messages?.[0] || err.message || __('Error updating interest record'),
    )
    return false
  }
}

async function requestInterestDeletion(row) {
  const values = await renderFieldLayoutDialog({
    title: __('Request Interest Deletion'),
    fields: [
      {
        fieldname: 'reason',
        fieldtype: 'Small Text',
        label: __('Reason for deletion'),
        reqd: 1,
      },
    ],
    submitLabel: __('Send to Manager'),
  })
  if (!values?.reason) return

  try {
    const result = await call(
      'real_estate_crm_customs.api.request_interest_deletion',
      {
        lead: props.leadId,
        row_name: row.name || row.interest_row_name,
        reason: values.reason,
      },
    )
    reloadActionWeb()
    toast.success(
      __('Deletion request sent to {0}.', [
        result.allocated_to || __('Sales Manager'),
      ]),
    )
  } catch (err) {
    toast.error(
      err.messages?.[0] || err.message || __('Error requesting deletion'),
    )
  }
}

async function reviewInterestDeletion(row, decision = 'Approve') {
  const values = await renderFieldLayoutDialog({
    title:
      decision === 'Approve'
        ? __('Approve Interest Deletion')
        : __('Reject Interest Deletion'),
    fields: [
      {
        fieldname: 'note',
        fieldtype: 'Small Text',
        label: __('Manager Note'),
      },
    ],
    submitLabel: __(decision),
  })
  if (!values) return

  try {
    await call('real_estate_crm_customs.api.review_interest_deletion', {
      lead: props.leadId,
      row_name: row.name || row.interest_row_name,
      request_name: row.deletion_request || null,
      decision,
      note: values.note || null,
    })
    reloadActionWeb()
    toast.success(
      decision === 'Approve'
        ? __('Interest deleted after manager approval.')
        : __('Deletion request rejected.'),
    )
  } catch (err) {
    toast.error(
      err.messages?.[0] ||
        err.message ||
        __('Error reviewing deletion request'),
    )
  }
}

function interestOptionLabel(row) {
  const title =
    row.sku ||
    row.request_notes ||
    [row.international_type, row.international_country]
      .filter(Boolean)
      .join(' — ') ||
    row.name
  return `${row.interest_category || 'Interest'} — ${title} [${row.name || row.interest_row_name}]`
}

async function reloadActionWeb() {
  const refreshes = [
    () => sections.reload(), () => document.reload?.(), () => linkedProperties.reload(),
    () => interestWorkflow.reload(), () => leadProgress.reload(), () => smartEvents.value?.reload?.(),
    () => actionContext.reload(), () => reloadOwnerWorkflow(), () => activities.value?.all_activities?.reload?.(),
  ]
  const results = await Promise.allSettled(refreshes.map(refresh => Promise.resolve().then(refresh)))
  if (results.some(result => result.status === 'rejected')) {
    toast.error(__('Saved, but some workflow data could not be refreshed. Reload before starting the next action.'))
    return false
  }
  return true
}

function formatDateTime(value) {
  if (!value) return __('—')
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value))
}

// ---------------------------------------------------------------------------
// Owner guided listing workflow (separate from Buyer Interest actions)
// ---------------------------------------------------------------------------
function actionReference(action) {
  return action?.name ? { action_name: action.name } : {
    action_type: action.action_type,
    purpose: action.purpose,
    unit: action.unit,
  }
}

async function runOwnerWorkflowAction(action) {
  if (!isOwnerLead.value || !action?.action_type) {
    toast.error(__('Owner workflow is available only for Owner leads.'))
    return
  }
  if (action.action_type === 'Add Property') {
    await addOwnerProperty(action)
    return
  }

  const lead = props.leadId
  const client_request_id = window.crypto.randomUUID()
  const expected_modified = action.name ? action.modified : undefined
  const reference = actionReference(action)
  let result
  try {
    const values = await ownerActionDialogValues(action, async (data) => {
      const payload = { ...reference, ...data }
      if (action.action_type === 'Call' &&
          (action.purpose !== 'Initial Qualification' || data.contact_result !== 'Answered')) {
        delete payload.qualification
      }
      result = await call('real_estate_crm_customs.owner_workflow.submit_owner_action', {
        lead, payload, client_request_id, expected_modified,
      })
    })
    if (!values) return
    if (result?.context?.lead_status) doc.value.status = result.context.lead_status
    await reloadActionWeb()
    toast.success(__('Owner workflow action saved.'))
  } catch (err) {
    toast.error(
      err.messages?.[0] || err.message || __('Could not save Owner workflow action.'),
    )
  }
}

async function ownerActionDialogValues(action, onSubmit) {
  const openDialog = (options, prepare = (values) => values) => renderFieldLayoutDialog({
    ...options,
    onSubmit: async (values) => { await onSubmit(prepare(values)) },
  })
  let ownerUnit = null
  if (action.unit) {
    try { ownerUnit = await call('frappe.client.get', { doctype: 'Real Estate Unit', name: action.unit }) }
    catch (err) { toast.error(err.messages?.[0] || __('Cannot load the current Owner Unit.')); return null }
  }
  const sale = ownerUnit?.listing_purpose !== 'For Rent'
  const rent = ['For Rent', 'For Sale or Rent'].includes(ownerUnit?.listing_purpose)
  const purposeDefaults = ownerUnit ? {listing_purpose: ownerUnit.listing_purpose} : {}
  const repriceFields = ownerUnit ? [
    ...(sale ? [{fieldname:'reprice_sale', fieldtype:'Check', label:__('Reprice Sale'), depends_on:"eval:doc.outcome == 'Re-price'"}] : []),
    ...(rent ? [{fieldname:'reprice_rent', fieldtype:'Check', label:__('Reprice Rent'), depends_on:"eval:doc.outcome == 'Re-price'"}] : []),
  ] : []
  const purposeFields = ownerUnit ? [{ fieldname: 'listing_purpose', fieldtype: 'Select', label: __('Available for'), read_only: 1, default: ownerUnit.listing_purpose }] : []
  const common = [
    {
      fieldname: 'result_note',
      fieldtype: 'Small Text',
      label: __('Notes'),
      description: __('Optional; record only useful details from this action.'),
    },
  ]
  if (action.action_type === 'Call') {
    if (action.purpose === 'Availability Verification') {
      return openDialog({
        title: __('Availability Verification'), defaults: purposeDefaults,
        fields: [
          ...purposeFields, ...repriceFields,
          {
            fieldname: 'outcome', fieldtype: 'Select', label: __('Availability Result'), reqd: 1,
            options: 'Still Available\nReview Documents\nTemporarily Unavailable\nRe-price\nWithdrawn\nSold Elsewhere',
          },
          {
            fieldname: 'next_verification_due', fieldtype: 'Date', label: __('Next Verification Date'),
            depends_on: "eval:doc.outcome == 'Temporarily Unavailable'",
          },
          ...(rent ? [{ fieldname: 'updated_monthly_rent', fieldtype: 'Currency', label: __('Updated Monthly Rent') },
          { fieldname: 'updated_daily_rent', fieldtype: 'Currency', label: __('Updated Daily Rent') }] : []),
          ...(sale ? [{ fieldname: 'updated_over_price', fieldtype: 'Currency', label: __('Updated Over Price') }] : []),
          ...common,
        ],
        submitLabel: __('Record Verification'),
      }, (values) => ({
        ...values,
        ...(values.outcome === 'Re-price' ? { reprice_sides: [...(values.reprice_sale ? ['Buy'] : []), ...(values.reprice_rent ? ['Rent'] : [])] } : {}),
        updated_prices: {
          over_price: values.updated_over_price,
          rental_monthly_rate: values.updated_monthly_rent,
          rental_daily_rate: values.updated_daily_rent,
        },
      }))
    }
    const initial = action.purpose === 'Initial Qualification'
    return openDialog({
      title: initial ? __('Call and Qualify Owner') : __('Owner Follow-up Call'),
      fields: [
          ...purposeFields,
        {
          fieldname: 'contact_result', fieldtype: 'Select', label: __('Call Result'), reqd: 1,
          options: 'Answered\nNo Answer\nWrong Number\nInvalid / Disconnected',
        },
        ...(initial ? [{
          fieldname: 'qualification', fieldtype: 'Select', label: __('Owner Qualification'),
          options: 'Interested\nNot Interested', reqd: 1,
          depends_on: "eval:doc.contact_result == 'Answered'",
        }] : []),
        ...common,
      ],
      submitLabel: __('Record Call'),
    })
  }
  if (action.action_type === 'Meeting') {
    return openDialog({
      title: __('Owner Explore Meeting'),
      fields: [
          ...purposeFields,
        { fieldname: 'outcome', fieldtype: 'Select', label: __('Meeting Result'), reqd: 1, options: 'Completed\nCancelled', description: __('Use Reschedule on the Owner action to choose a new date and time.') },
        ...common,
      ],
      submitLabel: __('Record Meeting'),
    })
  }
  if (action.action_type === 'Agent Pricing') {
    return openDialog({
      title: __('Agent Pricing Proposal'), defaults: purposeDefaults,
      fields: [
          ...purposeFields,
        ...(sale ? [{ fieldname: 'proposed_over_price', fieldtype: 'Currency', label: __('Proposed Over Price') }] : []),
        ...(rent ? [{ fieldname: 'proposed_monthly_rent', fieldtype: 'Currency', label: __('Proposed Monthly Rent') },
        { fieldname: 'proposed_daily_rent', fieldtype: 'Currency', label: __('Proposed Daily Rent') }] : []),
        { fieldname: 'pricing_basis', fieldtype: 'Small Text', label: __('Comparable Units and Pricing Basis'), reqd: 1 },
        ...common,
      ],
      submitLabel: __('Send for Owner Decision'),
    }, (values) => ({
      ...values,
      proposed_prices: {
        over_price: values.proposed_over_price,
        rental_monthly_rate: values.proposed_monthly_rent,
        rental_daily_rate: values.proposed_daily_rent,
      },
    }))
  }
  if (action.action_type === 'Price Decision') {
    return openDialog({
      title: action.purpose === 'Collect Owner Price' ? __('Collect Owner Price') : __('Owner Price Decision'),
      defaults: { ...purposeDefaults, ...(action.purpose === 'Collect Owner Price' ? { outcome: 'Owner Set Price' } : {}) },
      fields: [
          ...purposeFields,
        { fieldname: 'outcome', fieldtype: 'Select', label: __('Owner Decision'), reqd: 1, options: action.purpose === 'Collect Owner Price' ? 'Owner Set Price\nRe-price\nDeclined' : 'Accepted\nOwner Set Price\nRe-price\nDeclined' },
        ...repriceFields,
        ...(sale ? [ ['paid','Paid'], ['remaining','Remaining'], ['paid_maintenance','Paid Maintenance'], ['remaining_maintenance','Remaining Maintenance'] ].map(([fieldname, label]) => ({ fieldname, fieldtype: 'Currency', label: __(label), depends_on: "eval:doc.outcome == 'Owner Set Price'" })) : []),
        ...(sale ? [{ fieldname: 'over_type', fieldtype: 'Select', label: __('Over Type'), options: '\nNet\nGross', depends_on: "eval:doc.outcome == 'Owner Set Price'" }] : []),
        ...(sale ? [{ fieldname: 'maintenance_included', fieldtype: 'Check', label: __('Include Paid Maintenance in Down Payment'), depends_on: "eval:doc.outcome == 'Owner Set Price'" }] : []),
        ...(sale ? [{ fieldname: 'owner_over_price', fieldtype: 'Currency', label: __('Owner Over Price'), depends_on: "eval:doc.outcome == 'Owner Set Price'" }] : []),
        ...(rent ? [{ fieldname: 'owner_monthly_rent', fieldtype: 'Currency', label: __('Owner Monthly Rent'), depends_on: "eval:doc.outcome == 'Owner Set Price'" },
        { fieldname: 'owner_daily_rent', fieldtype: 'Currency', label: __('Owner Daily Rent'), depends_on: "eval:doc.outcome == 'Owner Set Price'" }] : []),
        ...common,
      ],
      submitLabel: __('Record Decision'),
    }, (values) => ({
      ...values,
      ...(values.outcome === 'Re-price' ? { reprice_sides: [...(values.reprice_sale ? ['Buy'] : []), ...(values.reprice_rent ? ['Rent'] : [])] } : {}),
      owner_prices: {
        paid: values.paid, remaining: values.remaining, over_type: values.over_type,
        paid_maintenance: values.paid_maintenance, remaining_maintenance: values.remaining_maintenance,
        maintenance_included: values.maintenance_included, over_price: values.owner_over_price,
        rental_monthly_rate: values.owner_monthly_rent,
        rental_daily_rate: values.owner_daily_rent,
      },
    }))
  }
  if (action.action_type === 'Listing Documents') {
    let saved
    try {
      saved = await call('frappe.client.get', { doctype: 'Real Estate Unit', name: action.unit })
    } catch (err) {
      toast.error(err.messages?.[0] || __('Cannot load existing documents for this Unit.'))
      return null
    }
    const ownership = saved.owner_documents?.find(row => ['Ownership Contract', 'Title Deed / Registration'].includes(row.document_type)) || {}
    const identity = saved.owner_documents?.find(row => row.document_type === 'Owner National ID / Passport') || {}
    return openDialog({
      title: __('Owner Documents and Listing Agreement'),
      defaults: {
        ownership_document: ownership.document_type, ownership_document_status: ownership.document_status || 'Received',
        ownership_received_on: ownership.received_on, owner_id_received_on: identity.received_on, ownership_document_file: ownership.file, owner_id_document_status: identity.document_status || 'Received',
        owner_id_document_file: identity.file,
        ...Object.fromEntries(['listing_agreement_type', 'listing_agreement_reference', 'listing_agreement_signed_on', 'listing_agreement_expires_on', 'listing_commission_percent', 'listing_agreement_file'].map(key => [key, saved[key]])),
      },
      fields: [
          ...purposeFields,
        { fieldname: 'ownership_document', fieldtype: 'Select', label: __('Ownership Proof'), reqd: 1, options: 'Ownership Contract\nTitle Deed / Registration' },
        { fieldname: 'ownership_document_status', fieldtype: 'Select', label: __('Ownership Proof Status'), reqd: 1, options: 'Received\nVerified' },
        { fieldname: 'ownership_received_on', fieldtype: 'Date', label: __('Ownership Evidence Received On'), reqd: 1 },
        { fieldname: 'owner_id_received_on', fieldtype: 'Date', label: __('Owner ID Received On'), reqd: 1 },
        { fieldname: 'verify_evidence', fieldtype: 'Check', label: __('I have verified the Owner proof, ID and signed agreement') },
        { fieldname: 'ownership_document_file', fieldtype: 'Attach', label: __('Ownership Proof File'), private: true },
        { fieldname: 'owner_id_document_status', fieldtype: 'Select', label: __('Owner ID / Passport Status'), reqd: 1, options: 'Received\nVerified' },
        { fieldname: 'owner_id_document_file', fieldtype: 'Attach', label: __('Owner ID / Passport File'), private: true },
        { fieldname: 'listing_agreement_type', fieldtype: 'Select', label: __('Listing Agreement Type'), reqd: 1, options: 'Exclusive\nNon-Exclusive' },
        { fieldname: 'listing_agreement_reference', fieldtype: 'Data', label: __('Listing Agreement Reference') },
        { fieldname: 'listing_agreement_signed_on', fieldtype: 'Date', label: __('Agreement Signed On'), reqd: 1 },
        { fieldname: 'listing_agreement_expires_on', fieldtype: 'Date', label: __('Agreement Expires On') },
        { fieldname: 'listing_commission_percent', fieldtype: 'Percent', label: __('Listing Commission %') },
        { fieldname: 'listing_agreement_file', fieldtype: 'Attach', label: __('Signed Listing Agreement File'), private: true },
        { fieldname: 'mark_listed', fieldtype: 'Check', label: __('Approve Owner documents for internal listing') },
        ...common,
      ],
      submitLabel: __('Save Documents'),
    }, (values) => ({
        ...values,
        owner_documents: [
          ...(saved.owner_documents || []).filter(row => row !== ownership && row !== identity),
          { document_type: values.ownership_document, document_status: values.ownership_document_status, received_on: values.ownership_received_on, file: values.ownership_document_file },
          { document_type: 'Owner National ID / Passport', document_status: values.owner_id_document_status, received_on: values.owner_id_received_on, file: values.owner_id_document_file },
        ],
    }))
  }
  return openDialog({
    title: __('Owner Workflow Action'), fields: common, submitLabel: __('Save Action'),
  })
}

async function rescheduleOwnerWorkflowAction(action) {
  if (!isOwnerLead.value || !action?.name) return
  const lead = props.leadId
  const action_name = action.name
  const expected_modified = action.modified
  const client_request_id = window.crypto.randomUUID()
  const values = await renderFieldLayoutDialog({
    title: __('Reschedule Owner Action'),
    fields: [
      { fieldname: 'scheduled_start', fieldtype: 'Datetime', label: __('New Date and Time'), reqd: 1 },
      { fieldname: 'reason', fieldtype: 'Small Text', label: __('Reason') },
    ],
    submitLabel: __('Reschedule'),
    onSubmit: async (data) => {
      await call('real_estate_crm_customs.owner_workflow.reschedule_owner_action', {
        lead, action_name, expected_modified, client_request_id,
        scheduled_start: data.scheduled_start, reason: data.reason,
      })
    },
  })
  if (!values?.scheduled_start) return
  try {
    await reloadActionWeb()
    toast.success(__('Owner action rescheduled and added to Events.'))
  } catch (err) {
    toast.error(err.messages?.[0] || err.message || __('Could not reschedule Owner action.'))
  }
}

// Owner: full sectioned Unit intake (same Quick Entry layout as the Unit form).
const OWNER_INTENT_LISTING_PURPOSE = {
  Sell: 'For Sale',
  Rent: 'For Rent',
  'Sell or Rent': 'For Sale or Rent',
}

const canAddOwnerProperty = computed(() => {
  const ctx = ownerWorkflow.data
  if (!ctx || ctx.qualification !== 'Interested') return false
  return ctx.current_action ? ctx.current_action.action_type === 'Add Property'
    : ctx.allowed_actions?.some(a => a.action_type === 'Add Property')
})

async function addOwnerProperty(action = null) {
  if (!isOwnerLead.value || !canAddOwnerProperty.value) return
  action = action || ownerWorkflow.data?.current_action
  const lead = props.leadId
  const client_request_id = window.crypto.randomUUID()
  const typeState = reactive({ settings: null, pending: false, error: '' })
  const typeSettings = createUnitTypeSettings(call, typeState, { context: 'Owner', inventoryType: 'Resale' })
  let intakeTabs = []
  const intakeOptions = data => ({ ownerIntake: true, isNew: true, progressive: true,
    typeSettings: typeSettings.current(data), schema: typeSettings.schema(data) })
  const values = await renderFieldLayoutDialog({
    title: __('Add Owner Property'), doctype: 'Real Estate Unit', size: '5xl',
    unitIntake: true, listingDocuments: true,
    getTypeSettings: data => typeSettings.current(data),
    defaults: { owner_lead: lead, inventory_type: 'Resale', area_uom: 'Sq M', over_type: 'Net',
      listing_purpose: OWNER_INTENT_LISTING_PURPOSE[doc.value.owner_intent] || 'For Sale', pricing_method: 'Owner Price', list_on_website: 0 },
    transformTabs: (tabs, data) => {
      intakeTabs = tabs
      return unitFormTabs(tabs, data, intakeOptions(data))
    },
    getFieldPolicy: (tabs, data) => unitLayoutPolicy(tabs, data, intakeOptions(data)),
    dependencyState: typeState,
    onRetry: data => typeSettings.retry(data),
    getGuidance: data => unitIntakeStage(data, intakeOptions(data)),
    onChange: (data, previous) => Promise.all([
      typeSettings.update(data), syncUnitProject(data, previous, call),
    ]),
    submitLabel: __('Create Owner Unit'),
    onSubmit: async (data, { listingDocuments }) => {
      if (typeState.pending || !typeSettings.schema(data)) throw new Error(__('Retry property form settings before saving.'))
      const failures = unitPolicyValidation(intakeTabs, data, intakeOptions(data))
      if (failures.length) throw new Error(failures.join('; '))
      const unit_data = ownerIntakePayload(data, { tabs: intakeTabs, ...intakeOptions(data), listingDocuments })
      if (action?.name) {
        await call('real_estate_crm_customs.owner_workflow.submit_owner_action', {
          lead, payload: { action_name: action.name, unit_data, pricing_method: unit_data.pricing_method },
          expected_modified: action.modified, client_request_id,
        })
      } else {
        await call('real_estate_crm_customs.owner_workflow.create_owner_unit', {
          lead, unit_data, pricing_method: unit_data.pricing_method, client_request_id,
        })
      }
    },
  })
  typeSettings.invalidate()
  if (values && await reloadActionWeb()) {
    toast.success(__('Unit saved. Complete Owner approval and review the website checklist before listing.'))
  }
}

async function assignPropertyUnitToOwner() {
  if (!isOwnerLead.value) {
    toast.error(__('Only owner leads can be assigned property units'))
    return
  }

  const lead = props.leadId
  const values = await renderFieldLayoutDialog({
    title: __('Assign Property Unit'),
    fields: [
      {
        fieldname: 'unit',
        fieldtype: 'Link',
        label: __('Available Unit'),
        options: 'Real Estate Unit',
        reqd: 1,
        get_query: () => ({ filters: { status: 'Available' } }),
      },
    ],
    onSubmit: async (data) => {
      await call('real_estate_crm_customs.api.assign_property_unit_to_owner', {
        lead, unit: data.unit,
      })
    },
  })

  if (!values?.unit) return

  await reloadActionWeb()
  toast.success(__('Property unit assigned to this owner lead'))
}

// ---------------------------------------------------------------------------
// Generic Field Update & Status
// ---------------------------------------------------------------------------
function updateField(name, value) {
  value = Array.isArray(name) ? '' : value
  let oldValues = Array.isArray(name) ? {} : doc.value[name]

  if (Array.isArray(name)) {
    name.forEach((field) => (doc.value[field] = value))
  } else {
    doc.value[name] = value
  }

  document.save.submit(null, {
    onSuccess: () => (reload.value = true),
    onError: (err) => {
      if (Array.isArray(name)) {
        name.forEach((field) => (doc.value[field] = oldValues[field]))
      } else {
        doc.value[name] = oldValues
      }
      toast.error(err.messages?.[0] || __('Error updating field'))
    },
  })
}

function deleteLead() {
  showDeleteLinkedDocModal.value = true
}

function statusLabel(status) {
  if (isTranslatable('CRM Lead Status')) return __(status)
  return status
}

const showLostReasonModal = ref(false)

function setLostReason() {
  if (
    getLeadStatus(document.doc.status).type !== 'Lost' ||
    (document.doc.lost_reason && document.doc.lost_reason !== 'Other') ||
    (document.doc.lost_reason === 'Other' && document.doc.lost_notes)
  ) {
    document.save.submit(null, {
      onSuccess: () => sections.reload(),
    })
    return
  }

  showLostReasonModal.value = true
}

function beforeStatusChange(data) {
  if (
    Object.hasOwn(data ?? {}, 'status') &&
    getLeadStatus(data.status).type == 'Lost'
  ) {
    setLostReason()
  } else {
    document.save.submit(null, {
      onSuccess: () => reloadResources(data),
    })
  }
}

function reloadResources(data) {
  if (Object.hasOwn(data ?? {}, 'party_type')) {
    reloadActionWeb()
    return
  }
  if (Object.hasOwn(data ?? {}, 'lead_owner')) {
    assignees.reload()
  }
  if (
    Object.hasOwn(data ?? {}, 'status') &&
    getLeadStatus(data.status).type != 'Lost'
  ) {
    sections.reload()
  }
}
</script>
