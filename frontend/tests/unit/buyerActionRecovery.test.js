import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import {
  restoredActionInterestStatus,
  contactNeedsCorrection,
} from '../../src/utils/interestWorkflow'

describe('Buyer action recovery', () => {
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
