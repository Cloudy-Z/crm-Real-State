/* eslint-disable vue/one-component-per-file -- Test factories intentionally mount isolated component doubles. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, defineComponent, h, nextTick, reactive } from 'vue'
import BuyerRequirementCriteria from '../../src/components/BuyerRequirementCriteria.vue'
import BuyerUnitSuggestions from '../../src/components/BuyerUnitSuggestions.vue'
import LeadUnifiedActionDialog from '../../src/components/LeadUnifiedActionDialog.vue'
import UnitSelectionDialog from '../../src/components/Modals/UnitSelectionDialog.vue'
import BuyerRequirementEditDialog from '../../src/components/Modals/BuyerRequirementEditDialog.vue'

const { call, toast } = vi.hoisted(() => ({
  call: vi.fn(),
  toast: { error: vi.fn(), success: vi.fn() },
}))
vi.mock('frappe-ui', async () => {
  const { defineComponent, h } = await import('vue')
  return {
    call,
    toast,
    Button: defineComponent({
      props: {
        label: { type: String, default: '' },
        type: { type: String, default: 'button' },
        disabled: Boolean,
      },
      setup:
        (props, { attrs }) =>
        () =>
          h(
            'button',
            {
              ...attrs,
              type: props.type || 'button',
              disabled: props.disabled,
            },
            props.label,
          ),
    }),
    Dialog: defineComponent({
      props: {
        modelValue: Boolean,
        options: { type: Object, default: () => ({}) },
      },
      setup:
        (props, { slots }) =>
        () =>
          props.modelValue
            ? h('div', [slots['body-title']?.(), slots['body-content']?.()])
            : null,
    }),
    FileUploader: defineComponent({ setup: () => () => h('div') }),
  }
})
vi.mock('vue-router', () => ({
  useRouter: () => ({ resolve: () => ({ href: '/unit' }) }),
}))
vi.mock('../../src/components/Controls/Link.vue', async () => {
  const { defineComponent, h } = await import('vue')
  return {
    default: defineComponent({
      props: {
        modelValue: { type: String, default: '' },
        label: { type: String, default: '' },
        doctype: { type: String, default: '' },
      },
      emits: ['update:modelValue'],
      setup:
        (props, { emit }) =>
        () =>
          h('label', [
            props.label,
            h('input', {
              'data-doctype': props.doctype,
              value: props.modelValue,
              onChange: (event) =>
                emit('update:modelValue', event.target.value),
            }),
          ]),
    }),
  }
})
vi.mock('../../src/components/Controls/CurrencyBudgetInput.vue', async () => {
  const { defineComponent, h } = await import('vue')
  return {
    default: defineComponent({
      props: {
        modelValue: { type: [String, Number], default: '' },
        label: { type: String, default: '' },
      },
      emits: ['update:modelValue'],
      setup:
        (props, { emit }) =>
        () =>
          h('label', [
            props.label,
            h('input', {
              value: props.modelValue,
              onInput: (event) => emit('update:modelValue', event.target.value),
            }),
          ]),
    }),
  }
})

const mounted = []
function mount(component, props, extra = {}) {
  const host = document.createElement('div')
  document.body.append(host)
  const app = createApp(component, { ...props, ...extra })
  app.config.globalProperties.__ = globalThis.__
  app.mount(host)
  mounted.push({ app, host })
  return host
}
async function settle() {
  await nextTick()
  await new Promise((resolve) => setTimeout(resolve, 0))
  await nextTick()
}
function button(host, text) {
  return [...host.querySelectorAll('button')].find(
    (node) => node.textContent.trim().replace(/\s+/g, ' ') === text,
  )
}
const type = { unit_category: 'CAT', unit_type: 'APT' }
const place = { destination: 'D1', developer: 'DEV1', project: 'P1' }
beforeEach(() => {
  call.mockReset()
  toast.error.mockReset()
  call.mockImplementation(async (method) => {
    if (method.endsWith('get_form_schema'))
      return { revision: 'test-revision', fields: {}, type_settings: [] }
    if (method.endsWith('get_requirement_choice_options'))
      return {
        destinations: [{ name: 'D1', country: 'Egypt' }, { name: 'D2', country: 'Egypt' }],
        categories: [{ name: 'CAT' }],
        types: [{ name: 'APT', unit_category: 'CAT' }],
        developers: [
          { name: 'DEV1', destination: 'D1' },
          { name: 'DEV2', destination: 'D2' },
        ],
        projects: [
          {
            name: 'P1',
            destination: 'D1',
            developer: 'DEV1',
            record_type: 'Compound',
          },
          {
            name: 'P2',
            destination: 'D2',
            developer: 'DEV2',
            record_type: 'Phase',
            parent_compound: 'ROOT2',
          },
        ],
      }
    if (method.endsWith('get_property_match_filter_options'))
      return { currency: 'EGP' }
    if (method.endsWith('get_smart_matched_units'))
      return { units: [], currency: 'EGP' }
    if (method.endsWith('get_suggestions')) return []
    return {}
  })
})
afterEach(() => {
  for (const { app, host } of mounted.splice(0)) {
    app.unmount()
    host.remove()
  }
})

describe('Buyer criteria editor inside atomic action form', () => {
  it('shows the ten ordered criteria and never submits while adding/removing linked choices', async () => {
    const submit = vi.fn()
    const invalid = vi.fn()
    const draft = reactive({
      dealType: 'Buy',
      interestCategory: 'Resale',
      typeChoices: [{ unit_category: 'CAT', unit_type: '' }],
      placeChoices: [
        { destination: 'D1', developer: '', project: '' },
        { destination: 'D2', developer: '', project: '' },
      ],
      minBeds: '',
      nanny: 'Any',
    })
    const host = mount(
      defineComponent({
        setup: () => () =>
          h(
            'form',
            {
              onSubmit: (event) => {
                event.preventDefault()
                submit()
              },
              onInvalidCapture: invalid,
            },
            [
              h(BuyerRequirementCriteria, {
                modelValue: draft,
                'onUpdate:modelValue': (value) => Object.assign(draft, value),
              }),
              h('select', { required: true }, [
                h('option', { value: '' }, 'Next Action'),
              ]),
            ],
          ),
      }),
    )
    await settle()
    const text = host.textContent
    const labels = [
      '1. Unit Category',
      '2. Market',
      '3. Unit Type',
      '4. Destination',
      '5. Developer',
      '6. Compound',
      '7. Finishing Status',
      '8. Delivery Month',
      '9. No. of Beds',
      '10. Nanny',
    ]
    for (let i = 1; i < labels.length; i++)
      expect(text.indexOf(labels[i])).toBeGreaterThan(
        text.indexOf(labels[i - 1]),
      )
    host.querySelector('[data-choice-value="APT"]').click()
    await settle()
    expect(draft.typeChoices).toEqual([type])
    host.querySelector('[data-choice-value="P1"]').click()
    await settle()
    expect(draft.placeChoices).toContainEqual(place)
    expect(draft.placeChoices).toContainEqual({
      destination: 'D2',
      developer: '',
      project: '',
    })
    host.querySelector('[data-choice-value="D2"]').click()
    await settle()
    expect(draft.placeChoices).toEqual([place])
    for (const control of host.querySelectorAll('button'))
      expect(control.type).toBe('button')
    expect(submit).not.toHaveBeenCalled()
    expect(invalid).not.toHaveBeenCalled()
  })
  it('maps Category Rent to a Rent-only Inventory selector with Resale payload origin', async () => {
    const draft = reactive({
      dealType: 'Buy',
      interestCategory: 'Primary',
      typeChoices: [],
      placeChoices: [],
    })
    const host = mount(
      defineComponent({
        setup: () => () =>
          h(BuyerRequirementCriteria, {
            modelValue: draft,
            'onUpdate:modelValue': (value) => Object.assign(draft, value),
          }),
      }),
    )
    host.querySelector('[data-choice-value="Rent"]').click()
    await settle()
    expect(draft.interestCategory).toBe('Resale')
    expect(draft.dealType).toBe('Rent')
    expect(host.querySelector('[data-choice-value="Rent"][aria-pressed="true"]')).not.toBeNull()
  })
})

describe('Buyer guided action and pending Unit picker', () => {
  it('sends multi choices/min beds/nanny in forward preview before Next Action is selected', async () => {
    const interest = {
      name: 'INT',
      label: 'Request',
      is_active: true,
      workflow_status: 'Requested',
      interest_category: 'Resale',
      type_choices: [type],
      place_choices: [
        place,
        { destination: 'D2', developer: 'DEV2', project: 'P2' },
      ],
      min_beds: 0,
      nanny: 'Required',
      requested_budget: 100,
      budget_currency: 'EGP',
    }
    const host = mount(LeadUnifiedActionDialog, {
      modelValue: true,
      leadId: 'LEAD',
      lead: { party_type: 'Buyer' },
      action: {
        action_type: 'Add Interest',
        purpose: 'Match Requested Unit',
        interest_rows: ['INT'],
      },
      context: { interest_rows: [interest] },
    })
    await settle()
    button(host, 'Find Matching Units').click()
    await settle()
    const preview = call.mock.calls.find(([method]) =>
      method.endsWith('get_smart_matched_units'),
    )
    expect(preview[1].type_choices).toEqual([type])
    expect(preview[1].place_choices).toHaveLength(2)
    expect(preview[1].min_beds).toBe(0)
    expect(preview[1].nanny).toBe('Required')
    expect(
      call.mock.calls.some(([method]) =>
        method.endsWith('submit_lead_action_bundle'),
      ),
    ).toBe(false)
    expect(toast.error).not.toHaveBeenCalled()
  })
  it('validates Next Action only at final Submit and never borrows an unrelated single Interest scope', async () => {
    const interest = {
      name: 'UNRELATED',
      is_active: true,
      workflow_status: 'Requested',
      interest_category: 'Resale',
      type_choices: [type],
      place_choices: [place],
      requested_budget: 100,
      budget_currency: 'EGP',
    }
    const host = mount(LeadUnifiedActionDialog, {
      modelValue: true,
      leadId: 'LEAD',
      lead: { party_type: 'Buyer' },
      action: {
        action_type: 'Add Interest',
        purpose: 'Requirements Discovery',
      },
      context: { interest_rows: [interest] },
    })
    await settle()
    expect(host.textContent).not.toContain('UNRELATED')
    expect(host.textContent).toContain('Domestic')
    expect(host.textContent).not.toContain('Maximum Total Budget')
    expect(host.textContent).not.toContain('Requirement resolution')
    expect(host.textContent).not.toContain('Next Action')
    expect(host.querySelector('[data-action-scroll] [data-action-footer]')).toBeNull()
    expect(host.querySelector('form > [data-action-footer]')).not.toBeNull()
    host.querySelector('[data-choice-value="D1"]').click()
    await settle()
    expect(host.textContent).not.toContain('Next Action')
    const budget = [...host.querySelectorAll('label')]
      .find((node) => node.textContent.includes('Maximum Total Budget'))
      .querySelector('input')
    budget.value = '100'
    budget.dispatchEvent(new Event('input', { bubbles: true }))
    const resolution = [...host.querySelectorAll('.property-choice')].find((node) => node.textContent.includes('Requirement resolution'))
    resolution.querySelector('[data-choice-value="true"]').click()
    await settle()
    expect(host.textContent).toContain('Next Action')
    expect(host.textContent).not.toContain('Next Action Timing')
    host
      .querySelector('form')
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await settle()
    expect(
      call.mock.calls.some(([method]) =>
        method.endsWith('submit_lead_action_bundle'),
      ),
    ).toBe(false)
    expect(toast.error).toHaveBeenCalledWith('Select the next action.')
  })

  it('prefills suggested Unit and saves one atomic bundle only on final submit', async () => {
    const interest = {
      name: 'INT',
      is_active: true,
      workflow_status: 'Requested',
      interest_category: 'Resale',
      type_choices: [type],
      place_choices: [place],
      requested_budget: 100,
      budget_currency: 'EGP',
    }
    const host = mount(LeadUnifiedActionDialog, {
      modelValue: true,
      leadId: 'LEAD',
      lead: { party_type: 'Buyer' },
      action: {
        action_type: 'Add Interest',
        purpose: 'Match Requested Unit',
        interest_rows: ['INT'],
        suggested_unit: 'UNIT',
      },
      context: { interest_rows: [interest] },
    })
    await settle()
    expect(host.textContent).toContain('1 unit(s) selected')
    expect(host.textContent).toContain('Saved criteria are locked')
    host.querySelector('[data-choice-value="Call::General Follow-up"]').click()
    await settle()
    host
      .querySelector('form')
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await settle()
    const writes = call.mock.calls.filter(([method]) =>
      method.endsWith('submit_lead_action_bundle'),
    )
    expect(writes).toHaveLength(1)
    const bundle = JSON.parse(writes[0][1].bundle)
    expect(bundle.interest.units).toEqual(['UNIT'])
    expect(bundle.action.interest_rows).toEqual(['INT'])
    expect(bundle.interest.type_choices).toEqual([type])
    expect(bundle.interest.fulfill_request).toBe(0)
    expect(bundle.interest.inventory_search_scope).toBe('Resale')
    expect(bundle.result.next_action.action_type).toBe('Call')
  })
  it('uses pending draft arrays including explicit clears instead of saved profile defaults', async () => {
    mount(UnitSelectionDialog, {
      modelValue: true,
      leadId: 'LEAD',
      initialCriteria: { type_choices: [type], place_choices: [place] },
      pendingDraft: {
        interestCategory: 'Resale',
        dealType: 'Buy',
        typeChoices: [],
        placeChoices: [{ destination: 'D2', developer: '', project: '' }],
        minBeds: 0,
        nanny: 'Required',
        buyerBudget: 0,
      },
    })
    await settle()
    await settle()
    const preview = call.mock.calls.find(([method]) =>
      method.endsWith('get_smart_matched_units'),
    )
    expect(preview[1].type_choices).toEqual([])
    expect(preview[1].place_choices).toEqual([
      { destination: 'D2', developer: '', project: '' },
    ])
    expect(preview[1].max_price).toBe(0)
    expect(preview[1].min_beds).toBe(0)
  })
  it('uses the saved request rather than a pending amendment in the picker', async () => {
    const host = mount(UnitSelectionDialog, {
      modelValue: true, leadId: 'LEAD', interestId: 'INT',
      initialCriteria: { name: 'INT', interest_category: 'Primary', type_choices: [type], place_choices: [place] },
      pendingDraft: { interestCategory: 'Resale', typeChoices: [], placeChoices: [{ destination: 'OTHER' }] },
    })
    await settle()
    const preview = call.mock.calls.find(([method]) => method.endsWith('get_smart_matched_units'))
    expect(preview[1].interest).toBe('INT')
    expect(preview[1].type_choices).toBeUndefined()
    expect(preview[1].place_choices).toBeUndefined()
    expect(preview[1].inventory_search_scope).toBeNull()
    expect(host.textContent).toContain('Matching uses saved criteria')
  })
  it('reopens all saved choices and sends one managed update without replacing siblings', async () => {
    const interest = {
      name: 'INT',
      workflow_status: 'Requested',
      interest_category: 'Resale',
      type_choices: [type],
      place_choices: [
        place,
        { destination: 'D2', developer: 'DEV2', project: 'P2' },
      ],
      requested_budget: 100,
      budget_currency: 'EGP',
    }
    const host = mount(BuyerRequirementEditDialog, {
      modelValue: true,
      leadId: 'LEAD',
      interest,
    })
    await settle()
    host
      .querySelector('form')
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await settle()
    const update = call.mock.calls.find(([method]) =>
      method.endsWith('update_interest_record'),
    )
    expect(JSON.parse(update[1].interest_data).place_choices).toEqual(
      interest.place_choices,
    )
  })
})

describe('Suggestion review is read-only until agent action', () => {
  it('shows explanations and emits selection without sending offers or fulfilling a request', async () => {
    const selected = vi.fn()
    call.mockResolvedValue([
      {
        interest: 'INT',
        unit: 'UNIT',
        unit_number: '42',
        score: 80,
        reasons: ['Same destination'],
        gaps: ['Finance unknown'],
      },
      { interest: 'OTHER', unit: 'HIDDEN' },
    ])
    const host = mount(BuyerUnitSuggestions, {
      leadId: 'LEAD',
      interest: {
        name: 'INT',
        is_active: true,
        workflow_status: 'Requested',
        allowed_actions: [
          { action_type: 'Add Interest', purpose: 'Match Requested Unit' },
        ],
      },
      onSelect: selected,
    })
    await settle()
    expect(host.textContent).toContain('Same destination')
    expect(host.textContent).toContain('Finance unknown')
    expect(host.textContent).not.toContain('HIDDEN')
    button(host, 'Review in guided action').click()
    await settle()
    expect(selected).toHaveBeenCalledWith(
      expect.objectContaining({ interest: 'INT', unit: 'UNIT' }),
    )
    expect(call).toHaveBeenCalledTimes(1)
    expect(call.mock.calls[0][0]).toBe(
      'real_estate_crm_customs.reverse_matching.get_suggestions',
    )
  })
})

function configureBuyerPolicy(fields, fallback = call.getMockImplementation()) {
  call.mockImplementation((method, params) =>
    method.endsWith('get_form_schema')
      ? Promise.resolve({ revision: 'policy', fields, type_settings: [] })
      : fallback(method, params),
  )
}

describe('Tactile progressive Buyer criteria', () => {
  it('keeps unverified locations and drops only confirmed mismatches after a country change', async () => {
    const draft = reactive({ interestCategory: 'International', internationalType: 'Real Estate',
      internationalCountry: 'Egypt', dealType: 'Buy', typeChoices: [], placeChoices: [place, { destination: 'Archive' }] })
    const host = mount(defineComponent({ setup: () => () => h(BuyerRequirementCriteria, {
      persisted: true, modelValue: draft, 'onUpdate:modelValue': (values) => Object.assign(draft, values),
    }) }))
    await settle()
    expect(draft.placeChoices).toHaveLength(2)
    draft.internationalCountry = 'Jordan'
    await settle()
    expect(draft.placeChoices.map((row) => row.destination)).toEqual(['Archive'])
    expect(host.querySelector('[data-choice-value="D1"]')).toBeNull()
    expect(host.textContent).toContain('Removed destinations outside the selected country')
    const saved = { ...draft, placeChoices: [place] }
    const locked = mount(BuyerRequirementCriteria, { modelValue: saved, persisted: true, readOnly: true })
    const update = vi.fn()
    mount(BuyerRequirementCriteria, { modelValue: saved, 'onUpdate:modelValue': update })
    await settle()
    expect(locked.querySelector('[role="alert"]').textContent).toContain('Choose destinations in the selected country')
    expect(saved.placeChoices).toEqual([place])
    expect(update).toHaveBeenCalledWith(expect.objectContaining({ placeChoices: [] }))
  })
  it('clears follow-up outcome and next action on correction to Wrong Number', async () => {
    const host = mount(LeadUnifiedActionDialog, { modelValue: true, leadId: 'LEAD', lead: { party_type: 'Buyer' },
      context: { qualification: 'Interested', allowed_next_actions: [{ action_type: 'Call', purpose: 'General Follow-up' }] },
      action: { name: 'ACT', action_type: 'Call', purpose: 'General Follow-up' } })
    await settle()
    const choose = async (value) => { host.querySelector(`[data-choice-value="${value}"]`).click(); await settle() }
    await choose('Answered')
    await choose('Completed')
    await choose('Call::General Follow-up')
    expect(host.textContent).toContain('Next Action Timing')
    await choose('Wrong Number')
    expect(host.textContent).not.toContain('Next Action')
    expect(host.textContent).not.toContain('Follow-up Outcome')
    await choose('Answered')
    expect(host.querySelector('[data-choice-value="Completed"]').getAttribute('aria-pressed')).toBe('false')
    expect(host.textContent).not.toContain('Next Action Timing')
  })
  it('allows an incomplete broad search before Destination or optional criteria are filled', async () => {
    configureBuyerPolicy({ developer: { mode: 'Required' }, nanny: { mode: 'Required' } })
    const host = mount(LeadUnifiedActionDialog, { modelValue: true, leadId: 'LEAD', lead: { party_type: 'Buyer' }, action: { action_type: 'Add Interest', purpose: 'Requirements Discovery' } })
    await settle()
    button(host, 'Find Matching Units').click()
    await settle()
    const preview = call.mock.calls.find(([method]) => method.endsWith('get_smart_matched_units'))
    expect(preview[1].place_choices).toEqual([])
    expect(preview[1].type_choices).toEqual([])
    expect(toast.error).not.toHaveBeenCalled()
    expect(call.mock.calls.some(([method]) => method.endsWith('submit_lead_action_bundle'))).toBe(false)
  })
  it('retains international non-property history while omitting inactive property fields from its edit payload', async () => {
    const interest = { name: 'INT', workflow_status: 'Requested', interest_category: 'International', international_type: 'Stocks', international_country: 'Egypt', type_choices: [type], place_choices: [place], min_beds: -1, requested_delivery_date: 'invalid-old-date', requested_budget: -50 }
    const host = mount(BuyerRequirementEditDialog, { modelValue: true, leadId: 'LEAD', interest })
    await settle()
    expect(host.querySelector('[data-choice-value="D1"]')).toBeNull()
    host.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await settle()
    const update = call.mock.calls.find(([method]) => method.endsWith('update_interest_record'))
    const payload = JSON.parse(update[1].interest_data)
    expect(payload.international_type).toBe('Stocks')
    expect(payload.international_country).toBe('Egypt')
    expect(payload).not.toHaveProperty('place_choices')
    expect(payload).not.toHaveProperty('min_beds')
    expect(payload).not.toHaveProperty('buyer_budget')
    expect(interest.place_choices).toEqual([place])
  })
  it('keeps Destination cards, exposes compound without an optional developer and clears back to broad', async () => {
    configureBuyerPolicy({ destination: { widget: 'segmented', grid_columns: 4, badge: 'hide' } })
    const draft = reactive({ interestCategory: 'Resale', dealType: 'Buy', typeChoices: [], placeChoices: [], nanny: 'Any' })
    const host = mount(defineComponent({ setup: () => () => h(BuyerRequirementCriteria, { modelValue: draft, 'onUpdate:modelValue': (values) => Object.assign(draft, values) }) }))
    await settle()
    const destination = host.querySelector('[data-choice-value="D1"]')
    expect(destination.classList.contains('choice-card')).toBe(true)
    expect(host.textContent).not.toContain('Egypt')
    expect(host.querySelector('[data-buyer-policy-field="project"]')).toBeNull()
    destination.click()
    await settle()
    expect(draft.typeChoices).toEqual([])
    expect(draft.placeChoices).toEqual([{ destination: 'D1', developer: '', project: '' }])
    const compound = host.querySelector('[data-buyer-policy-field="project"]')
    expect(compound).not.toBeNull()
    compound.querySelector('[data-choice-value="P1"]').click()
    await settle()
    expect(draft.placeChoices).toEqual([place])
    host.querySelector('[data-buyer-policy-field="project"] [data-choice-value="P1"]').click()
    await settle()
    expect(draft.placeChoices).toEqual([{ destination: 'D1', developer: 'DEV1', project: '' }])
    host.querySelector('[data-buyer-policy-field="developer"] [data-choice-value="DEV1"]').click()
    await settle()
    expect(draft.placeChoices).toEqual([{ destination: 'D1', developer: '', project: '' }])
  })
  it('auto-selects a sole valid type only after fresh parent intent, not saved or broad clears', async () => {
    const draft = reactive({ interestCategory: 'Resale', dealType: 'Buy', typeChoices: [], placeChoices: [] })
    const host = mount(defineComponent({ setup: () => () => h(BuyerRequirementCriteria, { modelValue: draft, 'onUpdate:modelValue': (values) => Object.assign(draft, values) }) }))
    await settle()
    host.querySelector('[data-choice-value="CAT"]').click()
    await settle()
    expect(draft.typeChoices).toEqual([type])
    host.querySelector('[data-choice-value="APT"]').click()
    await settle()
    expect(draft.typeChoices).toEqual([{ unit_category: 'CAT', unit_type: '' }])
    await settle()
    expect(draft.typeChoices[0].unit_type).toBe('')
    const saved = mount(BuyerRequirementCriteria, { persisted: true, modelValue: draft })
    await settle()
    expect(saved.querySelector('[data-choice-value="APT"]').getAttribute('aria-pressed')).toBe('false')
  })
  it('offers inline lookup retry without losing saved sibling alternatives', async () => {
    const fallback = call.getMockImplementation()
    let failed = true
    call.mockImplementation((method, params) => method.endsWith('get_requirement_choice_options') && failed ? Promise.reject(new Error('Choices offline')) : fallback(method, params))
    const draft = reactive({ interestCategory: 'Resale', dealType: 'Buy', typeChoices: [type], placeChoices: [place, { destination: 'D2' }] })
    const host = mount(BuyerRequirementCriteria, { persisted: true, modelValue: draft })
    await settle()
    expect(host.querySelector('[role="alert"]').textContent).toContain('Choices offline')
    expect(draft.placeChoices).toHaveLength(2)
    failed = false
    button(host, 'Retry linked choices').click()
    await settle()
    expect(host.querySelector('[role="alert"]')).toBeNull()
    expect(draft.placeChoices).toHaveLength(2)
  })
  it('excludes new hidden filters from preview without requiring optional fields', async () => {
    configureBuyerPolicy({ min_beds: { mode: 'Hidden' }, nanny: { mode: 'Hidden' }, finishing_type: { mode: 'Hidden' } })
    const host = mount(LeadUnifiedActionDialog, { modelValue: true, leadId: 'LEAD', lead: { party_type: 'Buyer', preferred_destination: 'D1' }, action: { action_type: 'Add Interest', purpose: 'Requirements Discovery' } })
    await settle()
    button(host, 'Find Matching Units').click()
    await settle()
    const preview = call.mock.calls.find(([method]) => method.endsWith('get_smart_matched_units'))
    expect(preview[1]).not.toHaveProperty('min_beds')
    expect(preview[1]).not.toHaveProperty('nanny')
    expect(preview[1]).not.toHaveProperty('finishing_type')
    expect(toast.error).not.toHaveBeenCalled()
  })
  it('submits Requested Unit once with empty Units, locks fields and retains failure draft for idempotent retry', async () => {
    const fallback = call.getMockImplementation()
    let rejectSave
    let failed = true
    call.mockImplementation((method, params) => method.endsWith('submit_lead_action_bundle') && failed ? new Promise((_resolve, reject) => { rejectSave = reject }) : fallback(method, params))
    const host = mount(LeadUnifiedActionDialog, { modelValue: true, leadId: 'LEAD', lead: { party_type: 'Buyer' }, action: { action_type: 'Add Interest', purpose: 'Requirements Discovery' } })
    await settle()
    host.querySelector('[data-choice-value="D1"]').click()
    await settle()
    const budget = [...host.querySelectorAll('label')].find((node) => node.textContent.includes('Maximum Total Budget')).querySelector('input')
    budget.value = '100'
    budget.dispatchEvent(new Event('input', { bubbles: true }))
    const resolution = [...host.querySelectorAll('.property-choice')].find((node) => node.textContent.includes('Requirement resolution'))
    resolution.querySelector('[data-choice-value="true"]').click()
    await settle()
    host.querySelector('[data-choice-value="Call::General Follow-up"]').click()
    await settle()
    expect(host.textContent).toContain('Next Action Timing')
    const form = host.querySelector('form')
    const submit = () => form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    submit(); submit()
    await settle()
    let writes = call.mock.calls.filter(([method]) => method.endsWith('submit_lead_action_bundle'))
    expect(writes).toHaveLength(1)
    const bundle = JSON.parse(writes[0][1].bundle)
    expect(bundle.interest.requested_unit).toBe(1)
    expect(bundle.interest.units).toEqual([])
    expect(host.querySelector('[data-action-scroll] > fieldset').disabled).toBe(true)
    rejectSave(new Error('Request save refused'))
    await settle()
    expect(host.querySelector('[role="alert"]').textContent).toContain('Request save refused')
    expect(host.querySelector('[data-choice-value="D1"]').getAttribute('aria-pressed')).toBe('true')
    failed = false
    submit()
    await settle()
    writes = call.mock.calls.filter(([method]) => method.endsWith('submit_lead_action_bundle'))
    expect(writes).toHaveLength(2)
    expect(JSON.parse(writes[1][1].bundle).client_request_id).toBe(bundle.client_request_id)
  })
})

describe('Buyer form policy mounted integrations', () => {
  it('removes hidden fields from the DOM, applies order/label and clears only new-draft constraints', async () => {
    configureBuyerPolicy({
      finishing_type: { mode: 'Hidden' },
      min_beds: { mode: 'Required', label: 'Bedrooms needed', position: 1 },
    })
    const draft = reactive({
      interestCategory: 'Resale',
      dealType: 'Buy',
      typeChoices: [type],
      placeChoices: [place],
      preferredFinishing: 'Fully Finished',
      minBeds: '',
    })
    const host = mount(
      defineComponent({
        setup: () => () =>
          h(BuyerRequirementCriteria, {
            modelValue: draft,
            'onUpdate:modelValue': (values) => Object.assign(draft, values),
          }),
      }),
    )
    await settle()
    expect(
      host.querySelector('[data-buyer-policy-field="finishing_type"]'),
    ).toBeNull()
    expect(draft.preferredFinishing).toBe('')
    expect(host.querySelector('[data-buyer-policy-field="min_beds"]').style.order).toBe('1')
    expect(host.textContent).toContain('Bedrooms needed *')
    expect(host.textContent.match(/Bedrooms needed/g)).toHaveLength(1)
    expect(
      host.querySelector('[data-buyer-policy-field="min_beds"] input').required,
    ).toBe(false)
    expect(toast.error).not.toHaveBeenCalled()
  })
  it('retains hidden saved criteria and shows their continued matching effect plus the mixed limitation', async () => {
    configureBuyerPolicy({
      min_beds: { mode: 'Hidden' },
      nanny: { mode: 'Hidden' },
    })
    const interest = {
      name: 'INT',
      is_active: true,
      workflow_status: 'Requested',
      interest_category: 'Resale',
      type_choices: [type, { unit_category: 'CAT', unit_type: 'OTHER' }],
      place_choices: [place],
      min_beds: 2,
      nanny: 'Required',
      requested_budget: 100,
      budget_currency: 'EGP',
    }
    const host = mount(LeadUnifiedActionDialog, {
      modelValue: true,
      leadId: 'LEAD',
      lead: { party_type: 'Buyer' },
      action: {
        action_type: 'Add Interest',
        purpose: 'Match Requested Unit',
        interest_rows: ['INT'],
      },
      context: { interest_rows: [interest] },
    })
    await settle()
    expect(
      host.querySelector('[data-buyer-policy-field="min_beds"]'),
    ).toBeNull()
    expect(host.textContent).toContain(
      'Saved hidden preferences are still active in matching',
    )
    expect(host.textContent).toContain('Mixed types share one set of criteria')
    button(host, 'Find Matching Units').click()
    await settle()
    const preview = call.mock.calls.find(([method]) =>
      method.endsWith('get_smart_matched_units'),
    )
    expect(preview[1].min_beds).toBe(2)
    expect(preview[1].nanny).toBe('Required')
    expect(preview[1].type_choices).toHaveLength(2)
  })
  it('does not require configured criteria to search, but blocks final saving until they are filled', async () => {
    configureBuyerPolicy({
      finishing_type: { mode: 'Required', label: 'Finish preference' },
    })
    const interest = {
      name: 'INT',
      is_active: true,
      workflow_status: 'Requested',
      interest_category: 'Resale',
      type_choices: [type],
      place_choices: [place],
      requested_budget: 100,
      budget_currency: 'EGP',
    }
    const host = mount(LeadUnifiedActionDialog, {
      modelValue: true,
      leadId: 'LEAD',
      lead: { party_type: 'Buyer' },
      action: {
        action_type: 'Add Interest',
        purpose: 'Match Requested Unit',
        interest_rows: ['INT'],
        suggested_unit: 'UNIT',
      },
      context: { interest_rows: [interest] },
    })
    await settle()
    button(host, 'Find Matching Units').click()
    await settle()
    expect(
      call.mock.calls.some(([method]) =>
        method.endsWith('get_smart_matched_units'),
      ),
    ).toBe(true)
    expect(toast.error).not.toHaveBeenCalled()
    host
      .querySelector('form')
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await settle()
    expect(toast.error).toHaveBeenCalledWith(
      'Complete required Buyer criteria: Finish preference',
    )
    expect(
      call.mock.calls.some(([method]) =>
        method.endsWith('submit_lead_action_bundle'),
      ),
    ).toBe(false)
  })
  it('uses the same Interest schema in picker without imposing required fields on search', async () => {
    configureBuyerPolicy({ nanny: { mode: 'Required' } })
    mount(UnitSelectionDialog, {
      modelValue: true,
      leadId: 'LEAD',
      pendingDraft: {
        interestCategory: 'Resale',
        dealType: 'Rent',
        inventorySearchScope: 'Both',
        typeChoices: [type],
        placeChoices: [{ destination: 'D1' }],
        nanny: 'Any',
      },
    })
    await settle()
    await settle()
    const policy = call.mock.calls.find(([method]) =>
      method.endsWith('get_form_schema'),
    )
    expect(policy[1]).toEqual({
      context: 'Interest',
      unit_types: ['APT'],
      unit_categories: [],
      inventory_type: 'Resale',
    })
    expect(
      call.mock.calls.some(([method]) =>
        method.endsWith('get_smart_matched_units'),
      ),
    ).toBe(true)
    expect(toast.error).not.toHaveBeenCalled()
  })
  it('fails safe for final edit save and provides a retry without losing the draft', async () => {
    const fallback = call.getMockImplementation()
    let failed = true
    call.mockImplementation((method, params) =>
      method.endsWith('get_form_schema')
        ? failed
          ? Promise.reject(new Error('Policy offline'))
          : Promise.resolve({ revision: 'r', fields: {}, type_settings: [] })
        : fallback(method, params),
    )
    const interest = {
      name: 'INT',
      workflow_status: 'Requested',
      interest_category: 'Resale',
      type_choices: [type],
      place_choices: [place],
      requested_budget: 100,
      budget_currency: 'EGP',
    }
    const host = mount(BuyerRequirementEditDialog, {
      modelValue: true,
      leadId: 'LEAD',
      interest,
    })
    await settle()
    expect(host.textContent).toContain('Policy offline')
    host
      .querySelector('form')
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await settle()
    expect(
      call.mock.calls.some(([method]) =>
        method.endsWith('update_interest_record'),
      ),
    ).toBe(false)
    failed = false
    button(host, 'Retry field settings').click()
    await settle()
    host
      .querySelector('form')
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await settle()
    const update = call.mock.calls.find(([method]) =>
      method.endsWith('update_interest_record'),
    )
    expect(JSON.parse(update[1].interest_data).place_choices).toEqual([place])
  })
})
