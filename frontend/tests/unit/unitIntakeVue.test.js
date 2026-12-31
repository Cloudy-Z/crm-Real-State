/* eslint-disable vue/one-component-per-file, vue/require-prop-types, vue/no-reserved-component-names -- Isolated test doubles exercise actual FieldLayout/Field and app-global controls. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, defineComponent, h, nextTick, reactive, ref } from 'vue'
import FieldLayout from '../../src/components/FieldLayout/FieldLayout.vue'
import FieldLayoutDialog from '../../src/components/Modals/FieldLayoutDialog.vue'
import RealEstateForm from '../../src/pages/RealEstateForm.vue'
import { createUnitTypeSettings, ownerIntakePayload, unitFormTabs, unitLayoutPolicy, unitPolicyValidation } from '../../src/utils/unitIntake'
import { findMissingMandatory } from '../../src/utils/fieldTransforms'
import { realEstateEntityByDoctype } from '../../src/utils/realEstate'

const mocks = vi.hoisted(() => ({ call: vi.fn(), save: vi.fn(), insert: vi.fn(), reload: vi.fn(), canWrite: true, resource: null, layout: null, route: null, manager: false, user: {}, openPanel: vi.fn() }))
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
vi.mock('../../src/stores/users', () => ({ usersStore: () => ({ users: { data: { crmUsers: [] } }, getUser: () => mocks.user, isManager: () => mocks.manager }) }))
vi.mock('../../src/stores/meta', () => ({ getMeta: () => ({ doctypesMeta: {}, getFormattedPercent: (fn, doc) => doc[fn], getFormattedFloat: (fn, doc) => doc[fn], getFormattedCurrency: (fn, doc) => doc[fn] }) }))
vi.mock('../../src/data/document', () => ({ useDocument: () => ({
  document: mocks.resource,
  permissions: { data: { permissions: { write: mocks.canWrite, delete: false } } },
  error: ref(null),
  checkMandatory: doc => findMissingMandatory(mocks.layout.flatMap(tab => tab.sections.flatMap(section => section.columns.flatMap(column => column.fields))), doc, { propertyOverrides: mocks.resource.fieldPolicyOverrides }).length > 0,
  triggerOnBeforeCreate: vi.fn(), triggerOnValidate: vi.fn(), triggerOnRender: vi.fn(),
  triggerOnChange: async (key, value) => { mocks.resource.doc[key] = value }, triggerButton: vi.fn(), triggerOnRowAdd: vi.fn(), triggerOnRowRemove: vi.fn(),
}) }))
vi.mock('vue-router', () => ({ useRoute: () => mocks.route, useRouter: () => ({ replace: mocks.replace, push: vi.fn() }) }))
vi.mock('../../src/utils/realEstateControlPanel', () => ({ openRealEstateControlPanel: mocks.openPanel }))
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

const schema = (fields = {}, rows = [type], revision = 'r1') => ({ revision, fields, type_settings: rows })
const type = { name: 'LAND', unit_category: 'CAT', is_active: 1, is_land: 1, can_exist_outside_compound: 1, room_counts_applicable: 0 }
const field = (fieldname, fieldtype = 'Data', extra = {}) => ({ fieldname, fieldtype, label: fieldname, ...extra })
const layout = () => [{ name: 'unit', sections: [
  { name: 'core', columns: [
    { name: 'location', fields: [field('unit_category'), field('physical_unit_type'), field('owner_lead', 'Link', { options: 'CRM Lead' }), field('inventory_type'), field('developer', 'Link', { reqd: 1, options: 'Property Developer' }), field('project', 'Link', { reqd: 1, options: 'Real Estate Project' }), field('finishing_type'), field('unit_number')] },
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
const choice = (host, key, value = '1') => host.querySelector(`[data-name="${key}"] [data-choice-value="${value}"]`)
const fieldControl = (host, key) => input(host, key) || host.querySelector(`[data-name="${key}"] button[data-choice-option]`)
const button = (host, label) => [...host.querySelectorAll('button')].find(node => node.textContent === label)
beforeEach(() => {
  mocks.call.mockReset(); mocks.save.mockReset(); mocks.insert.mockReset(); mocks.reload.mockReset()
  mocks.replace = vi.fn()
  mocks.canWrite = true; mocks.manager = false; mocks.user = {}; mocks.openPanel.mockReset(); mocks.layout = layout()
  mocks.route = { meta: { realEstate: realEstateEntityByDoctype('Real Estate Unit') }, query: {} }
  mocks.resource = reactive({ doc: { name: 'UNIT', physical_unit_type: 'LAND', unit_category: 'CAT', owner_lead: 'OWNER', inventory_type: 'Resale', listing_purpose: 'For Sale', is_empty_land: 0, project: '', developer: '', bedrooms: 3, bua: 100, fast_selling: 1, land_area: 200 }, originalDoc: {}, fieldPropertyOverrides: {}, fieldPolicyOverrides: {}, save: { loading: false, submit: mocks.save }, reload: mocks.reload })
  mocks.resource.originalDoc = { ...mocks.resource.doc }
  mocks.call.mockImplementation(async method => method === 'real_estate_crm_customs.form_policy.get_form_schema' ? schema() : method.endsWith('get_requirement_choice_options') ? { categories: [], types: [], destinations: [], developers: [], projects: [] } : {})
})
afterEach(() => { for (const { app, host } of mounted.splice(0)) { app.unmount(); host.remove() } })

describe('actual Unit FieldLayout and Field rendering', () => {
  it('renders three desktop columns, mobile stacking, explicit land choice, and no raw evidence uploads', async () => {
    const doc = reactive({ name: 'UNIT', physical_unit_type: 'LAND', unit_category: 'CAT', is_empty_land: 0 })
    const host = mount(defineComponent({ setup: () => () => h(FieldLayout, { tabs: unitFormTabs(mocks.layout, doc, { typeSettings: type }), data: doc, doctype: 'Real Estate Unit', context: {} }) }))
    expect(host.querySelector('.columns').classList.contains('lg:grid-cols-3')).toBe(true)
    expect(host.querySelector('.columns').classList.contains('grid-cols-1')).toBe(true)
    expect(input(host, 'bedrooms')).toBeNull()
    expect(input(host, 'project')).toBeNull()
    expect(input(host, 'bua')).not.toBeNull()
    expect(host.textContent).toContain('I confirm this is empty land')
    choice(host, 'is_empty_land').click(); await settle()
    expect(doc.is_empty_land).toBe(1)
    expect(input(host, 'bua')).toBeNull()
    expect(host.querySelector('[data-name="unit_layout"]')).toBeNull()
    expect(host.querySelector('[data-name="building_design"]')).toBeNull()
  })

  it('preserves stored evidence without raw duplicate controls and card clicks never submit a form', async () => {
    const doc = reactive({ name: 'UNIT', physical_unit_type: 'LAND', unit_category: 'CAT', is_empty_land: 1, unit_layout: '/private/files/layout.pdf', building_design: '/private/files/design.pdf' })
    const submit = vi.fn()
    const host = mount(defineComponent({ setup: () => () => h('form', { onSubmit: event => { event.preventDefault(); submit() } }, [h(FieldLayout, { tabs: unitFormTabs(mocks.layout, doc, { typeSettings: type }), data: doc, doctype: 'Real Estate Unit', context: {} })]) }))
    expect(host.querySelector('[data-name="unit_layout"]')).toBeNull()
    expect(host.querySelector('[data-name="building_design"]')).toBeNull()
    const card = choice(host, 'is_empty_land', '0')
    expect(card.type).toBe('button')
    card.click(); await settle()
    expect(doc.building_design).toBe('/private/files/design.pdf')
    expect(submit).not.toHaveBeenCalled()
  })
})

describe('Owner Add Property Quick Entry Vue path', () => {
  it('locks current Owner/source, omits availability/uploads, ignores hidden mandatory fields and guards draft payload', async () => {
    const state = createUnitTypeSettings(mocks.call, reactive({ settings: null, pending: false, error: '' }))
    const submit = vi.fn(data => ownerIntakePayload(data, { tabs: mocks.layout, typeSettings: state.current(data) }))
    const host = mount(FieldLayoutDialog, {
      title: 'Add Property', doctype: 'Real Estate Unit', tabs: mocks.layout,
      defaults: { listing_purpose: 'For Sale', unit_number: '1', finishing_type: 'Core & Shell', delivery_date: '2027-01-01', area_uom: 'Sq M', pricing_method: 'Owner Price', destination: 'COAST', owner_lead: 'OWNER', inventory_type: 'Resale', physical_unit_type: 'LAND', unit_category: 'CAT', is_empty_land: 0, bedrooms: 99, project: 'STALE', fast_selling: 1 },
      transformTabs: (tabs, doc) => unitFormTabs(tabs, doc, { ownerIntake: true, typeSettings: state.current(doc) }),
      onChange: doc => state.update(doc), onSubmit: submit, submitLabel: 'Create Unit',
    })
    await settle()
    expect(input(host, 'owner_lead').disabled).toBe(true)
    expect(input(host, 'inventory_type').disabled).toBe(true)
    for (const key of ['status', 'building_design', 'unit_layout', 'bedrooms', 'project']) expect(host.querySelector(`[data-name="${key}"]`), key).toBeNull()
    button(host, 'Create Unit').click(); await settle()
    expect(submit).toHaveBeenCalledOnce()
    expect(submit.mock.results[0].value).toMatchObject({ physical_unit_type: 'LAND', fast_selling: 1 })
    expect(submit.mock.results[0].value).not.toHaveProperty('bedrooms')
    expect(submit.mock.results[0].value).not.toHaveProperty('project')
  })

  it('cannot submit before type dependencies settle', async () => {
    let finish
    mocks.call.mockImplementation(method => method.endsWith('get_form_schema') ? new Promise(resolve => { finish = resolve }) : Promise.resolve({ categories: [], types: [], destinations: [], developers: [], projects: [] }))
    const state = createUnitTypeSettings(mocks.call, reactive({ settings: null, pending: false, error: '' }))
    const submit = vi.fn()
    const host = mount(FieldLayoutDialog, { tabs: mocks.layout, defaults: { physical_unit_type: 'LAND', unit_category: 'CAT' }, transformTabs: (tabs, doc) => unitFormTabs(tabs, doc, { ownerIntake: true, typeSettings: state.current(doc) }), onChange: doc => state.update(doc), onSubmit: submit })
    await nextTick()
    expect(button(host, 'Submit').disabled).toBe(true)
    button(host, 'Submit').click()
    expect(submit).not.toHaveBeenCalled()
    finish(schema()); await settle()
    expect(button(host, 'Submit').disabled).toBe(false)
  })
})

describe('full-page real estate create lifecycle', () => {
  async function openDraft() {
    mocks.route.meta.realEstate = realEstateEntityByDoctype('Property Developer')
    mocks.layout = [{ sections: [{ columns: [{ fields: [field('developer_name')] }] }] }]
    const host = mount(RealEstateForm, { recordId: 'new' })
    await settle()
    Object.assign(mocks.resource.doc, { developer_name: 'River', name: 'STALE', doctype: 'Other' })
    return host
  }

  it('locks before the insert and blocks a blind retry after a lost response', async () => {
    const host = await openDraft()
    let reject
    mocks.insert.mockImplementation(() => new Promise((_, fail) => { reject = fail }))
    const submit = button(host, 'Create')
    submit.click(); submit.click(); await settle()
    expect(mocks.insert).toHaveBeenCalledOnce()
    expect(mocks.insert.mock.calls[0][0].doc).toMatchObject({ doctype: 'Property Developer', developer_name: 'River' })
    expect(mocks.insert.mock.calls[0][0].doc).not.toHaveProperty('name')
    reject(new Error('Connection lost')); await settle()
    expect(host.textContent).toContain('Save not confirmed')
    expect(submit.disabled).toBe(true)
    submit.click(); await settle()
    expect(mocks.insert).toHaveBeenCalledOnce()
    expect(mocks.replace).not.toHaveBeenCalled()
  })

  it('permits correction of a confirmed rejection but never reinserts after a failed redirect', async () => {
    const host = await openDraft()
    mocks.insert.mockRejectedValueOnce({ exc_type: 'ValidationError', messages: ['Change the name'] })
      .mockResolvedValueOnce({ name: 'DEV-1' })
    mocks.replace.mockResolvedValueOnce(new Error('Navigation aborted'))
    const submit = button(host, 'Create')
    submit.click(); await settle()
    expect(host.textContent).toContain('Change the name')
    expect(submit.disabled).toBe(false)
    mocks.resource.doc.developer_name = 'River East'
    submit.click(); await settle()
    expect(host.textContent).toContain('Document saved')
    expect(mocks.replace).toHaveBeenCalledWith(expect.objectContaining({ params: { recordId: 'DEV-1' } }))
    expect(submit.disabled).toBe(true)
    submit.click(); await settle()
    expect(mocks.insert).toHaveBeenCalledTimes(2)
  })
})

describe('generic Unit Vue path', () => {
  it('uses verified type settings, prevents Owner clearing, preserves saved hidden history in save parameters', async () => {
    const host = mount(RealEstateForm, { recordId: 'UNIT' })
    await settle()
    expect(input(host, 'owner_lead').disabled).toBe(true)
    expect(input(host, 'bedrooms')).toBeNull()
    choice(host, 'is_empty_land').click(); await settle()
    expect(input(host, 'bua')).toBeNull()
    mocks.resource.doc.bedrooms = 99; mocks.resource.doc.bua = 999; mocks.resource.doc.owner_lead = ''
    button(host, 'Save').click(); await settle()
    expect(mocks.save).toHaveBeenCalledOnce()
    const params = { fieldname: { ...mocks.resource.doc } }
    mocks.save.mock.calls[0][1].beforeSubmit(params)
    expect(params.fieldname).toMatchObject({ bedrooms: 3, bua: 100, owner_lead: 'OWNER', is_empty_land: 1 })
    expect(mocks.call).toHaveBeenCalledWith('real_estate_crm_customs.form_policy.get_form_schema', { context: 'Unit', unit_types: ['LAND'], unit_categories: ['CAT'], inventory_type: 'Resale' })
  })

  it('preserves saved linked land location and stores historical layout without duplicate raw attachment controls', async () => {
    Object.assign(mocks.resource.doc, { project: 'P1', developer: 'DEV', is_empty_land: 1, unit_layout: '/private/files/layout.pdf' })
    mocks.resource.originalDoc = { ...mocks.resource.doc }
    const host = mount(RealEstateForm, { recordId: 'UNIT' }); await settle()
    expect(fieldControl(host, 'project')).not.toBeNull()
    expect(host.querySelector('[data-name="unit_layout"]')).toBeNull()
    expect(mocks.resource.doc.unit_layout).toBe('/private/files/layout.pdf')
  })

  it('renders a read-only Unit without permitting uploads or edits', async () => {
    mocks.canWrite = false
    const host = mount(RealEstateForm, { recordId: 'UNIT' }); await settle()
    expect(button(host, 'Save').disabled).toBe(true)
    expect(choice(host, 'is_empty_land').disabled).toBe(true)
    expect(host.querySelector('[data-name="building_design"] .cursor-pointer')).toBeNull()
  })
})

describe('live schema in actual Frappe field controls', () => {
  it('renames and reorders fields in real columns, removes Hidden from DOM and locks Read Only against Form Scripts', async () => {
    const normal = { ...type, is_land: 0, can_exist_outside_compound: 1, room_counts_applicable: 1 }
    const fields = { bedrooms: { mode: 'Hidden' }, land_area: { mode: 'Required', label: 'Plot size', column: 1, position: 5 }, bua: { mode: 'Read Only', label: 'Measured size' }, fast_selling: { mode: 'Hidden' } }
    mocks.call.mockImplementation(async method => method.endsWith('get_form_schema') ? schema(fields, [normal]) : {})
    mocks.resource.fieldPropertyOverrides = { bedrooms: { hidden: false, reqd: true }, bua: { read_only: false }, fast_selling: { hidden: false } }
    const host = mount(RealEstateForm, { recordId: 'UNIT' }); await settle()
    expect(input(host, 'bedrooms')).toBeNull()
    expect(host.querySelector('[data-name="fast_selling"]')).toBeNull()
    expect(host.textContent).toContain('Plot size')
    expect(host.textContent).toContain('Measured size')
    expect(input(host, 'bua').disabled).toBe(true)
    expect(host.querySelector('[data-name="location"] [data-name="land_area"]')).not.toBeNull()
    mocks.resource.doc.bua = 999; mocks.resource.doc.bedrooms = 999
    button(host, 'Save').click(); await settle()
    const params = { fieldname: { ...mocks.resource.doc } }
    mocks.save.mock.calls[0][1].beforeSubmit(params)
    expect(params.fieldname).toMatchObject({ bua: 100, bedrooms: 3 })
  })

  it('shows schema failure and retry without losing values or permitting Save', async () => {
    mocks.call.mockRejectedValueOnce(new Error('PermissionError'))
    const host = mount(RealEstateForm, { recordId: 'UNIT' }); await settle()
    expect(button(host, 'Save').disabled).toBe(true)
    expect(host.textContent).toContain('your entered values are preserved')
    expect(mocks.resource.doc.land_area).toBe(200)
    button(host, 'Retry form settings').click(); await settle()
    expect(button(host, 'Save').disabled).toBe(false)
    expect(mocks.resource.doc.land_area).toBe(200)
    expect(input(host, 'bedrooms')).toBeNull()
  })

  it('reveals only draft classification then location then property details and excludes omitted mandatory uploads', async () => {
    const normal = { ...type, is_land: 0, can_exist_outside_compound: 1, room_counts_applicable: 1 }
    mocks.call.mockImplementation(async (method, args) => method.endsWith('get_form_schema') ? schema({}, args.unit_types.length ? [normal] : []) : {})
    mocks.layout[0].sections[1].columns[0].fields.find(item => item.fieldname === 'building_design').reqd = 1
    const host = mount(RealEstateForm, { recordId: 'new' }); await settle()
    expect(input(host, 'unit_category')).not.toBeNull()
    expect(input(host, 'physical_unit_type')).toBeNull()
    expect(input(host, 'unit_number')).toBeNull()
    Object.assign(mocks.resource.doc, { unit_category: 'CAT', physical_unit_type: 'LAND' }); await settle()
    expect(input(host, 'physical_unit_type')).not.toBeNull()
    expect(input(host, 'unit_number')).toBeNull()
    Object.assign(mocks.resource.doc, { destination: 'COAST', unit_number: 'C1', listing_purpose: 'For Sale', finishing_type: 'Core & Shell', delivery_date: '2027-01-01' }); await settle()
    expect(input(host, 'unit_number')).not.toBeNull()
    expect(host.querySelector('[data-name="building_design"]')).toBeNull()
    expect(mocks.resource.fieldPolicyOverrides.building_design).toMatchObject({ hidden: 1, reqd: 0 })
    button(host, 'Create').click(); await settle()
    expect(mocks.insert).toHaveBeenCalledOnce()
    expect(mocks.insert.mock.calls[0][0].doc).not.toHaveProperty('building_design')
  })

  it('validates required dimensions and confirmed room zero before actual Unit save', async () => {
    const normal = { ...type, is_land: 0, can_exist_outside_compound: 1, room_counts_applicable: 1 }
    mocks.call.mockImplementation(async method => method.endsWith('get_form_schema') ? schema({ bedrooms: { mode: 'Required', label: 'Sleeping rooms' }, land_area: { mode: 'Required', label: 'Plot area' } }, [normal]) : {})
    const host = mount(RealEstateForm, { recordId: 'UNIT' }); await settle()
    mocks.resource.doc.bedrooms = 0; mocks.resource.doc.land_area = 0
    button(host, 'Save').click(); await settle()
    expect(mocks.save).not.toHaveBeenCalled()
    expect(host.textContent).toContain('Plot area: enter a positive number')
    expect(host.textContent).toContain('Sleeping rooms: confirm the room counts')
    mocks.resource.doc.room_counts_confirmed = 1; mocks.resource.doc.land_area = 100
    button(host, 'Save').click(); await settle()
    expect(mocks.save).toHaveBeenCalledOnce()
  })

  it('uses Owner schema in the dialog, retry blocks submit and Hidden overrides required prop without leaking payload', async () => {
    const normal = { ...type, is_land: 0, can_exist_outside_compound: 1, room_counts_applicable: 1 }
    mocks.call.mockRejectedValueOnce(new Error('Unavailable')).mockResolvedValue(schema({ bedrooms: { mode: 'Hidden' }, bua: { mode: 'Required', label: 'Built area' } }, [normal]))
    const loader = createUnitTypeSettings(mocks.call, reactive({}), { context: 'Owner', inventoryType: 'Resale' })
    const options = doc => ({ ownerIntake: true, isNew: true, progressive: true, typeSettings: loader.current(doc), schema: loader.schema(doc) })
    const submit = vi.fn(data => { const failures = unitPolicyValidation(mocks.layout, data, options(data)); if (failures.length) throw new Error(failures.join('; ')); return ownerIntakePayload(data, { tabs: mocks.layout, ...options(data) }) })
    const host = mount(FieldLayoutDialog, {
      doctype: 'Real Estate Unit', tabs: mocks.layout, required: ['bedrooms'],
      defaults: { listing_purpose: 'For Sale', owner_lead: 'OWNER', inventory_type: 'Resale', unit_category: 'CAT', physical_unit_type: 'LAND', destination: 'COAST', unit_number: 'C2', finishing_type: 'Core & Shell', bua: 100, bedrooms: 999 },
      transformTabs: (tabs, doc) => unitFormTabs(tabs, doc, options(doc)), getFieldPolicy: (tabs, doc) => unitLayoutPolicy(tabs, doc, options(doc)),
      dependencyState: loader.state, onChange: doc => loader.update(doc), onRetry: doc => loader.retry(doc), onSubmit: submit,
    })
    await settle()
    expect(button(host, 'Submit').disabled).toBe(true)
    button(host, 'Retry form settings').click(); await settle()
    expect(button(host, 'Submit').disabled).toBe(false)
    expect(input(host, 'bedrooms')).toBeNull()
    expect(host.textContent).toContain('Built area')
    button(host, 'Submit').click(); await settle()
    expect(submit).toHaveBeenCalledOnce()
    expect(submit.mock.results[0].value).not.toHaveProperty('bedrooms')
    expect(submit.mock.results[0].value.bua).toBe(100)
    expect(mocks.call).toHaveBeenCalledWith('real_estate_crm_customs.form_policy.get_form_schema', { context: 'Owner', unit_types: ['LAND'], unit_categories: ['CAT'], inventory_type: 'Resale' })
  })

  it('adds a saved Unit Type shortcut for managers/Administrator only and never a draft or Unit shortcut', async () => {
    mocks.route.meta.realEstate = realEstateEntityByDoctype('Real Estate Unit Type')
    mocks.manager = true
    const host = mount(RealEstateForm, { recordId: 'TYPE' }); await settle()
    const shortcut = button(host, 'Configure popup fields')
    expect(shortcut.type).toBe('button')
    shortcut.click(); expect(mocks.openPanel).toHaveBeenCalledWith('UNIT')
    mocks.manager = false; mocks.user = { name: 'Administrator' }
    const admin = mount(RealEstateForm, { recordId: 'TYPE' }); await settle()
    expect(button(admin, 'Configure popup fields')).toBeDefined()
    mocks.user = {}
    const agent = mount(RealEstateForm, { recordId: 'TYPE' }); await settle()
    expect(button(agent, 'Configure popup fields')).toBeUndefined()
    mocks.manager = true
    const draft = mount(RealEstateForm, { recordId: 'new' }); await settle()
    expect(button(draft, 'Configure popup fields')).toBeUndefined()
    mocks.route.meta.realEstate = realEstateEntityByDoctype('Real Estate Unit')
    const unit = mount(RealEstateForm, { recordId: 'UNIT' }); await settle()
    expect(button(unit, 'Configure popup fields')).toBeUndefined()
  })
})

describe('rapid schema changes in the Unit page', () => {
  it('blocks Save immediately on inventory source change and ignores the late old policy', async () => {
    const flights = []
    const normal = { ...type, is_land: 0, can_exist_outside_compound: 1, room_counts_applicable: 1 }
    mocks.call.mockImplementation(method => method.endsWith('get_form_schema') ? new Promise(resolve => flights.push(resolve)) : Promise.resolve({}))
    const host = mount(RealEstateForm, { recordId: 'UNIT' }); await nextTick()
    expect(button(host, 'Save').disabled).toBe(true)
    mocks.resource.doc.inventory_type = 'Primary'; await nextTick()
    expect(flights).toHaveLength(2)
    flights[1](schema({ bedrooms: { mode: 'Hidden' } }, [normal], 'primary')); await settle()
    expect(button(host, 'Save').disabled).toBe(false)
    expect(input(host, 'bedrooms')).toBeNull()
    flights[0](schema({ bedrooms: { mode: 'Required' } }, [normal], 'resale')); await settle()
    expect(input(host, 'bedrooms')).toBeNull()
    expect(button(host, 'Save').disabled).toBe(false)
  })
})
