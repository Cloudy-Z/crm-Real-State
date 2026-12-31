import { realEstateDependentLinkFilters } from './realEstate'
import { evaluateDependsOnValue } from './expressions'
import { BUILTIN_DOCUMENTS, listingEvidencePayload } from './websiteListing'

// Match by field name even when an installed custom layout moves fields.
const intakeInput = new Set([
  'listing_purpose', 'unit_number', 'unit_category', 'physical_unit_type', 'destination', 'developer', 'project',
  'finishing_type', 'delivery_date', 'bedrooms', 'has_nanny_room', 'floor', 'number_of_floors',
  'bua', 'area_uom', 'land_area', 'garden_area', 'roof_area', 'terrace_area', 'bathrooms',
  'has_driver_room', 'has_storage_room', 'has_parking', 'installments_status', 'room_counts_confirmed', 'is_empty_land', 'fast_selling', 'pricing_method',
  'paid', 'remaining', 'over_type', 'over_price', 'maintenance_included', 'paid_maintenance',
  'remaining_maintenance', 'rental_monthly_rate', 'rental_daily_rate',
])
const projections = new Set(['total_at_contract', 'over_gross', 'down_payment', 'total_selling_price', 'total_maintenance'])
const evidence = new Set(BUILTIN_DOCUMENTS)
const listingManaged = new Set([...evidence, 'website_documents', 'list_on_website'])
const identities = new Set(['unit_number', 'unit_category', 'physical_unit_type', 'inventory_type', 'destination', 'owner_lead'])
const classification = new Set(['listing_purpose', 'unit_category', 'inventory_type', 'physical_unit_type', 'owner_lead'])
const location = new Set(['destination', 'developer', 'project'])
const finance = new Set(['paid', 'remaining', 'over_type', 'over_price', 'maintenance_included', 'paid_maintenance', 'remaining_maintenance', 'rental_monthly_rate', 'rental_daily_rate', 'installments_status', ...projections])
const ownerPaperwork = new Set(['owner_documents', 'listing_agreement_type', 'listing_agreement_reference', 'listing_agreement_signed_on', 'listing_agreement_expires_on', 'listing_commission_percent', 'listing_agreement_file'])
const modeInputs = new Set(['developer', 'project', 'floor', 'number_of_floors', 'bua', 'land_area', 'garden_area', 'roof_area', 'terrace_area', 'bedrooms', 'bathrooms', 'has_nanny_room', 'has_driver_room', 'has_storage_room', 'has_parking', 'fast_selling', 'installments_status'])
const nonRequiredInputs = new Set(['has_nanny_room', 'has_driver_room', 'has_storage_room', 'has_parking', 'fast_selling', 'installments_status'])
const roomFields = ['bedrooms', 'bathrooms', 'has_nanny_room', 'has_driver_room', 'room_counts_confirmed']
const landFields = ['floor', 'number_of_floors', 'has_storage_room', 'has_parking', 'garden_area', 'terrace_area', 'roof_area']
const zeroAllowed = new Set(['floor', 'bedrooms', 'bathrooms'])
const checked = value => value === true || value === 1 || value === '1'

function activeSettings(doc, settings) {
  if (!settings || !checked(settings.is_active)) return null
  if (settings.name !== doc.physical_unit_type) return null
  if (doc.unit_category && settings.unit_category !== doc.unit_category) return null
  return settings
}

// One progression for Unit, Owner and the document section. This controls
// presentation only: the Unit controller remains the final authority.
export function unitIntakeStep(doc, { typeSettings = null, schema = null } = {}) {
  const settings = activeSettings(doc, typeSettings)
  if (!doc.unit_category || !doc.inventory_type || !settings) return 0
  const standalone = checked(settings.can_exist_outside_compound)
  if (!doc.destination || ((!standalone || schema?.fields?.project?.mode === 'Required') && !doc.project) ||
    ((doc.project || schema?.fields?.developer?.mode === 'Required') && !doc.developer)) return 1
  const emptyLand = checked(settings.is_land) && checked(doc.is_empty_land)
  if (!String(doc.unit_number || '').trim() || !doc.delivery_date || (!emptyLand && !doc.finishing_type)) return 2
  return 3
}

// Only readable, active master settings may change the form. Never infer land
// from a label/category, or treat missing/denied settings as an empty-land grant.
export function unitFieldPolicy(doc, { typeSettings = null, ownerIntake = false, persistedOwner = '', persistedDoc = {}, isNew = false, progressive = false, schema = null, canConfirmHandover = true } = {}) {
  const settings = activeSettings(doc, typeSettings)
  const land = Boolean(settings && checked(settings.is_land))
  const standalone = Boolean(settings && checked(settings.can_exist_outside_compound))
  const emptyLand = land && checked(doc.is_empty_land)
  const policy = {}
  // These are presentation/requiredness overrides, not authority to unlock
  // workflow/permission fields. Structural locks below always win.
  for (const [key, rule] of Object.entries(schema?.fields || {})) {
    if (!intakeInput.has(key) && !identities.has(key) && !projections.has(key)) continue
    const changes = {}
    if (rule.label) changes.label = rule.label
    if (['', 'cards', 'pills', 'segmented', 'search'].includes(rule.widget)) changes.widget = rule.widget
    if (Number.isInteger(rule.grid_columns) && rule.grid_columns >= 0 && rule.grid_columns <= 4) changes.grid_columns = rule.grid_columns
    if (['', 'show', 'hide'].includes(rule.badge)) changes.badge = rule.badge
    changes.property_choices = true
    if (modeInputs.has(key) && (!['developer', 'project'].includes(key) || standalone)) {
      if (rule.mode === 'Hidden') Object.assign(changes, { hidden: 1, reqd: 0, mandatory_depends_on: '' })
      if (rule.mode === 'Optional') Object.assign(changes, { reqd: 0, mandatory_depends_on: '' })
      if (rule.mode === 'Required' && !nonRequiredInputs.has(key)) Object.assign(changes, { reqd: 1, mandatory_depends_on: '' })
      if (rule.mode === 'Read Only') Object.assign(changes, { read_only: 1, reqd: 0, mandatory_depends_on: '' })
    }
    policy[key] = changes
  }
  policy.listing_purpose = { ...(policy.listing_purpose || {}), hidden: 0, label: policy.listing_purpose?.label || 'Available for', reqd: 1, read_only: !isNew && !ownerIntake && persistedDoc.status && persistedDoc.status !== 'Available' ? 1 : 0,
    rent_allowed: doc.inventory_type === 'Resale' && Boolean(doc.owner_lead) && (schema?.market?.resale_rent !== false || listingPurposeSides(persistedDoc.listing_purpose).includes('Rent')) }
  const selectedSides = listingPurposeSides(doc.listing_purpose || 'For Sale')
  if (!selectedSides.includes('Buy')) for (const key of ['paid','remaining','over_price','over_type','maintenance_included','paid_maintenance','remaining_maintenance', ...projections]) policy[key] = { ...(policy[key] || {}), hidden: 1, reqd: 0, mandatory_depends_on: '' }
  if (!selectedSides.includes('Rent')) for (const key of ['rental_monthly_rate','rental_daily_rate']) policy[key] = { ...(policy[key] || {}), hidden: 1, reqd: 0, mandatory_depends_on: '' }
  const hide = key => { policy[key] = { ...(policy[key] || {}), hidden: 1, reqd: 0, mandatory_depends_on: '' } }
  if (isNew || ownerIntake) {
    for (const key of ['unit_number', 'inventory_type', 'physical_unit_type', 'destination', 'finishing_type', 'delivery_date', 'area_uom', 'pricing_method']) {
      policy[key] = { ...(policy[key] || {}), reqd: 1, mandatory_depends_on: '' }
    }
  }
  for (const key of projections) policy[key] = { ...(policy[key] || {}), read_only: 1, reqd: 0, mandatory_depends_on: '' }
  policy.status = { ...(policy.status || {}), read_only: 1, reqd: 0, mandatory_depends_on: '', ...(ownerIntake ? { hidden: 1 } : {}) }
  if (ownerIntake || persistedOwner) policy.owner_lead = { ...(policy.owner_lead || {}), read_only: 1 }
  if (ownerIntake) policy.inventory_type = { ...(policy.inventory_type || {}), read_only: 1 }
  if (!canConfirmHandover) {
    for (const key of ['handover_confirmed', 'handover_confirmed_on']) {
      if (isNew) hide(key)
      else policy[key] = { ...policy[key], read_only: 1, reqd: 0, mandatory_depends_on: '' }
    }
  }
  if (!doc.owner_lead || isNew) for (const key of ownerPaperwork) hide(key)
  // Raw evidence fields/tables/toggles are replaced by one shared reactive
  // Listing Documents section on every Unit path, including historical edits.
  for (const key of listingManaged) hide(key)
  policy.is_empty_land = {
    label: 'I confirm this is empty land',
    description: 'Check only after explicitly confirming that this land is empty. The Unit Type alone does not confirm it.',
    depends_on: '',
    ...(policy.is_empty_land || {}),
    ...(!land ? { hidden: 1, reqd: 0, mandatory_depends_on: '' } : {}),
  }
  if (settings && (land || !checked(settings.room_counts_applicable))) {
    for (const key of roomFields) hide(key)
  }
  if (standalone) {
    for (const key of ['developer', 'project']) policy[key] = { reqd: 0, mandatory_depends_on: '', ...(policy[key] || {}) }
  }
  // Retain the geography of saved linked land. A project left in an unsaved
  // draft before a type change is not an existing linked location.
  if (land && standalone && !persistedDoc.project) {
    for (const key of ['developer', 'project']) {
      if (!['Required', 'Optional'].includes(schema?.fields?.[key]?.mode)) hide(key)
    }
  }
  if (land) for (const key of landFields) hide(key)
  if (emptyLand) {
    hide('bua')
    hide('finishing_type')
  }
  if (progressive && (isNew || ownerIntake)) {
    const step = unitIntakeStep(doc, { typeSettings, schema })
    for (const key of [...intakeInput, ...projections, ...identities, 'status', 'handover_confirmed', 'handover_confirmed_on']) {
      if (classification.has(key)) continue
      if (step < 1 || (step < 2 && !location.has(key)) || (step < 3 && finance.has(key))) hide(key)
    }
    hide('scheduled_showings')
    if (!doc.destination) { hide('developer'); hide('project') }
    if (settings && !standalone && step >= 1 && doc.destination) {
      policy.project = { ...policy.project, reqd: 1, mandatory_depends_on: '' }
    }
    if (!ownerIntake && doc.inventory_type === 'Primary') hide('owner_lead')
    if (!ownerIntake && doc.inventory_type === 'Resale') policy.owner_lead = { ...policy.owner_lead, reqd: 1 }
    if (!doc.owner_lead && !ownerIntake) hide('pricing_method')
    if (!doc.unit_category || !doc.inventory_type) hide('physical_unit_type')
  }
  return policy
}

export function ownerIntakePayload(doc, options) {
  const guarded = options ? unitDraftPayload(doc, options.tabs || [], { ...options, ownerIntake: true }) : doc
  return Object.fromEntries(Object.entries(guarded).filter(([key, value]) => (intakeInput.has(key) || listingManaged.has(key)) && value !== undefined).map(([key, value]) => [key, key === 'website_documents'
    ? (Array.isArray(value) ? value : []).map(row => ({ document_key: row.document_key, file: row.file || '' })) : value]))
}

function sectionColumns(section, doc, options, policy, filters) {
  const { ownerIntake = false } = options
  const columns = (section.columns || []).map(column => ({ ...column, fields: [] }))
  const ranked = []
  ;(section.columns || []).forEach((column, columnIndex) => {
    ;(column.fields || []).forEach((field, index) => {
      const key = field.fieldname
      if (listingManaged.has(key)) return
      if (ownerIntake && !intakeInput.has(key) && !projections.has(key) && !['owner_lead', 'inventory_type'].includes(key)) return
      const changes = policy[key] || {}
      const rule = options.schema?.fields?.[key]
      // Columns are local to an existing section. Ignore out-of-range columns;
      // never move a field into another section or manufacture metadata.
      const target = Number.isInteger(rule?.column) && rule.column > 0 && rule.column <= Math.min(3, columns.length) ? rule.column - 1 : columnIndex
      const rank = Number.isInteger(rule?.position) && rule.position > 0 && rule.position <= 999 ? rule.position : (index + 1) * 10
      const transformed = { ...field, property_choices: true, ...(filters[key] || {}), ...changes,
        ...(field.hidden && key !== 'listing_purpose' ? { hidden: 1, reqd: 0, mandatory_depends_on: '' } : {}),
        ...((field.read_only && key !== 'listing_purpose') || field.fieldtype === 'Read Only' ? { read_only: 1, reqd: 0, mandatory_depends_on: '' } : {}),
      }
      // A schema Required can never contradict the physical type or turn a
      // derived/permission-locked control into a mandatory editable input.
      ranked.push({ target, rank, field: transformed })
    })
  })
  ranked.sort((a, b) => a.rank - b.rank)
  for (const entry of ranked) columns[entry.target].fields.push(entry.field)
  return columns.filter(column => column.fields.length)
}

export function unitFormTabs(tabs, doc, options = {}) {
  const filters = realEstateDependentLinkFilters('Real Estate Unit', doc)
  const policy = unitFieldPolicy(doc, options)
  const hasPurpose = (tabs || []).some(tab => (tab.sections || []).some(section => (section.columns || []).some(column => (column.fields || []).some(field => field.fieldname === 'listing_purpose'))))
  const layouts = hasPurpose ? tabs : [{ name: 'unit_purpose', label: 'Available for', sections: [{ name: 'unit_purpose', columns: [{ name: 'purpose', fields: [{ fieldname: 'listing_purpose', fieldtype: 'Select', label: 'Available for', options: 'For Sale\nFor Rent\nFor Sale or Rent' }] }] }] }, ...(tabs || [])]
  return (layouts || []).map(tab => ({ ...tab, sections: (tab.sections || []).map(section => {
    let columns = sectionColumns(section, doc, options, policy, filters)
    // Installed physical columns retain their names/order. Only a long, flat
    // financial section on a new intake gets balanced, consecutive columns.
    if ((options.isNew || options.ownerIntake) && columns.length === 1 && columns[0].fields.length >= 6 && columns[0].fields.some(field => projections.has(field.fieldname)) && columns[0].fields.every(field => projections.has(field.fieldname) || ['paid', 'remaining', 'over_type', 'over_price', 'maintenance_included', 'paid_maintenance', 'remaining_maintenance', 'rental_monthly_rate', 'rental_daily_rate'].includes(field.fieldname))) {
      const fields = columns[0].fields
      const size = Math.ceil(fields.length / 3)
      columns = Array.from({ length: 3 }, (_, index) => ({ ...columns[0], name: `${columns[0].name || 'finance'}_${index}`, fields: fields.slice(index * size, (index + 1) * size) })).filter(column => column.fields.length)
    }
    return { ...section, columns }
  }).filter(section => section.columns.length) })).filter(tab => tab.sections.length)
}

// Used by generic form validation/rendering as a separate policy layer. Form
// Script overrides still work, but cannot expose an intake/permission-hidden
// field or unlock a workflow-controlled field. Omitted fields are also excluded
// from the metadata-based mandatory validation, not just from rendered tabs.
export function unitLayoutPolicy(tabs, doc, options = {}) {
  const policy = unitFieldPolicy(doc, options)
  for (const tab of tabs || []) {
    for (const section of tab.sections || []) {
      for (const column of section.columns || []) {
        for (const field of column.fields || []) {
          const key = field.fieldname
          policy[key] = { property_choices: true, ...(policy[key] || {}) }
          if ((field.hidden && key !== 'listing_purpose') || section.hidden || tab.hidden ||
            (options.ownerIntake && !intakeInput.has(key) && !projections.has(key) && !['owner_lead', 'inventory_type'].includes(key))) {
            policy[key] = { ...(policy[key] || {}), hidden: 1, reqd: 0, mandatory_depends_on: '' }
          }
          if ((field.read_only && key !== 'listing_purpose') || field.fieldtype === 'Read Only') policy[key] = { ...(policy[key] || {}), read_only: 1, reqd: 0, mandatory_depends_on: '' }
          // Preserve conditional server locks even when a Form Script supplies
          // read_only:false. Project-derived geography is synchronized separately.
          if (field.read_only_depends_on && evaluateDependsOnValue(field.read_only_depends_on, doc)) {
            policy[key] = { ...(policy[key] || {}), read_only: 1, reqd: 0, mandatory_depends_on: '' }
          }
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
  const derivedGeography = new Set()
  for (const tab of tabs || []) {
    if (tab.hidden) continue
    for (const section of tab.sections || []) {
      if (section.hidden) continue
      for (const column of section.columns || []) {
        for (const field of column.fields || []) {
          if (['destination', 'developer'].includes(field.fieldname) && !field.read_only && !field.hidden && field.read_only_depends_on) derivedGeography.add(field.fieldname)
        }
      }
    }
  }
  const guard = key => {
    const verifiedType = activeSettings(doc, options.typeSettings)
    if (key === 'is_empty_land' && verifiedType && !checked(verifiedType.is_land) &&
      (doc.physical_unit_type !== original.physical_unit_type || doc.unit_category !== original.unit_category)) {
      payload.is_empty_land = 0
      return
    }
    // A Compound supplies these canonical parents; they are not free edits.
    // New/project-changed values have been resolved by syncUnitProject, and the
    // server rechecks their exact relationships on save.
    if (derivedGeography.has(key) && doc.project && options.schema?.fields?.[key]?.mode !== 'Read Only' && !policy[key]?.hidden &&
      doc.project !== original.project) return
    if (Object.hasOwn(original, key)) payload[key] = original[key]
    else delete payload[key]
  }
  for (const [key, properties] of Object.entries(policy)) {
    if (properties.hidden || properties.read_only) {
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
  if (options.listingDocuments) Object.assign(payload, listingEvidencePayload(doc, original, options.listingDocuments))
  return payload
}

// Only configured Required physical numbers add stricter checks. Zero room
// counts/floor are explicit values; commercial room confirmation remains a
// separate server gate. No new monetary requirement or formula is introduced.
export function unitPolicyValidation(tabs, doc, options = {}) {
  const failures = []
  const policy = unitLayoutPolicy(tabs, doc, options)
  for (const tab of unitFormTabs(tabs, doc, options)) {
    if (tab.hidden) continue
    for (const section of tab.sections || []) {
      if (section.hidden) continue
      for (const column of section.columns || []) {
        for (const field of column.fields || []) {
          const key = field.fieldname
          if (options.schema?.fields?.[key]?.mode !== 'Required' || !modeInputs.has(key) || nonRequiredInputs.has(key) || !field.reqd || policy[key]?.hidden || policy[key]?.read_only || field.hidden || field.read_only ||
            (field.depends_on && !evaluateDependsOnValue(field.depends_on, doc))) continue
          const value = doc[key]
          const label = field.label || key
          if (['Int', 'Float', 'Percent', 'Currency'].includes(field.fieldtype)) {
            const number = Number(value)
            if (value == null || String(value).trim() === '' || !Number.isFinite(number) || (zeroAllowed.has(key) ? number < 0 : number <= 0)) {
              failures.push(`${label}: ${zeroAllowed.has(key) ? 'enter zero or a positive number' : 'enter a positive number'}`)
            }
            if (Number.isFinite(number) && field.fieldtype === 'Int' && !Number.isInteger(number)) failures.push(`${label}: enter a whole number`)
            if (['bedrooms', 'bathrooms'].includes(key) && value != null && String(value).trim() !== '' && number === 0 && !checked(doc.room_counts_confirmed)) {
              failures.push(`${label}: confirm the room counts when entering zero`)
            }
          } else if (field.fieldtype === 'Check' && !checked(value)) failures.push(`${label}: confirmation required`)
        }
      }
    }
  }
  return failures
}

export function unitIntakeStage(doc, options = {}) {
  return [
    'Choose the Unit Category, Inventory Type and an active Unit Type to continue.',
    'Choose the Destination and applicable Compound location to continue.',
    'Enter the Unit Number, delivery month and applicable finishing details. Pricing may remain unset.',
    'Pricing may remain unset. Keep List on Website off to save internally without listing documents.',
  ][unitIntakeStep(doc, options)]
}

// A fresh instance belongs to one form/dialog. One permission-aware API supplies
// effective policy AND active type settings; no privileged fallback/cross-user cache.
export function createUnitTypeSettings(call, state = {}, { context = 'Unit', inventoryType = '' } = {}) {
  Object.assign(state, { settings: null, schema: null, pending: false, error: '' })
  let sequence = 0
  let lastDoc
  let lastKey
  let flight = Promise.resolve()
  const keyFor = doc => JSON.stringify([doc.physical_unit_type || '', doc.unit_category || '', inventoryType || doc.inventory_type || ''])
  function current(doc) { return lastKey === keyFor(doc) ? activeSettings(doc, state.settings) : null }
  function schema(doc) { return lastKey === keyFor(doc) && !state.pending && !state.error ? state.schema : null }
  function update(doc, { force = false } = {}) {
    // The schema endpoint rejects contradictory type/category arrays. Clear
    // only a mismatch proven by this dialog's previously readable active type;
    // do not interpret denial/missing metadata as permission to erase a link.
    if (lastDoc === doc && state.settings && state.settings.name === doc.physical_unit_type && doc.unit_category && state.settings.unit_category !== doc.unit_category) {
      doc.physical_unit_type = ''
    }
    const key = keyFor(doc)
    if (!force && lastDoc === doc && lastKey === key) return flight
    const changedClassification = lastDoc === doc && lastKey !== undefined &&
      JSON.stringify(JSON.parse(lastKey).slice(0, 2)) !== JSON.stringify(JSON.parse(key).slice(0, 2))
    lastDoc = doc
    lastKey = key
    const request = ++sequence
    state.settings = null
    state.schema = null
    state.error = ''
    if (changedClassification && checked(doc.is_empty_land)) doc.is_empty_land = 0
    const type = doc.physical_unit_type
    const category = doc.unit_category
    state.pending = true
    flight = (async () => {
      try {
        const result = await call('real_estate_crm_customs.form_policy.get_form_schema', {
          context, unit_types: type ? [type] : [], unit_categories: category ? [category] : [],
          inventory_type: inventoryType || doc.inventory_type || '',
        })
        if (request !== sequence || keyFor(doc) !== key) return
        if (!result || typeof result.revision !== 'string' || !result.fields || typeof result.fields !== 'object' || Array.isArray(result.fields) || !Array.isArray(result.type_settings)) throw new Error('Invalid form schema')
        const row = result.type_settings.find(item => item.name === type)
        if (row && category && row.unit_category !== category) {
          if (changedClassification) doc.physical_unit_type = ''
          state.error = 'Choose an active Unit Type in this Unit Category.'
          return
        }
        state.settings = activeSettings(doc, row)
        if (type && !state.settings) throw new Error('Unavailable Unit Type')
        state.schema = result
      } catch {
        if (request === sequence && keyFor(doc) === key) state.error = 'Property form settings are unavailable or not permitted. Retry before saving; your entered values are preserved.'
      } finally {
        if (request === sequence) state.pending = false
      }
    })()
    return flight
  }
  function invalidate() { ++sequence; lastDoc = null; lastKey = undefined; Object.assign(state, { settings: null, schema: null, pending: false, error: '' }) }
  return { state, update, current, schema, retry: doc => update(doc, { force: true }), invalidate }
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

// Per-form dependency tracking. The latest request is the only one allowed to
// write; timeout/retry avoids keeping Save disabled after a lost connection.
export function createUnitIntakeDependencies(call, state = {}) {
  Object.assign(state, { projectPending: false, ownerPending: false, projectError: '', ownerError: '' })
  let projectSequence = 0, ownerSequence = 0, stopped = false
  let projectFlight = Promise.resolve(), ownerFlight = Promise.resolve()
  const bounded = promise => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Request timed out')), 15000)
    Promise.resolve(promise).then(resolve, reject).finally(() => clearTimeout(timer))
  })
  function project(doc, previous = {}) {
    const request = ++projectSequence
    state.projectPending = false; state.projectError = ''
    if (stopped || !doc.project || doc.project === previous.project) return Promise.resolve()
    state.projectPending = true
    projectFlight = syncUnitProject(doc, previous, async (method, params) => {
      const row = await bounded(call(method, params))
      if (stopped || request !== projectSequence) return null
      if (!row || typeof row !== 'object' || !Object.hasOwn(row, 'destination') || !Object.hasOwn(row, 'developer')) throw new Error('Invalid Compound response')
      return row
    }).catch(() => {
      if (!stopped && request === projectSequence) state.projectError = 'Could not load the Compound geography. Retry before saving; your entered values are preserved.'
    }).finally(() => { if (!stopped && request === projectSequence) state.projectPending = false })
    return projectFlight
  }
  function owner(doc) {
    const request = ++ownerSequence
    state.ownerPending = false; state.ownerError = ''
    if (stopped || doc.listing_purpose) return Promise.resolve()
    const owner = doc.owner_lead
    if (!owner) { doc.listing_purpose = 'For Sale'; return Promise.resolve() }
    state.ownerPending = true
    ownerFlight = (async () => {
      try {
        const row = await bounded(call('frappe.client.get_value', { doctype: 'CRM Lead', filters: owner, fieldname: 'owner_intent' }))
        if (stopped || request !== ownerSequence || doc.owner_lead !== owner || doc.listing_purpose) return
        if (!row || typeof row !== 'object' || !Object.hasOwn(row, 'owner_intent')) throw new Error('Invalid Owner response')
        doc.listing_purpose = ({ Rent: 'For Rent', 'Sell or Rent': 'For Sale or Rent' })[row.owner_intent] || 'For Sale'
      } catch {
        if (!stopped && request === ownerSequence) state.ownerError = 'Could not load Owner intent. Retry or choose Available for explicitly before saving.'
      } finally { if (!stopped && request === ownerSequence) state.ownerPending = false }
    })()
    return ownerFlight
  }
  return { state, project, owner, async wait() { await Promise.all([projectFlight, ownerFlight]) },
    retry(doc) { return Promise.all([state.projectError ? project(doc) : Promise.resolve(), state.ownerError ? owner(doc) : Promise.resolve()]) },
    dispose() { stopped = true; ++projectSequence; ++ownerSequence },
  }
}

const readinessLabels = {
  commercial_review_on_save: 'Price, availability and required Unit details will be checked when you save.',
  listing_policy_invalid: 'Ask a manager to review and republish the Listing Document Policy.',
  owner_price_approvals: 'Approve both sale and rental prices for a dual listing.',
  owner_ownership_file_available: 'Restore the verified proof of ownership.',
  owner_id_file_available: 'Restore the verified Owner ID document.',
  owner_agreement_file_available: 'Restore the signed listing agreement.',
  owner_reentry_confirmation: 'Confirm Still Available with the Owner after lease release', owner_listing_status: 'Complete the Owner listing workflow', owner_listing_eligibility: 'Verify Owner evidence, agreement and listing dates',
  positive_sale_price: 'Set a positive Total Selling Price', positive_rent: 'Enter a monthly or daily rent', positive_area: 'Enter built-up or land area',
  room_counts_confirmed: 'Confirm the bedroom and bathroom counts', installments_status: 'Confirm whether installments remain',
  installments_status_consistency: 'Mark installments as outstanding when a balance remains', unit_layout: 'Attach the private Unit floor plan (except confirmed empty land)',
  payment_sheet: 'Attach the private payment sheet for outstanding installments', unit_photo: 'Attach a private photo of this ready-to-move Unit',
  building_design: 'Attach the private Building Design until actual handover confirmation, including empty land',
  project: 'Choose a Compound or Phase', active_unit_type: 'Choose an active Unit Type', valid_project: 'Complete the Compound geography',
  project_geography_consistency: 'Correct the Unit and Compound geography', destination_country: 'Set the Destination country',
  available: 'The Unit must be Available', listing_purpose_for_deal: 'The Owner intent does not cover this transaction',
}
export function readinessLabel(code) { return readinessLabels[code] || String(code).replaceAll('_', ' ') }

// Stored purpose is the single authority; selection belongs to this Unit only.
export function listingPurposeSides(value) {
  return ({ 'For Sale': ['Buy'], 'For Rent': ['Rent'], 'For Sale or Rent': ['Buy', 'Rent'] })[value] || []
}
export function listingPurposeValue(sides) {
  const sale = sides.includes('Buy'), rent = sides.includes('Rent')
  return sale && rent ? 'For Sale or Rent' : sale ? 'For Sale' : rent ? 'For Rent' : ''
}
