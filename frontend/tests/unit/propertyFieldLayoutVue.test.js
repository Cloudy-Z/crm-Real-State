/* eslint-disable vue/require-prop-types, vue/one-component-per-file, vue/no-reserved-component-names -- Isolated application-global control doubles. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, defineComponent, h, nextTick, reactive } from 'vue'
import FieldLayout from '../../src/components/FieldLayout/FieldLayout.vue'

const mocks = vi.hoisted(() => ({ call: vi.fn(), trigger: vi.fn(), resource: null }))
vi.mock('frappe-ui', async () => {
  const { defineComponent, h, reactive } = await import('vue')
  const control = defineComponent({ props: ['value', 'modelValue', 'type', 'disabled'], setup: props => () => h('input', { value: props.value ?? props.modelValue ?? '', disabled: props.disabled }) })
  return {
    call: mocks.call, createResource: () => reactive({ data: null, reload: vi.fn() }),
    Combobox: control, DatePicker: control, DateTimePicker: control, TimePicker: control,
    TextInput: control, Button: control,
    Tooltip: defineComponent({ setup: (_props, { slots }) => () => h('div', slots.default?.()) }),
    Badge: defineComponent({ setup: () => () => h('span') }),
    Tabs: defineComponent({ props: ['tabs'], setup: (props, { slots }) => () => h('div', props.tabs.map(tab => slots['tab-panel']?.({ tab }))) }),
  }
})
vi.mock('../../src/utils/index.js', async () => {
  const { evaluateDependsOnValue } = await import('../../src/utils/expressions')
  return { evaluateDependsOnValue, getFormat: () => '', isNull: value => value == null || value === '', interpolateTemplate: value => value }
})
vi.mock('../../src/stores/users', () => ({ usersStore: () => ({ users: { data: { crmUsers: [] } }, getUser: () => ({}) }) }))
vi.mock('../../src/stores/meta', () => ({ getMeta: () => ({ getFormattedPercent: (fn, doc) => doc[fn], getFormattedFloat: (fn, doc) => doc[fn], getFormattedCurrency: (fn, doc) => doc[fn] }) }))
vi.mock('../../src/data/document', () => ({ useDocument: () => ({ document: mocks.resource, triggerOnChange: mocks.trigger, triggerButton: vi.fn(), triggerOnRowAdd: vi.fn(), triggerOnRowRemove: vi.fn() }) }))
vi.mock('../../src/composables/document', () => ({ createDocument: vi.fn() }))
vi.mock('../../src/components/Controls/Link.vue', async () => {
  const { defineComponent, h } = await import('vue')
  return { default: defineComponent({ props: ['value', 'doctype', 'filters', 'onCreate'], emits: ['change'], setup: (props, { emit }) => () => h('input', { 'data-link': props.doctype, 'data-create': String(Boolean(props.onCreate)), 'data-filters': JSON.stringify(props.filters), value: props.value, onChange: event => emit('change', event.target.value) }) }) }
})
vi.mock('../../src/components/Controls/Grid.vue', () => ({ default: {} }))
vi.mock('../../src/components/Controls/AttachControl.vue', () => ({ default: {} }))
vi.mock('../../src/components/Controls/TextEditorControl.vue', () => ({ default: {} }))
vi.mock('../../src/components/Controls/GeolocationControl.vue', () => ({ default: {} }))
vi.mock('../../src/components/Controls/PhoneInput.vue', () => ({ default: {} }))
vi.mock('../../src/components/Controls/TableMultiselectInput.vue', () => ({ default: {} }))
vi.mock('../../src/components/UserAvatar.vue', () => ({ default: {} }))
vi.mock('../../src/components/Controls/ButtonControl.vue', () => ({ default: {}, getButtonTheme: vi.fn(), getButtonVariant: vi.fn() }))
vi.mock('../../src/components/Controls/Password.vue', () => ({ default: {} }))
const mounted = []
const field = (fieldname, fieldtype = 'Select', extra = {}) => ({ fieldname, label: fieldname, fieldtype, ...extra })
const layout = fields => [{ name: 'main', sections: [{ name: 'core', columns: [{ name: 'a', fields }, { name: 'b', fields: [] }, { name: 'c', fields: [] }] }] }]
function mount(fields, doc, { doctype = 'Real Estate Unit', context = {}, scripted = false } = {}) {
  const host = document.createElement('div'); document.body.append(host)
  const app = createApp(defineComponent({ setup: () => () => h(FieldLayout, { tabs: layout(fields), data: doc, doctype, context: scripted ? null : context }) }))
  app.config.globalProperties.__ = globalThis.__
  app.component('FeatherIcon', defineComponent({ setup: () => () => h('span') }))
  app.component('Button', defineComponent({ setup: () => () => h('button', { type: 'button' }) }))
  app.component('FormControl', defineComponent({ props: ['value', 'modelValue', 'type', 'disabled'], setup: props => () => h('input', { value: props.value ?? props.modelValue ?? '', disabled: props.disabled }) }))
  app.mount(host); mounted.push({ app, host }); return host
}
const option = (host, key, value) => [...host.querySelectorAll(`[data-name="${key}"] [data-choice-option]:not(.choice-leave-active)`)].find(button => button.dataset.choiceValue === String(value))
const settle = async () => { await nextTick(); await new Promise(resolve => setTimeout(resolve, 0)); await nextTick() }
beforeEach(() => {
  mocks.call.mockReset().mockResolvedValue({ destinations: [{ name: 'D1' }], categories: [{ name: 'C1' }], types: [{ name: 'T1', unit_category: 'C1' }], developers: [], projects: [] })
  mocks.resource = reactive({ fieldPropertyOverrides: {}, fieldPolicyOverrides: {} })
  mocks.trigger.mockReset()
  window.sysdefaults.hide_empty_read_only_fields = 0
})
afterEach(() => { for (const { app, host } of mounted.splice(0)) { app.unmount(); host.remove() } })

describe('actual shared FieldLayout property integration', () => {
  it('renders responsive three-column layout, does not prefill on load, and selects one valid child only on parent input', async () => {
    const doc = reactive({ unit_category: '', physical_unit_type: '' })
    const host = mount([field('unit_category', 'Link', { options: 'Real Estate Unit Category' }), field('physical_unit_type', 'Link', { options: 'Real Estate Unit Type' })], doc)
    await settle()
    expect(host.querySelector('.columns').classList.contains('lg:grid-cols-3')).toBe(true)
    expect(host.querySelector('.columns').classList.contains('grid-cols-1')).toBe(true)
    expect(doc.physical_unit_type).toBe('')
    option(host, 'unit_category', 'C1').click(); await settle(); await settle()
    expect(doc.unit_category).toBe('C1')
    expect(doc.physical_unit_type).toBe('T1')
    expect(mocks.call).toHaveBeenCalledTimes(2)
  })
  it('preserves saved children, handles zero, and runs real script trigger once', async () => {
    const doc = reactive({ name: 'UNIT', unit_category: '', physical_unit_type: 'HISTORIC', bedrooms: '' })
    mocks.trigger.mockImplementation(async (key, value) => { doc[key] = value })
    const host = mount([field('unit_category', 'Link', { options: 'Real Estate Unit Category' }), field('physical_unit_type', 'Link', { options: 'Real Estate Unit Type' }), field('bedrooms', 'Int')], doc, { scripted: true })
    await settle()
    option(host, 'unit_category', 'C1').click(); await settle()
    expect(doc.physical_unit_type).toBe('HISTORIC')
    option(host, 'bedrooms', 0).click(); await settle()
    expect(doc.bedrooms).toBe(0)
    expect(mocks.trigger).toHaveBeenCalledWith('bedrooms', 0)
    expect(mocks.trigger.mock.calls.filter(([key]) => key === 'bedrooms')).toHaveLength(1)
  })
  it('honors runtime presentation, mandatory marker, hidden state and metadata locks even against unlock scripts', async () => {
    const doc = reactive({ name: 'UNIT', project: 'P1', destination: 'D1', fast_selling: 1, bedrooms: 2 })
    const context = reactive({ fieldPropertyOverrides: { destination: { read_only: false, widget: 'search' }, fast_selling: { widget: 'segmented', reqd: 1 }, bedrooms: { hidden: true } } })
    const host = mount([field('destination', 'Link', { options: 'Real Estate Destination', read_only_depends_on: 'eval:!!doc.project' }), field('fast_selling', 'Check'), field('bedrooms', 'Int')], doc, { context })
    await settle()
    expect(option(host, 'destination', 'D1').disabled).toBe(true)
    expect(host.querySelector('[data-name="fast_selling"] .choice-segment')).not.toBeNull()
    expect(host.querySelector('[data-name="fast_selling"]').textContent).toContain('*')
    expect(host.querySelector('[data-name="bedrooms"]')).toBeNull()
    context.fieldPropertyOverrides.fast_selling.read_only = true; await nextTick()
    option(host, 'fast_selling', 0).click(); await settle()
    expect(doc.fast_selling).toBe(1)
  })
  it('integrates opted-in Owner dialog controls but leaves upstream and wrong Link doctypes alone', async () => {
    const doc = reactive({ choice: 'One', destination: '' })
    const host = mount([field('choice', 'Select', { options: 'One\nTwo', property_choices: true })], doc, { doctype: '' })
    expect(host.querySelector('.property-field')).not.toBeNull()
    option(host, 'choice', 'Two').click(); await settle()
    expect(doc.choice).toBe('Two')
    const upstream = mount([field('status', 'Select', { options: 'Open\nClosed' }), field('destination', 'Link', { options: 'Country' })], reactive({ name: 'DEAL', status: 'Open' }), { doctype: 'CRM Deal' })
    expect(upstream.querySelector('.property-field')).toBeNull()
    expect(upstream.querySelector('[data-link="Country"]')).not.toBeNull()
    expect(mocks.call).not.toHaveBeenCalled()
  })
  it('keeps Owner-filtered Unit owner_lead search but disables unsafe nested Lead creation only there', async () => {
    const owner = field('owner_lead', 'Link', { options: 'CRM Lead', create: vi.fn(), link_filters: { assigned_to: 'agent', party_type: 'Buyer' } })
    const host = mount([owner], reactive({ owner_lead: '' }))
    const link = host.querySelector('[data-link="CRM Lead"]')
    expect(link).not.toBeNull()
    expect(link.dataset.create).toBe('false')
    expect(JSON.parse(link.dataset.filters)).toEqual({ assigned_to: 'agent', party_type: 'Owner' })
    link.value = 'OWNER'; link.dispatchEvent(new Event('change', { bubbles: true })); await settle()
    const normal = mount([field('lead', 'Link', { options: 'CRM Lead' })], reactive({ lead: '' }), { doctype: 'CRM Deal' })
    expect(normal.querySelector('[data-link="CRM Lead"]').dataset.create).toBe('true')
    const intake = mount([field('owner_lead', 'Link', { options: 'CRM Lead', property_choices: true, link_filters: [['CRM Lead', 'name', '!=', 'OLD']] })], reactive({ owner_lead: '' }), { doctype: '' })
    const intakeLink = intake.querySelector('[data-link="CRM Lead"]')
    expect(intakeLink.dataset.create).toBe('false')
    expect(JSON.parse(intakeLink.dataset.filters)).toEqual([['CRM Lead', 'name', '!=', 'OLD'], ['CRM Lead', 'party_type', '=', 'Owner']])
  })
  it('only uses the Investor visual flag for a canonical Buyer', async () => {
    const buyer = mount([field('investor', 'Check')], reactive({ party_type: 'Buyer', investor: 0 }), { doctype: 'CRM Lead' })
    expect(buyer.querySelector('.property-field')).not.toBeNull()
    const owner = mount([field('investor', 'Check')], reactive({ party_type: 'Owner', investor: 0 }), { doctype: 'CRM Lead' })
    expect(owner.querySelector('.property-field')).toBeNull()
  })
})
