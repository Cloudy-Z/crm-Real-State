/* eslint-disable vue/one-component-per-file -- Isolated dialog controls intentionally share this test file. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { parse as parseVue } from '@vue/compiler-sfc'
import { parse as parseJs } from '@babel/parser'
import { createApp, defineComponent, h, nextTick } from 'vue'
import FieldLayoutDialog from '../../src/components/Modals/FieldLayoutDialog.vue'
import { fieldLayoutDialogs, renderFieldLayoutDialog } from '../../src/utils/renderFieldLayoutDialog'

vi.mock('../../src/components/FieldLayout/FieldLayout.vue', () => ({
  default: defineComponent({
    props: { tabs: { type: Array, required: true }, data: { type: Object, required: true } },
    setup: props => () => h('div', props.tabs.flatMap(tab => tab.sections.flatMap(section => section.columns.flatMap(column => column.fields))).map(field => h('label', [
      field.label,
      h('input', {
        'data-field': field.fieldname,
        value: props.data[field.fieldname] ?? '',
        // eslint-disable-next-line vue/no-mutating-props -- Match the standalone FieldLayout draft model.
        onInput: event => { Object.assign(props.data, { [field.fieldname]: event.target.value }) },
      }),
    ]))),
  }),
}))
vi.mock('../../src/components/UnitIntakeLayout.vue', () => ({ default: defineComponent({ render: () => null }) }))
vi.mock('../../src/components/ListingDocuments.vue', () => ({ default: defineComponent({ render: () => null }) }))
vi.mock('../../src/stores/meta', () => ({ getMeta: () => ({}) }))
vi.mock('frappe-ui', () => ({
  Dialog: defineComponent({ props: { modelValue: Boolean }, setup: (props, { slots }) => () => props.modelValue ? h('section', slots.body?.()) : null }),
  ErrorMessage: defineComponent({ props: { message: { type: String, default: '' } }, setup: props => () => h('p', { role: 'alert' }, props.message) }),
  createResource: vi.fn(),
}))

// Compile only the delegated Owner handlers, not Lead.vue's unrelated resources.
const script = parseVue(readFileSync('src/pages/Lead.vue', 'utf8')).descriptor.scriptSetup.content
const names = new Set(['actionReference', 'runOwnerWorkflowAction', 'ownerActionDialogValues', 'rescheduleOwnerWorkflowAction', 'assignPropertyUnitToOwner'])
const functions = parseJs(script, { sourceType: 'module' }).program.body
  .filter(node => node.type === 'FunctionDeclaration' && names.has(node.id.name))
  .map(node => script.slice(node.start, node.end)).join('\n')
const handlers = new Function('isOwnerLead', 'props', 'doc', 'call', 'toast', 'reloadActionWeb', 'renderFieldLayoutDialog', 'addOwnerProperty', '__', `${functions}; return { runOwnerWorkflowAction, ownerActionDialogValues, rescheduleOwnerWorkflowAction, assignPropertyUnitToOwner }`)

const mounted = []
let call, toast, reload, owner, props, page
const unit = {
  name: 'UNIT', listing_purpose: 'For Sale or Rent',
  owner_documents: [
    { document_type: 'Ownership Contract', document_status: 'Verified', received_on: '2026-12-01', file: '/private/files/proof.pdf' },
    { document_type: 'Owner National ID / Passport', document_status: 'Verified', received_on: '2026-12-01', file: '/private/files/id.pdf' },
    { document_type: 'Additional', document_status: 'Received', file: '/private/files/extra.pdf' },
  ],
  listing_agreement_type: 'Exclusive', listing_agreement_signed_on: '2026-12-01',
  listing_agreement_file: '/private/files/agreement.pdf',
}
const action = (action_type, purpose, scoped = false) => ({ name: 'ACTION', modified: 'original-version', action_type, purpose, ...(scoped ? { unit: 'UNIT' } : {}) })
const settle = async () => { await nextTick(); await new Promise(resolve => setTimeout(resolve, 0)); await nextTick() }
function mountCurrent() {
  const entry = fieldLayoutDialogs.value.at(-1)
  expect(entry).toBeTruthy()
  const host = document.createElement('div')
  const app = createApp(FieldLayoutDialog, entry.props)
  app.config.globalProperties.__ = globalThis.__
  // eslint-disable-next-line vue/no-reserved-component-names -- Match the production global control.
  app.component('Button', defineComponent({
    props: { label: { type: String, default: '' }, disabled: Boolean, loading: Boolean },
    setup: props => () => h('button', { type: 'button', disabled: props.disabled, 'data-loading': String(props.loading) }, props.label),
  }))
  app.mount(host)
  mounted.push(app)
  return { host, config: entry.props }
}
function fill(host, key, value) {
  const input = host.querySelector(`[data-field="${key}"]`)
  expect(input).toBeTruthy()
  input.value = value
  input.dispatchEvent(new Event('input'))
}
const submit = host => [...host.querySelectorAll('button')].find(button => button.textContent)
const writes = () => call.mock.calls.filter(([method]) => method !== 'frappe.client.get')

beforeEach(() => {
  fieldLayoutDialogs.value = []
  call = vi.fn(async method => method === 'frappe.client.get' ? structuredClone(unit) : { context: { lead_status: 'Listed' } })
  toast = { error: vi.fn(), success: vi.fn() }
  reload = vi.fn(async () => true)
  owner = { value: true }
  props = { leadId: 'OWNER' }
  page = handlers(owner, props, { value: {} }, call, toast, reload, renderFieldLayoutDialog, vi.fn(), globalThis.__)
})
afterEach(() => {
  mounted.splice(0).forEach(app => app.unmount())
  fieldLayoutDialogs.value = []
})

describe('Owner result popup submissions', () => {
  it.each([
    ['Call', 'Initial Qualification', false, { contact_result: 'Answered', qualification: 'Interested', result_note: 'Keep call draft' }, payload => expect(payload.qualification).toBe('Interested')],
    ['Meeting', 'Explore Meeting', false, { outcome: 'Completed', result_note: 'Keep meeting draft' }, payload => expect(payload.outcome).toBe('Completed')],
    ['Agent Pricing', 'Price Proposal', true, { pricing_basis: 'Comparable units', proposed_over_price: '50', proposed_monthly_rent: '25' }, payload => expect(payload.proposed_prices).toMatchObject({ over_price: '50', rental_monthly_rate: '25' })],
    ['Price Decision', 'Price Decision', true, { outcome: 'Owner Set Price', paid: '100', remaining: '200', owner_over_price: '50' }, payload => expect(payload.owner_prices).toMatchObject({ paid: '100', remaining: '200', over_price: '50' })],
    ['Price Decision', 'Collect Owner Price', true, { owner_over_price: '60' }, payload => expect(payload.owner_prices.over_price).toBe('60')],
    ['Listing Documents', 'Documents Collection', true, { result_note: 'Keep evidence draft' }, payload => { expect(payload.owner_documents).toHaveLength(3); expect(payload.owner_documents[1].file).toBe('/private/files/proof.pdf'); expect(payload.listing_agreement_file).toBe('/private/files/agreement.pdf') }],
    ['Call', 'Availability Verification', true, { outcome: 'Still Available', updated_monthly_rent: '30' }, payload => expect(payload.updated_prices.rental_monthly_rate).toBe('30')],
  ])('%s / %s keeps the draft on rejection and submits prepared values once on retry', async (type, purpose, scoped, values, check) => {
    let rejectFirst
    call.mockImplementation(method => method === 'frappe.client.get' ? Promise.resolve(structuredClone(unit)) : writes().length === 1 ? new Promise((_resolve, reject) => { rejectFirst = reject }) : Promise.resolve({ context: { lead_status: 'Listed' } }))
    const current = action(type, purpose, scoped)
    const done = page.runOwnerWorkflowAction(current)
    await settle()
    const { host } = mountCurrent()
    Object.entries(values).forEach(([key, value]) => fill(host, key, value))
    submit(host).click()
    await settle()
    expect(writes()).toHaveLength(1)
    expect(submit(host).disabled).toBe(true)
    expect(host.querySelector('section')).toBeTruthy()
    expect(reload).not.toHaveBeenCalled()
    submit(host).dispatchEvent(new Event('click'))
    host.querySelector('button').dispatchEvent(new Event('click'))
    await settle()
    expect(writes()).toHaveLength(1)
    expect(host.querySelector('section')).toBeTruthy()
    rejectFirst(Object.assign(new Error('Rejected by server'), { messages: ['Server validation rejected this draft'] }))
    await settle()
    expect(host.querySelector('[role="alert"]').textContent).toContain('Server validation rejected this draft')
    Object.entries(values).forEach(([key, value]) => expect(host.querySelector(`[data-field="${key}"]`).value).toBe(value))
    expect(submit(host).disabled).toBe(false)
    // A fresh read must not silently change the optimistic version or Lead identity.
    current.modified = 'changed-elsewhere'
    props.leadId = 'OTHER'
    submit(host).click()
    await done
    await settle()
    expect(writes()).toHaveLength(2)
    const [first, retry] = writes().map(([, args]) => args)
    expect(retry.client_request_id).toBe(first.client_request_id)
    expect(retry.client_request_id).toBeTruthy()
    expect(retry.expected_modified).toBe('original-version')
    expect(retry.lead).toBe('OWNER')
    check(retry.payload)
    expect(reload).toHaveBeenCalledOnce()
    expect(toast.success).toHaveBeenCalledOnce()
    expect(host.querySelector('section')).toBeNull()
  })

  it.each(['No Answer', 'Wrong Number', 'Invalid / Disconnected'])('omits hidden stale qualification after changing an answered call to %s', async contact_result => {
    const done = page.runOwnerWorkflowAction(action('Call', 'Initial Qualification'))
    await settle()
    const { host } = mountCurrent()
    fill(host, 'contact_result', 'Answered')
    fill(host, 'qualification', 'Interested')
    fill(host, 'contact_result', contact_result)
    submit(host).click()
    await done
    expect(writes()[0][1].payload).not.toHaveProperty('qualification')
    expect(writes()[0][1].payload.contact_result).toBe(contact_result)
  })

  it('does not expose qualification on follow-up or Rescheduled as a meeting result', async () => {
    let done = page.runOwnerWorkflowAction(action('Call', 'General Follow-up'))
    await settle()
    let dialog = mountCurrent()
    expect(dialog.config.fields.some(field => field.fieldname === 'qualification')).toBe(false)
    await dialog.config.onResolve(null)
    await done
    done = page.runOwnerWorkflowAction(action('Meeting', 'Explore Meeting'))
    await settle()
    dialog = mountCurrent()
    const outcome = dialog.config.fields.find(field => field.fieldname === 'outcome')
    expect(outcome.options.split('\n')).toEqual(['Completed', 'Cancelled'])
    expect(outcome.description).toContain('Reschedule')
    dialog.config.onResolve(null)
    await done
    expect(writes()).toHaveLength(0)
  })

  it.each(['Re-price', 'Owner Set Price'])('prepares price decision data before the endpoint (%s)', async outcome => {
    const done = page.runOwnerWorkflowAction(action('Price Decision', 'Price Decision', true))
    await settle()
    const { host } = mountCurrent()
    fill(host, 'outcome', outcome)
    fill(host, 'reprice_rent', '1')
    fill(host, 'owner_daily_rent', '15')
    submit(host).click()
    await done
    const payload = writes()[0][1].payload
    expect(payload.owner_prices.rental_daily_rate).toBe('15')
    if (outcome === 'Re-price') expect(payload.reprice_sides).toEqual(['Rent'])
    else expect(payload).not.toHaveProperty('reprice_sides')
  })

  it('retains document drafts when the Unit cannot be loaded by not opening a result form', async () => {
    call.mockRejectedValue(new Error('Unit read denied'))
    await page.runOwnerWorkflowAction(action('Listing Documents', 'Documents Collection', true))
    expect(fieldLayoutDialogs.value).toHaveLength(0)
    expect(writes()).toHaveLength(0)
    expect(toast.error).toHaveBeenCalled()
  })
})

describe('Owner dedicated reschedule and assignment dialogs', () => {
  it.each(['reschedule', 'assignment'])('%s awaits the endpoint and retains the submitted draft after rejection', async kind => {
    let rejectFirst
    call.mockImplementation(() => writes().length === 1 ? new Promise((_resolve, reject) => { rejectFirst = reject }) : Promise.resolve({}))
    const done = kind === 'reschedule' ? page.rescheduleOwnerWorkflowAction(action('Meeting', 'Explore Meeting')) : page.assignPropertyUnitToOwner()
    await settle()
    const { host } = mountCurrent()
    const key = kind === 'reschedule' ? 'scheduled_start' : 'unit'
    const value = kind === 'reschedule' ? '2027-01-03 12:00:00' : 'UNIT'
    fill(host, key, value)
    submit(host).click()
    await settle()
    expect(host.querySelector('section')).toBeTruthy()
    expect(reload).not.toHaveBeenCalled()
    rejectFirst(new Error('Retry Owner operation'))
    await settle()
    expect(host.querySelector(`[data-field="${key}"]`).value).toBe(value)
    expect(host.querySelector('[role="alert"]').textContent).toContain('Retry Owner operation')
    submit(host).click()
    await done
    expect(writes()).toHaveLength(2)
    expect(reload).toHaveBeenCalledOnce()
    if (kind === 'reschedule') {
      const [first, retry] = writes().map(([, args]) => args)
      expect(retry.client_request_id).toBe(first.client_request_id)
      expect(retry.expected_modified).toBe('original-version')
      expect(retry.scheduled_start).toBe(value)
    } else {
      expect(writes()[0][0]).toBe('real_estate_crm_customs.api.assign_property_unit_to_owner')
      expect(writes()[1][1]).toEqual({ lead: 'OWNER', unit: 'UNIT' })
    }
  })

  it('guards non-Owner action, assignment and reschedule entry points', async () => {
    owner.value = false
    await page.runOwnerWorkflowAction(action('Call', 'Initial Qualification'))
    await page.assignPropertyUnitToOwner()
    await page.rescheduleOwnerWorkflowAction(action('Meeting', 'Explore Meeting'))
    expect(fieldLayoutDialogs.value).toHaveLength(0)
    expect(writes()).toHaveLength(0)
  })
})
