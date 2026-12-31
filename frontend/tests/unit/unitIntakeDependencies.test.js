import { afterEach, describe, expect, it, vi } from 'vitest'
import { createUnitIntakeDependencies } from '../../src/utils/unitIntake'
const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no }); return { resolve, reject, promise } }
afterEach(() => vi.useRealTimers())
describe('current Unit intake dependencies', () => {
  it('waits for the current geography and ignores stale success after a project changes away and back', async () => {
    const a = deferred(), b = deferred(), c = deferred(), call = vi.fn().mockReturnValueOnce(a.promise).mockReturnValueOnce(b.promise).mockReturnValueOnce(c.promise)
    const state = {}, client = createUnitIntakeDependencies(call, state), doc = { project: 'A', destination: '', developer: '' }
    const first = client.project(doc)
    doc.project = 'B'; const second = client.project(doc, { project: 'A' })
    doc.project = 'A'; const current = client.project(doc, { project: 'B' })
    a.resolve({ destination: 'STALE', developer: 'STALE' }); await first
    expect(doc.destination).toBe(''); expect(state.projectPending).toBe(true)
    c.resolve({ destination: 'CURRENT', developer: 'CURRENT' }); await current; await client.wait()
    b.reject(new Error('denied')); await second
    expect(doc.destination).toBe('CURRENT'); expect(state.projectError).toBe(''); expect(state.projectPending).toBe(false)
  })
  it('preserves explicit Owner purpose edits and rejects stale Owner responses', async () => {
    const a = deferred(), b = deferred(), call = vi.fn().mockReturnValueOnce(a.promise).mockReturnValueOnce(b.promise)
    const state = {}, client = createUnitIntakeDependencies(call, state), doc = { owner_lead: 'A', listing_purpose: '' }
    const first = client.owner(doc)
    doc.owner_lead = 'B'; const current = client.owner(doc)
    doc.listing_purpose = 'For Sale'
    b.resolve({ owner_intent: 'Rent' }); await current
    a.resolve({ owner_intent: 'Sell or Rent' }); await first
    expect(doc.listing_purpose).toBe('For Sale'); expect(state.ownerPending).toBe(false)
  })
  it('clears stale project pending when deselected, exposes failure and retries without erasing values', async () => {
    const first = deferred(), call = vi.fn().mockReturnValueOnce(first.promise).mockRejectedValueOnce(new Error('denied')).mockResolvedValueOnce({ destination: 'RETRY', developer: 'DEV' })
    const state = {}, client = createUnitIntakeDependencies(call, state), doc = { project: 'A', destination: 'ENTERED', developer: '' }
    const flight = client.project(doc); doc.project = ''; await client.project(doc, { project: 'A' })
    first.resolve({ destination: 'STALE', developer: 'STALE' }); await flight
    expect(doc.destination).toBe('ENTERED'); expect(state.projectPending).toBe(false)
    doc.project = 'B'; await client.project(doc)
    expect(state.projectError).toContain('Retry before saving'); expect(doc.destination).toBe('ENTERED')
    await client.retry(doc); expect(doc.destination).toBe('RETRY'); expect(state.projectError).toBe('')
  })
  it('times out instead of deadlocking and stops late callbacks after unmount', async () => {
    vi.useFakeTimers()
    const late = deferred(), call = vi.fn().mockReturnValueOnce(new Promise(() => {})).mockReturnValueOnce(late.promise)
    const state = {}, client = createUnitIntakeDependencies(call, state), doc = { project: 'P', destination: '', developer: '' }
    const flight = client.project(doc); await vi.advanceTimersByTimeAsync(15000); await flight
    expect(state.projectPending).toBe(false); expect(state.projectError).toContain('Retry')
    const retry = client.retry(doc); client.dispose(); late.resolve({ destination: 'LATE', developer: 'LATE' }); await retry
    expect(doc.destination).toBe('')
  })
})
