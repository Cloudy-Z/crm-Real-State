import { describe, expect, it, vi } from 'vitest'
import {
  createPropertyChoiceStore, isPropertyField, linkedPropertyRows,
  propertyModel, propertyPresentation, propertyValue, staticPropertyOptions,
} from '../../src/components/PropertyField/helpers'

const field = (fieldname, fieldtype = 'Select', extra = {}) => ({ fieldname, fieldtype, visible: true, ...extra })
const linked = (fieldname, options, extra = {}) => field(fieldname, 'Link', { options, ...extra })
const response = (extra = {}) => ({
  destinations: [{ name: 'D1', country: 'Country', destination_code: 'D' }],
  categories: [{ name: 'C1' }], types: [{ name: 'T1', unit_category: 'C1' }],
  developers: [{ name: 'DEV1', destination: 'D1' }],
  projects: [{ name: 'P1', destination: 'D1', developer: 'DEV1', record_type: 'Compound' }], ...extra,
})

describe('scoped property presentation and values', () => {
  it('keeps unrelated upstream CRM controls unchanged and limits role-specific flags', () => {
    expect(isPropertyField(field('status'), 'CRM Deal', { party_type: 'Buyer' })).toBe(false)
    expect(isPropertyField(field('status'), 'CRM Lead', {})).toBe(false)
    expect(isPropertyField(field('result'), 'Lead Action Execution')).toBe(true)
    expect(isPropertyField(field('investor', 'Check'), 'CRM Lead', { party_type: 'Owner' })).toBe(false)
    expect(isPropertyField(field('investor', 'Check'), 'CRM Lead', { party_type: 'Buyer' })).toBe(true)
    expect(isPropertyField(field('fast_selling', 'Check'), 'CRM Lead', { party_type: 'Buyer' })).toBe(false)
    expect(isPropertyField(field('fast_selling', 'Check'), 'Real Estate Unit')).toBe(true)
    expect(isPropertyField(linked('destination', 'Country'), 'Real Estate Unit')).toBe(false)
    expect(isPropertyField(linked('destination', 'Real Estate Destination', { property_choices: true }), '')).toBe(true)
  })
  it('honors runtime overrides and always keeps Destination cards', () => {
    expect(propertyPresentation(field('destination', 'Link', { widget: 'search', grid_columns: 4, badge: 'hide' }))).toEqual({ widget: 'cards', gridColumns: 4, badge: false })
    expect(propertyPresentation(field('over_type', 'Select', { widget: '', grid_columns: 0, badge: '' }))).toEqual({ widget: 'segmented', gridColumns: 2, badge: true })
    expect(propertyPresentation(field('finishing_type', 'Select', { widget: 'pills', grid_columns: 99, badge: 'show' }))).toEqual({ widget: 'pills', gridColumns: 2, badge: true })
  })
  it('retains Sale and Rent together and blocks only newly prohibited Rent', () => {
    const purpose = field('listing_purpose', 'Select', { rent_allowed: false })
    expect(propertyModel(purpose, 'For Sale or Rent')).toEqual(['Buy', 'Rent'])
    expect(propertyValue(purpose, ['Buy', 'Rent'], 'For Sale or Rent')).toBe('For Sale or Rent')
    expect(propertyValue(purpose, ['Buy', 'Rent'], 'For Sale')).toBe('For Sale')
    expect(staticPropertyOptions(purpose, 'For Sale or Rent')[1].disabled).toBe(false)
    expect(staticPropertyOptions(purpose, 'For Sale')[1].disabled).toBe(true)
  })
  it('distinguishes unknown counts from zero, has no room ceiling, and uses real Select metadata', () => {
    const bedrooms = field('bedrooms', 'Int')
    expect(propertyModel(bedrooms, '')).toBe('')
    expect(propertyModel(bedrooms, 0)).toBe(0)
    expect(staticPropertyOptions(bedrooms, 12000)).toContainEqual({ value: 12000, label: '12000' })
    expect(staticPropertyOptions(field('finishing_type', 'Select', { options: '\nCustom finish\nOriginal finish' }))).toEqual([{ value: 'Custom finish', label: 'Custom finish' }, { value: 'Original finish', label: 'Original finish' }])
    expect(propertyModel(field('flag', 'Check'), '0')).toBe(0)
  })
})

describe('per-form permission-aware option store', () => {
  it('deduplicates concurrent and tab-remount requests but never shares across forms', async () => {
    const call = vi.fn().mockResolvedValue(response())
    const store = createPropertyChoiceStore(call)
    const doc = { destination: 'D1', unit_category: 'C1' }
    await Promise.all([
      store.options(linked('destination', 'Real Estate Destination'), doc),
      store.options(linked('unit_category', 'Real Estate Unit Category'), doc),
      store.options(linked('physical_unit_type', 'Real Estate Unit Type'), doc),
    ])
    await store.options(linked('developer', 'Property Developer'), doc)
    expect(call).toHaveBeenCalledTimes(1)
    expect(call).toHaveBeenCalledWith('real_estate_crm_customs.api.get_requirement_choice_options', { destinations: ['D1'], unit_categories: ['C1'] })
    await createPropertyChoiceStore(call).load(doc)
    expect(call).toHaveBeenCalledTimes(2)
  })
  it('retains local category/name restrictions and checks absent is_active using actual Link permissions', async () => {
    const call = vi.fn().mockImplementation(async method => method === 'frappe.client.get_list' ? [{ name: 'T2' }] : response({ types: [{ name: 'T1', unit_category: 'C1' }, { name: 'T2', unit_category: 'C1' }, { name: 'T3', unit_category: 'C2' }] }))
    const store = createPropertyChoiceStore(call)
    const type = linked('physical_unit_type', 'Real Estate Unit Type', { filters: { is_active: 1, name: ['in', ['T2']] } })
    expect(await store.options(type, { unit_category: 'C1' })).toEqual([{ value: 'T2', label: 'T2', badge: undefined, description: 'C1' }])
    expect(call).toHaveBeenCalledWith('frappe.client.get_list', expect.objectContaining({ doctype: 'Real Estate Unit Type', filters: [
      ['Real Estate Unit Type', 'is_active', '=', 1], ['Real Estate Unit Type', 'name', 'in', ['T2']], ['Real Estate Unit Type', 'name', 'in', ['T1', 'T2']],
    ] }))
    await store.options(type, { unit_category: 'C1' })
    expect(call).toHaveBeenCalledTimes(2)
  })
  it('does not invent missing choices or turn permission denial into success; retries explicitly', async () => {
    const call = vi.fn().mockRejectedValueOnce(new Error('PermissionError')).mockResolvedValue(response())
    const store = createPropertyChoiceStore(call)
    await expect(store.options(linked('destination', 'Real Estate Destination'), {})).rejects.toThrow('PermissionError')
    await expect(store.options(linked('destination', 'Real Estate Destination'), {})).rejects.toThrow('PermissionError')
    expect(call).toHaveBeenCalledTimes(1)
    await store.options(linked('destination', 'Real Estate Destination'), {}, true)
    expect(call).toHaveBeenCalledTimes(2)
    expect(() => linkedPropertyRows(linked('destination', 'Real Estate Destination'), {}, { types: [] })).toThrow('incomplete')
  })
  it('requires actual parent geography and narrows compounds to the selected developer', () => {
    const project = linked('project', 'Real Estate Project')
    expect(linkedPropertyRows(project, {}, response())).toEqual([])
    expect(linkedPropertyRows(project, { destination: 'D1', developer: 'DEV2' }, response())).toEqual([])
    expect(linkedPropertyRows(project, { destination: 'D1', developer: 'DEV1' }, response())).toHaveLength(1)
  })
})

describe('safe explicit-parent cascade', () => {
  it('auto-selects only one valid empty child and preserves persisted children', async () => {
    const call = vi.fn().mockResolvedValue(response())
    const store = createPropertyChoiceStore(call)
    const doc = { unit_category: 'C1', physical_unit_type: '' }
    const change = vi.fn(value => { doc.physical_unit_type = value })
    store.register('physical_unit_type', { field: () => linked('physical_unit_type', 'Real Estate Unit Type'), change })
    await store.autoChildren('unit_category', doc)
    expect(change).toHaveBeenCalledOnce()
    expect(doc.physical_unit_type).toBe('T1')
    doc.physical_unit_type = 'HISTORIC'
    await store.autoChildren('unit_category', doc)
    expect(doc.physical_unit_type).toBe('HISTORIC')
  })
  it('never fills hidden, locked, multiple-choice, cleared-parent or stale states', async () => {
    let finish
    const store = createPropertyChoiceStore(() => new Promise(resolve => { finish = resolve }))
    const doc = { unit_category: 'C1' }
    const change = vi.fn()
    const definition = linked('physical_unit_type', 'Real Estate Unit Type', { read_only: true })
    store.register('physical_unit_type', { field: () => definition, change })
    await store.autoChildren('unit_category', doc)
    definition.read_only = false
    const flight = store.autoChildren('unit_category', doc)
    await Promise.resolve(); await Promise.resolve()
    doc.unit_category = 'C2'
    finish(response())
    await flight
    expect(change).not.toHaveBeenCalled()
    definition.visible = false
    await store.autoChildren('unit_category', doc)
    doc.unit_category = ''
    await store.autoChildren('unit_category', doc)
    expect(change).not.toHaveBeenCalled()
  })
})
