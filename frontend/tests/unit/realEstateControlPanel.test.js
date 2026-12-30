/* eslint-disable vue/one-component-per-file, vue/require-prop-types -- Isolated Frappe API and control doubles retain the actual mounted editor and its native accessible selects. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, nextTick } from 'vue'
import RealEstateControlPanel from '../../src/components/Settings/RealEstateControlPanel.vue'
import {
  activeSettingsPage,
  showSettings,
} from '../../src/composables/settings'
import {
  controlPanelDraft,
  controlPanelRequest,
  openRealEstateControlPanel,
  FORM_POLICY_API,
  canonicalRules,
  validateDraft,
  copySelection,
  updateRule,
  previewSelection,
  ruleChanges,
} from '../../src/utils/realEstateControlPanel'

const mocks = vi.hoisted(() => ({
  call: vi.fn(),
  manager: true,
  name: 'manager@example.com',
}))
vi.mock('reka-ui', async () => {
  const { defineComponent, h } = await import('vue')
  return {
    DialogDescription: defineComponent({
      setup:
        (_props, { slots }) =>
        () =>
          h('p', slots.default?.()),
    }),
  }
})
vi.mock('../../src/stores/users', () => ({
  usersStore: () => ({
    isManager: () => mocks.manager,
    getUser: () => ({ name: mocks.name }),
  }),
}))
vi.mock('frappe-ui', async () => {
  const { defineComponent, h } = await import('vue')
  return {
    call: mocks.call,
    Button: defineComponent({
      props: ['label', 'disabled', 'loading', 'type'],
      setup:
        (props, { attrs, slots }) =>
        () =>
          h(
            'button',
            {
              ...attrs,
              type: props.type || 'button',
              disabled: props.disabled || props.loading,
            },
            slots.default?.() || props.label,
          ),
    }),
    FormControl: defineComponent({
      props: ['modelValue', 'label', 'type', 'disabled'],
      emits: ['update:modelValue'],
      setup:
        (props, { attrs, emit }) =>
        () =>
          h('label', [
            props.label,
            h('input', {
              ...attrs,
              'aria-label': props.label,
              type: props.type || 'text',
              value: props.modelValue,
              disabled: props.disabled,
              onInput: (event) => emit('update:modelValue', event.target.value),
            }),
          ]),
    }),
    Dialog: defineComponent({
      props: ['modelValue', 'options'],
      setup:
        (props, { slots }) =>
        () =>
          props.modelValue
            ? h('div', { role: 'dialog', 'aria-label': props.options.title }, [
                slots['body-content']?.(),
                slots.actions?.(),
              ])
            : null,
    }),
  }
})
vi.mock('../../src/components/Controls/Link.vue', async () => {
  const { defineComponent, h } = await import('vue')
  return {
    default: defineComponent({
      props: ['modelValue', 'doctype', 'label', 'filters', 'disabled'],
      emits: ['update:modelValue'],
      setup:
        (props, { emit }) =>
        () =>
          h('label', [
            props.label,
            h('input', {
              'data-link': props.doctype,
              'aria-label': props.label,
              'data-filters': JSON.stringify(props.filters),
              value: props.modelValue,
              disabled: props.disabled,
              onChange: (event) =>
                emit('update:modelValue', event.target.value),
            }),
          ]),
    }),
  }
})
const base = {
  scope: 'Type',
  target: 'Villa',
  inventory_type: '',
  context: 'Unit',
}
const row = (extra = {}) => ({
  ...base,
  field_key: 'bedrooms',
  mode: 'Required',
  position: 0,
  column: 0,
  label: '',
  ...extra,
})
const field = (key, label, extra = {}) => ({
  key,
  label,
  modes: ['Default', 'Optional', 'Required', 'Read Only', 'Hidden'],
  column: 3,
  position: 10,
  section: 'Specifications',
  help: 'Type flags remain authoritative.',
  ...extra,
})
const catalog = {
  Unit: [
    field('bedrooms', 'No. of Beds'),
    field('sku', 'SKU', { modes: ['Default'], column: 0, section: 'Identity' }),
  ],
  Owner: [field('bedrooms', 'No. of Beds')],
  Interest: [
    field('min_beds', 'Minimum beds', {
      modes: ['Default', 'Optional', 'Required', 'Hidden'],
      column: 0,
      section: 'Rooms',
    }),
  ],
}
const configuration = (rules = [], revision = 'rev-1') => ({
  revision,
  rules,
  catalog,
  previous_available: true,
})
const mounted = []
function mount() {
  const host = document.createElement('div')
  document.body.append(host)
  const app = createApp(RealEstateControlPanel)
  app.config.globalProperties.__ = globalThis.__
  app.mount(host)
  mounted.push({ app, host })
  return host
}
async function settle(preview = false) {
  await nextTick()
  await new Promise((resolve) => setTimeout(resolve, preview ? 280 : 0))
  await nextTick()
}
function button(host, label) {
  return [...host.querySelectorAll('button')].find(
    (element) => element.textContent === label,
  )
}
function control(host, label) {
  return host.querySelector(`[aria-label="${label}"]`)
}
async function change(host, label, value) {
  const element = control(host, label)
  expect(element, label).not.toBeNull()
  element.value = value
  element.dispatchEvent(
    new Event(
      element.tagName === 'SELECT' || element.dataset.link ? 'change' : 'input',
      { bubbles: true },
    ),
  )
  await settle()
}
async function selectType(host, type = 'Villa') {
  await change(host, 'Unit Type', type)
}
function calls(method) {
  return mocks.call.mock.calls.filter(
    ([name]) => name === `${FORM_POLICY_API}.${method}`,
  )
}
beforeEach(() => {
  controlPanelDraft.value = null
  controlPanelRequest.value = null
  activeSettingsPage.value = ''
  showSettings.value = false
  mocks.manager = true
  mocks.name = 'manager@example.com'
  mocks.call.mockReset()
  mocks.call.mockImplementation(async (method, args) => {
    if (method.endsWith('.get_configuration')) return configuration()
    if (method.endsWith('.get_form_schema'))
      return {
        revision: 'rev-1',
        fields: Object.fromEntries(
          args.preview_rules
            .filter(
              (rule) =>
                rule.context === args.context &&
                (!rule.target || args.unit_types.includes(rule.target)),
            )
            .map((rule) => [rule.field_key, rule]),
        ),
        type_settings: [],
      }
    if (method.endsWith('.save_configuration'))
      return configuration(args.rules, 'rev-2')
    if (method.endsWith('.restore_configuration'))
      return configuration([], 'rev-3')
    throw new Error(`Unexpected API: ${method}`)
  })
})
afterEach(() => {
  for (const { app, host } of mounted.splice(0)) {
    app.unmount()
    host.remove()
  }
})

describe('mounted no-code real estate control panel', () => {
  it('gates managers and Administrator before making any configuration requests', async () => {
    mocks.manager = false
    const host = mount()
    await settle()
    expect(host.textContent).toContain('Only Sales Managers')
    expect(host.querySelector('select')).toBeNull()
    expect(mocks.call).not.toHaveBeenCalled()
    mocks.name = 'Administrator'
    const adminHost = mount()
    await settle()
    expect(calls('get_configuration')).toHaveLength(1)
    expect(adminHost.textContent).toContain('Choose where the rules apply')
  })

  it('opens the existing settings page with a preset Type, including while already mounted', async () => {
    openRealEstateControlPanel('Villa')
    expect(activeSettingsPage.value).toBe('Real Estate Control Panel')
    expect(showSettings.value).toBe(true)
    const host = mount()
    await settle()
    expect(control(host, 'Unit Type').value).toBe('Villa')
    openRealEstateControlPanel('Office')
    await settle()
    expect(control(host, 'Unit Type').value).toBe('Office')
    await change(host, 'Apply to', 'Global')
    openRealEstateControlPanel('Loft')
    await settle()
    expect(control(host, 'Apply to').value).toBe('Type')
    expect(control(host, 'Unit Type').value).toBe('Loft')
  })

  it('uses only the safe catalog, supports default-only relabel/order, and never exposes forbidden columns/modes', async () => {
    const host = mount()
    await settle()
    await selectType(host)
    expect(host.querySelectorAll('[data-field]')).toHaveLength(2)
    expect(control(host, 'Column for SKU')).toBeNull()
    expect(
      [...control(host, 'Mode for SKU').options].map((option) => option.value),
    ).toEqual(['Default'])
    await change(host, 'Label for SKU', 'Contract reference')
    await change(host, 'Order for SKU', '25')
    expect(controlPanelDraft.value.rules).toContainEqual(
      row({
        field_key: 'sku',
        mode: 'Default',
        position: 25,
        label: 'Contract reference',
      }),
    )
    await change(host, 'Form context', 'Interest')
    expect(host.querySelector('[data-field="bedrooms"]')).toBeNull()
    expect(host.querySelector('select[aria-label^="Column"]')).toBeNull()
    expect(
      [...control(host, 'Mode for Minimum beds').options].map(
        (option) => option.value,
      ),
    ).not.toContain('Read Only')
    await change(host, 'Inventory source', 'Primary')
    await change(host, 'Form context', 'Owner')
    expect(
      [...control(host, 'Inventory source').options].map(
        (option) => option.value,
      ),
    ).toEqual(['', 'Resale'])
    expect(control(host, 'Inventory source').value).toBe('')
    for (const element of host.querySelectorAll('button'))
      expect(element.type).toBe('button')
    expect(host.querySelector('.grid-cols-1')).not.toBeNull()
  })

  it('edits mode, label, order, and column; previews the draft and saves only after review with the expected revision', async () => {
    const host = mount()
    await settle()
    await selectType(host)
    await change(host, 'Mode for No. of Beds', 'Required')
    await change(host, 'Label for No. of Beds', 'Bedrooms')
    await change(host, 'Order for No. of Beds', '20')
    await change(host, 'Column for No. of Beds', '2')
    await settle(true)
    expect(calls('save_configuration')).toHaveLength(0)
    expect(calls('get_form_schema').at(-1)[1]).toMatchObject({
      context: 'Unit',
      unit_types: ['Villa'],
      unit_categories: [],
      inventory_type: '',
      preview_rules: [row({ label: 'Bedrooms', position: 20, column: 2 })],
    })
    expect(
      host.querySelector('[data-preview-field="bedrooms"]').textContent,
    ).toContain('Bedrooms')
    expect(host.textContent).toContain('Type filter: Villa')
    button(host, 'Review & activate').click()
    await settle()
    expect(host.querySelector('[role="dialog"]').textContent).toContain(
      'Expected revision: rev-1',
    )
    button(host, 'Activate configuration').click()
    await settle()
    expect(calls('save_configuration')[0][1]).toEqual({
      expected_revision: 'rev-1',
      rules: [row({ label: 'Bedrooms', position: 20, column: 2 })],
    })
    expect(host.textContent).toContain('Revision rev-2')
    expect(button(host, 'Review & activate').disabled).toBe(true)
  })

  it('reviews and activates market-only edits with typed values', async () => {
    const market = {
      buy_scope: 'Both',
      resale_rent: true,
      handover_mode: 'Confirmed',
      independent_pricing: true,
      evidence_review: 'Agent',
    }
    mocks.call.mockImplementation(async (method, args) => {
      if (method.endsWith('.get_configuration'))
        return { ...configuration(), market }
      if (method.endsWith('.save_configuration'))
        return { ...configuration([], 'rev-2'), market: args.market }
      return { revision: 'rev-1', fields: {}, type_settings: [] }
    })
    const host = mount()
    await settle()
    const select = host.querySelector('[data-market="resale_rent"]')
    select.selectedIndex = 1
    select.dispatchEvent(new Event('change', { bubbles: true }))
    await settle()
    button(host, 'Review & activate').click()
    await settle()
    expect(host.querySelector('[role="dialog"]').textContent).toContain(
      'Disable new rentals',
    )
    button(host, 'Activate configuration').click()
    await settle()
    expect(calls('save_configuration')[0][1].market).toEqual({
      ...market,
      resale_rent: false,
    })
    expect(market.resale_rent).toBe(true)
  })

  it('copies only explicit overrides to another type and clears only the current slice, after confirmation', async () => {
    const other = row({ target: 'Office', context: 'Owner', mode: 'Optional' })
    mocks.call.mockImplementation(async (method) =>
      method.endsWith('.get_configuration')
        ? configuration([row(), other])
        : { revision: 'rev-1', fields: {}, type_settings: [] },
    )
    const host = mount()
    await settle()
    await selectType(host)
    button(host, 'Copy to another type').click()
    await settle()
    await change(host, 'Destination Unit Type', 'Office')
    button(host, 'Copy overrides').click()
    await settle()
    expect(controlPanelDraft.value.rules).toContainEqual(
      row({ target: 'Office' }),
    )
    expect(controlPanelDraft.value.rules).toContainEqual(other)
    button(host, 'Clear overrides').click()
    await settle()
    button(host, 'Clear this selection').click()
    await settle()
    expect(controlPanelDraft.value.rules).not.toContainEqual(row())
    expect(controlPanelDraft.value.rules).toContainEqual(
      row({ target: 'Office' }),
    )
    expect(calls('save_configuration')).toHaveLength(0)
  })

  it('resets a whole field to inheritance and omits no-op default rows', async () => {
    mocks.call.mockResolvedValue(
      configuration([row({ position: 20, column: 2, label: 'Beds' })]),
    )
    const host = mount()
    await settle()
    await selectType(host)
    control(host, 'Reset No. of Beds to inheritance').click()
    await settle()
    expect(controlPanelDraft.value.rules).toEqual([])
    expect(control(host, 'Mode for No. of Beds').value).toBe('Default')
    expect(control(host, 'Label for No. of Beds').value).toBe('')
  })

  it('previews broad categories and selected readable types without huge frontend lookups', async () => {
    const host = mount()
    await settle()
    await change(host, 'Apply to', 'Category')
    await change(host, 'Unit Category', 'Residential')
    expect(
      control(host, 'Preview with a readable Unit Type').dataset.filters,
    ).toBe('{"unit_category":"Residential"}')
    await change(host, 'Preview with a readable Unit Type', 'Villa')
    button(host, 'Add type to preview').click()
    await settle(true)
    expect(calls('get_form_schema').at(-1)[1]).toMatchObject({
      unit_types: ['Villa'],
      unit_categories: ['Residential'],
    })
    expect(host.textContent).toContain(
      'Category: Residential (all readable types)',
    )
    expect(
      mocks.call.mock.calls.every(([method]) =>
        method.startsWith(FORM_POLICY_API),
      ),
    ).toBe(true)
  })

  it('rejects stale preview replies and supports retry after a preview failure', async () => {
    const pending = []
    mocks.call.mockImplementation((method, args) =>
      method.endsWith('.get_configuration')
        ? Promise.resolve(configuration())
        : new Promise((resolve, reject) =>
            pending.push({ args, resolve, reject }),
          ),
    )
    const host = mount()
    await settle()
    await selectType(host, 'Villa')
    await settle(true)
    await selectType(host, 'Office')
    await settle(true)
    expect(pending).toHaveLength(2)
    pending[1].resolve({
      revision: 'rev-1',
      fields: { bedrooms: { label: 'Office label', mode: 'Optional' } },
    })
    await settle()
    pending[0].resolve({
      revision: 'rev-1',
      fields: { bedrooms: { label: 'Stale Villa label', mode: 'Required' } },
    })
    await settle()
    expect(host.querySelector('[data-preview]').textContent).toContain(
      'Office label',
    )
    expect(host.querySelector('[data-preview]').textContent).not.toContain(
      'Stale Villa label',
    )
    button(host, 'Refresh preview').click()
    await settle()
    pending[2].reject(new Error('Preview permission denied'))
    await settle()
    expect(host.textContent).toContain('Preview permission denied')
    expect(host.querySelector('[data-preview]')).toBeNull()
    button(host, 'Retry preview').click()
    await settle()
    pending[3].resolve({ revision: 'rev-1', fields: {} })
    await settle()
    expect(host.querySelector('[data-preview]')).not.toBeNull()
  })

  it('keeps a draft after a revision conflict, never assumes success, and offers confirmed reload', async () => {
    const host = mount()
    await settle()
    await selectType(host)
    await change(host, 'Mode for No. of Beds', 'Hidden')
    mocks.call.mockImplementation(async (method) => {
      if (method.endsWith('.save_configuration'))
        throw new Error('Configuration changed by another manager. Reload.')
      return configuration([], 'rev-NEW')
    })
    button(host, 'Review & activate').click()
    await settle()
    button(host, 'Activate configuration').click()
    await settle()
    expect(host.textContent).toContain(
      'Configuration changed by another manager',
    )
    expect(controlPanelDraft.value.rules).toEqual([row({ mode: 'Hidden' })])
    expect(controlPanelDraft.value.revision).toBe('rev-1')
    button(host, 'Cancel').click()
    await settle()
    button(host, 'Reload published version').click()
    await settle()
    button(host, 'Reload & discard').click()
    await settle()
    expect(controlPanelDraft.value.rules).toEqual([])
    expect(controlPanelDraft.value.revision).toBe('rev-NEW')
  })

  it('restores the previous version only after explicit confirmation and sends expected revision', async () => {
    const host = mount()
    await settle()
    await selectType(host)
    await change(host, 'Mode for No. of Beds', 'Optional')
    button(host, 'Restore previous').click()
    await settle()
    expect(calls('restore_configuration')).toHaveLength(0)
    expect(host.querySelector('[role="dialog"]').textContent).toContain(
      'for all types and contexts',
    )
    button(host, 'Restore previous now').click()
    await settle()
    expect(calls('restore_configuration')[0][1]).toEqual({
      expected_revision: 'rev-1',
    })
    expect(controlPanelDraft.value.rules).toEqual([])
    expect(host.textContent).toContain('Revision rev-3')
  })

  it('fails safe on configuration errors and offers a working retry', async () => {
    mocks.call.mockRejectedValueOnce(new Error('Manager permission required'))
    const host = mount()
    await settle()
    expect(host.querySelector('select')).toBeNull()
    expect(host.textContent).toContain('Manager permission required')
    button(host, 'Retry loading').click()
    await settle()
    expect(host.querySelector('select')).not.toBeNull()
  })

  it('retains drafts when the settings component unmounts and requires confirmation to discard', async () => {
    const host = mount()
    await settle()
    await selectType(host)
    await change(host, 'Mode for No. of Beds', 'Required')
    button(host, 'Close settings').click()
    await settle()
    expect(host.querySelector('[role="dialog"]').textContent).toContain(
      'Keep the draft for this session',
    )
    button(host, 'Keep draft & close').click()
    await settle()
    mounted[0].app.unmount()
    mounted[0].host.remove()
    mounted.shift()
    const reopened = mount()
    await settle()
    expect(control(reopened, 'Mode for No. of Beds').value).toBe('Required')
    expect(calls('get_configuration')).toHaveLength(1)
    button(reopened, 'Discard draft').click()
    await settle()
    button(reopened, 'Cancel').click()
    await settle()
    expect(controlPanelDraft.value.rules).toHaveLength(1)
    button(reopened, 'Discard draft').click()
    await settle()
    const dialogs = reopened.querySelector('[role="dialog"]')
    button(dialogs, 'Discard draft').click()
    await settle()
    expect(controlPanelDraft.value.rules).toEqual([])
  })

  it('rejects unsafe labels and invalid order instead of activating a broken draft', async () => {
    const host = mount()
    await settle()
    await selectType(host)
    await change(host, 'Label for No. of Beds', '<b>Beds</b>')
    await change(host, 'Order for No. of Beds', '1000')
    expect(host.textContent).toContain('plain-text label')
    expect(host.textContent).toContain('whole number from 0 to 999')
    expect(button(host, 'Review & activate').disabled).toBe(true)
    expect(host.querySelector('b')).toBeNull()
    expect(calls('save_configuration')).toHaveLength(0)
  })
})

describe('scoped draft helpers', () => {
  it('normalizes no-op rows, preserves attribute-only overrides, and updates unique tuples', () => {
    expect(
      canonicalRules([
        row({ mode: 'Default' }),
        row({ target: 'Office', mode: 'Default', label: 'Beds' }),
      ]),
    ).toEqual([row({ target: 'Office', mode: 'Default', label: 'Beds' })])
    expect(updateRule([row()], base, 'bedrooms', { mode: 'Optional' })).toEqual(
      [row({ mode: 'Optional' })],
    )
    expect(ruleChanges([row()], [])).toHaveLength(1)
  })
  it('validates Owner sources, locked catalog modes/columns, duplicate tuples, and context restrictions', () => {
    expect(
      validateDraft(
        [row({ context: 'Owner', inventory_type: 'Primary' })],
        catalog,
      ).join(' '),
    ).toContain('Owner intake only supports')
    expect(
      validateDraft(
        [row({ field_key: 'sku', mode: 'Hidden', column: 2 })],
        catalog,
      ).join(' '),
    ).toContain('mode is not allowed')
    expect(
      validateDraft(
        [row({ field_key: 'sku', mode: 'Default', column: 2 })],
        catalog,
      ).join(' '),
    ).toContain('allowed column')
    expect(validateDraft([row(), row()], catalog).join(' ')).toContain(
      'duplicate rule',
    )
    expect(
      validateDraft(
        [
          row({
            context: 'Interest',
            field_key: 'min_beds',
            mode: 'Read Only',
            column: 1,
          }),
        ],
        catalog,
      ),
    ).toHaveLength(2)
  })
  it('keeps unrelated inventory and context rules when copying and always submits empty preview arrays', () => {
    const unrelated = row({ target: 'Office', inventory_type: 'Primary' })
    expect(copySelection([row(), unrelated], base, 'Office')).toEqual([
      row(),
      unrelated,
      row({ target: 'Office' }),
    ])
    expect(
      previewSelection({
        scope: 'Global',
        target: '',
        context: 'Interest',
        inventory_type: '',
      }),
    ).toEqual({
      context: 'Interest',
      unit_types: [],
      unit_categories: [],
      inventory_type: '',
    })
    expect(previewSelection({ ...base, context: 'Owner' }).inventory_type).toBe(
      'Resale',
    )
  })
})
