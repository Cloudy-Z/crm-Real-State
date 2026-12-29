import { describe, expect, it, vi } from 'vitest'
import { createUnitTypeSettings, ownerIntakePayload, readinessLabel, syncUnitProject, unitDraftPayload, unitFormTabs, unitLayoutPolicy } from '../../src/utils/unitIntake'
import { findMissingMandatory } from '../../src/utils/fieldTransforms'

const keys = ['unit_category', 'inventory_type', 'physical_unit_type', 'destination', 'developer', 'project', 'finishing_type', 'delivery_date', 'unit_number', 'floor', 'number_of_floors', 'bua', 'area_uom', 'land_area', 'garden_area', 'terrace_area', 'roof_area', 'bedrooms', 'bathrooms', 'has_nanny_room', 'has_driver_room', 'has_storage_room', 'has_parking', 'status', 'owner_lead', 'pricing_method', 'listing_purpose', 'fast_selling', 'room_counts_confirmed', 'is_empty_land', 'unit_layout', 'unit_photo', 'payment_sheet', 'building_design']
const fields = names => names.map(fieldname => ({ fieldname, label: fieldname, fieldtype: 'Data' }))
const tabs = [{ name: 'unit', sections: [
  { name: 'property', columns: [{ name: 'core', fields: fields(keys.slice(0, 9)) }, { name: 'dimensions', fields: fields(keys.slice(9, 17)) }, { name: 'specs', fields: fields(keys.slice(17, 24)) }] },
  { name: 'extra', columns: [{ name: 'extra', fields: fields(keys.slice(24)) }] },
] }]
const rendered = (doc, options, layout = tabs) => unitFormTabs(layout, doc, options).flatMap(tab => tab.sections.flatMap(section => section.columns.flatMap(column => column.fields)))
const field = (key, doc, options, layout) => rendered(doc, options, layout).find(item => item.fieldname === key)
const settings = (overrides = {}) => ({ name: 'TYPE', unit_category: 'CAT', is_active: 1, is_land: 0, can_exist_outside_compound: 0, room_counts_applicable: 1, ...overrides })
const land = settings({ is_land: 1, can_exist_outside_compound: 1, room_counts_applicable: 0 })
const asset = { physical_unit_type: 'TYPE', unit_category: 'CAT' }
const deferred = () => { let resolve; const promise = new Promise(yes => { resolve = yes }); return { resolve, promise } }

describe('type-driven Unit policy', () => {
  it('retains installed three core/dimensions/specs columns and separate flags', () => {
    const layout = unitFormTabs(tabs, {}, { ownerIntake: true })
    expect(layout[0].sections[0].columns.map(column => column.name)).toEqual(['core', 'dimensions', 'specs'])
    expect(layout[0].sections[0].columns[0].fields.map(item => item.fieldname)).toEqual(keys.slice(0, 9))
    expect(layout[0].sections[1].columns[0].fields.some(item => item.fieldname === 'fast_selling')).toBe(true)
    expect(field('building_design', {}, { ownerIntake: true })).toBeUndefined()
    expect(field('building_design', {}, { isNew: true })).toBeUndefined()
    expect(field('building_design', {}, {})).toBeDefined()
  })

  it('hides land exclusions without assuming land is empty', () => {
    const options = { typeSettings: land }
    for (const key of ['developer', 'project', 'bedrooms', 'bathrooms', 'has_nanny_room', 'has_driver_room', 'room_counts_confirmed', 'floor', 'number_of_floors', 'has_storage_room', 'has_parking', 'garden_area', 'terrace_area', 'roof_area']) expect(field(key, asset, options).hidden, key).toBe(1)
    for (const key of ['bua', 'finishing_type', 'unit_layout', 'building_design', 'land_area']) expect(field(key, asset, options).hidden, key).toBeFalsy()
    expect(field('is_empty_land', asset, options)).toMatchObject({ label: 'I confirm this is empty land', depends_on: '' })
    expect(field('is_empty_land', asset, options).hidden).toBeFalsy()
  })

  it('only explicit empty-land confirmation hides BUA/finishing/layout, never design', () => {
    const doc = { ...asset, is_empty_land: 1 }
    const options = { typeSettings: land }
    for (const key of ['bua', 'finishing_type', 'unit_layout']) expect(field(key, doc, options).hidden).toBe(1)
    expect(field('building_design', doc, options).hidden).toBeFalsy()
    const withLayout = { ...doc, unit_layout: '/private/files/layout.pdf' }
    const conditional = [{ sections: [{ columns: [{ fields: [{ fieldname: 'unit_layout', depends_on: 'eval:!doc.is_empty_land' }] }] }] }]
    expect(field('unit_layout', withLayout, options, conditional)).toMatchObject({ depends_on: '' })
    expect(field('is_empty_land', doc, { typeSettings: settings() }).hidden).toBe(1)
    expect(field('bua', doc, { typeSettings: settings() }).hidden).toBeFalsy()
  })

  it('preserves saved linked land geography but hides stale unsaved project selections', () => {
    const doc = { ...asset, project: 'P1', developer: 'D1' }
    expect(field('project', doc, { typeSettings: land }).hidden).toBe(1)
    const options = { typeSettings: land, persistedDoc: { project: 'P1', developer: 'D1' } }
    expect(field('project', doc, options).hidden).toBeFalsy()
    expect(field('developer', doc, options).hidden).toBeFalsy()
  })

  it.each(['School', 'Gas Station'])('keeps geography optional and visible for standalone %s', () => {
    const options = { typeSettings: settings({ can_exist_outside_compound: 1, room_counts_applicable: 0 }) }
    const mandatory = [{ sections: [{ columns: [{ fields: fields(keys).map(item => ['developer', 'project'].includes(item.fieldname) ? { ...item, reqd: 1, mandatory_depends_on: 'eval:true' } : item) }] }] }]
    for (const key of ['developer', 'project']) expect(field(key, asset, options, mandatory)).toMatchObject({ reqd: 0, mandatory_depends_on: '' })
    expect(findMissingMandatory(rendered(asset, options, mandatory), asset)).toEqual([])
    expect(field('bedrooms', asset, options).hidden).toBe(1)
    expect(field('floor', asset, options).hidden).toBeFalsy()
    expect(field('is_empty_land', asset, options).hidden).toBe(1)
  })

  it('preserves saved hidden history and omits stale hidden intake edits without mutating the doc', () => {
    const original = { ...asset, bedrooms: 3, bua: 150, floor: 1, project: '', developer: '' }
    const doc = { ...original, is_empty_land: 1, bedrooms: 9, bua: 900, floor: 8, project: 'STALE', developer: 'STALE', land_area: 300, fast_selling: 1 }
    const before = { ...doc }
    expect(unitDraftPayload(doc, tabs, { typeSettings: land, persistedDoc: original })).toMatchObject({ bedrooms: 3, bua: 150, floor: 1, project: '', developer: '', is_empty_land: 1, land_area: 300, fast_selling: 1 })
    const intake = ownerIntakePayload(doc, { tabs, typeSettings: land })
    for (const key of ['bedrooms', 'bua', 'floor', 'project', 'developer']) expect(Object.hasOwn(intake, key)).toBe(false)
    expect(intake).toMatchObject({ is_empty_land: 1, land_area: 300, fast_selling: 1 })
    expect(doc).toEqual(before)
  })

  it('submits a cleared land confirmation after a verified change to a non-land type', () => {
    const original = { ...asset, is_empty_land: 1, bedrooms: 0 }
    const doc = { ...asset, physical_unit_type: 'SCHOOL', is_empty_land: 0 }
    const typeSettings = settings({ name: 'SCHOOL', room_counts_applicable: 0, can_exist_outside_compound: 1 })
    expect(unitDraftPayload(doc, tabs, { typeSettings, persistedDoc: original }).is_empty_land).toBe(0)
    expect(original.is_empty_land).toBe(1)
    expect(unitDraftPayload(doc, tabs, { persistedDoc: original }).is_empty_land).toBe(1)
  })

  it('cannot bypass permission-hidden/read-only fields and preserves assigned Owner history', () => {
    const locked = [{ name: 'unit', sections: [{ columns: [{ fields: [
      { fieldname: 'is_empty_land', hidden: 1 }, { fieldname: 'land_area', read_only: 1 }, { fieldname: 'owner_lead' },
    ] }] }, { hidden: 1, columns: [{ fields: [{ fieldname: 'unit_number', reqd: 1 }] }] }] }]
    const doc = { ...asset, is_empty_land: 1, land_area: 900, owner_lead: '', unit_number: 'stale' }
    const options = { typeSettings: land, persistedOwner: 'OWNER', persistedDoc: { land_area: 200, owner_lead: 'OWNER', unit_number: 'contract number' } }
    expect(field('is_empty_land', doc, options, locked).hidden).toBe(1)
    expect(unitDraftPayload(doc, locked, options)).toMatchObject({ land_area: 200, owner_lead: 'OWNER', unit_number: 'contract number' })
    expect(unitLayoutPolicy(locked, doc, options).unit_number.hidden).toBe(1)
  })

  it('ignores stale/inactive/inaccessible settings without granting empty-land behavior', () => {
    for (const typeSettings of [null, { ...land, name: 'OTHER' }, { ...land, is_active: 0 }, { ...land, unit_category: 'OTHER' }]) {
      const doc = { ...asset, is_empty_land: 1 }
      expect(field('is_empty_land', doc, { typeSettings }).hidden).toBe(1)
      expect(field('bua', doc, { typeSettings }).hidden).toBeFalsy()
      expect(ownerIntakePayload(doc, { tabs, typeSettings }).is_empty_land).toBeUndefined()
    }
  })

  it('labels independent server packet reasons without publishing', () => {
    expect(readinessLabel('building_design')).toContain('future delivery, including empty land')
    expect(readinessLabel('unit_layout')).toContain('except confirmed empty land')
    expect(readinessLabel('unit_photo')).toContain('ready-to-move')
  })

  it('does not validate depends_on-hidden inputs, but validates controls explicitly made visible', () => {
    const fields = [{ fieldname: 'hidden', label: 'Conditional', reqd: 1, depends_on: 'eval:doc.visible' }]
    expect(findMissingMandatory(fields, { visible: 0 })).toEqual([])
    expect(findMissingMandatory(fields, { visible: 1 })).toEqual(['Conditional'])
    expect(findMissingMandatory(fields, { visible: 0 }, { propertyOverrides: { hidden: { hidden: false } } })).toEqual(['Conditional'])
  })

  it('does not overwrite newer direct geography edits after an async project selection', async () => {
    const pending = deferred()
    const doc = { project: 'A', destination: 'North', developer: '' }
    const flight = syncUnitProject(doc, {}, () => pending.promise)
    doc.destination = 'New Coast'
    pending.resolve({ developer: 'A Group', destination: 'A Place' }); await flight
    expect(doc.destination).toBe('New Coast')
    expect(doc.developer).toBe('')
  })
})

describe('permission-aware stale-safe type settings', () => {
  it('fetches only active readable records with the exact policy fields', async () => {
    const call = vi.fn(async () => [land])
    const state = createUnitTypeSettings(call)
    await state.update({ ...asset })
    expect(call).toHaveBeenCalledWith('frappe.client.get_list', {
      doctype: 'Real Estate Unit Type', filters: { name: 'TYPE', is_active: 1 },
      fields: ['name', 'unit_category', 'is_active', 'is_land', 'can_exist_outside_compound', 'room_counts_applicable'], limit_page_length: 1,
    })
    expect(state.current(asset)).toEqual(land)
    expect(state.state.pending).toBe(false)
  })

  it('invalidates immediately, ignores late responses, resets confirmation on type changes', async () => {
    const a = deferred(), b = deferred()
    const state = createUnitTypeSettings(vi.fn().mockReturnValueOnce(a.promise).mockReturnValueOnce(b.promise))
    const doc = { ...asset, is_empty_land: 1 }
    const first = state.update(doc)
    doc.physical_unit_type = 'NEW'
    const second = state.update(doc)
    expect(doc.is_empty_land).toBe(0)
    expect(state.current(doc)).toBeNull()
    b.resolve([settings({ name: 'NEW', room_counts_applicable: 0 })]); await second
    a.resolve([land]); await first
    expect(state.current(doc).name).toBe('NEW')
  })

  it('reacts to category changes and clears only a confirmed mismatched type', async () => {
    const state = createUnitTypeSettings(vi.fn(async () => [land]))
    const doc = { ...asset, is_empty_land: 1, project: 'history' }
    await state.update(doc)
    doc.unit_category = 'OTHER'
    const next = state.update(doc)
    expect(state.current(doc)).toBeNull()
    expect(doc.is_empty_land).toBe(0)
    await next
    expect(doc.physical_unit_type).toBe('')
    expect(doc.project).toBe('history')
  })

  it('handles denial, no rows, inactive rows, and unmount without a privileged fallback', async () => {
    for (const response of [[], [{ ...land, is_active: 0 }]]) {
      const state = createUnitTypeSettings(vi.fn(async () => response))
      await state.update({ ...asset })
      expect(state.current(asset)).toBeNull()
      expect(state.state.error).toContain('unavailable')
    }
    const denied = createUnitTypeSettings(vi.fn(async () => { throw new Error('PermissionError') }))
    await denied.update({ ...asset })
    expect(denied.state.error).toContain('not permitted')
    expect(denied.state.pending).toBe(false)
    const pending = deferred()
    const state = createUnitTypeSettings(() => pending.promise)
    const request = state.update({ ...asset })
    state.invalidate(); pending.resolve([land]); await request
    expect(state.current(asset)).toBeNull()
  })
})
