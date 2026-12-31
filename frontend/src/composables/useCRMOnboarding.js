import { ref, reactive, markRaw, watch } from 'vue'
import { call } from 'frappe-ui'
import {
  useOnboarding,
  showHelpModal,
  minimize,
  useTelemetry,
} from 'frappe-ui/frappe'
import InviteIcon from '@/components/Icons/InviteIcon.vue'
import ConvertIcon from '@/components/Icons/ConvertIcon.vue'
import CommentIcon from '@/components/Icons/CommentIcon.vue'
import EmailIcon from '@/components/Icons/EmailIcon.vue'
import StepsIcon from '@/components/Icons/StepsIcon.vue'
import SquareAsterisk from '@/components/Icons/SquareAsterisk.vue'
import LeadsIcon from '@/components/Icons/LeadsIcon.vue'
import NoteIcon from '@/components/Icons/NoteIcon.vue'
import TaskIcon from '@/components/Icons/TaskIcon.vue'
import { usersStore } from '@/stores/users'
import { sessionStore } from '@/stores/session'
import { showSettings, activeSettingsPage } from '@/composables/settings'
import { showChangePasswordModal } from '@/composables/modals'
import { useBroadcast } from '@/composables/useBroadcast.js'
import router from '@/router'

export function useCRMOnboarding({ compact = false } = {}) {
  const { user } = sessionStore()
  const { isManager } = usersStore()
  const { capture } = useTelemetry()
  const { send } = useBroadcast()
  const { isOnboardingStepsCompleted, setUp } = useOnboarding('frappecrm')

  // The server can report completed onboarding after HelpModal has mounted.
  // In that interval Frappe UI hides the steps without selecting Help Center,
  // leaving an empty panel over the form. Explicit later Help clicks still work.
  watch(isOnboardingStepsCompleted, (complete) => {
    if (complete && showHelpModal.value) {
      showHelpModal.value = false
      minimize.value = false
    }
  })

  async function getFirstLead() {
    let firstLead = localStorage.getItem('firstLead' + user)
    if (firstLead) return firstLead
    return await call('crm.api.onboarding.get_first_lead')
  }

  async function getFirstDeal() {
    let firstDeal = localStorage.getItem('firstDeal' + user)
    if (firstDeal) return firstDeal
    return await call('crm.api.onboarding.get_first_deal')
  }

  const showIntermediateModal = ref(false)
  const currentStep = ref({})

  const steps = reactive([
    {
      name: 'setup_your_password',
      title: __('Setup your password'),
      icon: markRaw(SquareAsterisk),
      completed: false,
      onClick: () => {
        minimize.value = true
        showChangePasswordModal.value = true
        capture('onboarding_step_clicked_setup_password')
      },
    },
    {
      name: 'create_first_lead',
      title: __('Create your first lead'),
      icon: markRaw(LeadsIcon),
      completed: false,
      onClick: () => {
        minimize.value = true
        router.push({ name: 'Leads' })
        send('trigger_lead_create', true)
        capture('onboarding_step_clicked_create_first_lead')
      },
    },
    {
      name: 'invite_your_team',
      title: __('Invite your team'),
      icon: markRaw(InviteIcon),
      completed: false,
      onClick: () => {
        minimize.value = true
        showSettings.value = true
        activeSettingsPage.value = 'Invite User'
        capture('onboarding_step_clicked_invite_your_team')
      },
      condition: () => isManager(),
    },
    {
      name: 'convert_lead_to_deal',
      title: __('Convert lead to deal'),
      icon: markRaw(ConvertIcon),
      completed: false,
      dependsOn: 'create_first_lead',
      onClick: async () => {
        minimize.value = true
        capture('onboarding_step_clicked_convert_lead_to_deal')
        currentStep.value = {
          title: __('Convert lead to deal'),
          buttonLabel: __('Convert'),
          videoURL: '/assets/crm/videos/convertToDeal.mov',
          onClick: async () => {
            showIntermediateModal.value = false
            currentStep.value = {}

            let lead = await getFirstLead()
            if (lead) {
              router.push({ name: 'Lead', params: { leadId: lead } })
            } else {
              router.push({ name: 'Leads' })
            }
          },
        }
        showIntermediateModal.value = true
      },
    },
    {
      name: 'create_first_task',
      title: __('Create your first task'),
      icon: markRaw(TaskIcon),
      completed: false,
      onClick: async () => {
        minimize.value = true
        let deal = await getFirstDeal()
        capture('onboarding_step_clicked_create_first_task')

        if (deal) {
          router.push({
            name: 'Deal',
            params: { dealId: deal },
            hash: '#tasks',
          })
        } else {
          router.push({ name: 'Tasks' })
        }
      },
    },
    {
      name: 'create_first_note',
      title: __('Create your first note'),
      icon: markRaw(NoteIcon),
      completed: false,
      onClick: async () => {
        minimize.value = true
        let deal = await getFirstDeal()
        capture('onboarding_step_clicked_create_first_note')

        if (deal) {
          router.push({
            name: 'Deal',
            params: { dealId: deal },
            hash: '#notes',
          })
        } else {
          router.push({ name: 'Notes' })
        }
      },
    },
    {
      name: 'add_first_comment',
      title: __('Add your first comment'),
      icon: markRaw(CommentIcon),
      completed: false,
      dependsOn: 'create_first_lead',
      onClick: async () => {
        minimize.value = true
        let deal = await getFirstDeal()
        capture('onboarding_step_clicked_add_first_comment')

        if (deal) {
          router.push({
            name: 'Deal',
            params: { dealId: deal },
            hash: '#comments',
          })
        } else {
          router.push({ name: 'Leads' })
        }
      },
    },
    {
      name: 'send_first_email',
      title: __('Send email'),
      icon: markRaw(EmailIcon),
      completed: false,
      dependsOn: 'create_first_lead',
      onClick: async () => {
        minimize.value = true
        let deal = await getFirstDeal()
        capture('onboarding_step_clicked_send_first_email')

        if (deal) {
          router.push({
            name: 'Deal',
            params: { dealId: deal },
            hash: '#emails',
          })
        } else {
          router.push({ name: 'Leads' })
        }
      },
    },
    {
      name: 'change_deal_status',
      title: __('Change deal status'),
      icon: markRaw(StepsIcon),
      completed: false,
      dependsOn: 'convert_lead_to_deal',
      onClick: async () => {
        minimize.value = true
        capture('onboarding_step_clicked_change_deal_status')

        currentStep.value = {
          title: __('Change deal status'),
          buttonLabel: __('Change'),
          videoURL: '/assets/crm/videos/changeDealStatus.mov',
          onClick: async () => {
            showIntermediateModal.value = false
            currentStep.value = {}

            let deal = await getFirstDeal()
            if (deal) {
              router.push({
                name: 'Deal',
                params: { dealId: deal },
                hash: '#activity',
              })
            } else {
              router.push({ name: 'Leads' })
            }
          },
        }
        showIntermediateModal.value = true
      },
    },
  ])

  // The route guard resolves the CRM user before mounting the layout.
  // Register synchronously: Frappe UI indexes this array as soon as the
  // onboarding request resolves, including on mobile quick-add callbacks.
  setUp(steps.filter((step) => !step.condition || step.condition()))
  if (compact) showHelpModal.value = false
  return { isOnboardingStepsCompleted, showIntermediateModal, currentStep }
}
