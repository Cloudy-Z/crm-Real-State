import { realEstateDependentLinkFilters } from './realEstate'

// Match by field name even when an installed custom layout moves fields.
const intakeInput = new Set([
  'unit_number', 'unit_category', 'physical_unit_type', 'destination', 'developer', 'project',
  'finishing_type', 'delivery_date', 'bedrooms', 'has_nanny_room', 'floor', 'number_of_floors',
  'bua', 'area_uom', 'land_area', 'garden_area', 'roof_area', 'terrace_area', 'bathrooms',
  'has_driver_room', 'has_storage_room', 'has_parking', 'installments_status', 'room_counts_confirmed', 'fast_selling', 'pricing_method',
  'paid', 'remaining', 'over_type', 'over_price', 'maintenance_included', 'paid_maintenance',
  'remaining_maintenance', 'rental_monthly_rate', 'rental_daily_rate',
])
const projections = new Set(['total_at_contract', 'over_gross', 'down_payment', 'total_selling_price', 'total_maintenance'])
const evidence = new Set(['unit_layout', 'payment_sheet', 'unit_photo'])

export function ownerIntakePayload(doc) {
  return Object.fromEntries(Object.entries(doc).filter(([key, value]) => intakeInput.has(key) && value !== undefined))
}

export function unitFormTabs(tabs, doc, { ownerIntake = false, persistedOwner = '', isNew = false } = {}) {
  const filters = realEstateDependentLinkFilters('Real Estate Unit', doc)
  return (tabs || []).map(tab => ({ ...tab, sections: (tab.sections || []).map(section => ({
    ...section,
    columns: (section.columns || []).map(column => ({ ...column, fields: (column.fields || []).flatMap(field => {
      const key = field.fieldname
      if (key === 'listing_purpose' || ((isNew || ownerIntake) && evidence.has(key))) return []
      if (ownerIntake && !intakeInput.has(key) && !projections.has(key) && !['owner_lead', 'inventory_type'].includes(key)) return []
      const locked = projections.has(key) || key === 'status' || (key === 'owner_lead' && (ownerIntake || persistedOwner)) || (key === 'inventory_type' && ownerIntake)
      return [{ ...field, ...(filters[key] || {}), ...(locked ? { read_only: 1 } : {}) }]
    }) })).filter(column => column.fields.length),
  })).filter(section => section.columns.length) })).filter(tab => tab.sections.length)
}

// Resolve a Compound/Phase without overwriting newer user selections if the
// network responds after the agent has picked a different project.
export async function syncUnitProject(doc, previous, call) {
  if (!doc.project || doc.project === previous.project) return
  const project = doc.project
  const row = await call('frappe.client.get_value', { doctype: 'Real Estate Project', filters: project, fieldname: ['developer', 'destination'] })
  if (doc.project !== project || !row) return
  doc.developer = row.developer || ''
  doc.destination = row.destination || ''
}

const readinessLabels = {
  owner_listing_status: 'Complete the Owner listing workflow', owner_listing_eligibility: 'Verify Owner evidence, agreement and listing dates',
  positive_sale_price: 'Set a positive Total Selling Price', positive_rent: 'Enter a monthly or daily rent', positive_area: 'Enter built-up or land area',
  room_counts_confirmed: 'Confirm the bedroom and bathroom counts', installments_status: 'Confirm whether installments remain',
  installments_status_consistency: 'Mark installments as outstanding when a balance remains', unit_layout: 'Attach the private Unit floor plan',
  payment_sheet: 'Attach the private payment sheet for outstanding installments', unit_photo: 'Attach a private photo of this ready-to-move Unit',
  project: 'Choose a Compound or Phase', active_unit_type: 'Choose an active Unit Type', valid_project: 'Complete the Compound geography',
  project_geography_consistency: 'Correct the Unit and Compound geography', destination_country: 'Set the Destination country',
  available: 'The Unit must be Available', listing_purpose_for_deal: 'The Owner intent does not cover this transaction',
}
export function readinessLabel(code) { return readinessLabels[code] || String(code).replaceAll('_', ' ') }
