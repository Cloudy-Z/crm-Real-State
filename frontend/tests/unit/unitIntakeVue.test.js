/* eslint-disable vue/one-component-per-file, vue/require-prop-types, vue/no-reserved-component-names -- Isolated test doubles exercise actual FieldLayout/Field and app-global controls. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, defineComponent, h, nextTick, reactive, ref } from 'vue'
import FieldLayout from '../../src/components/FieldLayout/FieldLayout.vue'
import FieldLayoutDialog from '../../src/components/Modals/FieldLayoutDialog.vue'
import RealEstateForm from '../../src/pages/RealEstateForm.vue'
import { createUnitTypeSettings, ownerIntakePayload, unitFormTabs } from '../../src/utils/unitIntake'
import { findMissingMandatory } from '../../src/utils/fieldTransforms'
import { realEstateEntityByDoctype } from '../../src/utils/realEstate'

const mocks = vi.hoisted(() => ({ call: vi.fn(), save: vi.fn(), insert: vi.fn(), reload: vi.fn(), canWrite: true, resource: null, layout: null, route: null }))
vi.mock('frappe-ui', async () => {
  const { defineComponent, h, reactive } = await import('vue')
  const control = defineComponent({
    props: ['modelValue', 'value', 'type', 'disabled', 'description'],
    emits: ['update:modelValue'],
    setup: (props, { attrs, emit }) => () => h('div', [h('input', {
      ...attrs, type: props.type === 'checkbox' ? 'checkbox' : 'text', disabled: props.disabled,
      value: props.modelValue ?? props.value ?? '', checked: Boolean(props.modelValue),
      onChange: event => emit('update:modelValue', props.type === 'checkbox' ? event.target.checked : event.target.value),
    }), props.description ? h('small', props.description) : null]),
  })
  const button = defineComponent({ props: ['label', 'disabled'], setup: (props, { attrs }) => () => h('button', { ...attrs, type: 'button', disabled: props.disabled }, props.label || 'Close') })
  return {
    call: mocks.call, toast: { success: vi.fn(), error: vi.fn() }, usePageMeta: vi.fn(),
    createResource: options => {
      if (options.url.endsWith('get_fields_layout')) return reactive({ data: mocks.layout, reload: vi.fn() })
      if (options.url.endsWith('get_real_estate_doctype_permissions')) return reactive({ data: { create: mocks.canWrite } })
      if (options.url === 'frappe.client.insert') return reactive({ loading: false, submit: mocks.insert })
      return reactive({ data: null, loading: false, reload: vi.fn(), submit: vi.fn() })
    },
    Button: button, FormControl: control, Combobox: control, DatePicker: control, DateTimePicker: control, TimePicker: control,
    ErrorMessage: defineComponent({ props: ['message'], setup: props => () => h('p', { 'data-error': '' }, props.message) }),
    Breadcrumbs: defineComponent({ setup: () => () => h('span') }),
    Badge: defineComponent({ setup: () => () => h('span') }),
    FeatherIcon: defineComponent({ setup: () => () => h('span') }),
    Tooltip: defineComponent({ setup: (_props, { slots }) => () => h('div', slots.default?.()) }),
    Tabs: defineComponent({ props: ['tabs'], setup: (props, { slots }) => () => h('div', props.tabs.map(tab => slots['tab-panel']?.({ tab }))) }),
    Dialog: defineComponent({ props: ['modelValue'], setup: (props, { slots }) => () => props.modelValue ? h('div', slots.body?.()) : null }),
  }
})
vi.mock('../../src/utils/index.js', async () => {
  const { evaluateDependsOnValue } = await import('../../src/utils/expressions')
  return { evaluateDependsOnValue, getFormat: () => '', isNull: value => value == null || value === '', interpolateTemplate: value => value }
})
vi.mock('../../src/stores/users', () => ({ usersStore: () => ({ users: { data: { crmUsers: [] } }, getUser: () => ({}), isManager: () => false }) }))
vi.mock('../../src/stores/meta', () => ({ getMeta: () => ({ doctypesMeta: {}, getFormattedPercent: (fn, doc) => doc[fn], getFormattedFloat: (fn, doc) => doc[fn], getFormattedCurrency: (fn, doc) => doc[fn] }) }))
vi.mock('../../src/data/document', () => ({ useDocument: () => ({
  document: mocks.resource,
  permissions: { data: { permissions: { write: mocks.canWrite, delete: false } } },
  error: ref(null),
  checkMandatory: doc => findMissingMandatory(mocks.layout.flatMap(tab => tab.sections.flatMap(section => section.columns.flatMap(column => column.fields))), doc, { propertyOverrides: mocks.resource.fieldPolicyOverrides }).length > 0,
  triggerOnBeforeCreate: vi.fn(), triggerOnValidate: vi.fn(), triggerOnRender: vi.fn(),
  triggerOnChange: async (key, value) => { mocks.resource.doc[key] = value }, triggerButton: vi.fn(), triggerOnRowAdd: vi.fn(), triggerOnRowRemove: vi.fn(),
}) }))
vi.mock('vue-router', () => ({ useRoute: () => mocks.route, useRouter: () => ({ replace: vi.fn(), push: vi.fn() }) }))
vi.mock('../../src/composables/settings', () => ({ isMobileView: false }))
vi.mock('../../src/composables/document', () => ({ createDocument: vi.fn() }))
vi.mock('../../src/components/Controls/Link.vue', async () => {
  const { defineComponent, h } = await import('vue')
  return { default: defineComponent({ props: ['value', 'doctype'], emits: ['change'], setup: (props, { emit }) => () => h('input', { 'data-link': props.doctype, value: props.value, onChange: event => emit('change', event.target.value) }) }) }
})
vi.mock('../../src/components/Controls/FormattedInput.vue', async () => {
  const { defineComponent, h } = await import('vue')
  return { default: defineComponent({ props: ['value', 'disabled'], setup: (props, { attrs }) => () => h('input', { ...attrs, value: props.value, disabled: props.disabled }) }) }
})
vi.mock('../../src/components/FilesUploader/FilesUploader.vue', async () => {
  const { defineComponent, h } = await import('vue')
  return { default: defineComponent({ props: ['doctype', 'docname', 'fieldname', 'options'], setup: props => () => h('div', { 'data-uploader': props.fieldname, 'data-doctype': props.doctype, 'data-docname': props.docname, 'data-private': String(props.options.private) }) }) }
})
vi.mock('../../src/components/Controls/PhoneInput.vue', () => ({ default: { template: '<div />' } }))
vi.mock('../../src/components/Controls/Password.vue', () => ({ default: { template: '<div />' } }))
vi.mock('../../src/components/Controls/DurationInput.vue', () => ({ default: { template: '<div />' } }))
vi.mock('../../src/components/Controls/RatingInput.vue', () => ({ default: { template: '<div />' } }))
vi.mock('../../src/components/Controls/HtmlControl.vue', () => ({ default: { template: '<div />' } }))
vi.mock('../../src/components/Controls/TextEditorControl.vue', () => ({ default: { template: '<div />' } }))
vi.mock('../../src/components/Controls/GeolocationControl.vue', () => ({ default: { template: '<div />' } }))
vi.mock('../../src/components/Controls/ButtonControl.vue', () => ({ default: { template: '<button type="button" />' }, getButtonTheme: vi.fn(), getButtonVariant: vi.fn() }))
vi.mock('../../src/components/UserAvatar.vue', () => ({ default: { template: '<div />' } }))
vi.mock('../../src/components/Controls/TableMultiselectInput.vue', () => ({ default: { template: '<div />' } }))
vi.mock('../../src/components/Controls/Grid.vue', () => ({ default: { template: '<div />' } }))
vi.mock('../../src/components/Modals/DataFieldsModal.vue', () => ({ default: { template: '<div />' } }))
vi.mock('../../src/components/DeleteLinkedDocModal.vue', () => ({ default: { template: '<div />' } }))
vi.mock('../../src/components/ErrorPage.vue', () => ({ default: { template: '<div />' } }))
vi.mock('../../src/components/LayoutHeader.vue', () => ({ default: { template: '<header><slot name="left-header" /><slot name="right-header" /></header>' } }))

const type = { name: 'LAND', unit_category: 'CAT', is_active: 1, is_land: 1, can_exist_outside_compound: 1, room_counts_applicable: 0 }
const field = (fieldname, fieldtype = 'Data', extra = {}) => ({ fieldname, fieldtype, label: fieldname, ...extra })
const layout = () => [{ name: 'unit', sections: [
  { name: 'core', columns: [
    { name: 'location', fields: [field('unit_category'), field('physical_unit_type'), field('owner_lead', 'Link', { options: 'CRM Lead' }), field('inventory_type'), field('developer', 'Link', { reqd: 1, options: 'Real Estate Developer' }), field('project', 'Link', { reqd: 1, options: 'Real Estate Project' }), field('finishing_type'), field('unit_number')] },
    { name: 'dimensions', fields: [field('bua', 'Float'), field('land_area', 'Float')] },
    { name: 'specs', fields: [field('bedrooms', 'Int', { reqd: 1 }), field('bathrooms', 'Int'), field('status')] },
  ] },
  { name: 'extra', columns: [{ name: 'flags', fields: [field('is_empty_land', 'Check'), field('fast_selling', 'Check'), field('room_counts_confirmed', 'Check'), field('listing_purpose'), field('unit_layout', 'Attach'), field('building_design', 'Attach')] }] },
] }]
const mounted = []
function mount(component, props) {
  const host = document.createElement('div')
  document.body.append(host)
  const app = createApp(component, props)
  app.config.globalProperties.__ = globalThis.__
  app.component('FeatherIcon', defineComponent({ setup: () => () => h('span') }))
  app.component('ErrorMessage', defineComponent({ props: ['message'], setup: props => () => h('p', props.message) }))
  // Field.vue uses application-global controls, as in the production app.
  app.component('FormControl', defineComponent({ props: ['value', 'modelValue', 'type', 'disabled', 'description'], emits: ['update:modelValue'], setup: (props, { attrs, emit }) => () => h('div', [h('input', { ...attrs, type: props.type === 'checkbox' ? 'checkbox' : 'text', disabled: props.disabled, value: props.value ?? props.modelValue ?? '', checked: Boolean(props.modelValue), onChange: event => emit('update:modelValue', props.type === 'checkbox' ? event.target.checked : event.target.value) }), props.description ? h('small', props.description) : null]) }))
  app.component('Button', defineComponent({ props: ['label', 'disabled'], setup: (props, { attrs }) => () => h('button', { ...attrs, type: 'button', disabled: props.disabled }, props.label) }))
  app.mount(host); mounted.push({ app, host }); return host
}
async function settle() { await nextTick(); await new Promise(resolve => setTimeout(resolve, 0)); await nextTick() }
const input = (host, key) => host.querySelector(`[data-name="${key}"] input`)
const button = (host, label) => [...host.querySelectorAll('button')].find(node => node.textContent === label)
beforeEach(() => {
  mocks.call.mockReset(); mocks.save.mockReset(); mocks.insert.mockReset(); mocks.reload.mockReset()
  mocks.canWrite = true; mocks.layout = layout()
  mocks.route = { meta: { realEstate: realEstateEntityByDoctype('Real Estate Unit') }, query: {} }
  mocks.resource = reactive({ doc: { name: 'UNIT', physical_unit_type: 'LAND', unit_category: 'CAT', owner_lead: 'OWNER', inventory_type: 'Resale', is_empty_land: 0, project: '', developer: '', bedrooms: 3, bua: 100, fast_selling: 1, land_area: 200 }, originalDoc: {}, fieldPropertyOverrides: {}, fieldPolicyOverrides: {}, save: { loading: false, submit: mocks.save }, reload: mocks.reload })
  mocks.resource.originalDoc = { ...mocks.resource.doc }
  mocks.call.mockImplementation(async method => method === 'frappe.client.get_list' ? [type] : {})
})
afterEach(() => { for (const { app, host } of mounted.splice(0)) { app.unmount(); host.remove() } })

describe('actual Unit FieldLayout and Field rendering', () => {
  it('renders three desktop columns, mobile stacking, explicit land checkbox, and private design upload', async () => {
    const doc = reactive({ name: 'UNIT', physical_unit_type: 'LAND', unit_category: 'CAT', is_empty_land: 0 })
    const host = mount(defineComponent({ setup: () => () => h(FieldLayout, { tabs: unitFormTabs(mocks.layout, doc, { typeSettings: type }), data: doc, doctype: 'Real Estate Unit', context: {} }) }))
    expect(host.querySelector('.columns').classList.contains('lg:grid-cols-3')).toBe(true)
    expect(host.querySelector('.columns').classList.contains('grid-cols-1')).toBe(true)
    expect(input(host, 'bedrooms')).toBeNull()
    expect(input(host, 'project')).toBeNull()
    expect(input(host, 'bua')).not.toBeNull()
    expect(host.textContent).toContain('I confirm this is empty land')
    input(host, 'is_empty_land').click(); await settle()
    expect(doc.is_empty_land).toBe(true)
    expect(input(host, 'bua')).toBeNull()
    expect(host.querySelector('[data-name="unit_layout"]')).toBeNull()
    host.querySelector('[data-name="building_design"] .cursor-pointer').click(); await settle()
    const uploader = host.querySelector('[data-uploader="building_design"]')
    expect(uploader.dataset.private).toBe('true')
    expect(uploader.dataset.docname).toBe('UNIT')
    expect(uploader.dataset.doctype).toBe('Real Estate Unit')
  })

  it('preserves attached layout for empty land and attachment clear never submits a form', async () => {
    const doc = reactive({ name: 'UNIT', physical_unit_type: 'LAND', unit_category: 'CAT', is_empty_land: 1, unit_layout: '/private/files/layout.pdf', building_design: '/private/files/design.pdf' })
    const submit = vi.fn()
    const host = mount(defineComponent({ setup: () => () => h('form', { onSubmit: event => { event.preventDefault(); submit() } }, [h(FieldLayout, { tabs: unitFormTabs(mocks.layout, doc, { typeSettings: type }), data: doc, doctype: 'Real Estate Unit', context: {} })]) }))
    expect(host.querySelector('[data-name="unit_layout"] a')).not.toBeNull()
    const clear = host.querySelector('[data-name="building_design"] button')
    expect(clear.type).toBe('button')
    clear.click(); await settle()
    expect(doc.building_design).toBeNull()
    expect(submit).not.toHaveBeenCalled()
  })
})

describe('Owner Add Property Quick Entry Vue path', () => {
  it('locks current Owner/source, omits availability/uploads, ignores hidden mandatory fields and guards draft payload', async () => {
    const state = createUnitTypeSettings(mocks.call, reactive({ settings: null, pending: false, error: '' }))
    const submit = vi.fn(data => ownerIntakePayload(data, { tabs: mocks.layout, typeSettings: state.current(data) }))
    const host = mount(FieldLayoutDialog, {
      title: 'Add Property', doctype: 'Real Estate Unit', tabs: mocks.layout,
      defaults: { owner_lead: 'OWNER', inventory_type: 'Resale', physical_unit_type: 'LAND', unit_category: 'CAT', is_empty_land: 0, bedrooms: 99, project: 'STALE', fast_selling: 1 },
      transformTabs: (tabs, doc) => unitFormTabs(tabs, doc, { ownerIntake: true, typeSettings: state.current(doc) }),
      onChange: doc => state.update(doc), onSubmit: submit, submitLabel: 'Create Unit',
    })
    await settle()
    expect(input(host, 'owner_lead').disabled).toBe(true)
    expect(input(host, 'inventory_type').disabled).toBe(true)
    for (const key of ['status', 'listing_purpose', 'building_design', 'unit_layout', 'bedrooms', 'project']) expect(host.querySelector(`[data-name="${key}"]`), key).toBeNull()
    button(host, 'Create Unit').click(); await settle()
    expect(submit).toHaveBeenCalledOnce()
    expect(submit.mock.results[0].value).toMatchObject({ physical_unit_type: 'LAND', fast_selling: 1 })
    expect(submit.mock.results[0].value).not.toHaveProperty('bedrooms')
    expect(submit.mock.results[0].value).not.toHaveProperty('project')
  })

  it('cannot submit before type dependencies settle', async () => {
    let finish
    mocks.call.mockImplementation(() => new Promise(resolve => { finish = resolve }))
    const state = createUnitTypeSettings(mocks.call, reactive({ settings: null, pending: false, error: '' }))
    const submit = vi.fn()
    const host = mount(FieldLayoutDialog, { tabs: mocks.layout, defaults: { physical_unit_type: 'LAND', unit_category: 'CAT' }, transformTabs: (tabs, doc) => unitFormTabs(tabs, doc, { ownerIntake: true, typeSettings: state.current(doc) }), onChange: doc => state.update(doc), onSubmit: submit })
    await nextTick()
    expect(button(host, 'Submit').disabled).toBe(true)
    button(host, 'Submit').click()
    expect(submit).not.toHaveBeenCalled()
    finish([type]); await settle()
    expect(button(host, 'Submit').disabled).toBe(false)
  })
})

describe('generic Unit Vue path', () => {
  it('uses verified type settings, prevents Owner clearing, preserves saved hidden history in save parameters', async () => {
    const host = mount(RealEstateForm, { recordId: 'UNIT' })
    await settle()
    expect(input(host, 'owner_lead').disabled).toBe(true)
    expect(input(host, 'bedrooms')).toBeNull()
    input(host, 'is_empty_land').click(); await settle()
    expect(input(host, 'bua')).toBeNull()
    mocks.resource.doc.bedrooms = 99; mocks.resource.doc.bua = 999; mocks.resource.doc.owner_lead = ''
    button(host, 'Save').click(); await settle()
    expect(mocks.save).toHaveBeenCalledOnce()
    const params = { fieldname: { ...mocks.resource.doc } }
    mocks.save.mock.calls[0][1].beforeSubmit(params)
    expect(params.fieldname).toMatchObject({ bedrooms: 3, bua: 100, owner_lead: 'OWNER', is_empty_land: true })
    expect(mocks.call).toHaveBeenCalledWith('frappe.client.get_list', expect.objectContaining({ filters: { name: 'LAND', is_active: 1 } }))
  })

  it('preserves saved linked land location and keeps layout attachment editable after confirmation', async () => {
    Object.assign(mocks.resource.doc, { project: 'P1', developer: 'DEV', is_empty_land: 1, unit_layout: '/private/files/layout.pdf' })
    mocks.resource.originalDoc = { ...mocks.resource.doc }
    const host = mount(RealEstateForm, { recordId: 'UNIT' }); await settle()
    expect(input(host, 'project')).not.toBeNull()
    expect(host.querySelector('[data-name="unit_layout"] a')).not.toBeNull()
  })

  it('renders a read-only Unit without permitting uploads or edits', async () => {
    mocks.canWrite = false
    const host = mount(RealEstateForm, { recordId: 'UNIT' }); await settle()
    expect(button(host, 'Save').disabled).toBe(true)
    expect(input(host, 'is_empty_land').disabled).toBe(true)
    expect(host.querySelector('[data-name="building_design"] .cursor-pointer')).toBeNull()
  })
})
