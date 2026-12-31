import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import {
  restoredActionInterestStatus,
  contactNeedsCorrection,
  immediateSuccessor,
} from '../../src/utils/interestWorkflow'

describe('Buyer action recovery', () => {
  it('follows only a saved immediate successor, never a scheduled or completed replay', () => {
    const successor = { name: 'CALL', action_type: 'Call', workflow_status: 'Due' }
    const replay = { idempotent: true, successor_action: successor, action: { result_data: JSON.stringify({ next_action: { execute_now: 1 } }) } }
    expect(immediateSuccessor(replay)).toEqual(successor)
    expect(immediateSuccessor({ ...replay, action: { result_data: { next_action: { execute_now: '0' } } } })).toBeNull()
    expect(immediateSuccessor({ ...replay, successor_action: { ...successor, event: 'SCHEDULED' } })).toBeNull()
    expect(immediateSuccessor({ ...replay, successor_action: { ...successor, workflow_status: 'Completed' } })).toBeNull()
    expect(immediateSuccessor({ ...replay, action: { result_data: '{invalid' } })).toBeNull()
    expect(immediateSuccessor(null)).toBeNull()
  })

  it('opens the same Do Now form on compact screens and never dials on submit or replay', () => {
    const lead = readFileSync('src/pages/Lead.vue', 'utf8')
    const handoff = lead.slice(lead.indexOf('async function handleUnifiedActionSubmitted'), lead.indexOf('function selectInterestUnits'))
    expect(handoff).toContain('openUnifiedAction(successor, { forceImmediate: true })')
    expect(handoff).not.toContain('executePhoneCall(')
    expect(lead).toContain('@start-call="executePhoneCall"')
    expect(readFileSync('src/router.js', 'utf8')).toContain("import('@/pages/Lead.vue')")
  })

  it('restores the exact pre-showing stage for cancellation and missed appointments', () => {
    const interest = { name: 'I', workflow_status: 'Showing Scheduled' }
    for (const stage of ['Offer Accepted', 'Negotiating', 'Shown - Considering', 'Shown - Interested']) {
      const action = { action_type: 'Showing', interest_scopes: [
        { lead_interest: 'OTHER', status_before: 'Offer Accepted' },
        { lead_interest: 'I', status_before: stage },
      ] }
      expect(restoredActionInterestStatus(action, interest)).toBe(stage)
    }
    expect(restoredActionInterestStatus({ action_type: 'Showing' }, interest)).toBe('Negotiating')
    expect(restoredActionInterestStatus({ action_type: 'Closing' }, { workflow_status: 'Closing' })).toBe('Negotiating')
  })

  it('cancels matching without projecting a new state or borrowing another row stage', () => {
    expect(restoredActionInterestStatus({ action_type: 'Add Interest' }, {
      name: 'REQUEST', workflow_status: 'Requested',
    })).toBe('Requested')
    expect(restoredActionInterestStatus({ action_type: 'Meeting' }, {
      name: 'OFFER', workflow_status: 'Offer Accepted',
    })).toBe('Offer Accepted')
  })

  it('does not prescribe blind retries for invalid contact numbers', () => {
    expect(contactNeedsCorrection('Wrong Number')).toBe(true)
    expect(contactNeedsCorrection('Invalid / Disconnected')).toBe(true)
    expect(contactNeedsCorrection('No Answer')).toBe(false)
    expect(contactNeedsCorrection('Answered')).toBe(false)
  })
})

describe('WhatsApp UI confirmation contract', () => {
  const dialog = readFileSync('src/components/LeadUnifiedActionDialog.vue', 'utf8')
  it('prepares a draft and requires a separate explicit send confirmation', () => {
    expect(dialog).toContain("if (isSendOffer.value) result.outcome = 'Prepared'")
    expect(dialog).toContain('api.confirm_lead_offer_sent')
    expect(dialog).toContain('if (!draft.sentConfirmation)')
    expect(dialog).toContain('sent_confirmation: 1')
    expect(dialog).toContain('preparedAction.value = result.action')
  })
  it('calculates cancelled Showing successors from the restored scope snapshot', () => {
    expect(dialog).toContain("if (draft.cancelAction || draft.outcome === 'Cancelled')")
    expect(dialog).toContain('restoredActionInterestStatus(props.action, scopedInterest.value || {})')
    expect(dialog).toContain('isOfferDecision.value && !draft.cancelAction')
  })
})
