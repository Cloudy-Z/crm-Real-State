import { realEstateDependentLinkFilters } from './realEstate'
import { evaluateDependsOnValue } from './expressions'

// Match by field name even when an installed custom layout moves fields.
const intakeInput = new Set([
  'unit_number', 'unit_category', 'physical_unit_type', 'destination', 'developer', 'project',
  'finishing_type', 'delivery_date', 'bedrooms', 'has_nanny_room', 'floor', 'number_of_floors',
  'bua', 'area_uom', 'land_area', 'garden_area', 'roof_area', 'terrace_area', 'bathrooms',
  'has_driver_room', 'has_storage_room', 'has_parking', 'installments_status', 'room_counts_confirmed', 'is_empty_land', 'fast_selling', 'pricing_method',
  'paid', 'remaining', 'over_type', 'over_price', 'maintenance_included', 'paid_maintenance',
  'remaining_maintenance', 'rental_monthly_rate', 'rental_daily_rate',
])
const projections = new Set(['total_at_contract', 'over_gross', 'down_payment', 'total_selling_price', 'total_maintenance'])
const evidence = new Set(['unit_layout', 'payment_sheet', 'unit_photo', 'building_design'])
const roomFields = ['bedrooms', 'bathrooms', 'has_nanny_room', 'has_driver_room', 'room_counts_confirmed']
const landFields = ['floor', 'number_of_floors', 'has_storage_room', 'has_parking', 'garden_area', 'terrace_area', 'roof_area']
const checked = value => value === true || value === 1 || value === '1'

function activeSettings(doc, settings) {
  if (!settings || !checked(settings.is_active)) return null
  if (settings.name !== doc.physical_unit_type) return null
  if (doc.unit_category && settings.unit_category !== doc.unit_category) return null
  return settings
}

// Only readable, active master settings may change the form. Never infer land
// from a label/category, or treat missing/denied settings as an empty-land grant.
export function unitFieldPolicy(doc, { typeSettings = null, ownerIntake = false, persistedOwner = '', persistedDoc = {}, isNew = false } = {}) {
  const settings = activeSettings(doc, typeSettings)
  const land = Boolean(settings && checked(settings.is_land))
  const standalone = Boolean(settings && checked(settings.can_exist_outside_compound))
  const emptyLand = land && checked(doc.is_empty_land)
  const policy = { listing_purpose: { hidden: 1 } }
  const hide = key => { policy[key] = { ...(policy[key] || {}), hidden: 1 } }
  for (const key of projections) policy[key] = { read_only: 1 }
  policy.status = { read_only: 1, ...(ownerIntake ? { hidden: 1 } : {}) }
  if (ownerIntake || persistedOwner) policy.owner_lead = { read_only: 1 }
  if (ownerIntake) policy.inventory_type = { read_only: 1 }
  if (isNew || ownerIntake) for (const key of evidence) hide(key)
  policy.is_empty_land = {
    label: 'I confirm this is empty land',
    description: 'Check only after explicitly confirming that this land is empty. The Unit Type alone does not confirm it.',
    depends_on: '',
    ...(!land ? { hidden: 1 } : {}),
  }
  if (settings && (land || !checked(settings.room_counts_applicable))) {
    for (const key of roomFields) hide(key)
  }
  if (standalone) {
    for (const key of ['developer', 'project']) policy[key] = { reqd: 0, mandatory_depends_on: '' }
  }
  // Retain the geography of saved linked land. A project left in an unsaved
  // draft before a type change is not an existing linked location.
  if (land && standalone && !persistedDoc.project) {
    hide('developer')
    hide('project')
  }
  if (land) for (const key of landFields) hide(key)
  if (emptyLand) {
    hide('bua')
    hide('finishing_type')
    if (!doc.unit_layout) hide('unit_layout')
    else if (!isNew && !ownerIntake) policy.unit_layout = { depends_on: '' }
  }
  return policy
}

export function ownerIntakePayload(doc, options) {
  const guarded = options ? unitDraftPayload(doc, options.tabs || [], { ...options, ownerIntake: true }) : doc
  return Object.fromEntries(Object.entries(guarded).filter(([key, value]) => intakeInput.has(key) && value !== undefined))
}

export function unitFormTabs(tabs, doc, options = {}) {
  const { ownerIntake = false } = options
  const filters = realEstateDependentLinkFilters('Real Estate Unit', doc)
  const policy = unitFieldPolicy(doc, options)
  return (tabs || []).map(tab => ({ ...tab, sections: (tab.sections || []).map(section => ({
    ...section,
    columns: (section.columns || []).map(column => ({ ...column, fields: (column.fields || []).flatMap(field => {
      const key = field.fieldname
      if (key === 'listing_purpose' || ((options.isNew || ownerIntake) && evidence.has(key))) return []
      if (ownerIntake && !intakeInput.has(key) && !projections.has(key) && !['owner_lead', 'inventory_type'].includes(key)) return []
      const changes = policy[key] || {}
      return [{ ...field, ...(filters[key] || {}), ...changes,
        // Never lower the permissions returned by the layout service.
        ...(field.hidden ? { hidden: 1 } : {}),
        ...(field.read_only ? { read_only: 1 } : {}),
      }]
    }) })).filter(column => column.fields.length),
  })).filter(section => section.columns.length) })).filter(tab => tab.sections.length)
}

// Used by generic form validation/rendering as a separate policy layer. Form
// Script overrides still work, but cannot expose an intake/permission-hidden
// field or unlock a workflow-controlled field.
export function unitLayoutPolicy(tabs, doc, options = {}) {
  const policy = unitFieldPolicy(doc, options)
  for (const tab of unitFormTabs(tabs, doc, options)) {
    for (const section of tab.sections || []) {
      for (const column of section.columns || []) {
        for (const field of column.fields || []) {
          if (field.hidden || section.hidden || tab.hidden) policy[field.fieldname] = { ...(policy[field.fieldname] || {}), hidden: 1 }
          if (field.read_only) policy[field.fieldname] = { ...(policy[field.fieldname] || {}), read_only: 1 }
        }
      }
    }
  }
  return policy
}

// Guard the submitted copy, not the form/history. New hidden drafts are omitted;
// saved hidden/locked fields retain their original values, never a stale edit.
export function unitDraftPayload(doc, tabs, options = {}) {
  const payload = { ...doc }
  const original = options.persistedDoc || {}
  const policy = unitLayoutPolicy(tabs, doc, options)
  const guard = key => {
    const verifiedType = activeSettings(doc, options.typeSettings)
    if (key === 'is_empty_land' && verifiedType && !checked(verifiedType.is_land) &&
      (doc.physical_unit_type !== original.physical_unit_type || doc.unit_category !== original.unit_category)) {
      payload.is_empty_land = 0
      return
    }
    if (Object.hasOwn(original, key)) payload[key] = original[key]
    else delete payload[key]
  }
  for (const [key, properties] of Object.entries(policy)) {
    if (properties.hidden || properties.read_only) {
      // New purpose is derived from the Owner, not an agent-facing control.
      if (key === 'listing_purpose' && options.isNew && !options.ownerIntake) continue
      guard(key)
    }
  }
  for (const tab of unitFormTabs(tabs, doc, options)) {
    for (const section of tab.sections || []) {
      for (const column of section.columns || []) {
        for (const field of column.fields || []) {
          if (field.hidden || field.read_only || tab.hidden || section.hidden ||
            (field.depends_on && !evaluateDependsOnValue(field.depends_on, doc))) guard(field.fieldname)
        }
      }
    }
  }
  return payload
}

// A fresh instance belongs to one form/dialog. get_list enforces row/read
// permissions; no unrestricted get_value fallback and no cross-user cache.
export function createUnitTypeSettings(call, state = { settings: null, pending: false, error: '' }) {
  let sequence = 0
  let lastDoc
  let lastKey
  let flight = Promise.resolve()
  function current(doc) { return activeSettings(doc, state.settings) }
  function update(doc) {
    const key = JSON.stringify([doc.physical_unit_type || '', doc.unit_category || ''])
    if (lastDoc === doc && lastKey === key) return flight
    const changed = lastDoc === doc && lastKey !== undefined
    lastDoc = doc
    lastKey = key
    const request = ++sequence
    state.settings = null
    state.error = ''
    // A confirmation cannot silently follow a different type/category. The
    // persisted original remains untouched and is retained when hidden.
    if (changed && checked(doc.is_empty_land)) doc.is_empty_land = 0
    if (!doc.physical_unit_type) { state.pending = false; return Promise.resolve() }
    const type = doc.physical_unit_type
    const category = doc.unit_category
    state.pending = true
    flight = (async () => {
      try {
        const rows = await call('frappe.client.get_list', {
          doctype: 'Real Estate Unit Type',
          filters: { name: type, is_active: 1 },
          fields: ['name', 'unit_category', 'is_active', 'is_land', 'can_exist_outside_compound', 'room_counts_applicable'],
          limit_page_length: 1,
        })
        if (request !== sequence || doc.physical_unit_type !== type || doc.unit_category !== category) return
        const row = rows?.[0]
        if (row && category && row.unit_category !== category) {
          if (changed) doc.physical_unit_type = ''
          state.error = 'Choose an active Unit Type in this Unit Category.'
          return
        }
        state.settings = activeSettings(doc, row)
        if (!state.settings) state.error = 'Unit Type settings are unavailable or not permitted. The server will validate the Unit.'
      } catch {
        if (request === sequence) state.error = 'Unit Type settings are unavailable or not permitted. The server will validate the Unit.'
      } finally {
        if (request === sequence) state.pending = false
      }
    })()
    return flight
  }
  function invalidate() { ++sequence; lastDoc = null; lastKey = undefined; state.settings = null; state.pending = false }
  return { state, update, current, invalidate }
}

// Resolve a Compound/Phase without overwriting newer selections or geography.
export async function syncUnitProject(doc, previous, call) {
  if (!doc.project || doc.project === previous.project) return
  const project = doc.project
  const destination = doc.destination
  const developer = doc.developer
  const row = await call('frappe.client.get_value', { doctype: 'Real Estate Project', filters: project, fieldname: ['developer', 'destination'] })
  if (doc.project !== project || doc.destination !== destination || doc.developer !== developer || !row) return
  doc.developer = row.developer || ''
  doc.destination = row.destination || ''
}

const readinessLabels = {
  owner_listing_status: 'Complete the Owner listing workflow', owner_listing_eligibility: 'Verify Owner evidence, agreement and listing dates',
  positive_sale_price: 'Set a positive Total Selling Price', positive_rent: 'Enter a monthly or daily rent', positive_area: 'Enter built-up or land area',
  room_counts_confirmed: 'Confirm the bedroom and bathroom counts', installments_status: 'Confirm whether installments remain',
  installments_status_consistency: 'Mark installments as outstanding when a balance remains', unit_layout: 'Attach the private Unit floor plan (except confirmed empty land)',
  payment_sheet: 'Attach the private payment sheet for outstanding installments', unit_photo: 'Attach a private photo of this ready-to-move Unit',
  building_design: 'Attach the private Building Design for future delivery, including empty land',
  project: 'Choose a Compound or Phase', active_unit_type: 'Choose an active Unit Type', valid_project: 'Complete the Compound geography',
  project_geography_consistency: 'Correct the Unit and Compound geography', destination_country: 'Set the Destination country',
  available: 'The Unit must be Available', listing_purpose_for_deal: 'The Owner intent does not cover this transaction',
}
export function readinessLabel(code) { return readinessLabels[code] || String(code).replaceAll('_', ' ') }
