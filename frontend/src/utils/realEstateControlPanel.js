import { ref } from 'vue'
import { activeSettingsPage, showSettings } from '@/composables/settings'

export const CONTROL_PANEL_PAGE = 'Real Estate Control Panel'
export const FORM_POLICY_API = 'real_estate_crm_customs.form_policy'
export const controlPanelRequest = ref(null)
// Keep an unsaved draft when navigating between settings pages; never persist it to a browser database.
export const controlPanelDraft = ref(null)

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
    rule.mode !== 'Default' ||
    Boolean(Number(rule.position) || Number(rule.column) || rule.label)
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
    }))
    .sort((a, b) => ruleIdentity(a).localeCompare(ruleIdentity(b)))
}

export function updateRule(rules, selection, key, patch) {
  const current = rules.find(
    (rule) => sameSelection(rule, selection) && rule.field_key === key,
  )
  const next = { ...(current || inheritedRule(selection, key)), ...patch }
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
    if (rule.label.length > 60 || /[<>{}\r\n]/.test(rule.label))
      errors.push(`${name}: use a plain-text label of up to 60 characters.`)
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
      configured: Boolean(fields[field.key]),
    }))
    .sort(
      (a, b) =>
        String(a.section).localeCompare(String(b.section)) ||
        (a.column || 0) - (b.column || 0) ||
        (a.position || 0) - (b.position || 0),
    )
}
