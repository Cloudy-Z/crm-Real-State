import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  applicableListingDocuments, createListingPreview, createListingReadinessBatch, listingDeliveryStatus,
  listingEvidencePayload, listingPreviewValues, listingPublicationError, listingReadinessLabel, listingReadinessTooltip,
  uploadPrivateListingFile,
} from '../../src/utils/websiteListing'
import { ownerIntakePayload, unitDraftPayload, unitFormTabs, unitLayoutPolicy } from '../../src/utils/unitIntake'
import { dialogSnapshot } from '../../src/utils/renderFieldLayoutDialog'

const document = (key, trigger = 'always', extra = {}) => ({ key, label: key, trigger, severity: 'required', exclude_empty_land: false, exclude_types: [], custom: !['unit_layout', 'unit_photo', 'building_design', 'payment_sheet'].includes(key), ...extra })
const policy = (documents, extra = {}) => ({ revision: 'r1', today: '2026-12-31', handover_mode: 'Confirmed', delivery_labels: { confirmed: 'RTM', future: 'FUTURE', current: 'CURRENT', past: 'PAST', legacy: 'LEGACY' }, policy: { precedence: 'rtm', rtm_statuses: ['RTM'], pending_statuses: ['FUTURE', 'CURRENT', 'PAST', 'LEGACY'], documents }, ...extra })
const preview = (extra = {}) => ({ documents: [], missing: [], warnings: [], blockers: [], ready: true, listed: false, revision: 'r1', ...extra })
const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no }); return { resolve, reject, promise } }
afterEach(() => vi.useRealTimers())

describe('policy-only local listing requirements', () => {
  it('evaluates arbitrary configured documents without fixed document assignments', () => {
    const config = policy([document('custom_a', 'rtm'), document('unit_layout', 'outstanding'), document('building_design', 'never'), document('payment_sheet', 'always', { severity: 'warning' }), document('custom_b', 'pending')])
    expect(applicableListingDocuments({ delivery_date: '2028-06', remaining: 1 }, config).map(row => row.key)).toEqual(['unit_layout', 'payment_sheet', 'custom_b'])
    expect(applicableListingDocuments({ delivery_date: '2028-06', handover_confirmed: 1, installments_status: 'Outstanding' }, config).map(row => row.key)).toEqual(['custom_a', 'unit_layout', 'payment_sheet'])
    expect(applicableListingDocuments({ delivery_date: '2028-06', remaining: 0 }, config).map(row => row.key)).toEqual(['payment_sheet', 'custom_b'])
  })
  it('uses site month, confirmation and legacy labels and rejects invalid/missing dates', () => {
    const config = policy([])
    expect(listingDeliveryStatus({ delivery_date: '2027-01-01' }, config)).toBe('FUTURE')
    expect(listingDeliveryStatus({ delivery_date: '2026-12-01' }, config)).toBe('CURRENT')
    expect(listingDeliveryStatus({ delivery_date: '2026-11-30' }, config)).toBe('PAST')
    expect(listingDeliveryStatus({ delivery_date: '2027-01', delivery_legacy_ready: 1 }, config)).toBe('LEGACY')
    expect(listingDeliveryStatus({ delivery_date: '2027-01', handover_confirmed: 1, delivery_legacy_ready: 1 }, config)).toBe('RTM')
    expect(listingDeliveryStatus({ delivery_date: '2026-12-31' }, { ...config, handover_mode: 'Calendar' })).toBe('RTM')
    for (const delivery_date of ['', undefined, '2026-02-30', '2026-13', 'n/a']) expect(listingDeliveryStatus({ delivery_date, handover_confirmed: 1 }, config)).toBe('')
  })
  it('resolves overlap by configured precedence only', () => {
    const config = policy([document('one', 'rtm'), document('two', 'pending')])
    config.policy.pending_statuses = ['RTM']
    const doc = { delivery_date: '2028-01', handover_confirmed: 1 }
    expect(applicableListingDocuments(doc, config).map(row => row.key)).toEqual(['one'])
    config.policy.precedence = 'pending'
    expect(applicableListingDocuments(doc, config).map(row => row.key)).toEqual(['two'])
    config.policy.precedence = 'both'
    expect(applicableListingDocuments(doc, config).map(row => row.key)).toEqual(['one', 'two'])
  })
  it('waives empty land only with the active matching land master and explicit confirmation', () => {
    const config = policy([document('unit_layout', 'always', { exclude_empty_land: true }), document('custom', 'always', { exclude_types: ['EXCLUDED'] })])
    const doc = { physical_unit_type: 'LAND', is_empty_land: 1 }
    for (const settings of [null, { name: 'OTHER', is_active: 1, is_land: 1 }, { name: 'LAND', is_active: 0, is_land: 1 }, { name: 'LAND', is_active: 1, is_land: 0 }]) expect(applicableListingDocuments(doc, config, settings)).toHaveLength(2)
    expect(applicableListingDocuments(doc, config, { name: 'LAND', is_active: 1, is_land: 1 }).map(row => row.key)).toEqual(['custom'])
    expect(applicableListingDocuments({ ...doc, is_empty_land: 0 }, config, { name: 'LAND', is_active: 1, is_land: 1 })).toHaveLength(2)
    expect(applicableListingDocuments({ physical_unit_type: 'EXCLUDED' }, config).map(row => row.key)).toEqual(['unit_layout'])
  })
})

describe('exact listing wire contract and historical-safe payloads', () => {
  it('sends selected preview keys only and strips child metadata and absent values', () => {
    const doc = { name: 'UNIT', physical_unit_type: 'TYPE', delivery_date: '2027-02', remaining: 0, handover_confirmed: 0, list_on_website: 1, owner_lead: 'PRIVATE', delivery_legacy_ready: 1, uiOnly: true, unit_photo: undefined, website_documents: [{ name: 'ROW', document_key: 'custom', file: '/private/files/a.pdf', owner: 'agent' }] }
    expect(listingPreviewValues(doc)).toEqual({ name: 'UNIT', physical_unit_type: 'TYPE', delivery_date: '2027-02', handover_confirmed: 0, remaining: 0, website_documents: [{ document_key: 'custom', file: '/private/files/a.pdf' }] })
    expect(listingPreviewValues(doc, { existing: false })).not.toHaveProperty('name')
  })
  it('retains saved irrelevant files, excludes newly hidden evidence, and never deletes originals', () => {
    const original = { unit_layout: '/private/files/old.pdf', website_documents: [{ name: 'ROW', document_key: 'old', file: '/private/files/old-custom.pdf' }] }
    const doc = { unit_layout: '/private/files/stale.pdf', payment_sheet: '/private/files/new.pdf', list_on_website: true, website_documents: [{ document_key: 'old', file: '/private/files/stale-custom.pdf' }, { document_key: 'visible', file: '/private/files/visible.pdf' }, { document_key: 'hidden', file: '/private/files/hidden.pdf' }] }
    const before = dialogSnapshot(original)
    const payload = listingEvidencePayload(doc, original, [document('payment_sheet'), document('visible')])
    expect(payload).toEqual({ list_on_website: 1, unit_layout: original.unit_layout, payment_sheet: doc.payment_sheet, website_documents: [original.website_documents[0], doc.website_documents[1]] })
    expect(original).toEqual(before)
  })
  it('preserves nested Owner documents and flag through the allowlist and guarded Unit payload', () => {
    const doc = { owner_lead: 'FORGED', inventory_type: 'Primary', status: 'Sold', listing_purpose: 'For Sale', unit_layout: '/private/files/a.pdf', website_documents: [{ document_key: 'custom', file: '/private/files/c.pdf', name: 'ROW', uiOnly: true }], list_on_website: 1, uiOnly: 'not allowed' }
    const options = { tabs: [], ownerIntake: true, listingDocuments: [document('unit_layout'), document('custom')] }
    expect(ownerIntakePayload(doc, options)).toEqual({ listing_purpose: 'For Sale', list_on_website: 1, unit_layout: doc.unit_layout, website_documents: [{ document_key: 'custom', file: '/private/files/c.pdf' }] })
    expect(unitDraftPayload(doc, [], { listingDocuments: options.listingDocuments })).toMatchObject({ unit_layout: doc.unit_layout, website_documents: doc.website_documents, list_on_website: 1 })
    const snapshot = dialogSnapshot(doc); snapshot.website_documents[0].file = 'changed'; expect(doc.website_documents[0].file).not.toBe('changed')
  })
  it('removes raw evidence tabs and validation fields on saved/new Unit and Owner paths', () => {
    const keys = ['unit_layout', 'payment_sheet', 'unit_photo', 'building_design', 'website_documents', 'list_on_website']
    const tabs = [{ name: 'raw_evidence', sections: [{ columns: [{ fields: keys.map(fieldname => ({ fieldname, reqd: 1 })) }] }] }]
    for (const options of [{}, { isNew: true }, { ownerIntake: true }]) {
      expect(unitFormTabs(tabs, { listing_purpose: 'For Sale' }, options)).toEqual([{ name: 'unit_purpose', label: 'Available for', sections: [{ name: 'unit_purpose', columns: [{ name: 'purpose', fields: [expect.objectContaining({ fieldname: 'listing_purpose' })] }] }] }])
      for (const key of keys) expect(unitLayoutPolicy(tabs, {}, options)[key]).toMatchObject({ hidden: 1, reqd: 0 })
    }
  })
  it('passes all supported presentation overrides, including explicit inherit, without unlocking fields', () => {
    const tabs = [{ sections: [{ columns: [{ fields: [{ fieldname: 'bedrooms', read_only: 1 }] }] }] }]
    for (const rule of [{ widget: 'cards', grid_columns: 4, badge: 'hide' }, { widget: '', grid_columns: 0, badge: '' }]) {
      const options = { schema: { fields: { bedrooms: { ...rule, mode: 'Required' } } } }
      expect(unitLayoutPolicy(tabs, {}, options).bedrooms).toMatchObject({ ...rule, property_choices: true, read_only: 1, reqd: 0 })
      expect(unitFormTabs(tabs, {}, options).flatMap(tab => tab.sections.flatMap(section => section.columns.flatMap(column => column.fields))).find(row => row.fieldname === 'bedrooms')).toMatchObject({ ...rule, property_choices: true, read_only: 1 })
    }
  })
  it('blocks new publication on docs/pending/errors only, never commercial checks or draft/history saves', () => {
    const state = { preview: preview({ ready: false, blockers: ['positive_sale_price'] }) }
    expect(listingPublicationError({ list_on_website: 1 }, state)).toBe('')
    expect(listingPublicationError({ list_on_website: 1 }, { preview: preview({ missing: ['Layout'] }) })).toContain('missing required')
    expect(listingPublicationError({ list_on_website: 1 }, { pending: true })).toContain('Checking')
    expect(listingPublicationError({ list_on_website: 1 }, state, { uploadPending: true })).toContain('uploads')
    expect(listingPublicationError({ list_on_website: 1 }, state, { uploadErrors: true })).toContain('failed')
    expect(listingPublicationError({ list_on_website: 0 }, { error: 'denied' })).toBe('')
    expect(listingPublicationError({ list_on_website: 1 }, { error: 'denied' }, { existingListed: true })).toBe('')
  })
})

describe('debounced preview and policy revision handling', () => {
  it('loads once, debounces, rejects stale successes/failures and refreshes changed revision', async () => {
    vi.useFakeTimers()
    const a = deferred(), b = deferred()
    const call = vi.fn().mockResolvedValueOnce(policy([])).mockReturnValueOnce(a.promise).mockReturnValueOnce(b.promise).mockResolvedValueOnce(policy([], { revision: 'r2' }))
    const state = {}, client = createListingPreview(call, state)
    await client.loadPolicy(); await client.loadPolicy(); expect(call).toHaveBeenCalledTimes(1)
    client.update({ physical_unit_type: 'A' }); await vi.advanceTimersByTimeAsync(220)
    client.update({ physical_unit_type: 'B' }); expect(state.preview).toBeNull(); await vi.advanceTimersByTimeAsync(220)
    b.resolve(preview({ revision: 'r2' })); await vi.advanceTimersByTimeAsync(0)
    a.reject(new Error('private filename must never surface')); await vi.advanceTimersByTimeAsync(0)
    expect(state.preview.revision).toBe('r2'); expect(state.error).toBe(''); expect(state.policy.revision).toBe('r2')
    expect(call.mock.calls[1]).toEqual(['real_estate_crm_customs.website_listing.preview_listing', { values: { physical_unit_type: 'A' } }])
    client.dispose()
  })
  it('provides actionable retry for malformed/failed replies and times out instead of deadlocking', async () => {
    vi.useFakeTimers()
    const call = vi.fn().mockResolvedValueOnce(null).mockReturnValueOnce(new Promise(() => {})).mockResolvedValueOnce(policy([])).mockResolvedValueOnce(preview())
    const state = {}, client = createListingPreview(call, state)
    await client.loadPolicy(); expect(state.policyError).toContain('Retry')
    client.update({}); await vi.advanceTimersByTimeAsync(15220); expect(state.pending).toBe(false); expect(state.error).toContain('save internally')
    client.retry({}); await vi.advanceTimersByTimeAsync(0); expect(state.error).toBe(''); expect(state.preview.ready).toBe(true)
    client.dispose()
  })
})

describe('batch readiness and private upload', () => {
  it('chunks at 100, deduplicates rerenders, refreshes pagination and rejects stale results', async () => {
    const call = vi.fn(async (_method, { names }) => Object.fromEntries(names.map(name => [name, { missing: [], warnings: [], blockers: [], ready: true, listed: false }])))
    const state = {}, batch = createListingReadinessBatch(call, state)
    const names = Array.from({ length: 205 }, (_, index) => `U${index}`)
    await batch.update([...names, names[0]]); expect(call.mock.calls.map(row => row[1].names.length)).toEqual([100, 100, 5])
    await batch.update(names); expect(call).toHaveBeenCalledTimes(3)
    await batch.update(['NEXT']); expect(Object.keys(state.results)).toEqual(['NEXT'])
    const stale = deferred(); call.mockReturnValueOnce(stale.promise)
    const flight = batch.update(['OLD']); await batch.update(['CURRENT']); stale.resolve({ OLD: preview() }); await flight
    expect(Object.keys(state.results)).toEqual(['CURRENT']); expect(state.pending).toBe(false)
    batch.invalidate()
  })
  it('separates doc failures from commercial checks and never reports blockers as Missing Docs', () => {
    expect(listingReadinessLabel({ ready: false, missing: [], blockers: ['positive_sale_price'] })).toBe('Commercial review needed')
    expect(listingReadinessLabel({ ready: true, missing: [] })).toBe('Ready for Website')
    expect(listingReadinessLabel({ missing: ['Layout', 'Photos'] })).toBe('Missing Docs (2)')
    expect(listingReadinessTooltip({ missing: ['Layout'], warnings: ['Extra'], blockers: ['positive_sale_price'] })).toContain('Commercial checks: positive sale price')
  })
  it('uploads private current-user unbound File with CSRF, without dt/dn/field or early save', async () => {
    window.csrf_token = 'token'
    const file = new File(['evidence'], 'private-evidence.pdf', { type: 'application/pdf' })
    const fetcher = vi.fn(async () => ({ ok: true, json: async () => ({ message: { file_url: '/private/files/upload.pdf', is_private: 1 } }) }))
    expect(await uploadPrivateListingFile(file, { fetcher })).toBe('/private/files/upload.pdf')
    const [url, request] = fetcher.mock.calls[0]
    expect(url).toBe('/api/method/upload_file'); expect(request.credentials).toBe('same-origin'); expect(request.headers['X-Frappe-CSRF-Token']).toBe('token')
    expect([...request.body.keys()]).toEqual(['file', 'is_private']); expect(request.body.get('is_private')).toBe('1')
    fetcher.mockResolvedValueOnce({ ok: true, json: async () => ({ message: { file_url: '/files/public.pdf', is_private: 0 } }) })
    await expect(uploadPrivateListingFile(file, { fetcher })).rejects.toThrow('private upload')
    delete window.csrf_token
  })
})
