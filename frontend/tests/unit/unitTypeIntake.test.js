import { describe, expect, it, vi } from 'vitest'
import { createUnitTypeSettings, ownerIntakePayload, readinessLabel, syncUnitProject, unitDraftPayload, unitFormTabs, unitLayoutPolicy, unitPolicyValidation, unitIntakeStage } from '../../src/utils/unitIntake'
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
const asset = { listing_purpose: 'For Sale', physical_unit_type: 'TYPE', unit_category: 'CAT' }
const schema = (rows = [land], fields = {}, revision = 'r1') => ({ revision, fields, type_settings: rows })
const deferred = () => { let resolve; const promise = new Promise(yes => { resolve = yes }); return { resolve, promise } }

describe('type-driven Unit policy', () => {
  it('retains installed three core/dimensions/specs columns and separate flags', () => {
    const layout = unitFormTabs(tabs, {}, { ownerIntake: true })
    expect(layout[0].sections[0].columns.map(column => column.name)).toEqual(['core', 'dimensions', 'specs'])
    expect(layout[0].sections[0].columns[0].fields.map(item => item.fieldname)).toEqual(keys.slice(0, 9))
    expect(layout[0].sections[1].columns[0].fields.some(item => item.fieldname === 'fast_selling')).toBe(true)
    expect(field('building_design', {}, { ownerIntake: true })).toBeUndefined()
    expect(field('building_design', {}, { isNew: true })).toBeUndefined()
    expect(field('building_design', {}, {})).toBeUndefined()
  })

  it('hides land exclusions without assuming land is empty', () => {
    const options = { typeSettings: land }
    for (const key of ['developer', 'project', 'bedrooms', 'bathrooms', 'has_nanny_room', 'has_driver_room', 'room_counts_confirmed', 'floor', 'number_of_floors', 'has_storage_room', 'has_parking', 'garden_area', 'terrace_area', 'roof_area']) expect(field(key, asset, options).hidden, key).toBe(1)
    for (const key of ['bua', 'finishing_type', 'land_area']) expect(field(key, asset, options).hidden, key).toBeFalsy()
    for (const key of ['unit_layout', 'building_design']) expect(field(key, asset, options)).toBeUndefined()
    expect(field('is_empty_land', asset, options)).toMatchObject({ label: 'I confirm this is empty land', depends_on: '' })
    expect(field('is_empty_land', asset, options).hidden).toBeFalsy()
  })

  it('only explicit empty-land confirmation hides BUA/finishing/layout, never design', () => {
    const doc = { ...asset, is_empty_land: 1 }
    const options = { typeSettings: land }
    for (const key of ['bua', 'finishing_type']) expect(field(key, doc, options).hidden).toBe(1)
    expect(field('building_design', doc, options)).toBeUndefined()
    const withLayout = { ...doc, unit_layout: '/private/files/layout.pdf' }
    const conditional = [{ sections: [{ columns: [{ fields: [{ fieldname: 'unit_layout', depends_on: 'eval:!doc.is_empty_land' }] }] }] }]
    expect(field('unit_layout', withLayout, options, conditional)).toBeUndefined()
    expect(unitDraftPayload(withLayout, conditional, { ...options, persistedDoc: withLayout }).unit_layout).toBe(withLayout.unit_layout)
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
    expect(readinessLabel('building_design')).toContain('including empty land')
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
    const call = vi.fn(async () => schema())
    const state = createUnitTypeSettings(call)
    await state.update({ ...asset })
    expect(call).toHaveBeenCalledWith('real_estate_crm_customs.form_policy.get_form_schema', {
      context: 'Unit', unit_types: ['TYPE'], unit_categories: ['CAT'], inventory_type: '',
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
    b.resolve(schema([settings({ name: 'NEW', room_counts_applicable: 0 })])); await second
    a.resolve(schema()); await first
    expect(state.current(doc).name).toBe('NEW')
  })

  it('reacts to category changes and clears only a confirmed mismatched type', async () => {
    const state = createUnitTypeSettings(vi.fn(async () => schema()))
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
      const state = createUnitTypeSettings(vi.fn(async () => schema(response)))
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
    state.invalidate(); pending.resolve(schema()); await request
    expect(state.current(asset)).toBeNull()
  })
})

const policyLayout = (items) => [{ name: 'unit', sections: [{ name: 'property', columns: [
  { name: 'core', fields: items.filter((_, i) => i % 3 === 0) },
  { name: 'dimensions', fields: items.filter((_, i) => i % 3 === 1) },
  { name: 'specs', fields: items.filter((_, i) => i % 3 === 2) },
] }] }]

describe('effective server form schema', () => {
  it('uses empty arrays for global defaults and fixes the Owner physical source', async () => {
    const call = vi.fn(async () => schema([]))
    const state = createUnitTypeSettings(call, {}, { context: 'Owner', inventoryType: 'Resale' })
    const doc = { inventory_type: 'Primary' }
    await state.update(doc)
    expect(call).toHaveBeenCalledWith('real_estate_crm_customs.form_policy.get_form_schema', { context: 'Owner', unit_types: [], unit_categories: [], inventory_type: 'Resale' })
    expect(state.schema(doc)).toMatchObject({ fields: {}, revision: 'r1' })
    expect(state.current(doc)).toBeNull()
    await state.update(doc)
    expect(call).toHaveBeenCalledOnce()
  })

  it('does not reuse stale source policy and supports explicit retry without clearing draft values', async () => {
    const first = deferred(), second = deferred()
    const call = vi.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise).mockRejectedValueOnce(new Error('denied')).mockResolvedValueOnce(schema([settings()], { bua: { mode: 'Required' } }, 'retry'))
    const state = createUnitTypeSettings(call)
    const doc = { ...asset, inventory_type: 'Primary', bua: 200, is_empty_land: 1 }
    const a = state.update(doc)
    doc.inventory_type = 'Resale'
    expect(state.schema(doc)).toBeNull()
    const b = state.update(doc)
    second.resolve(schema([settings()], { bua: { mode: 'Optional' } }, 'resale')); await b
    first.resolve(schema([land], { bua: { mode: 'Hidden' } }, 'primary')); await a
    expect(state.schema(doc).revision).toBe('resale')
    expect(doc.is_empty_land).toBe(1)
    await state.retry(doc)
    expect(state.schema(doc)).toBeNull()
    expect(state.state.error).toContain('Retry')
    expect(doc.bua).toBe(200)
    await state.retry(doc)
    expect(state.schema(doc).revision).toBe('retry')
    expect(state.state.error).toBe('')
  })

  it('rejects malformed schema and ignores stale denied replies', async () => {
    const stale = deferred()
    const call = vi.fn().mockReturnValueOnce(stale.promise).mockResolvedValueOnce(schema([settings({ name: 'NEW' })], {}, 'new'))
    const state = createUnitTypeSettings(call)
    const doc = { ...asset }
    const a = state.update(doc)
    doc.physical_unit_type = 'NEW'; await state.update(doc)
    stale.resolve(null); await a
    expect(state.state.error).toBe('')
    expect(state.schema(doc).revision).toBe('new')
    call.mockResolvedValue({ fields: {}, type_settings: [] })
    await state.retry(doc)
    expect(state.state.error).toContain('unavailable')
  })

  it('applies Hidden Optional Required and Read Only without weakening any locks', () => {
    const original = { ...asset, inventory_type: 'Resale', floor: 2, land_area: 500, fast_selling: 1, owner_lead: 'OWNER' }
    const doc = { ...original, floor: 9, land_area: 900, bedrooms: 0, fast_selling: 0, owner_lead: '' }
    const options = { persistedDoc: original, persistedOwner: 'OWNER', typeSettings: settings(), schema: schema([settings()], {
      floor: { mode: 'Hidden' }, land_area: { mode: 'Read Only' }, bedrooms: { mode: 'Required', label: 'Sleeping rooms' },
      bathrooms: { mode: 'Optional' }, owner_lead: { mode: 'Optional' }, inventory_type: { mode: 'Hidden' }, paid: { mode: 'Required' },
    }) }
    const custom = policyLayout([{ fieldname: 'floor', reqd: 1 }, { fieldname: 'land_area' }, { fieldname: 'bedrooms', fieldtype: 'Int' }, { fieldname: 'bathrooms', reqd: 1, mandatory_depends_on: 'eval:true' }, { fieldname: 'owner_lead' }, { fieldname: 'inventory_type', reqd: 1 }, { fieldname: 'paid', fieldtype: 'Currency' }])
    expect(field('bedrooms', doc, options, custom)).toMatchObject({ reqd: 1, label: 'Sleeping rooms' })
    expect(field('bathrooms', doc, options, custom)).toMatchObject({ reqd: 0, mandatory_depends_on: '' })
    expect(field('paid', doc, options, custom).reqd).toBeUndefined()
    expect(field('inventory_type', doc, options, custom).hidden).toBeFalsy()
    expect(unitDraftPayload(doc, custom, options)).toMatchObject({ floor: 2, land_area: 500, owner_lead: 'OWNER', bedrooms: 0 })
    expect(ownerIntakePayload(doc, { ...options, persistedDoc: {}, tabs: custom })).not.toHaveProperty('floor')
    expect(original.floor).toBe(2)
  })

  it('honors label/position/column but never crosses section boundaries or mutates base layout', () => {
    const base = JSON.stringify(tabs)
    const options = { schema: schema([], { unit_number: { mode: 'Default', label: 'Contract identifier', column: 2, position: 5 }, floor: { mode: 'Default', column: 1, position: 15 }, fast_selling: { column: 3, position: 1 } }) }
    const result = unitFormTabs(tabs, {}, options)
    expect(result[0].sections[0].columns[1].fields[0]).toMatchObject({ fieldname: 'unit_number', label: 'Contract identifier' })
    expect(result[0].sections[0].columns[0].fields.slice(0, 3).map(item => item.fieldname)).toEqual(['unit_category', 'floor', 'inventory_type'])
    expect(result[0].sections[1].columns[0].fields[0].fieldname).toBe('fast_selling')
    expect(JSON.stringify(tabs)).toBe(base)
  })

  it('shows explicitly Optional/Required standalone land geography but never applies modes to compound-only types', () => {
    const overrides = { developer: { mode: 'Optional' }, project: { mode: 'Required' }, bedrooms: { mode: 'Required' }, bua: { mode: 'Required' } }
    const options = { typeSettings: land, schema: schema([land], overrides) }
    expect(field('project', asset, options)).toMatchObject({ reqd: 1 })
    expect(field('project', asset, options).hidden).toBeFalsy()
    expect(field('developer', asset, options).hidden).toBeFalsy()
    expect(field('bedrooms', asset, options).hidden).toBe(1)
    expect(field('bua', { ...asset, is_empty_land: 1 }, options).hidden).toBe(1)
    expect(field('project', asset, { typeSettings: settings(), schema: schema([settings()], { project: { mode: 'Hidden' } }) }).hidden).toBeFalsy()
  })

  it('progressively reveals only new drafts and keeps new finishing/delivery defaults mandatory', () => {
    const options = { isNew: true, progressive: true, typeSettings: settings(), schema: schema([settings()]) }
    const noType = { inventory_type: 'Primary', unit_category: 'CAT' }
    expect(field('physical_unit_type', noType, options).hidden).toBeFalsy()
    expect(field('destination', noType, options).hidden).toBe(1)
    expect(field('finishing_type', asset, options).hidden).toBe(1)
    const partial = { ...asset, inventory_type: 'Primary', destination: 'COAST' }
    expect(field('project', partial, options).reqd).toBe(1)
    expect(field('finishing_type', partial, options).hidden).toBe(1)
    expect(unitIntakeStage(partial, options)).toContain('Compound')
    const located = { ...partial, developer: 'D1', project: 'P1' }
    expect(field('finishing_type', located, options)).toMatchObject({ reqd: 1 })
    expect(field('delivery_date', located, options)).toMatchObject({ reqd: 1 })
    expect(unitIntakeStage(located, options)).toContain('Pricing may remain unset')
    expect(unitIntakeStage({ ...located, unit_number: 'A1', delivery_date: '2027-04', finishing_type: 'Core & Shell' }, options)).toContain('List on Website')
    expect(field('finishing_type', {}, { progressive: true }).hidden).toBeFalsy()
    expect(field('floor', {}, { progressive: true, isNew: true }).hidden).toBe(1)
  })

  it('does not make omitted uploads/status mandatory and honors permission/conditional locks', () => {
    const custom = policyLayout([{ fieldname: 'building_design', reqd: 1 }, { fieldname: 'floor', reqd: 1, hidden: 1 }, { fieldname: 'land_area', read_only: 1 }, { fieldname: 'developer', read_only_depends_on: 'eval:!!doc.project' }])
    const options = { isNew: true, typeSettings: settings(), schema: schema([settings()], { floor: { mode: 'Required' }, land_area: { mode: 'Required' }, developer: { mode: 'Optional' } }) }
    const doc = { ...asset, project: 'P1' }
    const policy = unitLayoutPolicy(custom, doc, options)
    expect(policy.building_design).toMatchObject({ hidden: 1, reqd: 0 })
    expect(policy.floor.hidden).toBe(1)
    expect(policy.land_area.read_only).toBe(1)
    expect(policy.developer.read_only).toBe(1)
    expect(findMissingMandatory(custom.flatMap(tab => tab.sections.flatMap(sec => sec.columns.flatMap(col => col.fields))), doc, { propertyOverrides: policy })).toEqual([])
  })

  it('validates Required numeric values, permits floor zero and only confirmed room zero', () => {
    const custom = policyLayout(['floor', 'number_of_floors', 'bua', 'land_area', 'bedrooms', 'bathrooms'].map(fieldname => ({ fieldname, fieldtype: fieldname.includes('area') || fieldname === 'bua' ? 'Float' : 'Int', label: fieldname })))
    const options = { typeSettings: settings(), schema: schema([settings()], Object.fromEntries(['floor', 'number_of_floors', 'bua', 'land_area', 'bedrooms', 'bathrooms'].map(key => [key, { mode: 'Required' }]))) }
    const doc = { ...asset, floor: 0, number_of_floors: 1, bua: 100, land_area: 200, bedrooms: 1, bathrooms: 1 }
    expect(unitPolicyValidation(custom, doc, options)).toEqual([])
    expect(unitPolicyValidation(custom, { ...doc, bedrooms: 0 }, options)).toEqual(['bedrooms: confirm the room counts when entering zero'])
    expect(unitPolicyValidation(custom, { ...doc, bedrooms: 0, bathrooms: 0, room_counts_confirmed: 1 }, options)).toEqual([])
    expect(unitPolicyValidation(custom, { ...doc, bua: 0 }, options)).toEqual(['bua: enter a positive number'])
    expect(unitPolicyValidation(custom, { ...doc, bedrooms: '' }, options)).toEqual(['bedrooms: enter zero or a positive number'])
    expect(unitPolicyValidation(custom, { ...doc, number_of_floors: -1 }, options)).toEqual(['number_of_floors: enter a positive number'])
    expect(unitPolicyValidation(custom, { ...doc, floor: Number.NaN }, options)).toEqual(['floor: enter zero or a positive number'])
    expect(unitPolicyValidation(custom, { ...doc, bedrooms: 1.5 }, options)).toEqual(['bedrooms: enter a whole number'])
    expect(unitPolicyValidation(custom, { ...doc, is_empty_land: 1 }, { ...options, typeSettings: land })).toEqual([])
  })
})

describe('intake integrity regressions', () => {
  it('uses configured labels in metadata-based missing-field copy and excludes policy-hidden inputs', () => {
    const custom = [{ fieldname: 'bua', label: 'BUA' }, { fieldname: 'bedrooms', label: 'Bedrooms', reqd: 1 }]
    const options = { typeSettings: settings(), schema: schema([settings()], { bua: { mode: 'Required', label: 'Built area' }, bedrooms: { mode: 'Hidden', label: 'Sleeping rooms' } }) }
    const layout = policyLayout(custom)
    expect(findMissingMandatory(custom, asset, { propertyOverrides: unitLayoutPolicy(layout, asset, options) })).toEqual(['Built area'])
  })

  it('requires finishing and delivery on new drafts, waives only finishing on confirmed empty land', () => {
    const custom = policyLayout([{ fieldname: 'finishing_type', label: 'Finishing' }, { fieldname: 'delivery_date', label: 'Delivery' }])
    const options = { isNew: true, typeSettings: land, schema: schema() }
    expect(findMissingMandatory(rendered(asset, options, custom), asset)).toEqual(['Finishing', 'Delivery'])
    const empty = { ...asset, is_empty_land: 1 }
    expect(findMissingMandatory(rendered(empty, options, custom), empty)).toEqual(['Delivery'])
  })

  it('never keeps changed permission-read-only geography, but keeps project-derived parents for a new selected project', () => {
    const permission = policyLayout([{ fieldname: 'destination', read_only: 1 }, { fieldname: 'developer', read_only: 1 }])
    const doc = { project: 'P2', destination: 'NEW', developer: 'NEWDEV' }
    const original = { project: 'P1', destination: 'OLD', developer: 'OLDDEV' }
    expect(unitDraftPayload(doc, permission, { persistedDoc: original })).toMatchObject({ destination: 'OLD', developer: 'OLDDEV' })
    const derived = policyLayout([{ fieldname: 'destination', read_only_depends_on: 'eval:!!doc.project' }, { fieldname: 'developer', read_only_depends_on: 'eval:!!doc.project' }])
    expect(unitDraftPayload(doc, derived, { persistedDoc: original })).toMatchObject({ destination: 'NEW', developer: 'NEWDEV' })
    expect(unitDraftPayload(doc, derived, { persistedDoc: original, typeSettings: settings(), schema: schema([settings()], { developer: { mode: 'Read Only' } }) }).developer).toBe('OLDDEV')
  })
})
