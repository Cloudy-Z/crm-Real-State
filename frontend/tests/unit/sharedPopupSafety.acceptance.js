/* eslint-disable vue/one-component-per-file, vue/require-prop-types, vue/no-reserved-component-names, vue/no-mutating-props -- Visual controls are isolated; document caching, hooks, resources and RPC stay real. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, defineComponent, h, nextTick, ref } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { setConfig } from '../../node_modules/frappe-ui/src/utils/config'
import CreateDocumentModal from '../../src/components/Modals/CreateDocumentModal.vue'
import DoctypeModal from '../../src/components/Modals/DoctypeModal.vue'
import LeadModal from '../../src/components/Modals/LeadModal.vue'
import GlobalModals from '../../src/components/Modals/GlobalModals.vue'
import CallLogDetailModal from '../../src/components/Modals/CallLogDetailModal.vue'
import { useDoctypeModal } from '../../src/composables/doctypeModal'
import Grid from '../../src/components/Controls/Grid.vue'
import { useDocument } from '../../src/data/document'
import {
  createDocument, createDocumentCallback, createDocumentData,
  createDocumentDoctype, showCreateDocumentModal,
} from '../../src/composables/document'
import { newDocumentPayload, popupErrorMessage, usePopupSubmission } from '../../src/utils/popupSubmission'

const mocks = vi.hoisted(() => ({ beforeCreate: vi.fn(), render: vi.fn(), fetcher: vi.fn(), push: vi.fn(), capture: vi.fn(), onboarding: vi.fn(), toastError: vi.fn(), statuses: null, layouts: null }))

vi.mock('frappe-ui', async () => {
  const { createResource } = await import('../../node_modules/frappe-ui/src/resources/resources')
  const { createDocumentResource } = await import('../../node_modules/frappe-ui/src/resources/documentResource')
  const { default: call } = await import('../../node_modules/frappe-ui/src/utils/call')
  const { defineComponent, h } = await import('vue')
  const empty = defineComponent({ setup: () => () => h('span') })
  return {
    FeatherIcon: empty, Dropdown: empty, Avatar: empty,
    createResource, createDocumentResource, call,
    toast: { success: vi.fn(), error: mocks.toastError },
    ErrorMessage: defineComponent({ props: ['message'], setup: (props, { attrs }) => () => h('p', attrs, props.message) }),
    FormControl: empty, Checkbox: empty, TimePicker: empty, DateTimePicker: empty, DatePicker: empty, Tooltip: empty, Combobox: empty,
    dayjs: () => ({ format: () => '' }),
  }
})
vi.mock('frappe-ui/frappe', () => ({ useTelemetry: () => ({ capture: mocks.capture }), useOnboarding: () => ({ updateOnboardingStep: mocks.onboarding }) }))
vi.mock('../../src/utils/callLog', () => ({ getCallLogDetail: (key, data) => ['type', 'creation', 'duration', 'caller', 'receiver', 'status'].includes(key) ? { label: key } : data[key] }))
vi.mock('../../src/components/FadedScrollableDiv.vue', () => ({ default: { template: '<div />' } }))
vi.mock('../../src/data/script', async () => {
  const { reactive } = await import('vue')
  return { getScript: doctype => ({
    scripts: reactive({ data: [] }),
    setupScript: async document => [{
      _className: doctype.replace(/\s+/g, ''),
      get doc() { return document.doc },
      onBeforeCreate() { return mocks.beforeCreate(this.doc) },
      onCreateLead(...args) { return mocks.callHook(...args) },
      onRender() { return mocks.render(this.doc) },
    }],
  }) }
})
vi.mock('../../src/utils/index.js', () => ({
  runSequentially: async tasks => { for (const task of tasks) await task() },
  parseAssignees: data => data, sanitizeText: value => value, sanitizeHTML: value => value, setupCustomizations: vi.fn(),
  getRandom: () => 'new-child', getFormat: () => '', isTouchScreenDevice: () => false, interpolateTemplate: value => value,
}))
vi.mock('../../src/stores/global', () => ({ globalStore: () => ({ $dialog: vi.fn(), $socket: null }) }))
vi.mock('../../src/stores/users', () => ({ usersStore: () => ({ isManager: () => false, getUser: () => ({ name: 'Agent' }), users: { data: { crmUsers: [] } } }) }))
vi.mock('../../src/stores/session', () => ({ sessionStore: () => ({ user: 'Agent' }) }))
vi.mock('../../src/stores/statuses', () => ({ statusesStore: () => ({
  statusOptions: () => mocks.statuses.value,
  getLeadStatus: status => { if (!status) throw new Error('cold status lookup'); return mocks.statuses.value.find(item => item.value === status) },
}) }))
vi.mock('../../src/composables/settings', () => ({ isMobileView: false }))
vi.mock('vue-router', async importOriginal => ({ ...await importOriginal(), useRouter: () => ({ push: mocks.push }) }))
vi.mock('../../src/components/FieldLayout/FieldLayout.vue', async () => {
  const { defineComponent, h } = await import('vue')
  return { default: defineComponent({ props: ['tabs', 'data', 'doctype'], setup: props => () => h('div', { 'data-layout': props.doctype }, props.tabs.flatMap(tab => tab.sections.flatMap(section => section.columns.flatMap(column => column.fields))).map(field => h('input', {
    'data-field': field.fieldname, value: props.data[field.fieldname] ?? '',
    onInput: event => { props.data[field.fieldname] = event.target.value },
  }))) }) }
})
vi.mock('../../src/components/CustomActions.vue', () => ({ default: { template: '<div />' } }))
vi.mock('../../src/components/Modals/FieldLayoutDialogContainer.vue', () => ({ default: { template: '<div />' } }))
vi.mock('../../src/components/Modals/QuickEntryModal.vue', () => ({ default: { template: '<div />' } }))
vi.mock('../../src/components/Modals/ChangePasswordModal.vue', () => ({ default: { template: '<div />' } }))
vi.mock('../../src/components/Modals/AboutModal.vue', () => ({ default: { template: '<div />' } }))
vi.mock('../../src/components/Controls/GridFieldsEditorModal.vue', () => ({ default: { template: '<div />' } }))
vi.mock('../../src/components/Controls/GridRowFieldsModal.vue', () => ({ default: { template: '<div />' } }))
vi.mock('../../src/components/Controls/GridRowModal.vue', () => ({ default: { template: '<div />' } }))
vi.mock('../../src/components/Controls/Password.vue', () => ({ default: { template: '<div />' } }))
vi.mock('../../src/components/Controls/DurationInput.vue', () => ({ default: { template: '<div />' } }))
vi.mock('../../src/components/Controls/RatingInput.vue', () => ({ default: { template: '<div />' } }))
vi.mock('../../src/components/Controls/AttachControl.vue', () => ({ default: { template: '<div />' } }))
vi.mock('../../src/components/Controls/HtmlControl.vue', () => ({ default: { template: '<div />' } }))
vi.mock('../../src/components/Controls/GeolocationControl.vue', () => ({ default: { template: '<div />' } }))
vi.mock('../../src/components/Controls/TextEditorControl.vue', () => ({ default: { template: '<div />' } }))
vi.mock('../../src/components/Controls/FormattedInput.vue', () => ({ default: { template: '<div />' } }))
vi.mock('../../src/components/Controls/ButtonControl.vue', () => ({ default: { template: '<button type="button" />' }, getButtonTheme: vi.fn(), getButtonVariant: vi.fn() }))
vi.mock('../../src/components/UserAvatar.vue', () => ({ default: { template: '<div />' } }))
vi.mock('../../src/components/Controls/Link.vue', async () => {
  const { defineComponent, h } = await import('vue')
  return { default: defineComponent({ props: ['onCreate'], setup: props => () => h('button', { type: 'button', 'data-link-create': '', onClick: () => props.onCreate('Typed child', vi.fn()) }, 'Quick add') }) }
})
vi.mock('vuedraggable', async () => {
  const { defineComponent, h } = await import('vue')
  return { default: defineComponent({ props: ['modelValue'], setup: (props, { slots }) => () => h('div', props.modelValue.map((element, index) => slots.item({ element, index }))) }) }
})

const layout = (fields = ['first_name', 'annual_revenue', 'email']) => [{ name: 'main', sections: [{ name: 'section', columns: [{ name: 'column', fields: fields.map(field => typeof field === 'string' ? { fieldname: field, label: field, fieldtype: 'Data' } : field) }] }] }]
const mounted = []
let sequence = 0
const target = () => `Popup Safety ${++sequence}`
const flush = async () => { await nextTick(); await new Promise(resolve => setTimeout(resolve, 0)); await nextTick() }
const deferred = () => { let resolve; let reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no }); return { promise, resolve, reject } }
const button = (host, label = 'Create') => [...host.querySelectorAll('button')].find(node => node.textContent === label)
const change = (host, field, value) => { const input = host.querySelector(`[data-field="${field}"]`); input.value = value; input.dispatchEvent(new Event('input', { bubbles: true })) }
const insertCalls = () => mocks.fetcher.mock.calls.filter(([options]) => options.url === 'frappe.client.insert')
const dismiss = (host, path) => {
  if (path === 'X') button(host, 'Close').dispatchEvent(new Event('click'))
  if (path === 'Escape') host.querySelector('[data-dialog]').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
  if (path === 'outside click') host.querySelector('[data-dialog]').click()
}

function mount(component, props = {}) {
  const host = document.createElement('div')
  document.body.append(host)
  const open = ref(true)
  const app = createApp(defineComponent({ setup: () => () => h(component, component === GlobalModals ? props : { ...props, modelValue: open.value, 'onUpdate:modelValue': value => { open.value = value } }) }))
  app.config.globalProperties.__ = globalThis.__
  app.component('Dialog', defineComponent({
    props: ['modelValue', 'disableOutsideClickToClose'], emits: ['update:modelValue'],
    setup: (props, { slots, emit }) => () => props.modelValue ? h('div', {
      'data-dialog': '',
      onKeydown: event => { if (event.key === 'Escape') emit('update:modelValue', false) },
      onClick: event => { if (event.target === event.currentTarget && !props.disableOutsideClickToClose) emit('update:modelValue', false) },
    }, slots.body?.()) : null,
  }))
  app.component('Button', defineComponent({ props: ['label', 'loading', 'disabled'], setup: (props, { attrs }) => () => h('button', { ...attrs, type: 'button', disabled: props.disabled, 'data-loading': String(Boolean(props.loading)) }, props.label || 'Close') }))
  app.component('ErrorMessage', defineComponent({ props: ['message'], setup: (props, { attrs }) => () => h('p', attrs, props.message) }))
  app.mount(host)
  const entry = { app, host, open, unmount() { app.unmount(); host.remove(); mounted.splice(mounted.indexOf(entry), 1) } }
  mounted.push(entry)
  return entry
}

beforeEach(() => {
  for (const mock of [mocks.beforeCreate, mocks.render, mocks.fetcher, mocks.push, mocks.capture, mocks.onboarding, mocks.toastError]) mock.mockReset()
  mocks.callHook = vi.fn()
  mocks.statuses = ref([{ value: 'New', color: 'gray' }])
  mocks.layouts = layout()
  mocks.fetcher.mockImplementation(async options => {
    if (options.url.endsWith('get_fields_layout')) return JSON.parse(JSON.stringify(mocks.layouts))
    if (options.url === 'frappe.desk.form.load.getdoctype') return { docs: [{ name: options.params.doctype, fields: [], title_field: 'first_name' }], user_settings: '{}' }
    if (options.url === 'frappe.client.get') return { name: options.params.name, doctype: options.params.doctype, first_name: 'Existing' }
    if (options.url === 'frappe.client.insert') return { ...options.params.doc, name: 'SAVED' }
    if (options.url === 'frappe.client.set_value') return { ...options.params.fieldname, doctype: options.params.doctype, name: options.params.name }
    return {}
  })
  setConfig('resourceFetcher', mocks.fetcher)
  vi.stubGlobal('fetch', vi.fn(async (_url, options) => new Response(JSON.stringify({ message: { ...JSON.parse(options.body).doc, name: 'SAVED' } }), { status: 200 })))
  showCreateDocumentModal.value = false
  createDocumentCallback.value = null
  createDocumentData.value = {}
  createDocumentDoctype.value = ''
})
afterEach(() => { for (const entry of [...mounted]) entry.unmount(); vi.unstubAllGlobals() })

describe('Call Log popup submission', () => {
  async function openCall() {
    const log = { id: 'SID', name: target(), type: 'Incoming', creation: '', duration: 10, status: 'Completed', caller: null, receiver: null }
    const modal = mount(CallLogDetailModal, { callLog: { data: log } })
    await flush()
    return { ...modal, log, create: button(modal.host, 'Create Lead') }
  }
  it('stops on an explicit asynchronous false from the actual Form Script hook', async () => {
    const modal = await openCall()
    mocks.callHook.mockResolvedValue(false)
    modal.create.click(); await flush()
    expect(mocks.callHook).toHaveBeenCalledOnce()
    expect(fetch).not.toHaveBeenCalled()
    expect(modal.open.value).toBe(true)
    expect(modal.create.disabled).toBe(false)
  })
  it('locks dismissal during creation and preserves a confirmed link on failed navigation', async () => {
    const modal = await openCall()
    const reply = deferred()
    fetch.mockImplementationOnce(() => reply.promise)
    mocks.push.mockRejectedValueOnce(new Error('Route unavailable'))
    modal.create.click(); modal.create.click(); await flush()
    expect(fetch).toHaveBeenCalledOnce()
    dismiss(modal.host, 'Escape'); await flush()
    expect(modal.open.value).toBe(true)
    reply.resolve(new Response(JSON.stringify({ message: 'LEAD-1' }))); await flush()
    expect(modal.log._lead).toBe('LEAD-1')
    expect(mocks.toastError).toHaveBeenCalledWith(expect.stringContaining('is linked'))
    expect(mocks.push).toHaveBeenCalledOnce()
  })
  it('handles a failed post-save Note association without retrying the saved document', async () => {
    const modal = useDoctypeModal()
    const afterInsert = vi.fn().mockRejectedValue(new Error('Link failed'))
    modal.showModal({ doctype: 'FCRM Note', callbacks: { afterInsert } })
    await modal.triggerCallback('afterInsert', { name: 'NOTE-1' })
    expect(afterInsert).toHaveBeenCalledOnce()
    expect(mocks.toastError).toHaveBeenCalledWith(expect.stringContaining('Document saved'))
    modal.show.value = false
  })
})

describe('shared submission contract', () => {
  it('refuses blank/non-string targets and preserves prompt and child metadata without parent identity', () => {
    expect(() => newDocumentPayload('  ', {})).toThrow('Select a document type')
    expect(() => newDocumentPayload(null, {})).toThrow('Select a document type')
    const child = { name: 'ROW', doctype: 'Child', parentfield: 'rows', parenttype: 'Target', idx: 1 }
    const data = { name: 'OLD', doctype: null, owner: 'OLD', modified: 'OLD', __newname: 'Prompt', rows: [child], party_type: 'Owner' }
    const result = newDocumentPayload(' Target ', data)
    expect(result).toEqual({ doctype: 'Target', __newname: 'Prompt', rows: [child], party_type: 'Owner' })
    result.rows[0].name = 'changed'
    expect(data.rows[0].name).toBe('ROW')
  })
  it('normalizes Error, wrapped RPC, MandatoryError and unknown shapes', () => {
    expect(popupErrorMessage(new Error('Hook blocked'), 'fallback')).toBe('Hook blocked')
    expect(popupErrorMessage({ error: { messages: ['Denied'] } }, 'fallback')).toBe('Denied')
    expect(popupErrorMessage({ exc_type: 'MandatoryError', messages: ['Value missing: Email'] }, 'fallback')).toBe('Mandatory field error: Email')
    expect(popupErrorMessage({ messages: [null, {}] }, 'fallback')).toBe('fallback')
  })
  it('locks before hooks, unlocks failure, and prevents retry after a saved follow-up fails', async () => {
    const state = usePopupSubmission('Save failed')
    const pending = deferred()
    const save = vi.fn(() => pending.promise)
    const followup = vi.fn(async () => { throw new Error('Refresh failed') })
    const first = state.submit(save, followup)
    await state.submit(save, followup)
    expect(save).toHaveBeenCalledOnce()
    expect(state.loading.value).toBe(true)
    pending.resolve({ name: 'SAVED' }); await first
    expect(state.loading.value).toBe(false)
    expect(state.saved.value).toBe(true)
    expect(state.error.value).toContain('Document saved, but a follow-up failed')
    await state.submit(save, followup)
    expect(save).toHaveBeenCalledOnce()
  })
})

describe('actual CreateDocumentModal with cached document and RPC', () => {
  it('starts a fresh draft when the same instance is closed and reopened', async () => {
    const doctype = target()
    const defaults = { first_name: 'Default' }
    const modal = mount(CreateDocumentModal, { doctype, data: defaults })
    await flush()
    change(modal.host, 'first_name', 'Canceled edit')
    const { document: cached } = useDocument(doctype)
    cached.doc.name = 'STALE'
    modal.open.value = false; await flush()
    modal.open.value = true; await flush()
    expect(cached.doc).toEqual({ first_name: 'Default', doctype, __newDocument: true })
    expect(defaults.first_name).toBe('Default')
  })
  it('resets canceled drafts and identity, keeps explicit Owner defaults and child metadata, and lets target win after hooks', async () => {
    const doctype = target()
    const first = mount(CreateDocumentModal, { doctype, data: { first_name: 'Initial', name: 'STALE', doctype: null } })
    await flush()
    const { document: cached } = useDocument(doctype)
    expect(cached.doc.name).toBeUndefined()
    cached.doc.email = 'prior@example.com'
    first.unmount()
    const child = { name: 'ROW', doctype: 'Child', parentfield: 'rows', idx: 1 }
    const callback = vi.fn()
    const second = mount(CreateDocumentModal, { doctype, data: { first_name: 'Owner', party_type: 'Owner', rows: [child] }, onCallback: callback })
    await flush()
    expect(cached.doc.email).toBeUndefined()
    mocks.beforeCreate.mockImplementation(doc => { doc.doctype = null; doc.name = 'HOOK-STALE'; doc.first_name = 'Script value' })
    button(second.host).click(); await flush()
    const sent = JSON.parse(fetch.mock.calls[0][1].body).doc
    expect(sent).toEqual({ doctype, first_name: 'Script value', party_type: 'Owner', rows: [child] })
    expect(callback).toHaveBeenCalledOnce()
    expect(second.open.value).toBe(false)
  })
  it('retains input and releases loading after hook and server errors, then retries exactly once', async () => {
    const modal = mount(CreateDocumentModal, { doctype: target(), data: { first_name: 'Draft' } })
    await flush()
    mocks.beforeCreate.mockRejectedValueOnce(new Error('Script validation failed'))
    button(modal.host).click(); await flush()
    expect(fetch).not.toHaveBeenCalled()
    expect(modal.host.querySelector('[role="alert"]').textContent).toContain('Script validation failed')
    expect(button(modal.host).dataset.loading).toBe('false')
    fetch.mockResolvedValueOnce(new Response(JSON.stringify({ exc_type: 'MandatoryError', _server_messages: JSON.stringify([JSON.stringify({ message: 'Value missing: Email' })]) }), { status: 417 }))
    button(modal.host).click(); await flush()
    expect(modal.open.value).toBe(true)
    expect(modal.host.querySelector('[data-field="first_name"]').value).toBe('Draft')
    expect(modal.host.textContent).toContain('Mandatory field error: Email')
    change(modal.host, 'email', 'new@example.com')
    button(modal.host).click(); await flush()
    expect(fetch).toHaveBeenCalledTimes(2)
    expect(modal.open.value).toBe(false)
  })
  it('guards two clicks while beforeCreate is pending and never sticks loading', async () => {
    const pending = deferred()
    mocks.beforeCreate.mockReturnValue(pending.promise)
    const modal = mount(CreateDocumentModal, { doctype: target(), data: { first_name: 'Draft' } })
    await flush()
    button(modal.host).click(); button(modal.host).click(); await nextTick()
    expect(mocks.beforeCreate).toHaveBeenCalledOnce()
    expect(button(modal.host).dataset.loading).toBe('true')
    pending.reject(new Error('Blocked')); await flush()
    expect(fetch).not.toHaveBeenCalled()
    expect(button(modal.host).disabled).toBe(false)
  })
  it('shows a blank-target error without requesting metadata or insert', async () => {
    const modal = mount(CreateDocumentModal, { doctype: '   ' })
    await flush()
    expect(mocks.fetcher).not.toHaveBeenCalled()
    expect(fetch).not.toHaveBeenCalled()
    expect(modal.host.textContent).toContain('Select a document type')
  })
  it('seeds late title metadata without overwriting a user edit', async () => {
    const pending = deferred()
    const original = mocks.fetcher.getMockImplementation()
    mocks.fetcher.mockImplementation(options => options.url === 'frappe.desk.form.load.getdoctype' ? pending.promise : original(options))
    const doctype = target()
    const modal = mount(CreateDocumentModal, { doctype, data: 'Link search' })
    await flush()
    change(modal.host, 'first_name', 'User edit')
    pending.resolve({ docs: [{ name: doctype, title_field: 'first_name', fields: [] }], user_settings: '{}' }); await flush()
    expect(modal.host.querySelector('[data-field="first_name"]').value).toBe('User edit')
  })
})

describe('actual DoctypeModal resource path', () => {
  it('does not turn a stale new-doc name into edit mode and shows loading during the hook', async () => {
    const doctype = target()
    const { document: cached } = useDocument(doctype)
    cached.doc = { name: 'OLD', doctype: 'Wrong', first_name: 'Old' }
    const pending = deferred()
    mocks.beforeCreate.mockReturnValue(pending.promise)
    const afterInsert = vi.fn()
    const modal = mount(DoctypeModal, { doctype, defaults: { first_name: 'New', rows: [{ name: 'ROW', doctype: 'Child' }] }, onAfterInsert: afterInsert })
    await flush()
    expect(button(modal.host)).toBeTruthy()
    expect(cached.doc.name).toBeUndefined()
    button(modal.host).click(); button(modal.host).click(); await nextTick()
    expect(button(modal.host).dataset.loading).toBe('true')
    expect(mocks.beforeCreate).toHaveBeenCalledOnce()
    pending.resolve(); await flush()
    expect(insertCalls()).toHaveLength(1)
    expect(insertCalls()[0][0].params.doc).toMatchObject({ doctype, first_name: 'New', rows: [{ name: 'ROW', doctype: 'Child' }] })
    expect(afterInsert).toHaveBeenCalledOnce()
    expect(modal.open.value).toBe(false)
  })
  it('catches real resource rejection and retains draft for correction and retry', async () => {
    const original = mocks.fetcher.getMockImplementation()
    let failed = false
    mocks.fetcher.mockImplementation(options => {
      if (options.url === 'frappe.client.insert' && !failed) { failed = true; return Promise.reject({ exc_type: 'MandatoryError', messages: ['Value missing: Email'] }) }
      return original(options)
    })
    const modal = mount(DoctypeModal, { doctype: target(), defaults: { first_name: 'Draft' } })
    await flush(); button(modal.host).click(); await flush()
    expect(modal.open.value).toBe(true)
    expect(modal.host.textContent).toContain('Mandatory field error: Email')
    expect(button(modal.host).dataset.loading).toBe('false')
    expect(modal.host.querySelector('[data-field="first_name"]').value).toBe('Draft')
    change(modal.host, 'email', 'fix@example.com'); button(modal.host).click(); await flush()
    expect(insertCalls()).toHaveLength(2)
    expect(modal.open.value).toBe(false)
  })
  it('awaits update, retains failed edits, and never sends insert for an existing doc', async () => {
    const original = mocks.fetcher.getMockImplementation()
    let failed = false
    mocks.fetcher.mockImplementation(options => {
      if (options.url === 'frappe.client.set_value' && !failed) { failed = true; return Promise.reject(new Error('Update denied')) }
      return original(options)
    })
    const modal = mount(DoctypeModal, { doctype: target(), docname: 'EXISTING' })
    await flush(); change(modal.host, 'first_name', 'Edited')
    button(modal.host, 'Update').click(); await flush()
    expect(modal.open.value).toBe(true)
    expect(modal.host.textContent).toContain('Update denied')
    expect(modal.host.querySelector('[data-field="first_name"]').value).toBe('Edited')
    button(modal.host, 'Update').click(); await flush()
    expect(insertCalls()).toHaveLength(0)
    expect(modal.open.value).toBe(false)
  })
})

describe('actual Lead quick-add resource path', () => {
  it('retains the Lead draft on server failure and retries without duplicating navigation', async () => {
    const original = mocks.fetcher.getMockImplementation()
    let failed = false
    mocks.fetcher.mockImplementation(options => {
      if (options.url === 'frappe.client.insert' && !failed) {
        failed = true
        return Promise.reject({ messages: ['Phone is required'] })
      }
      return original(options)
    })
    const modal = mount(LeadModal, { defaults: { first_name: 'Draft', party_type: 'Owner' } })
    await flush(); button(modal.host).click(); await flush()
    expect(modal.open.value).toBe(true)
    expect(modal.host.querySelector('[role="alert"]').textContent).toBe('Phone is required')
    expect(button(modal.host).dataset.loading).toBe('false')
    expect(mocks.push).not.toHaveBeenCalled()
    const { document: cached } = useDocument('CRM Lead')
    expect(cached.doc).toMatchObject({ first_name: 'Draft', party_type: 'Owner' })
    cached.doc.mobile_no = '+20-1070009839'
    button(modal.host).click(); await flush()
    expect(insertCalls()).toHaveLength(2)
    expect(mocks.push).toHaveBeenCalledOnce()
    expect(modal.open.value).toBe(false)
  })
  it('resets stale identity/role and snapshots comma-normalized revenue after the script', async () => {
    const { document: cached } = useDocument('CRM Lead')
    cached.doc = { name: 'OLD', doctype: 'Wrong', first_name: 'Old', party_type: 'Owner', email: 'old@example.com' }
    const modal = mount(LeadModal, { defaults: { first_name: 'New Buyer', annual_revenue: '12,500', mobile_no: '+20-1070009839', website: 'example.com' } })
    await flush()
    expect(cached.doc).toMatchObject({ party_type: 'Buyer', lead_owner: 'Agent', status: 'New' })
    expect(cached.doc.email).toBeUndefined()
    mocks.beforeCreate.mockImplementation(doc => { doc.doctype = null; doc.first_name = 'Script Buyer' })
    button(modal.host).click(); await flush()
    expect(insertCalls()).toHaveLength(1)
    expect(insertCalls()[0][0].params.doc).toMatchObject({ doctype: 'CRM Lead', first_name: 'Script Buyer', annual_revenue: '12500', party_type: 'Buyer', website: 'https://example.com', mobile_no: '+20-1070009839' })
    expect(insertCalls()[0][0].params.doc).not.toHaveProperty('name')
    expect(mocks.push).toHaveBeenCalledWith({ name: 'Lead', params: { leadId: 'SAVED' } })
  })
  it('keeps Owner defaults and existing child rows across layout reload, without inherited prior fields', async () => {
    mocks.layouts = layout([{ fieldname: 'status', fieldtype: 'Select' }, { fieldname: 'rows', fieldtype: 'Table' }])
    const child = { name: 'ROW', doctype: 'Lead Child', parentfield: 'rows', idx: 1 }
    const modal = mount(LeadModal, { defaults: { first_name: 'Owner', party_type: 'Seller', rows: [child] } })
    await flush()
    const { document: cached } = useDocument('CRM Lead')
    expect(cached.doc.party_type).toBe('Owner')
    expect(cached.doc.rows).toEqual([child])
    // Cached QuickEntry resource reload is also the path used when reopening.
    const second = mount(LeadModal, { defaults: { first_name: 'Owner', party_type: 'Owner', rows: [child] } })
    await flush()
    expect(cached.doc.rows).toEqual([child])
    second.unmount(); modal.unmount()
  })
  it('blocks invalid revenue/role, catches hook rejection, and releases loading without an insert', async () => {
    const modal = mount(LeadModal, { defaults: { first_name: 'Draft', annual_revenue: '12,abc' } })
    await flush(); button(modal.host).click(); await flush()
    expect(insertCalls()).toHaveLength(0)
    expect(modal.host.textContent).toContain('Annual Revenue should be a number')
    const { document: cached } = useDocument('CRM Lead')
    cached.doc.annual_revenue = '100'
    cached.doc.party_type = 'Invalid'
    button(modal.host).click(); await flush()
    expect(modal.host.textContent).toContain('Party Role must be Buyer or Owner')
    cached.doc.party_type = 'Owner'
    mocks.beforeCreate.mockRejectedValueOnce(new Error('Lead hook blocked'))
    button(modal.host).click(); await flush()
    expect(button(modal.host).disabled).toBe(false)
    expect(modal.host.textContent).toContain('Lead hook blocked')
    expect(cached.doc.first_name).toBe('Draft')
    expect(insertCalls()).toHaveLength(0)
  })
  it('guards pending hooks and prevents a second insert after navigation fails', async () => {
    const pending = deferred()
    mocks.beforeCreate.mockReturnValue(pending.promise)
    mocks.push.mockRejectedValueOnce(new Error('Navigation failed'))
    const modal = mount(LeadModal, { defaults: { first_name: 'Draft' } })
    await flush(); const create = button(modal.host)
    create.click(); create.click(); await nextTick()
    expect(mocks.beforeCreate).toHaveBeenCalledOnce()
    expect(create.dataset.loading).toBe('true')
    pending.resolve(); await flush()
    create.click(); await flush()
    expect(insertCalls()).toHaveLength(1)
    expect(modal.open.value).toBe(false)
  })
  it('does not call cold status lookup or overwrite an explicit status when statuses arrive', async () => {
    mocks.statuses.value = []
    mocks.layouts = layout([{ fieldname: 'status', fieldtype: 'Select' }])
    const modal = mount(LeadModal, { defaults: { first_name: 'Draft' } })
    await flush()
    const { document: cached } = useDocument('CRM Lead')
    cached.doc.status = 'Explicit'
    mocks.statuses.value = [{ value: 'New' }]; await flush()
    expect(cached.doc.status).toBe('Explicit')
    modal.unmount()
  })
})

describe('global Link quick-add and inline Grid integration', () => {
  it('refuses blank targets without closing picker and type-guards optional callbacks', () => {
    const close = vi.fn()
    createDocument('   ', {}, close, vi.fn())
    expect(close).not.toHaveBeenCalled()
    expect(showCreateDocumentModal.value).toBe(false)
    createDocument(' Target ', { party_type: 'Owner' }, {}, 'not a function')
    expect(createDocumentDoctype.value).toBe('Target')
    expect(createDocumentCallback.value).toBeNull()
  })
  it('successfully saves without a callback, and consumes a failing async callback once without rejection', async () => {
    const global = mount(GlobalModals)
    createDocument(target(), { first_name: 'No callback' }); await flush()
    button(global.host).click(); await flush()
    expect(showCreateDocumentModal.value).toBe(false)
    const callback = vi.fn(async () => { throw new Error('Reload failed') })
    createDocument(target(), { first_name: 'Callback' }, null, callback); await flush()
    button(global.host).click(); await flush()
    expect(callback).toHaveBeenCalledOnce()
    expect(createDocumentCallback.value).toBeNull()
    expect(mocks.toastError).toHaveBeenCalledWith(expect.stringContaining('Document saved, but a follow-up failed'))
    expect(fetch).toHaveBeenCalledTimes(2)
  })
  it('keeps child metadata and avoids blank parent meta requests; passes actual typed Link value', async () => {
    const doctype = target()
    const original = mocks.fetcher.getMockImplementation()
    mocks.fetcher.mockImplementation(options => options.url === 'frappe.desk.form.load.getdoctype' ? Promise.resolve({ docs: [{ name: options.params.doctype, editable_grid: 1, fields: [{ fieldname: 'linked', fieldtype: 'Link', options: 'Linked Target', label: 'Linked', in_list_view: 1 }] }], user_settings: '{}' }) : original(options))
    const host = document.createElement('div'); document.body.append(host)
    const rows = ref([{ name: 'ROW', doctype, linked: '' }])
    const app = createApp(Grid, { doctype, parentDoctype: '', parentFieldname: 'rows', modelValue: rows.value })
    app.config.globalProperties.__ = globalThis.__
    app.component('Button', defineComponent({ props: ['label'], setup: props => () => h('button', { type: 'button' }, props.label) }))
    app.mount(host)
    mounted.push({ app, host, unmount() { app.unmount(); host.remove(); mounted.splice(mounted.findIndex(entry => entry.app === app), 1) } })
    await flush()
    expect(mocks.fetcher.mock.calls.filter(([options]) => options.url === 'frappe.desk.form.load.getdoctype').every(([options]) => Boolean(options.params.doctype))).toBe(true)
    host.querySelector('[data-link-create]').click(); await flush()
    expect(createDocumentData.value).toBe('Typed child')
    expect(createDocumentDoctype.value).toBe('Linked Target')
    expect(rows.value[0]).toMatchObject({ name: 'ROW', doctype })
  })
})

describe('pending popup close protection', () => {
  it.each(['X', 'Escape', 'outside click'])('keeps global Link quick-add mounted and its parent callback on %s during insert', async path => {
    const pending = deferred()
    fetch.mockReturnValueOnce(pending.promise)
    const doctype = target()
    const parent = ref('')
    const callback = vi.fn(doc => { parent.value = doc.name })
    const global = mount(GlobalModals)
    createDocument(doctype, { first_name: 'Keep draft' }, null, callback)
    await flush(); button(global.host).click(); await flush()
    dismiss(global.host, path); await flush()
    expect(showCreateDocumentModal.value).toBe(true)
    expect(global.host.querySelector('[data-field="first_name"]').value).toBe('Keep draft')
    expect(createDocumentCallback.value).toBe(callback)
    expect(callback).not.toHaveBeenCalled()
    expect(fetch).toHaveBeenCalledOnce()
    pending.resolve(new Response(JSON.stringify({ message: { doctype, name: 'LINK-SAVED' } }), { status: 200 }))
    await flush()
    expect(callback).toHaveBeenCalledOnce()
    expect(parent.value).toBe('LINK-SAVED')
    expect(showCreateDocumentModal.value).toBe(false)
    expect(createDocumentCallback.value).toBeNull()
  })

  it('keeps a pending global save mounted even if parent visibility changes', async () => {
    const pending = deferred()
    fetch.mockReturnValueOnce(pending.promise)
    const global = mount(GlobalModals)
    const callback = vi.fn()
    const doctype = target()
    createDocument(doctype, { first_name: 'Keep pending save' }, null, callback)
    await flush(); button(global.host).click(); await flush()
    showCreateDocumentModal.value = false; await flush()
    expect(callback).not.toHaveBeenCalled()
    expect(createDocumentCallback.value).toBe(callback)
    pending.resolve(new Response(JSON.stringify({ message: { doctype, name: 'SAVED' } }), { status: 200 }))
    await flush()
    expect(callback).toHaveBeenCalledExactlyOnceWith({ doctype, name: 'SAVED' })
    expect(createDocumentCallback.value).toBeNull()
    expect(fetch).toHaveBeenCalledOnce()
  })

  it.each([
    ['CreateDocumentModal', CreateDocumentModal, 'hook'], ['CreateDocumentModal', CreateDocumentModal, 'insert'],
    ['DoctypeModal', DoctypeModal, 'hook'], ['DoctypeModal', DoctypeModal, 'insert'],
    ['LeadModal', LeadModal, 'hook'], ['LeadModal', LeadModal, 'insert'],
  ])('guards every dismissal for %s ($2 pending), then closes after success', async (_name, component, phase) => {
    const pending = deferred()
    if (phase === 'hook') mocks.beforeCreate.mockReturnValueOnce(pending.promise)
    else if (component === CreateDocumentModal) fetch.mockReturnValueOnce(pending.promise)
    else {
      const original = mocks.fetcher.getMockImplementation()
      mocks.fetcher.mockImplementation(options => options.url === 'frappe.client.insert' ? pending.promise : original(options))
    }
    const doctype = component === LeadModal ? 'CRM Lead' : target()
    const callback = vi.fn()
    const modal = mount(component, { doctype, data: { first_name: 'Keep draft' }, defaults: { first_name: 'Keep draft' }, onCallback: callback, onAfterInsert: callback })
    await flush(); button(modal.host).click(); await flush()
    for (const path of ['X', 'Escape', 'outside click']) {
      dismiss(modal.host, path); await flush()
      expect(modal.open.value).toBe(true)
      expect(modal.host.querySelector('[data-field="first_name"]').value).toBe('Keep draft')
    }
    expect(callback).not.toHaveBeenCalled()
    expect(button(modal.host).dataset.loading).toBe('true')
    if (phase === 'hook') pending.resolve()
    else if (component === CreateDocumentModal) pending.resolve(new Response(JSON.stringify({ message: { doctype, name: 'SAVED' } }), { status: 200 }))
    else pending.resolve({ doctype, name: 'SAVED' })
    await flush()
    expect(modal.open.value).toBe(false)
    if (component === LeadModal) expect(mocks.push).toHaveBeenCalledOnce()
    else expect(callback).toHaveBeenCalledOnce()
  })

  it('guards DoctypeModal update dismissals until the update resolves', async () => {
    const pending = deferred()
    const original = mocks.fetcher.getMockImplementation()
    mocks.fetcher.mockImplementation(options => options.url === 'frappe.client.set_value' ? pending.promise : original(options))
    const callback = vi.fn()
    const modal = mount(DoctypeModal, { doctype: target(), docname: 'EXISTING', onAfterUpdate: callback })
    await flush(); change(modal.host, 'first_name', 'Keep update')
    button(modal.host, 'Update').click(); await flush()
    for (const path of ['X', 'Escape', 'outside click']) { dismiss(modal.host, path); await flush(); expect(modal.open.value).toBe(true) }
    pending.resolve({ name: 'EXISTING' }); await flush()
    expect(callback).toHaveBeenCalledOnce()
    expect(modal.open.value).toBe(false)
    expect(insertCalls()).toHaveLength(0)
  })
})

describe('non-idempotent insert uncertainty', () => {
  const outcomes = [
    ['network loss', () => Promise.reject(new TypeError('Failed to fetch'))],
    ['lost JSON response', () => Promise.reject(new SyntaxError('Unexpected end of JSON input'))],
    ['no document response', () => Promise.resolve(undefined)],
    ['missing saved identity', () => Promise.resolve({})],
    ['gateway timeout', () => Promise.reject({ status: 504, messages: ['Gateway timeout'] })],
  ]
  for (const component of [CreateDocumentModal, DoctypeModal, LeadModal]) {
    it.each(outcomes)(`${component.__name}: %s keeps input, blocks a blind retry, permits cancel and a fresh attempt`, async (_description, outcome) => {
      const doctype = component === LeadModal ? 'CRM Lead' : target()
      const callback = vi.fn()
      if (component === CreateDocumentModal) {
        fetch.mockImplementationOnce(() => outcome().then(result => new Response(JSON.stringify(result ? { message: result } : {}), { status: 200 })))
      } else {
        const original = mocks.fetcher.getMockImplementation()
        let failed = false
        mocks.fetcher.mockImplementation(options => {
          if (options.url === 'frappe.client.insert' && !failed) { failed = true; return outcome() }
          return original(options)
        })
      }
      const modal = mount(component, { doctype, data: { first_name: 'Unconfirmed draft' }, defaults: { first_name: 'Unconfirmed draft' }, onCallback: callback, onAfterInsert: callback })
      await flush(); button(modal.host).click(); await flush()
      expect(modal.open.value).toBe(true)
      expect(modal.host.querySelector('[role="alert"]').textContent).toContain('Save not confirmed. Check for the record before creating again.')
      expect(modal.host.querySelector('[data-field="first_name"]').value).toBe('Unconfirmed draft')
      expect(button(modal.host).dataset.loading).toBe('false')
      expect(button(modal.host).disabled).toBe(true)
      button(modal.host).dispatchEvent(new Event('click')); await flush()
      expect(component === CreateDocumentModal ? fetch.mock.calls.length : insertCalls().length).toBe(1)
      expect(callback).not.toHaveBeenCalled()
      expect(mocks.push).not.toHaveBeenCalled()
      dismiss(modal.host, 'X'); await flush()
      expect(modal.open.value).toBe(false)
      // Reopening is an intentional new attempt after the operator checks for
      // the record; no automatic retry or claim of server idempotence.
      modal.open.value = true; await flush()
      expect(button(modal.host).disabled).toBe(false)
      button(modal.host).click(); await flush()
      expect(modal.open.value).toBe(false)
      expect(component === CreateDocumentModal ? fetch.mock.calls.length : insertCalls().length).toBe(2)
      if (component === LeadModal) expect(mocks.push).toHaveBeenCalledOnce()
      else expect(callback).toHaveBeenCalledOnce()
    })
  }

  it('keeps global quick-add callback on uncertainty and uses only a fresh callback after cancellation', async () => {
    fetch.mockRejectedValueOnce(new TypeError('Lost response'))
    const global = mount(GlobalModals)
    const oldCallback = vi.fn()
    const doctype = target()
    createDocument(doctype, { first_name: 'Old draft' }, null, oldCallback)
    await flush(); button(global.host).click(); await flush()
    expect(showCreateDocumentModal.value).toBe(true)
    expect(button(global.host).disabled).toBe(true)
    expect(createDocumentCallback.value).toBe(oldCallback)
    dismiss(global.host, 'Escape'); await flush()
    expect(showCreateDocumentModal.value).toBe(false)
    const freshCallback = vi.fn()
    createDocument(doctype, { first_name: 'Fresh draft' }, null, freshCallback)
    await flush()
    expect(global.host.querySelector('[data-field="first_name"]').value).toBe('Fresh draft')
    button(global.host).click(); await flush()
    expect(oldCallback).not.toHaveBeenCalled()
    expect(freshCallback).toHaveBeenCalledOnce()
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it('does not confuse pre-insert failures or typed backend validation with an unconfirmed save', async () => {
    const state = usePopupSubmission('Save failed')
    await state.submit(async () => { throw new TypeError('Hook failed before insert') })
    expect(state.uncertain.value).toBe(false)
    const write = vi.fn().mockRejectedValueOnce({ error: { exc_type: 'ValidationError', messages: ['Correct the value'], response: { status: 500 } } }).mockResolvedValueOnce({ name: 'SAVED' })
    await state.submit(() => state.insert(write))
    expect(state.error.value).toBe('Correct the value')
    expect(state.uncertain.value).toBe(false)
    await state.submit(() => state.insert(write))
    expect(state.saved.value).toBe(true)
    expect(write).toHaveBeenCalledTimes(2)
  })
})

describe('persistent saved Lead follow-up notification', () => {
  it('names the saved Lead after rejected navigation and cannot insert a duplicate', async () => {
    const pending = deferred()
    mocks.push.mockReturnValueOnce(pending.promise)
    const modal = mount(LeadModal, { defaults: { first_name: 'Saved Lead' } })
    await flush(); const create = button(modal.host)
    create.click(); await flush()
    expect(modal.open.value).toBe(false)
    pending.reject(new Error('Navigation failed')); await flush()
    expect(mocks.toastError).toHaveBeenCalledWith(expect.stringContaining('Lead SAVED was saved, but a follow-up failed: Navigation failed'), { duration: 0 })
    expect(mocks.toastError.mock.calls[0][0]).toContain('instead of creating it again')
    create.dispatchEvent(new Event('click')); await flush()
    expect(insertCalls()).toHaveLength(1)
    expect(mocks.push).toHaveBeenCalledOnce()
  })

  it.each(['aborted', 'duplicated'])('handles router.push resolved %s navigation failures', async kind => {
    const testRouter = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { render: () => null } }, { path: '/saved', component: { render: () => null } }] })
    await testRouter.push('/')
    if (kind === 'aborted') testRouter.beforeEach(() => false)
    const failure = await testRouter.push(kind === 'aborted' ? '/saved' : '/')
    expect(failure).toBeInstanceOf(Error)
    mocks.push.mockResolvedValueOnce(failure)
    const modal = mount(LeadModal, { defaults: { first_name: 'Saved Lead' } })
    await flush(); button(modal.host).click(); await flush()
    expect(insertCalls()).toHaveLength(1)
    expect(modal.open.value).toBe(false)
    if (kind === 'aborted') {
      expect(mocks.toastError).toHaveBeenCalledWith(expect.stringContaining('Lead SAVED was saved'), { duration: 0 })
      expect(mocks.onboarding).not.toHaveBeenCalled()
    } else {
      expect(mocks.toastError).not.toHaveBeenCalled()
      expect(mocks.onboarding).toHaveBeenCalledOnce()
    }
  })
})
