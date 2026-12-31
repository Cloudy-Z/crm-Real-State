import { ref } from 'vue'
import { activeSettingsPage, showSettings } from '@/composables/settings'

export const CONTROL_PANEL_PAGE = 'Real Estate Control Panel'
export const FORM_POLICY_API = 'real_estate_crm_customs.form_policy'
export const controlPanelRequest = ref(null)
// Keep an unsaved draft when navigating between settings pages; never persist it to a browser database.
export const controlPanelDraft = ref(null)
export const PRESENTATION_DEFAULTS = Object.freeze({
  widget: '',
  grid_columns: 0,
  badge: '',
})
export const WIDGET_LABELS = Object.freeze({
  cards: 'Cards',
  pills: 'Pills',
  segmented: 'Segmented buttons',
  search: 'Searchable choices',
})

/** Open the existing settings dialog, optionally focused on a saved Unit Type. Server APIs enforce manager access. */
export function openRealEstateControlPanel(unitType = '') {
  controlPanelRequest.value = { unitType: String(unitType || '') }
  activeSettingsPage.value = __(CONTROL_PANEL_PAGE)
  showSettings.value = true
}

export function ruleIdentity(rule) {
  return JSON.stringify([
    rule.scope,
    rule.target || '',
    rule.inventory_type || '',
    rule.context,
    rule.field_key,
  ])
}

export function sameSelection(rule, selection) {
  return (
    rule.scope === selection.scope &&
    (rule.target || '') === (selection.target || '') &&
    (rule.inventory_type || '') === (selection.inventory_type || '') &&
    rule.context === selection.context
  )
}

export function inheritedRule(selection, key) {
  return {
    ...selection,
    field_key: key,
    mode: 'Default',
    position: 0,
    column: 0,
    label: '',
  }
}

export function hasOverride(rule) {
  return (
    (rule.mode || 'Default') !== 'Default' ||
    Boolean(
      Number(rule.position) ||
      Number(rule.column) ||
      rule.label ||
      rule.widget ||
      rule.grid_columns ||
      rule.badge,
    )
  )
}

function presentationOverrides(rule) {
  return Object.fromEntries(
    Object.entries(PRESENTATION_DEFAULTS).flatMap(([key, fallback]) =>
      rule[key] !== undefined && rule[key] !== fallback
        ? [[key, rule[key]]]
        : [],
    ),
  )
}

export function canonicalRules(rules) {
  return rules
    .filter(hasOverride)
    .map((rule) => ({
      scope: rule.scope,
      target: rule.scope === 'Global' ? '' : rule.target || '',
      inventory_type: rule.inventory_type || '',
      context: rule.context,
      field_key: rule.field_key,
      mode: rule.mode || 'Default',
      position: Number(rule.position) || 0,
      column: Number(rule.column) || 0,
      label: rule.label || '',
      ...presentationOverrides(rule),
    }))
    .sort((a, b) => ruleIdentity(a).localeCompare(ruleIdentity(b)))
}

export function updateRule(rules, selection, key, patch) {
  const current = rules.find(
    (rule) => sameSelection(rule, selection) && rule.field_key === key,
  )
  const next = { ...(current || inheritedRule(selection, key)), ...patch }
  for (const [attr, fallback] of Object.entries(PRESENTATION_DEFAULTS))
    if (next[attr] === fallback) delete next[attr]
  const rest = rules.filter(
    (rule) => !(sameSelection(rule, selection) && rule.field_key === key),
  )
  return hasOverride(next) ? [...rest, next] : rest
}

export function clearSelection(rules, selection) {
  return rules.filter((rule) => !sameSelection(rule, selection))
}

// Copy only explicit overrides for the displayed context/source. Never silently replace other contexts.
export function copySelection(rules, selection, destination) {
  const targetSelection = { ...selection, scope: 'Type', target: destination }
  return [
    ...clearSelection(rules, targetSelection),
    ...rules
      .filter((rule) => sameSelection(rule, selection))
      .map((rule) => ({ ...rule, scope: 'Type', target: destination })),
  ]
}

export function ruleChanges(before, after) {
  const old = new Map(
    canonicalRules(before).map((rule) => [ruleIdentity(rule), rule]),
  )
  const next = new Map(
    canonicalRules(after).map((rule) => [ruleIdentity(rule), rule]),
  )
  return [...new Set([...old.keys(), ...next.keys()])].sort().flatMap((key) => {
    const previous = old.get(key),
      current = next.get(key)
    return JSON.stringify(previous) === JSON.stringify(current)
      ? []
      : [{ previous, current, rule: current || previous }]
  })
}

export function validateDraft(rules, catalog) {
  const errors = []
  const identities = new Set()
  for (const rule of rules) {
    const field = catalog[rule.context]?.find(
      (item) => item.key === rule.field_key,
    )
    const name = field?.label || rule.field_key
    if (!field)
      errors.push(`${name}: this field is no longer in the editable catalog.`)
    else if (!field.modes?.includes(rule.mode))
      errors.push(`${name}: this mode is not allowed.`)
    if (
      !['Global', 'Category', 'Type'].includes(rule.scope) ||
      (rule.scope !== 'Global' && !rule.target)
    )
      errors.push(`${name}: choose a valid type or category.`)
    if (
      !['', 'Primary', 'Resale', 'International'].includes(
        rule.inventory_type || '',
      )
    )
      errors.push(`${name}: choose a physical inventory source.`)
    if (
      rule.context === 'Owner' &&
      !['', 'Resale'].includes(rule.inventory_type || '')
    )
      errors.push(
        `${name}: Owner intake only supports Resale or general rules.`,
      )
    if (
      !Number.isInteger(Number(rule.position)) ||
      Number(rule.position) < 0 ||
      Number(rule.position) > 999
    )
      errors.push(`${name}: order must be a whole number from 0 to 999.`)
    if (
      !Number.isInteger(Number(rule.column)) ||
      Number(rule.column) < 0 ||
      Number(rule.column) > 3 ||
      ((rule.context === 'Interest' || !field?.column) && Number(rule.column))
    )
      errors.push(`${name}: choose an allowed column.`)
    if ((rule.label || '').length > 60 || /[<>{}\r\n]/.test(rule.label || ''))
      errors.push(`${name}: use a plain-text label of up to 60 characters.`)
    if (
      field?.presentation_only &&
      ((rule.mode || 'Default') !== 'Default' ||
        rule.label ||
        Number(rule.position) ||
        Number(rule.column))
    )
      errors.push(
        `${name}: presentation only; identity, label and order stay unchanged.`,
      )
    if (!(field?.widgets || ['']).includes(rule.widget ?? ''))
      errors.push(`${name}: choose a supported widget.`)
    if (
      !Number.isInteger(rule.grid_columns ?? 0) ||
      !(field?.grid_columns || [0]).includes(rule.grid_columns ?? 0)
    )
      errors.push(
        `${name}: grid columns must be an allowed whole number from 0 to 4.`,
      )
    if (!(field?.badges || ['']).includes(rule.badge ?? ''))
      errors.push(`${name}: choose a supported badge setting.`)
    const identity = ruleIdentity(rule)
    if (identities.has(identity)) errors.push(`${name}: duplicate rule.`)
    identities.add(identity)
  }
  return errors
}

export function previewSelection(selection, types = [], categories = []) {
  return {
    context: selection.context,
    unit_types:
      selection.scope === 'Type'
        ? [selection.target].filter(Boolean)
        : [...new Set(types.filter(Boolean))],
    unit_categories:
      selection.scope === 'Category'
        ? [selection.target].filter(Boolean)
        : [...new Set(categories.filter(Boolean))],
    inventory_type:
      selection.context === 'Owner' ? 'Resale' : selection.inventory_type || '',
  }
}

export function previewFields(catalog, fields = {}) {
  return catalog
    .map((field) => ({
      ...field,
      ...fields[field.key],
      label: fields[field.key]?.label || field.label,
      mode: fields[field.key]?.mode || 'Default',
      position: fields[field.key]?.position || field.position,
      column: fields[field.key]?.column || field.column,
      widget: fields[field.key]?.widget || '',
      grid_columns: fields[field.key]?.grid_columns || 0,
      badge: fields[field.key]?.badge || '',
      configured: Boolean(fields[field.key]),
    }))
    .sort(
      (a, b) =>
        String(a.section).localeCompare(String(b.section)) ||
        (a.column || 0) - (b.column || 0) ||
        (a.position || 0) - (b.position || 0),
    )
}

export function presentationSummary(rule = {}, key = '') {
  return [
    rule.widget
      ? key === 'destination'
        ? rule.widget === 'search'
          ? 'Searchable card grid'
          : 'Card grid'
        : WIDGET_LABELS[rule.widget]
      : '',
    rule.grid_columns ? `Choice grid: ${rule.grid_columns} columns` : '',
    rule.badge === 'show'
      ? 'Show badges'
      : rule.badge === 'hide'
        ? 'Hide badges'
        : '',
  ]
    .filter(Boolean)
    .join(', ')
}

export const LISTING_STATUSES = Object.freeze([
  'Ready to Move',
  'Off Plan',
  'Due this month',
  'Overdue',
  'Legacy Ready (Unconfirmed)',
])
export const LISTING_BUILTINS = Object.freeze([
  'unit_layout',
  'payment_sheet',
  'unit_photo',
  'building_design',
])
export const LISTING_TRIGGERS = Object.freeze([
  ['always', 'Every unit'],
  ['outstanding', 'Remaining installments'],
  ['rtm', 'Ready to Move group'],
  ['pending', 'Awaiting handover group'],
  ['never', 'Disabled'],
])
export const LISTING_MAX_DOCUMENTS = 50
export const LISTING_RESERVED_KEYS = Object.freeze([
  'name',
  'doctype',
  'docstatus',
  'parent',
  'parenttype',
  'parentfield',
  'idx',
  'owner',
  'creation',
  'modified',
  'modified_by',
  'file',
  'file_url',
  'document_key',
  'website_documents',
  'list_on_website',
  'owner_documents',
  'listing_agreement_file',
  'listing_agreement',
  'ownership_document_file',
  'owner_id_document_file',
  'owner_id',
  'ownership_proof',
  'ownership_contract',
  'title_deed',
  'contract_file',
  'contract_attachment',
  'constructor',
  'prototype',
  'frappe',
  'eval',
  'exec',
  'script',
  'javascript',
  'rules',
])
const plainListingText = (value) =>
  typeof value === 'string' && value.trim() && !/[<>{}`\p{C}]/u.test(value)

export function cloneListingPolicy(policy) {
  return policy
    ? {
        precedence: policy.precedence,
        rtm_statuses: [...policy.rtm_statuses],
        pending_statuses: [...policy.pending_statuses],
        documents: policy.documents.map((row) => ({
          ...row,
          exclude_types: [...row.exclude_types],
        })),
      }
    : null
}

export function validateListingDraft(policy) {
  if (!policy) return [] // An older server does not expose listing policy.
  const errors = []
  if (
    Object.keys(policy).sort().join(',') !==
    'documents,pending_statuses,precedence,rtm_statuses'
  )
    errors.push('Listing documents: unsupported policy attribute.')
  if (!['rtm', 'pending', 'both'].includes(policy.precedence))
    errors.push('Listing documents: choose an overlap rule.')
  for (const key of ['rtm_statuses', 'pending_statuses']) {
    if (
      !Array.isArray(policy[key]) ||
      policy[key].some((status) => !LISTING_STATUSES.includes(status)) ||
      new Set(policy[key]).size !== policy[key].length
    )
      errors.push(
        'Listing documents: select only supported delivery statuses without duplicates.',
      )
  }
  if (
    !Array.isArray(policy.documents) ||
    policy.documents.length > LISTING_MAX_DOCUMENTS
  )
    return [
      ...errors,
      'Listing documents: use a bounded list of document rules.',
    ]
  const keys = new Set(),
    labels = new Set(),
    references = new Set()
  for (const row of policy.documents) {
    if (
      !row ||
      typeof row !== 'object' ||
      Object.keys(row).sort().join(',') !==
        'exclude_empty_land,exclude_types,key,label,severity,trigger'
    ) {
      errors.push('Listing documents: unsupported document attribute.')
      continue
    }
    const name = row.label || row.key || 'Document'
    if (
      typeof row.key !== 'string' ||
      !/^[a-z][a-z0-9_]{0,59}$/.test(row.key) ||
      LISTING_RESERVED_KEYS.includes(row.key) ||
      keys.has(row.key)
    )
      errors.push(`${name}: document keys must be unique stable names.`)
    keys.add(row.key)
    if (
      !plainListingText(row.label) ||
      row.label.length > 100 ||
      labels.has(row.label.normalize('NFKC').trim().toLowerCase())
    )
      errors.push(
        `${name}: use a plain-text document label of up to 100 characters.`,
      )
    if (typeof row.label === 'string')
      labels.add(row.label.normalize('NFKC').trim().toLowerCase())
    if (!LISTING_TRIGGERS.some(([key]) => key === row.trigger))
      errors.push(`${name}: choose when this document is needed.`)
    if (typeof row.exclude_empty_land !== 'boolean')
      errors.push(`${name}: choose whether confirmed empty land is excluded.`)
    if (
      !Array.isArray(row.exclude_types) ||
      row.exclude_types.length > 100 ||
      row.exclude_types.some(
        (type) => !plainListingText(type) || type.length > 140,
      ) ||
      new Set(row.exclude_types).size !== row.exclude_types.length
    )
      errors.push(`${name}: select valid Unit Types without duplicates.`)
    if (Array.isArray(row.exclude_types))
      for (const name of row.exclude_types) references.add(name)
    if (!['required', 'warning'].includes(row.severity))
      errors.push(`${name}: choose required or warning.`)
  }
  if (LISTING_BUILTINS.some((key) => !keys.has(key)))
    errors.push(
      'Keep the four standard documents; disable them instead of removing them.',
    )
  if (references.size > 500)
    errors.push(
      'Listing documents: use at most 500 distinct Unit Type exclusions.',
    )
  return errors
}

export function listingDocumentSummary(row) {
  if (!row) return 'Not configured'
  return [
    row.label,
    row.trigger === 'never'
      ? 'Disabled'
      : LISTING_TRIGGERS.find(([key]) => key === row.trigger)?.[1],
    row.severity === 'required'
      ? 'Required for website listing'
      : 'Warning only',
    row.exclude_empty_land ? 'Except confirmed empty land' : '',
    row.exclude_types?.length
      ? `Except Unit Types: ${row.exclude_types.join(', ')}`
      : '',
  ]
    .filter(Boolean)
    .join(' · ')
}

export function listingPolicyChanges(before, after) {
  if (!before || !after) return []
  const result = []
  const precedenceLabels = {
    rtm: 'Ready to Move wins',
    pending: 'Awaiting handover wins',
    both: 'Require both groups',
  }
  if (before.precedence !== after.precedence)
    result.push({
      key: 'precedence',
      label: 'Delivery overlap',
      previous: precedenceLabels[before.precedence],
      current: precedenceLabels[after.precedence],
    })
  for (const [key, label] of [
    ['rtm_statuses', 'Ready to Move mappings'],
    ['pending_statuses', 'Awaiting handover mappings'],
  ])
    if (
      JSON.stringify([...before[key]].sort()) !==
      JSON.stringify([...after[key]].sort())
    )
      result.push({
        key,
        label,
        previous: before[key].join(', ') || 'None',
        current: after[key].join(', ') || 'None',
      })
  const old = new Map(before.documents.map((row) => [row.key, row]))
  const next = new Map(after.documents.map((row) => [row.key, row]))
  for (const key of new Set([...old.keys(), ...next.keys()])) {
    const previous = old.get(key),
      current = next.get(key)
    const canonical = (row) =>
      row
        ? JSON.stringify({
            ...row,
            exclude_types: [...row.exclude_types].sort(),
          })
        : ''
    if (canonical(previous) !== canonical(current))
      result.push({
        key,
        label: current?.label || previous?.label,
        previous: listingDocumentSummary(previous),
        current: listingDocumentSummary(current),
      })
  }
  return result
}

/** Illustrative policy preview, not eligibility or a substitute for private File validation. */
export function previewListingPolicy(policy, sample) {
  let rtm = policy.rtm_statuses.includes(sample.status),
    pending = policy.pending_statuses.includes(sample.status)
  if (rtm && pending) {
    if (policy.precedence === 'rtm') pending = false
    if (policy.precedence === 'pending') rtm = false
  }
  return policy.documents.map((row) => {
    const excluded =
      (row.exclude_empty_land && sample.emptyLand) ||
      row.exclude_types.includes(sample.unitType)
    const active =
      !excluded &&
      {
        always: true,
        outstanding: sample.outstanding,
        rtm,
        pending,
        never: false,
      }[row.trigger]
    return {
      ...row,
      active: Boolean(active),
      reason:
        row.trigger === 'never'
          ? 'Disabled'
          : excluded
            ? 'Excluded for this example'
            : active
              ? row.severity === 'required'
                ? 'Required for website listing'
                : 'Warning only'
              : 'Not needed in this example',
    }
  })
}
