/* eslint-disable vue/one-component-per-file, vue/require-prop-types, vue/no-reserved-component-names -- Isolated Frappe UI test doubles registered under the production global control names. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, defineComponent, h, nextTick, reactive } from 'vue'
import ListingDocuments from '../../src/components/ListingDocuments.vue'
import FieldLayoutDialog from '../../src/components/Modals/FieldLayoutDialog.vue'

const mocks = vi.hoisted(() => ({ call: vi.fn(), layout: null, resourceOptions: null, reload: vi.fn() }))
vi.mock('frappe-ui', async () => {
  const { defineComponent, h } = await import('vue')
  return {
    call: mocks.call,
    Button: defineComponent({ props: ['label', 'disabled', 'icon'], setup: (props, { attrs }) => () => h('button', { ...attrs, disabled: props.disabled, type: 'button' }, props.label || props.icon) }),
    ErrorMessage: defineComponent({ props: ['message'], setup: props => () => h('p', { 'data-error': '' }, props.message) }),
    Dialog: defineComponent({ props: ['modelValue'], emits: ['update:modelValue'], setup: (props, { slots, emit }) => () => props.modelValue ? h('div', [h('button', { 'data-dismiss': '', type: 'button', onClick: () => emit('update:modelValue', false) }, 'Dismiss'), slots.body?.()]) : null }),
    createResource: options => { mocks.resourceOptions = options; return { reload: mocks.reload } },
  }
})
vi.mock('../../src/components/FieldLayout/FieldLayout.vue', () => ({ default: { template: '<div data-layout />' } }))
vi.mock('../../src/components/UnitIntakeLayout.vue', () => ({ default: { template: '<div data-unit-layout />' } }))
vi.mock('../../src/stores/meta', () => ({ getMeta: () => ({ doctypesMeta: {} }) }))
const policy = {
  revision: 'r1', today: '2026-12-31', handover_mode: 'Confirmed', delivery_labels: { confirmed: 'RTM', future: 'Pending', current: 'Due', past: 'Late', legacy: 'Legacy' },
  policy: { precedence: 'rtm', rtm_statuses: ['RTM'], pending_statuses: ['Pending', 'Due', 'Late', 'Legacy'], documents: [
    { key: 'unit_layout', label: 'Floor Plan', trigger: 'always', severity: 'required', custom: false, exclude_empty_land: true, exclude_types: [] },
    { key: 'custom', label: 'Extra Proof', trigger: 'outstanding', severity: 'warning', custom: true, exclude_empty_land: false, exclude_types: [] },
  ] },
}
const mounted = []
function mount(component, props = {}) {
  const host = document.createElement('div'); document.body.append(host)
  const app = createApp(component, props)
  app.config.globalProperties.__ = globalThis.__
  app.component('Button', defineComponent({ props: ['label', 'disabled', 'icon'], setup: (props, { attrs }) => () => h('button', { ...attrs, disabled: props.disabled, type: 'button' }, props.label || props.icon) }))
  const vm = app.mount(host); mounted.push({ app, host }); return { host, vm }
}
const button = (host, label) => [...host.querySelectorAll('button')].find(node => node.textContent === label)
async function settle(ms = 0) { await nextTick(); await new Promise(resolve => setTimeout(resolve, ms)); await nextTick() }
const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no }); return { resolve, reject, promise } }
beforeEach(() => {
  mocks.call.mockReset(); mocks.reload.mockReset(); mocks.resourceOptions = null
  mocks.call.mockImplementation(async (method, { values } = {}) => {
    if (method.endsWith('get_listing_policy')) return policy
    if (method.endsWith('preview_listing')) {
      const docs = [policy.policy.documents[0], ...(Number(values.remaining) > 0 ? [policy.policy.documents[1]] : [])].map(row => ({ ...row, attached: Boolean(row.custom ? values.website_documents?.find(item => item.document_key === row.key)?.file : values[row.key]) }))
      return { revision: 'r1', documents: docs, missing: docs.filter(row => row.severity === 'required' && !row.attached).map(row => row.label), warnings: docs.filter(row => row.severity === 'warning' && !row.attached).map(row => row.label), blockers: ['positive_sale_price'], ready: false, listed: false }
    }
  })
})
afterEach(() => { for (const { app, host } of mounted.splice(0)) { app.unmount(); host.remove() } vi.unstubAllGlobals() })

describe('shared Listing Documents UI', () => {
  it('reveals local policy immediately, uploads privately without a Unit write, preserves nested evidence and excludes hidden staged rows', async () => {
    const doc = reactive({ listing_purpose: 'For Sale', remaining: 1, list_on_website: 0, owner_lead: 'OWNER' })
    const { host, vm } = mount(ListingDocuments, { doc, ownerIntake: true })
    await settle()
    expect(host.querySelectorAll('[data-document-key]')).toHaveLength(2)
    expect(host.textContent).toContain('Owner approval')
    expect(host.textContent).toContain('Required for Website')
    const fetcher = vi.fn(async () => ({ ok: true, json: async () => ({ message: { is_private: 1, file_url: '/private/files/proof.pdf' } }) }))
    vi.stubGlobal('fetch', fetcher)
    const picker = host.querySelector('[data-document-key="custom"] input[type="file"]')
    Object.defineProperty(picker, 'files', { value: [new File(['proof'], 'secret-name.pdf')] })
    picker.dispatchEvent(new Event('change', { bubbles: true })); await settle()
    expect(doc.website_documents).toEqual([{ document_key: 'custom', file: '/private/files/proof.pdf' }])
    expect([...fetcher.mock.calls[0][1].body.keys()]).toEqual(['file', 'is_private'])
    expect(host.textContent).not.toContain('secret-name.pdf')
    expect(host.textContent).not.toContain('/private/files/')
    expect(mocks.call.mock.calls.every(row => !row[0].includes('set_value') && !row[0].includes('insert'))).toBe(true)
    doc.remaining = 0; await settle()
    expect(host.querySelector('[data-document-key="custom"]')).toBeNull()
    expect(vm.payload().website_documents).toEqual([])
    expect(doc.website_documents).toHaveLength(1)
  })
  it('checks required docs inline, separates commercial blockers, and permits an internal draft on preview failure', async () => {
    const doc = reactive({ list_on_website: 1 })
    const { host, vm } = mount(ListingDocuments, { doc })
    await settle(240)
    expect(host.textContent).toContain('Missing required documents: Floor Plan')
    expect(host.textContent).toContain('Commercial checks')
    expect(vm.validate()).toContain('missing required')
    doc.unit_layout = '/private/files/plan.pdf'; await settle(240)
    expect(vm.validate()).toBe('')
    const switchInput = host.querySelector('[role="switch"]')
    expect(switchInput.checked).toBe(true)
    switchInput.click(); await settle()
    expect(doc.list_on_website).toBe(0)
    mocks.call.mockRejectedValue(new Error('private filename must not surface'))
    doc.remaining = 2; await settle(240)
    expect(vm.validate()).toBe('')
    expect(host.textContent).toContain('Retry document check')
    expect(host.textContent).not.toContain('private filename')
  })
  it('explains automatic unlisting and preserves historical evidence while permitting paused saves', async () => {
    const doc = reactive({ name: 'UNIT', list_on_website: 0, website_unlisted_reason: 'Owner verification expired' })
    const { host, vm } = mount(ListingDocuments, { doc, original: { list_on_website: 1, unit_layout: '/private/files/old.pdf' } })
    await settle()
    expect(host.textContent).toContain('server will remove it')
    expect(host.textContent).toContain('Website listing paused: Owner verification expired')
    expect(vm.validate()).toBe('')
    expect(vm.payload().unit_layout).toBe('/private/files/old.pdf')
  })
})

describe('generic FieldLayoutDialog submit safety', () => {
  const tabs = [{ sections: [{ columns: [{ fields: [] }] }] }]
  it('prevents duplicate default submits and dismissal while in flight, displays readable errors, then permits retry', async () => {
    const flight = deferred(), submit = vi.fn().mockReturnValueOnce(flight.promise).mockResolvedValueOnce(undefined), resolve = vi.fn()
    const { host } = mount(FieldLayoutDialog, { tabs, onSubmit: submit, onResolve: resolve, cancelLabel: 'Cancel' })
    button(host, 'Submit').click(); button(host, 'Submit').click(); await settle()
    expect(submit).toHaveBeenCalledOnce()
    host.querySelector('[data-dismiss]').click(); await settle()
    expect(host.querySelector('[data-layout]')).not.toBeNull(); expect(resolve).not.toHaveBeenCalled()
    flight.reject({ messages: ['Readable server validation'] }); await settle()
    expect(host.textContent).toContain('Readable server validation')
    button(host, 'Submit').click(); await settle()
    expect(submit).toHaveBeenCalledTimes(2); expect(resolve).toHaveBeenCalledOnce()
  })
  it('guards concurrent custom actions and preserves validate/close API', async () => {
    const flight = deferred(), action = vi.fn(async ({ close, validate }) => { expect(validate()).toBe(true); await flight.promise; close({ saved: true }) }), resolve = vi.fn()
    const { host } = mount(FieldLayoutDialog, { tabs, actions: [{ label: 'Apply', onClick: action }, { label: 'Other', onClick: action }], onResolve: resolve })
    button(host, 'Apply').click(); button(host, 'Other').click(); await settle()
    expect(action).toHaveBeenCalledOnce(); expect(button(host, 'Other').disabled).toBe(true)
    flight.resolve(); await settle(); expect(resolve).toHaveBeenCalledWith({ saved: true })
  })
  it('cannot submit a missing/failed layout and retries without losing defaults', async () => {
    const submit = vi.fn(), { host } = mount(FieldLayoutDialog, { doctype: 'Example', defaults: { nested: [{ file: 'original' }] }, onSubmit: submit, cancelLabel: 'Cancel' })
    expect(button(host, 'Submit').disabled).toBe(true); expect(button(host, 'Cancel').disabled).toBe(false)
    mocks.resourceOptions.onError({ messages: ['Layout permission denied'] }); await settle()
    expect(host.textContent).toContain('Layout permission denied'); expect(button(host, 'Submit').disabled).toBe(true)
    button(host, 'Retry form layout').click(); expect(mocks.reload).toHaveBeenCalledOnce()
    mocks.resourceOptions.onSuccess(tabs); await settle()
    button(host, 'Submit').click(); await settle()
    expect(submit.mock.calls[0][0]).toEqual({ nested: [{ file: 'original' }] })
  })
})
