<template>
  <div
    class="relative flex h-full flex-col justify-between transition-all duration-300 ease-in-out"
    :class="isSidebarCollapsed ? 'w-12' : 'w-[220px]'"
  >
    <div class="p-2">
      <UserDropdown :isCollapsed="isSidebarCollapsed" />
    </div>
    <div class="flex-1 overflow-y-auto">
      <div class="flex flex-col">
        <SidebarLink
          id="notifications-btn"
          :label="__('Notifications')"
          :icon="NotificationsIcon"
          :isCollapsed="isSidebarCollapsed"
          class="relative mx-2 my-[1.5px]"
          @click="() => toggleNotificationPanel()"
        >
          <template #right>
            <Badge
              v-if="!isSidebarCollapsed && unreadNotificationsCount"
              :label="unreadNotificationsCount"
              variant="subtle"
            />
            <div
              v-else-if="unreadNotificationsCount"
              class="absolute -left-1.5 top-1 z-20 h-[5px] w-[5px] translate-x-6 translate-y-1 rounded-full bg-surface-gray-6 ring-1 ring-white"
            />
          </template>
        </SidebarLink>
      </div>
      <div v-for="view in allViews" :key="view.label">
        <div class="mx-2 my-1.5" />
        <CollapsibleSection
          :label="view.name"
          :hideLabel="view.hideLabel"
          :opened="view.opened"
        >
          <template #header="{ opened, hide, toggle }">
            <div
              v-if="!hide"
              class="flex items-center cursor-pointer gap-1.5 text-base text-ink-gray-5 transition-all duration-300 ease-in-out"
              :class="
                isSidebarCollapsed
                  ? 'h-0 overflow-hidden opacity-0'
                  : 'px-4 pt-[11px] pb-2.5 w-auto opacity-100'
              "
              @click="toggle()"
            >
              <FeatherIcon
                name="chevron-right"
                class="h-4 text-ink-gray-9 transition-all duration-300 ease-in-out"
                :class="{ 'rotate-90': opened }"
              />
              <span>{{ __(view.name) }}</span>
            </div>
          </template>
          <nav class="flex flex-col">
            <div v-for="link in view.views" :key="link.label">
              <SidebarLink
                :icon="link.icon"
                :label="__(link.label)"
                :to="link.to"
                :isCollapsed="isSidebarCollapsed"
                class="mx-2 my-[1.5px]"
                @click="() => toggleSidebarGroup(link)"
              >
                <template
                  v-if="link.children?.length && !isSidebarCollapsed"
                  #right
                >
                  <FeatherIcon
                    name="chevron-right"
                    class="h-4 text-ink-gray-7 transition-all duration-300 ease-in-out"
                    :class="{ 'rotate-90': openedSidebarGroups[link.label] }"
                  />
                </template>
              </SidebarLink>
              <div
                v-if="
                  link.children?.length &&
                  openedSidebarGroups[link.label] &&
                  !isSidebarCollapsed
                "
                class="ml-6 flex flex-col border-l border-outline-gray-1 pl-1"
              >
                <SidebarLink
                  v-for="child in link.children"
                  :key="child.label"
                  :icon="child.icon"
                  :label="__(child.label)"
                  :to="child.to"
                  :isCollapsed="isSidebarCollapsed"
                  class="mx-2 my-[1.5px]"
                />
              </div>
            </div>
          </nav>
        </CollapsibleSection>
      </div>
    </div>
    <div class="m-2 flex flex-col gap-1">
      <div class="flex flex-col gap-2 mb-1">
        <SalesHierarchyBanner
          v-if="showSalesHierarchyBanner"
          :isSidebarCollapsed="isSidebarCollapsed"
        />
        <SignupBanner
          v-if="isDemoSite"
          :isSidebarCollapsed="isSidebarCollapsed"
          :afterSignup="() => capture('signup_from_demo_site')"
        />
        <TrialBanner
          v-if="isFCSite"
          :isSidebarCollapsed="isSidebarCollapsed"
          :afterUpgrade="() => capture('upgrade_plan_from_trial_banner')"
        />
        <GettingStartedBanner
          v-if="!isOnboardingStepsCompleted"
          :isSidebarCollapsed="isSidebarCollapsed"
        />
      </div>
      <SidebarLink
        v-if="isManager() && isDemoDataCreated"
        class="text-ink-red-3 hover:bg-surface-red-2 focus:bg-surface-red-2"
        :label="__('Clear Demo Data')"
        :isCollapsed="isSidebarCollapsed"
        @click="() => clearDemoData()"
      >
        <template #icon>
          <BrushCleaningIcon class="h-4 w-4" />
        </template>
      </SidebarLink>
      <SidebarLink
        v-if="isOnboardingStepsCompleted"
        :label="__('Help')"
        :isCollapsed="isSidebarCollapsed"
        @click="
          () => {
            showHelpModal = minimize ? true : !showHelpModal
            minimize = !showHelpModal
          }
        "
      >
        <template #icon>
          <HelpIcon class="h-4 w-4" />
        </template>
      </SidebarLink>
      <SidebarLink
        :label="isSidebarCollapsed ? __('Expand') : __('Collapse')"
        :isCollapsed="isSidebarCollapsed"
        class=""
        @click="isSidebarCollapsed = !isSidebarCollapsed"
      >
        <template #icon>
          <span class="grid h-4 w-4 flex-shrink-0 place-items-center">
            <CollapseSidebar
              class="h-4 w-4 text-ink-gray-7 duration-300 ease-in-out"
              :class="{ '[transform:rotateY(180deg)]': isSidebarCollapsed }"
            />
          </span>
        </template>
      </SidebarLink>
    </div>
    <Notifications />
    <Settings />
    <HelpModal
      v-if="showHelpModal"
      v-model="showHelpModal"
      v-model:articles="articles"
      :logo="CRMLogo"
      :afterSkip="(step) => capture('onboarding_step_skipped_' + step)"
      :afterSkipAll="() => capture('onboarding_steps_skipped')"
      :afterReset="(step) => capture('onboarding_step_reset_' + step)"
      :afterResetAll="() => capture('onboarding_steps_reset')"
      docsLink="https://docs.frappe.io/crm"
    />
    <IntermediateStepModal
      v-model="showIntermediateModal"
      :currentStep="currentStep"
    />
  </div>
</template>

<script setup>
import BrushCleaningIcon from '~icons/lucide/brush-cleaning'
import LucideLayoutDashboard from '~icons/lucide/layout-dashboard'
import LucideBuilding2 from '~icons/lucide/building-2'
import LucideHouse from '~icons/lucide/house'
import LucideLayers from '~icons/lucide/layers'
import LucideShapes from '~icons/lucide/shapes'
import LucideSparkles from '~icons/lucide/sparkles'
import CRMLogo from '@/components/Icons/CRMLogo.vue'
import CollapsibleSection from '@/components/CollapsibleSection.vue'
import PinIcon from '@/components/Icons/PinIcon.vue'
import UserDropdown from '@/components/UserDropdown.vue'
import LeadsIcon from '@/components/Icons/LeadsIcon.vue'
import DealsIcon from '@/components/Icons/DealsIcon.vue'
import ContactsIcon from '@/components/Icons/ContactsIcon.vue'
import OrganizationsIcon from '@/components/Icons/OrganizationsIcon.vue'
import NoteIcon from '@/components/Icons/NoteIcon.vue'
import TaskIcon from '@/components/Icons/TaskIcon.vue'
import CalendarIcon from '@/components/Icons/CalendarIcon.vue'
import PhoneIcon from '@/components/Icons/PhoneIcon.vue'
import CollapseSidebar from '@/components/Icons/CollapseSidebar.vue'
import NotificationsIcon from '@/components/Icons/NotificationsIcon.vue'
import HelpIcon from '@/components/Icons/HelpIcon.vue'
import SidebarLink from '@/components/SidebarLink.vue'
import Notifications from '@/components/Notifications.vue'
import Settings from '@/components/Settings/Settings.vue'
import SalesHierarchyBanner from '@/components/SalesHierarchyBanner.vue'
import { viewsStore } from '@/stores/views'
import {
  unreadNotificationsCount,
  notificationsStore,
} from '@/stores/notifications'
import { usersStore } from '@/stores/users'
import { FeatherIcon } from 'frappe-ui'
import { useCRMOnboarding } from '@/composables/useCRMOnboarding'
import {
  SignupBanner,
  TrialBanner,
  HelpModal,
  GettingStartedBanner,
  showHelpModal,
  minimize,
  IntermediateStepModal,
  useTelemetry,
} from 'frappe-ui/frappe'
import { useStorage } from '@vueuse/core'
import { useDemoData } from '@/composables/demoData'
import { ref, reactive, computed } from 'vue'

const { getPinnedViews, getPublicViews } = viewsStore()
const { toggle: toggleNotificationPanel } = notificationsStore()
const { capture } = useTelemetry()
const { clearDemoData, isDemoDataCreated } = useDemoData()

const isSidebarCollapsed = useStorage('isSidebarCollapsed', false)
const openedSidebarGroups = reactive({ Leads: true })

const isFCSite = ref(window.is_fc_site)
const isDemoSite = ref(window.is_demo_site)
const showSalesHierarchyBanner = ref(!!window.show_sales_hierarchy_banner)

const links = [
  {
    label: 'Dashboard',
    icon: LucideLayoutDashboard,
    to: 'Dashboard',
  },
  {
    label: 'Leads',
    icon: LeadsIcon,
    to: { name: 'Leads' },
    children: [
      {
        label: 'All Leads',
        icon: LeadsIcon,
        to: { name: 'Leads' },
      },
      {
        label: 'Buyers',
        icon: LeadsIcon,
        to: { name: 'Buyers' },
      },
      {
        label: 'Owners',
        icon: LeadsIcon,
        to: { name: 'Owners' },
      },
    ],
  },
  {
    label: 'Deals',
    icon: DealsIcon,
    to: 'Deals',
  },
  {
    label: 'Contacts',
    icon: ContactsIcon,
    to: 'Contacts',
  },
  {
    label: 'Organizations',
    icon: OrganizationsIcon,
    to: 'Organizations',
  },
  {
    label: 'Real Estate Units',
    icon: LucideHouse,
    to: 'Real Estate Units',
  },
  {
    label: 'Compounds',
    icon: LucideBuilding2,
    to: 'Real Estate Projects',
  },
  {
    label: 'Property Developers',
    icon: LucideBuilding2,
    to: 'Property Developers',
  },
  {
    label: 'Destinations',
    icon: PinIcon,
    to: 'Real Estate Destinations',
  },
  {
    label: 'Unit Categories',
    icon: LucideLayers,
    to: 'Real Estate Unit Categories',
  },
  {
    label: 'Unit Types',
    icon: LucideShapes,
    to: 'Real Estate Unit Types',
  },
  {
    label: 'Amenities',
    icon: LucideSparkles,
    to: 'Real Estate Amenities',
  },
  {
    label: 'Notes',
    icon: NoteIcon,
    to: 'Notes',
  },
  {
    label: 'Tasks',
    icon: TaskIcon,
    to: 'Tasks',
  },
  {
    label: 'Calendar',
    icon: CalendarIcon,
    to: 'Calendar',
  },
  {
    label: 'Call Logs',
    icon: PhoneIcon,
    to: 'Call Logs',
  },
]

const allViews = computed(() => {
  let _views = [
    {
      name: 'All Views',
      hideLabel: true,
      opened: true,
      views: links.filter((link) => {
        if (link.condition) {
          return link.condition()
        }
        return true
      }),
    },
  ]
  if (getPublicViews().length) {
    _views.push({
      name: 'Public Views',
      opened: true,
      views: parseView(getPublicViews()),
    })
  }

  if (getPinnedViews().length) {
    _views.push({
      name: 'Pinned Views',
      opened: true,
      views: parseView(getPinnedViews()),
    })
  }
  return _views
})

function parseView(views) {
  return views
    .filter((view) => !isDuplicatedSidebarView(view))
    .map((view) => {
      return {
        label: view.label,
        icon: getIcon(view.route_name, view.icon),
        to: {
          name: view.route_name,
          params: { viewType: view.type || 'list' },
          query: { view: view.name },
        },
      }
    })
}

function isDuplicatedSidebarView(view) {
  let primaryLinks = links
    .flatMap((link) => [link, ...(link.children || [])])
    .map((link) => ({
      label: link.label,
      routeName: typeof link.to === 'string' ? link.to : link.to?.name,
    }))

  let duplicatesPrimaryLink = primaryLinks.some(
    (link) => link.routeName === view.route_name && link.label === view.label,
  )
  if (duplicatesPrimaryLink) return true

  if (view.route_name !== 'Leads') return false
  return [
    'Leads',
    'All Leads',
    'Buyers',
    'Buyer Leads',
    'Owners',
    'Owner Leads',
    'Sellers',
    'Seller Leads',
  ].includes(view.label)
}

function toggleSidebarGroup(link) {
  if (!link.children?.length) return
  openedSidebarGroups[link.label] = !openedSidebarGroups[link.label]
}

function getIcon(routeName, icon) {
  if (icon) return icon

  switch (routeName) {
    case 'Leads':
    case 'Buyers':
    case 'Owners':
      return LeadsIcon
    case 'Deals':
      return DealsIcon
    case 'Contacts':
      return ContactsIcon
    case 'Organizations':
      return OrganizationsIcon
    case 'Real Estate Units':
      return LucideHouse
    case 'Real Estate Projects':
      return LucideBuilding2
    case 'Property Developers':
      return LucideBuilding2
    case 'Real Estate Destinations':
      return PinIcon
    case 'Real Estate Unit Categories':
      return LucideLayers
    case 'Real Estate Unit Types':
      return LucideShapes
    case 'Real Estate Amenities':
      return LucideSparkles
    case 'Notes':
      return NoteIcon
    case 'Call Logs':
      return PhoneIcon
    default:
      return PinIcon
  }
}

const { isManager } = usersStore()
const { isOnboardingStepsCompleted, showIntermediateModal, currentStep } = useCRMOnboarding()

// help center
const articles = ref([
  {
    title: __('Introduction'),
    opened: false,
    subArticles: [
      { name: 'introduction', title: __('Introduction') },
      { name: 'setting-up', title: __('Setting Up') },
    ],
  },
  {
    title: __('Settings'),
    opened: false,
    subArticles: [
      { name: 'profile', title: __('Profile') },
      { name: 'custom-branding', title: __('Custom Branding') },
      { name: 'home-actions', title: __('Home Actions') },
      { name: 'invite-users', title: __('Invite Users') },
    ],
  },
  {
    title: __('Masters'),
    opened: false,
    subArticles: [
      { name: 'lead', title: __('Lead') },
      { name: 'deal', title: __('Deal') },
      { name: 'contact', title: __('Contact') },
      { name: 'organization', title: __('Organization') },
      { name: 'note', title: __('Note') },
      { name: 'task', title: __('Task') },
      { name: 'call-log', title: __('Call Log') },
      { name: 'email-template', title: __('Email Template') },
    ],
  },
  {
    title: __('Capturing Leads'),
    opened: false,
    subArticles: [{ name: 'web-form', title: __('Web Form') }],
  },
  {
    title: __('Views'),
    opened: false,
    subArticles: [
      { name: 'view', title: __('Saved View') },
      { name: 'public-view', title: __('Public View') },
      { name: 'pinned-view', title: __('Pinned View') },
    ],
  },
  {
    title: __('Other Features'),
    opened: false,
    subArticles: [
      { name: 'email-communication', title: __('Email Communication') },
      { name: 'comment', title: __('Comment') },
      { name: 'data', title: __('Data') },
      { name: 'service-level-agreement', title: __('Service Level Agreement') },
      { name: 'assignment-rule', title: __('Assignment Rule') },
      { name: 'notification', title: __('Notification') },
    ],
  },
  {
    title: __('Customization'),
    opened: false,
    subArticles: [
      { name: 'custom-fields', title: __('Custom Fields') },
      { name: 'custom-actions', title: __('Custom Actions') },
      { name: 'custom-statuses', title: __('Custom Statuses') },
      { name: 'custom-list-actions', title: __('Custom List Actions') },
      { name: 'quick-entry-layout', title: __('Quick Entry Layout') },
    ],
  },
  {
    title: __('Integration'),
    opened: false,
    subArticles: [
      { name: 'twilio', title: __('Twilio') },
      { name: 'exotel', title: __('Exotel') },
      { name: 'whatsapp', title: __('WhatsApp') },
      { name: 'erpnext', title: __('ERPNext') },
    ],
  },
  {
    title: __('Frappe CRM mobile'),
    opened: false,
    subArticles: [
      { name: 'mobile-app-installation', title: __('Mobile App Installation') },
    ],
  },
])
</script>
