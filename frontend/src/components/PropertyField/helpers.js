import { listingPurposeSides, listingPurposeValue } from '@/utils/unitIntake'

export const PROPERTY_CHOICES_KEY = Symbol('propertyChoices')
const linked = {
  unit_category: ['Real Estate Unit Category', 'categories'],
  physical_unit_type: ['Real Estate Unit Type', 'types'],
  destination: ['Real Estate Destination', 'destinations'],
  developer: ['Property Developer', 'developers'],
  project: ['Real Estate Project', 'projects'],
}
const selections = new Set(['inventory_type', 'pricing_method', 'over_type', 'listing_purpose', 'area_uom', 'installments_status', 'finishing_type'])
const widgets = new Set(['cards', 'pills', 'segmented', 'search'])
export const hasValue = value => value !== '' && value !== null && value !== undefined
export const checked = value => [true, 1, '1'].includes(value)

export function isPropertyField(field, doctype, doc = {}) {
  if (field.fieldname === 'fast_selling' && doctype !== 'Real Estate Unit' && !field.property_choices) return false
  if (field.fieldname === 'investor') return doctype === 'CRM Lead' && doc.party_type === 'Buyer' && field.fieldtype === 'Check'
  const unit = doctype === 'Real Estate Unit' || field.property_choices === true || field.property_choices === 1
  if (unit) {
    if (field.fieldtype === 'Link') return linked[field.fieldname]?.[0] === field.options
    return field.fieldtype === 'Check' || (field.fieldtype === 'Select' && (selections.has(field.fieldname) || field.property_choices)) || (field.fieldtype === 'Int' && ['bedrooms', 'bathrooms'].includes(field.fieldname))
  }
  // A canonical party role or explicit opt-in distinguishes property popups
  // from upstream CRM forms. Workflow locks are still resolved by Field.vue.
  return ((doctype === 'CRM Lead' && ['Buyer', 'Owner'].includes(doc.party_type)) || doctype === 'Lead Action Execution') && ['Select', 'Check'].includes(field.fieldtype)
}

export function propertyPresentation(field) {
  const fallback = field.fieldtype === 'Check' || field.fieldtype === 'Int' ? 'pills'
    : ['inventory_type', 'over_type', 'area_uom'].includes(field.fieldname) ? 'segmented' : 'cards'
  return {
    widget: field.fieldname === 'destination' ? 'cards' : widgets.has(field.widget) ? field.widget : fallback,
    gridColumns: Number.isInteger(field.grid_columns) && field.grid_columns >= 1 && field.grid_columns <= 4 ? field.grid_columns : 2,
    badge: field.badge !== 'hide',
  }
}

export function propertyModel(field, value) {
  if (field.fieldname === 'listing_purpose') return listingPurposeSides(value)
  if (field.fieldtype === 'Check') return hasValue(value) ? (checked(value) ? 1 : 0) : ''
  if (field.fieldtype === 'Int') return hasValue(value) ? Number(value) : ''
  return value ?? ''
}

export function propertyValue(field, value, current) {
  if (field.fieldname !== 'listing_purpose') return value
  // A disabled historic Rent value is preserved; a newly prohibited Rent is
  // rejected even if a late picker callback attempts to add it.
  const sides = Array.isArray(value) ? value.filter(side => ['Buy', 'Rent'].includes(side)) : []
  if (field.rent_allowed === false && !listingPurposeSides(current).includes('Rent')) return listingPurposeValue(sides.filter(side => side !== 'Rent'))
  return listingPurposeValue(sides)
}

export function staticPropertyOptions(field, value) {
  if (field.fieldname === 'listing_purpose') return [
    { value: 'Buy', label: 'Sale' },
    { value: 'Rent', label: 'Rent', disabled: field.rent_allowed === false && !listingPurposeSides(value).includes('Rent') },
  ]
  if (field.fieldtype === 'Check') return [{ value: 1, label: 'Yes' }, { value: 0, label: 'No' }]
  if (field.fieldtype === 'Int') {
    // Shortcuts are not a validation ceiling. The separate integer input accepts
    // any nonnegative safe integer, including an explicit zero.
    const values = [0, 1, 2, 3, 4]
    if (hasValue(value) && Number.isSafeInteger(Number(value)) && Number(value) >= 0 && !values.includes(Number(value))) values.push(Number(value))
    return values.map(number => ({ value: number, label: String(number) }))
  }
  const options = typeof field.options === 'string' ? field.options.split('\n') : field.options || []
  return options.map(option => typeof option === 'object' ? { ...option } : { value: option, label: String(option) }).filter(option => hasValue(option.value))
}

export function choiceParams(doc = {}) {
  return { destinations: doc.destination ? [doc.destination] : [], unit_categories: doc.unit_category ? [doc.unit_category] : [] }
}

export function linkedPropertyRows(field, doc, result) {
  const key = linked[field.fieldname]?.[1]
  if (!key || !Array.isArray(result?.[key])) throw new Error('Property choice response is incomplete.')
  return result[key].filter(row => row && typeof row.name === 'string' && row.name &&
    (field.fieldname !== 'physical_unit_type' || !doc.unit_category || row.unit_category === doc.unit_category) &&
    (!['developer', 'project'].includes(field.fieldname) || (!!doc.destination && row.destination === doc.destination)) &&
    (field.fieldname !== 'project' || !doc.developer || row.developer === doc.developer))
}

export function linkedPropertyOptions(field, rows) {
  const unique = new Map()
  for (const row of rows) unique.set(row.name, {
    value: row.name, label: row.name,
    badge: field.fieldname === 'destination' ? row.destination_code : field.fieldname === 'project' ? row.record_type : undefined,
    description: field.fieldname === 'destination' ? row.country : field.fieldname === 'project' ? [row.developer, row.parent_compound].filter(Boolean).join(' · ') : row.unit_category || row.destination,
  })
  return [...unique.values()]
}

function filterRows(filters, doctype) {
  if (!filters) return []
  if (!Array.isArray(filters)) return Object.entries(filters).map(([key, value]) => [doctype, key, ...(Array.isArray(value) ? value : ['=', value])])
  return filters.map(row => row.length === 3 ? [doctype, ...row] : row)
}

function matches(actual, operator, value) {
  switch (String(operator).toLowerCase()) {
    case '=': return String(actual ?? '') === String(value ?? '')
    case '!=': return String(actual ?? '') !== String(value ?? '')
    case 'in': return (Array.isArray(value) ? value : String(value).split(',')).map(String).includes(String(actual))
    case 'not in': return !(Array.isArray(value) ? value : String(value).split(',')).map(String).includes(String(actual))
    default: return null
  }
}

// No global or cross-user cache. One store is provided by each FieldLayout;
// tab remounts, retries and parallel fields share in-flight/result promises.
export function createPropertyChoiceStore(call) {
  const cache = new Map()
  const fields = new Map()
  const memo = (key, run, force) => {
    if (force || !cache.has(key)) cache.set(key, Promise.resolve().then(run))
    return cache.get(key)
  }
  const load = (doc, force = false) => {
    const params = choiceParams(doc)
    return memo(`choices:${JSON.stringify(params)}`, async () => {
      const response = await call('real_estate_crm_customs.api.get_requirement_choice_options', params)
      if (!response || typeof response !== 'object' || Array.isArray(response)) throw new Error('Property choices are unavailable.')
      return response
    }, force)
  }
  async function options(field, doc, force = false) {
    const rows = linkedPropertyRows(field, doc, await load(doc, force))
    const filters = filterRows(field.filters, field.options)
    const local = filters.every(([dt, key, operator, value]) => dt === field.options && rows.every(row => Object.hasOwn(row, key) && matches(row[key], operator, value) !== null))
    if (local) return linkedPropertyOptions(field, rows.filter(row => filters.every(([, key, operator, value]) => matches(row[key], operator, value))))
    if (!rows.length) return []
    // The endpoint grants readable choices. Additional Link restrictions that
    // aren't present in its compact payload (e.g. is_active) are checked by the
    // normal permission-aware list API, never guessed or silently dropped.
    const key = JSON.stringify(['filters', field.options, filters, rows.map(row => row.name)])
    const allowed = await memo(key, () => call('frappe.client.get_list', {
      doctype: field.options, fields: ['name'], filters: [...filters, [field.options, 'name', 'in', rows.map(row => row.name)]], limit_page_length: 0,
    }), force)
    if (!Array.isArray(allowed)) throw new Error('Link restrictions could not be checked.')
    const names = new Set(allowed.map(row => row.name))
    return linkedPropertyOptions(field, rows.filter(row => names.has(row.name)))
  }
  function register(name, entry) { fields.set(name, entry); return () => { if (fields.get(name) === entry) fields.delete(name) } }
  async function autoChildren(parent, doc) {
    if (!['unit_category', 'destination', 'developer'].includes(parent) || !hasValue(doc[parent])) return
    const snapshot = JSON.stringify([doc.unit_category, doc.destination, doc.developer, doc.project])
    const children = parent === 'unit_category' ? ['physical_unit_type'] : parent === 'destination' ? ['developer', 'project'] : ['project']
    for (const name of children) {
      const entry = fields.get(name)
      const field = entry?.field()
      if (!field?.visible || field.hidden || field.read_only || hasValue(doc[name])) continue
      let choices
      try { choices = await options(field, doc) } catch { return }
      if (snapshot !== JSON.stringify([doc.unit_category, doc.destination, doc.developer, doc.project])) return
      if (fields.get(name) !== entry || !entry.field().visible || entry.field().read_only || hasValue(doc[name])) continue
      if (choices.length === 1 && !choices[0].disabled) { await entry.change(choices[0].value); return }
    }
  }
  return { load, options, register, autoChildren }
}
