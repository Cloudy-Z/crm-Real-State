/* eslint-disable vue/one-component-per-file, vue/require-prop-types -- Narrow API and UI doubles mount the real manager editors. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, ref } from 'vue'
import RealEstateControlPanel from '../../src/components/Settings/RealEstateControlPanel.vue'
import ListingPolicyEditor from '../../src/components/Settings/ListingPolicyEditor.vue'
import {
  FORM_POLICY_API,
  controlPanelDraft,
  controlPanelRequest,
  canonicalRules,
  updateRule,
  copySelection,
  validateDraft,
  ruleChanges,
  previewFields,
  presentationSummary,
  cloneListingPolicy,
  validateListingDraft,
  listingPolicyChanges,
  previewListingPolicy,
} from '../../src/utils/realEstateControlPanel'

const mocks = vi.hoisted(() => ({
  call: vi.fn(),
  manager: true,
  name: 'manager@example.com',
}))
vi.mock('../../src/stores/users', () => ({
  usersStore: () => ({
    isManager: () => mocks.manager,
    getUser: () => ({ name: mocks.name }),
  }),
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
vi.mock('frappe-ui', async () => {
  const { defineComponent, h } = await import('vue')
  return {
    call: mocks.call,
    Button: defineComponent({
      props: ['label', 'disabled', 'loading', 'type'],
      setup:
        (props, { attrs }) =>
        () =>
          h(
            'button',
            {
              ...attrs,
              type: props.type || 'button',
              disabled: props.disabled || props.loading,
            },
            props.label,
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
      props: ['modelValue', 'label', 'doctype', 'disabled'],
      emits: ['update:modelValue'],
      setup:
        (props, { emit }) =>
        () =>
          h('input', {
            'aria-label': props.label,
            'data-link': props.doctype,
            value: props.modelValue,
            disabled: props.disabled,
            onChange: (event) => emit('update:modelValue', event.target.value),
          }),
    }),
  }
})

const selection = {
  scope: 'Type',
  target: 'Villa',
  inventory_type: '',
  context: 'Unit',
}
const row = (extra = {}) => ({
  ...selection,
  field_key: 'bedrooms',
  mode: 'Default',
  label: '',
  column: 0,
  position: 0,
  ...extra,
})
const presentation = {
  widgets: ['', 'cards', 'pills', 'segmented', 'search'],
  grid_columns: [0, 1, 2, 3, 4],
  badges: ['', 'show', 'hide'],
}
const field = (key, label, extra = {}) => ({
  key,
  label,
  column: 3,
  position: 10,
  modes: ['Default'],
  section: 'Property Details',
  ...presentation,
  ...extra,
})
const catalog = {
  Unit: [
    field('bedrooms', 'Bedrooms'),
    field('destination', 'Destination', { widgets: ['', 'cards', 'search'] }),
    field('unit_number', 'Unit Number', {
      widgets: undefined,
      grid_columns: undefined,
      badges: undefined,
    }),
  ],
  Owner: [field('bedrooms', 'Bedrooms')],
  Interest: [
    field('destination', 'Destination', {
      presentation_only: true,
      widgets: ['', 'cards', 'search'],
      column: 0,
    }),
    field('deal_type', 'Buy or Rent', { presentation_only: true, column: 0 }),
  ],
}
const policy = () => ({
  precedence: 'rtm',
  rtm_statuses: ['Ready to Move'],
  pending_statuses: [
    'Off Plan',
    'Due this month',
    'Overdue',
    'Legacy Ready (Unconfirmed)',
  ],
  documents: [
    ['unit_layout', 'Layout', 'always', true],
    ['payment_sheet', 'Payment Sheet', 'outstanding', false],
    ['unit_photo', 'Unit Pictures', 'rtm', false],
    ['building_design', 'Building Design', 'pending', false],
  ].map(([key, label, trigger, exclude_empty_land]) => ({
    key,
    label,
    trigger,
    exclude_empty_land,
    exclude_types: [],
    severity: 'required',
  })),
})
const configuration = (
  rules = [],
  revision = 'r1',
  listing_policy = policy(),
) => ({ revision, rules, catalog, listing_policy, previous_available: true })
const mounted = []
function mount(component = RealEstateControlPanel, props = {}) {
  const host = document.createElement('div')
  document.body.append(host)
  const app = createApp(component, props)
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
async function change(host, label, value) {
  const input = host.querySelector(`[aria-label="${label}"]`)
  expect(input, label).not.toBeNull()
  input.value = value
  input.dispatchEvent(
    new Event(
      input.tagName === 'SELECT' || input.dataset.link ? 'change' : 'input',
      { bubbles: true },
    ),
  )
  await settle()
}
async function click(host, label) {
  const target =
    host.querySelector(`[aria-label="${label}"]`) || button(host, label)
  expect(target, label).not.toBeNull()
  target.click()
  await settle()
}
const calls = (method) =>
  mocks.call.mock.calls.filter(
    ([name]) => name === `${FORM_POLICY_API}.${method}`,
  )
beforeEach(() => {
  controlPanelDraft.value = null
  controlPanelRequest.value = null
  mocks.manager = true
  mocks.name = 'manager@example.com'
  mocks.call.mockReset()
  mocks.call.mockImplementation(async (method, args) => {
    if (method.endsWith('.get_configuration')) return configuration()
    if (method.endsWith('.get_form_schema'))
      return {
        revision: 'r1',
        fields: Object.fromEntries(
          args.preview_rules.map((rule) => [rule.field_key, rule]),
        ),
        type_settings: [],
      }
    if (method.endsWith('.save_configuration'))
      return configuration(args.rules, 'r2', args.listing_policy || policy())
    if (method.endsWith('.restore_configuration'))
      return configuration([], 'r3')
    throw new Error(`Unexpected API ${method}`)
  })
})
afterEach(() => {
  for (const { app, host } of mounted.splice(0)) {
    app.unmount()
    host.remove()
  }
})

describe('exact field presentation contract', () => {
  it('preserves historical sparse rows, copies attrs and resets all overrides', () => {
    const legacy = row({ mode: 'Required' })
    expect(canonicalRules([legacy])).toEqual([legacy])
    const configured = updateRule([], selection, 'bedrooms', {
      widget: 'pills',
      grid_columns: 4,
      badge: 'hide',
    })
    expect(configured).toEqual([
      row({ widget: 'pills', grid_columns: 4, badge: 'hide' }),
    ])
    expect(copySelection(configured, selection, 'Office')).toContainEqual(
      row({
        target: 'Office',
        widget: 'pills',
        grid_columns: 4,
        badge: 'hide',
      }),
    )
    expect(ruleChanges([], configured)).toHaveLength(1)
    expect(
      updateRule(configured, selection, 'bedrooms', {
        widget: '',
        grid_columns: 0,
        badge: '',
      }),
    ).toEqual([])
    expect(
      canonicalRules([row({ widget: '', grid_columns: 0, badge: '' })]),
    ).toEqual([])
  })
  it('rejects unsupported widgets, text fields, derived choices and identity changes', () => {
    for (const attrs of [
      { widget: 'dropdown' },
      { grid_columns: '2' },
      { grid_columns: true },
      { grid_columns: 5 },
      { badge: 'yes' },
    ])
      expect(validateDraft([row(attrs)], catalog).length).toBeGreaterThan(0)
    expect(
      validateDraft(
        [row({ field_key: 'unit_number', widget: 'cards' })],
        catalog,
      ).join(' '),
    ).toContain('supported widget')
    expect(
      validateDraft(
        [
          row({
            context: 'Interest',
            field_key: 'destination',
            position: 20,
            label: 'City',
          }),
        ],
        catalog,
      ).join(' '),
    ).toContain('presentation only')
    expect(
      validateDraft(
        [row({ field_key: 'destination', widget: 'pills' })],
        catalog,
      ).join(' '),
    ).toContain('supported widget')
    expect(
      validateDraft(
        [
          row({
            field_key: 'destination',
            widget: 'search',
            grid_columns: 2,
            badge: 'show',
          }),
        ],
        catalog,
      ),
    ).toEqual([])
    expect(
      presentationSummary(
        { widget: 'search', grid_columns: 2, badge: 'show' },
        'destination',
      ),
    ).toBe('Searchable card grid, Choice grid: 2 columns, Show badges')
    expect(
      previewFields(catalog.Unit, {
        bedrooms: { widget: 'pills', grid_columns: 3, badge: 'hide' },
      }).find((row) => row.key === 'bedrooms'),
    ).toMatchObject({ widget: 'pills', grid_columns: 3, badge: 'hide' })
  })
  it('mounts supported choice controls, reviews, previews and saves attrs only after confirmation', async () => {
    const host = mount()
    await settle()
    await change(host, 'Unit Type', 'Villa')
    expect(
      host.querySelector('[aria-label="Choice style for Unit Number"]'),
    ).toBeNull()
    expect(
      [
        ...host.querySelector('[aria-label="Choice style for Destination"]')
          .options,
      ].map((option) => option.textContent),
    ).toEqual(['Inherit choice style', 'Card grid', 'Searchable card grid'])
    await change(host, 'Choice style for Bedrooms', 'pills')
    await change(host, 'Choice grid for Bedrooms', '3')
    await change(host, 'Badges for Bedrooms', 'hide')
    await settle(true)
    expect(
      host.querySelector('[data-preview-field="bedrooms"]').textContent,
    ).toContain('Choice grid: 3 columns')
    expect(calls('save_configuration')).toHaveLength(0)
    await click(host, 'Review & activate')
    expect(host.querySelector('[role="dialog"]').textContent).toContain(
      'Hide badges',
    )
    await click(host, 'Activate configuration')
    expect(calls('save_configuration')[0][1]).toEqual({
      expected_revision: 'r1',
      rules: [row({ widget: 'pills', grid_columns: 3, badge: 'hide' })],
    })
    expect(controlPanelDraft.value.revision).toBe('r2')
    await click(host, 'Reset Bedrooms to inheritance')
    expect(controlPanelDraft.value.rules).toEqual([])
  })
  it('offers no mode, label or order changes on new Buyer identities', async () => {
    const host = mount()
    await settle()
    await change(host, 'Unit Type', 'Villa')
    await change(host, 'Form context', 'Interest')
    expect(host.querySelector('[aria-label="Mode for Destination"]')).toBeNull()
    expect(
      host.querySelector('[aria-label="Label for Buy or Rent"]'),
    ).toBeNull()
    expect(
      host.querySelector('[aria-label="Order for Destination"]'),
    ).toBeNull()
    expect(
      host.querySelector('[aria-label="Choice style for Destination"]'),
    ).not.toBeNull()
    for (const element of host.querySelectorAll('button'))
      expect(element.type).toBe('button')
  })
})

describe('listing policy helpers', () => {
  it('clones exact wire independently and validates closed mappings and schema', () => {
    const source = policy(),
      cloned = cloneListingPolicy(source)
    cloned.documents[0].exclude_types.push('Land')
    expect(source.documents[0].exclude_types).toEqual([])
    expect(validateListingDraft(source)).toEqual([])
    for (const change of [
      { precedence: 'none' },
      { rtm_statuses: ['Available'] },
      { pending_statuses: ['Off Plan', 'Off Plan'] },
      { script: 'unsafe' },
    ])
      expect(
        validateListingDraft({ ...policy(), ...change }).length,
      ).toBeGreaterThan(0)
    for (const patch of [
      { trigger: 'eval' },
      { exclude_empty_land: 1 },
      { severity: 'block' },
      { key: 'constructor' },
      { label: '<b>Layout</b>' },
      { label: 'Payment Sheet' },
      { exclude_types: Array(101).fill('Land') },
    ]) {
      const invalid = policy()
      Object.assign(invalid.documents[0], patch)
      expect(validateListingDraft(invalid).length).toBeGreaterThan(0)
    }
    expect(
      validateListingDraft({
        ...policy(),
        documents: policy().documents.slice(1),
      }).join(' '),
    ).toContain('four standard documents')
  })
  it('previews overlap precedence, unknown status, empty land, exclusions and outstanding rules without publication claims', () => {
    const source = policy()
    source.pending_statuses.push('Ready to Move')
    const sample = {
      status: 'Ready to Move',
      unitType: '',
      outstanding: true,
      emptyLand: false,
    }
    const active = (source, sample) =>
      previewListingPolicy(source, sample)
        .filter((row) => row.active)
        .map((row) => row.key)
    expect(active(source, sample)).toEqual([
      'unit_layout',
      'payment_sheet',
      'unit_photo',
    ])
    source.precedence = 'pending'
    expect(active(source, sample)).toEqual([
      'unit_layout',
      'payment_sheet',
      'building_design',
    ])
    source.precedence = 'both'
    expect(active(source, sample)).toHaveLength(4)
    source.documents[1].exclude_types = ['Land']
    expect(
      active(source, {
        ...sample,
        status: '',
        unitType: 'Land',
        emptyLand: true,
      }),
    ).toEqual([])
    source.documents[0].trigger = 'never'
    expect(
      active(source, { ...sample, status: 'Off Plan', outstanding: false }),
    ).toEqual(['building_design'])
  })
  it('reports full changes including disabling, label rename, exclusions and mappings', () => {
    const before = policy(),
      after = cloneListingPolicy(before)
    after.precedence = 'both'
    after.rtm_statuses.push('Overdue')
    Object.assign(after.documents[0], {
      label: 'Floor Plan',
      trigger: 'never',
      severity: 'warning',
      exclude_types: ['Land'],
    })
    const changes = listingPolicyChanges(before, after)
    expect(changes).toHaveLength(3)
    expect(
      changes.find((change) => change.key === 'unit_layout').current,
    ).toContain('Disabled')
    expect(
      changes.find((change) => change.key === 'unit_layout').current,
    ).toContain('Land')
    expect(listingPolicyChanges(before, cloneListingPolicy(before))).toEqual([])
  })
})

describe('mounted listing document manager', () => {
  it('maps chips, edits documents and Link exclusions, adds/removes new custom rows without mutating the published policy', async () => {
    const published = policy()
    const draft = ref(cloneListingPolicy(published))
    const wrapper = {
      setup: () => () =>
        h(ListingPolicyEditor, {
          modelValue: draft.value,
          persistedKeys: published.documents.map((row) => row.key),
          'onUpdate:modelValue': (value) => {
            draft.value = value
          },
        }),
    }
    const host = mount(wrapper)
    await settle()
    expect(host.textContent).toContain('forecast is not confirmed handover')
    await click(host, 'Awaiting handover group: Ready to Move')
    expect(host.textContent).toContain('Overlap: Ready to Move')
    await change(host, 'When a status is in both groups', 'both')
    expect(host.textContent).toContain('Documents from both groups apply')
    await change(host, 'Document label: unit_layout', 'Floor Plan')
    await change(host, 'Exclude Unit Type for Floor Plan', 'Residential Land')
    await click(host, 'Add Unit Type exclusion for Floor Plan')
    expect(draft.value.documents[0].exclude_types).toEqual(['Residential Land'])
    await click(host, 'Remove Residential Land exclusion for Floor Plan')
    expect(draft.value.documents[0].exclude_types).toEqual([])
    await change(host, 'Ask for Floor Plan when', 'never')
    expect(draft.value.documents[0].trigger).toBe('never')
    await change(host, 'New document label', 'Survey Certificate')
    await click(host, 'Add document')
    expect(draft.value.documents.at(-1)).toEqual({
      key: 'survey_certificate',
      label: 'Survey Certificate',
      trigger: 'never',
      exclude_empty_land: false,
      exclude_types: [],
      severity: 'required',
    })
    await change(host, 'Document label: survey_certificate', 'Site Survey')
    expect(draft.value.documents.at(-1).key).toBe('survey_certificate')
    await click(host, 'Remove new document Site Survey')
    expect(draft.value.documents).toHaveLength(4)
    expect(published).toEqual(policy())
    expect(
      host.querySelector(
        '[data-document="unit_layout"] [aria-label^="Remove new document"]',
      ),
    ).toBeNull()
    for (const element of host.querySelectorAll('button'))
      expect(element.type).toBe('button')
  })
  it('reviews listing-only draft changes, preserves them on conflict, restores and discards through the existing revision flow', async () => {
    const host = mount()
    await settle()
    await change(host, 'If Unit Pictures is missing', 'warning')
    expect(
      controlPanelDraft.value.publishedListingPolicy.documents[2].severity,
    ).toBe('required')
    await click(host, 'Review & activate')
    expect(host.querySelector('[role="dialog"]').textContent).toContain(
      'Warning only',
    )
    mocks.call.mockRejectedValueOnce(
      new Error('Another manager published changes. Reload.'),
    )
    await click(host, 'Activate configuration')
    expect(controlPanelDraft.value.listingPolicy.documents[2].severity).toBe(
      'warning',
    )
    expect(controlPanelDraft.value.revision).toBe('r1')
    expect(calls('save_configuration')[0][1]).toEqual({
      expected_revision: 'r1',
      rules: [],
      listing_policy: controlPanelDraft.value.listingPolicy,
    })
    await click(host, 'Activate configuration')
    expect(controlPanelDraft.value.revision).toBe('r2')
    expect(button(host, 'Review & activate').disabled).toBe(true)
    await change(host, 'Ask for Layout when', 'never')
    await click(host, 'Discard draft')
    await click(host.querySelector('[role="dialog"]'), 'Discard draft')
    expect(controlPanelDraft.value.listingPolicy.documents[0].trigger).toBe(
      'always',
    )
    await click(host, 'Restore previous')
    await click(host, 'Restore previous now')
    expect(calls('restore_configuration')[0][1]).toEqual({
      expected_revision: 'r2',
    })
    expect(controlPanelDraft.value.listingPolicy).toEqual(policy())
  })
  it('reviews and explicitly repairs invalid saved policy even when recovery defaults are unchanged', async () => {
    mocks.call.mockResolvedValueOnce({
      ...configuration(),
      listing_policy_invalid: true,
    })
    const host = mount()
    await settle()
    expect(
      host.querySelector('[data-listing-policy-invalid]').textContent,
    ).toContain('Website readiness is blocked')
    expect(controlPanelDraft.value.listingPolicy).toEqual(policy())
    expect(controlPanelDraft.value.publishedListingPolicy).toEqual(policy())
    expect(button(host, 'Review & activate').disabled).toBe(false)
    expect(calls('save_configuration')).toHaveLength(0)
    await click(host, 'Discard draft')
    await click(host.querySelector('[role="dialog"]'), 'Discard draft')
    expect(controlPanelDraft.value.listingPolicyInvalid).toBe(true)
    expect(button(host, 'Review & activate').disabled).toBe(false)
    await click(host, 'Review & activate')
    expect(
      host.querySelector('[data-listing-policy-repair]').textContent,
    ).toContain(
      'Activation creates a new revision and rechecks website listings',
    )
    await click(host, 'Cancel')
    expect(calls('save_configuration')).toHaveLength(0)
    await click(host, 'Review & activate')
    mocks.call.mockRejectedValueOnce(
      new Error('Another manager published changes. Reload.'),
    )
    await click(host, 'Activate configuration')
    expect(calls('save_configuration')[0][1]).toEqual({
      expected_revision: 'r1',
      rules: [],
      listing_policy: policy(),
    })
    expect(controlPanelDraft.value.revision).toBe('r1')
    expect(controlPanelDraft.value.listingPolicyInvalid).toBe(true)
    expect(host.querySelector('[data-listing-policy-repair]')).not.toBeNull()
    await click(host, 'Activate configuration')
    expect(controlPanelDraft.value.revision).toBe('r2')
    expect(controlPanelDraft.value.listingPolicyInvalid).toBe(false)
    expect(host.querySelector('[data-listing-policy-invalid]')).toBeNull()
    expect(button(host, 'Review & activate').disabled).toBe(true)
    await change(host, 'Unit Type', 'Villa')
    await change(host, 'Choice style for Bedrooms', 'pills')
    await click(host, 'Review & activate')
    expect(host.querySelector('[data-listing-policy-repair]')).toBeNull()
    await click(host, 'Activate configuration')
    expect(calls('save_configuration')[2][1]).toEqual({
      expected_revision: 'r2',
      rules: [row({ widget: 'pills' })],
    })
  })
  it.each([undefined, false, 'true'])(
    'does not propose repair or send unchanged defaults without a true invalid flag (%s)',
    async (listing_policy_invalid) => {
      mocks.call.mockResolvedValueOnce({
        ...configuration(),
        listing_policy_invalid,
      })
      const host = mount()
      await settle()
      expect(host.querySelector('[data-listing-policy-invalid]')).toBeNull()
      expect(button(host, 'Review & activate').disabled).toBe(true)
      await change(host, 'Unit Type', 'Villa')
      await change(host, 'Choice style for Bedrooms', 'cards')
      await click(host, 'Review & activate')
      expect(host.querySelector('[data-listing-policy-repair]')).toBeNull()
      await click(host, 'Activate configuration')
      expect(calls('save_configuration')[0][1]).toEqual({
        expected_revision: 'r1',
        rules: [row({ widget: 'cards' })],
      })
    },
  )
  it('blocks unsafe labels and retains no unauthorized manager data', async () => {
    const host = mount()
    await settle()
    await change(host, 'Document label: unit_layout', '<b>Floor Plan</b>')
    expect(host.querySelector('[data-listing-policy] b')).toBeNull()
    expect(host.textContent).toContain('Fix listing policy before activation')
    expect(button(host, 'Review & activate').disabled).toBe(true)
    expect(calls('save_configuration')).toHaveLength(0)
    mocks.manager = false
    const agentHost = mount()
    await settle()
    expect(agentHost.querySelector('[data-listing-policy]')).toBeNull()
    expect(controlPanelDraft.value).toBeNull()
  })
})
