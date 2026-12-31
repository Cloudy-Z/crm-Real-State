import { describe, it, expect } from 'vitest'
import {
  addPlaceChoice,
  addTypeChoice,
  buyerInventoryLabel,
  latestChoiceLoader,
  linkedCriteriaPayload,
  normalizeMinBeds,
  placeChoicesFrom,
  removeDestination,
  removeTypeCategory,
  suggestionReviewAction,
  typeChoicesFrom,
  unitMatchesLinkedChoices,
  buyerChoicePresentation,
  buyerDraftForPolicy,
  buyerPayloadForPolicy,
  setBuyerCategories,
  setBuyerTypes,
  setBuyerDestinations,
  setBuyerDevelopers,
  setBuyerProjects,
} from '../../src/utils/buyerCriteria'
import {
  buildInterestCriteriaPayload,
  requestSnapshot,
  requirementAmount,
  scopeForCategory,
  selectedUnitIsCompatible,
} from '../../src/utils/interestWorkflow'

const typeA = { unit_category: 'CAT-ID', unit_type: 'APT-ID' }
const placeA = {
  destination: 'CAIRO-ID',
  developer: 'DEV-A-ID',
  project: 'COMPOUND-A-ID',
}
const placeB = {
  destination: 'COAST-ID',
  developer: 'DEV-B-ID',
  project: 'PHASE-B-ID',
}

describe('Buyer linked alternatives', () => {
  it('preserves stable master names, not display labels or Cartesian products', () => {
    const result = linkedCriteriaPayload({
      typeChoices: [
        typeA,
        { unit_category: 'OTHER-CAT', unit_type: 'VILLA-ID' },
      ],
      placeChoices: [placeA, placeB],
      minBeds: 0,
      nanny: 'Any',
    })
    expect(result.type_choices).toHaveLength(2)
    expect(result.place_choices).toEqual([placeA, placeB])
    expect(result.min_beds).toBe(0)
    expect(result.nanny).toBe('Any')
    expect(
      unitMatchesLinkedChoices(
        {
          unit_category: 'CAT-ID',
          physical_unit_type: 'APT-ID',
          destination: 'CAIRO-ID',
          developer: 'DEV-B-ID',
          project: 'PHASE-B-ID',
          bedrooms: 2,
        },
        result,
      ),
    ).toBe(false)
  })
  it('replaces broad parent rows when children are chosen without overwriting sibling branches', () => {
    const types = addTypeChoice(
      [{ unit_category: 'CAT-ID', unit_type: '' }],
      typeA,
    )
    expect(types).toEqual([typeA])
    const places = addPlaceChoice(
      [{ destination: 'CAIRO-ID', developer: '', project: '' }, placeB],
      placeA,
    )
    expect(places).toEqual([placeB, placeA])
    expect(removeDestination(places, 'COAST-ID')).toEqual([placeA])
    expect(
      removeTypeCategory(
        [typeA, { unit_category: 'OTHER', unit_type: '' }],
        'CAT-ID',
      ),
    ).toEqual([{ unit_category: 'OTHER', unit_type: '' }])
  })
  it('supports deliberately retained broad choices', () => {
    const open = addTypeChoice(
      [typeA],
      { unit_category: 'CAT-ID', unit_type: '' },
      true,
    )
    expect(open[1].keep_broad).toBe(1)
    expect(
      addTypeChoice(open, { unit_category: 'CAT-ID', unit_type: 'SECOND' }),
    ).toContainEqual({ unit_category: 'CAT-ID', unit_type: '', keep_broad: 1 })
    const broad = addPlaceChoice(
      [placeA],
      { destination: 'CAIRO-ID', developer: '', project: '' },
      true,
    )
    expect(broad[1].keep_broad).toBe(1)
  })
  it('distinguishes omission, explicit empty arrays and legacy scalar snapshots', () => {
    const legacy = {
      requested_unit_category: 'CAT-ID',
      requested_unit_type: 'APT-ID',
      requested_destination: 'CAIRO-ID',
      requested_project: 'COMPOUND-A-ID',
      requested_developer: 'DEV-A-ID',
    }
    expect(typeChoicesFrom(legacy)).toEqual([typeA])
    expect(placeChoicesFrom(legacy)).toEqual([placeA])
    expect(typeChoicesFrom({ ...legacy, type_choices: [] })).toEqual([])
    expect(placeChoicesFrom({ ...legacy, place_choices: [] })).toEqual([])
    expect(
      buildInterestCriteriaPayload({
        preferredDestination: 'OLD',
        preferredUnitType: 'OLD',
        placeChoices: [],
        typeChoices: [],
      }).preferred_destination,
    ).toBeNull()
    expect(
      requestSnapshot(
        { name: 'INT', type_choices: [], place_choices: [] },
        { preferred_destination: 'OTHER' },
      ).placeChoices,
    ).toEqual([])
  })
  it('edits and appends existing alternatives without serializing arrays into scalar Links', () => {
    const snapshot = requestSnapshot({
      name: 'INT',
      type_choices: [typeA],
      place_choices: [placeA, placeB],
      min_beds: 3,
      nanny: 'Required',
    })
    snapshot.typeChoices = addTypeChoice(snapshot.typeChoices, {
      unit_category: 'SECOND-CAT',
      unit_type: '',
    })
    const payload = buildInterestCriteriaPayload(snapshot)
    expect(payload.type_choices).toHaveLength(2)
    expect(payload.place_choices).toEqual([placeA, placeB])
    expect(payload.preferred_destination).toBeNull()
    expect(payload.preferred_unit_type).toBeNull()
    expect(payload.min_beds).toBe(3)
    expect(payload.nanny).toBe('Required')
  })
  it('uses either allowed place tuple and respects compound-parent inclusion', () => {
    const criteria = {
      typeChoices: [typeA],
      placeChoices: [placeA, placeB],
      inventorySearchScope: 'Both',
      preferredDestination: 'STALE-SCALAR',
    }
    expect(
      selectedUnitIsCompatible(
        {
          inventory_type: 'Primary',
          unit_category: 'CAT-ID',
          physical_unit_type: 'APT-ID',
          destination: 'COAST-ID',
          developer: 'DEV-B-ID',
          project: 'PHASE-B-ID',
        },
        criteria,
      ),
    ).toBe(true)
    expect(
      unitMatchesLinkedChoices(
        { ...placeA, project: 'PHASE-A', master_compound: 'COMPOUND-A-ID' },
        { placeChoices: [placeA] },
      ),
    ).toBe(true)
    expect(
      unitMatchesLinkedChoices(
        { ...placeB, project: 'SIBLING', master_compound: 'PARENT-B' },
        { placeChoices: [placeB] },
      ),
    ).toBe(false)
  })
  it('treats unknown bedrooms/nanny as unable to satisfy an explicit constraint', () => {
    expect(normalizeMinBeds('')).toBeNull()
    expect(normalizeMinBeds('0')).toBe(0)
    for (const value of [-1, 1.5, 'bad', Infinity])
      expect(normalizeMinBeds(value)).toBeNull()
    expect(unitMatchesLinkedChoices({ bedrooms: null }, { min_beds: 0 })).toBe(
      false,
    )
    expect(
      unitMatchesLinkedChoices({ bedrooms: 0 }, { min_beds: 0, nanny: 'Any' }),
    ).toBe(true)
    expect(
      unitMatchesLinkedChoices({ bedrooms: 2 }, { nanny: 'Required' }),
    ).toBe(false)
    expect(
      unitMatchesLinkedChoices({ has_nanny_room: 1 }, { nanny: 'Required' }),
    ).toBe(true)
  })
  it('maps Rent display to Resale and keeps Both domestic', () => {
    expect(
      buyerInventoryLabel({ interest_category: 'Resale', deal_type: 'Rent' }),
    ).toBe('Rent')
    const payload = buildInterestCriteriaPayload({
      interestCategory: 'Resale',
      dealType: 'Rent',
      rentBudget: '0',
      buyerBudget: '100',
      inventorySearchScope: 'Both',
    })
    expect(payload.inventory_search_scope).toBe('Resale')
    expect(payload.rent_budget).toBe(0)
    expect(payload.buyer_budget).toBeNull()
    expect(scopeForCategory('International', 'Both', 'Buy')).toBe(
      'International',
    )
    expect(
      selectedUnitIsCompatible(
        { inventory_type: 'International' },
        { inventorySearchScope: 'Both' },
      ),
    ).toBe(false)
  })
  it('honors persisted Currency presence flags rather than SQL zero defaults', () => {
    const row = {
      name: 'INT',
      requested_budget: 0,
      requested_budget_set: 0,
      requested_rent_budget: 0,
      requested_rent_budget_set: 1,
    }
    expect(requirementAmount(row, 'requested_budget')).toBeUndefined()
    expect(requestSnapshot(row).buyerBudget).toBeUndefined()
    expect(requestSnapshot(row).rentBudget).toBe(0)
  })
  it('discards stale dependent option replies', async () => {
    let oldResolve
    const load = latestChoiceLoader((_method, params) =>
      params.destinations[0] === 'OLD'
        ? new Promise((resolve) => {
            oldResolve = resolve
          })
        : Promise.resolve({ projects: [placeB] }),
    )
    const old = load({ destinations: ['OLD'] })
    expect(await load({ destinations: ['COAST-ID'] })).toEqual({
      projects: [placeB],
    })
    oldResolve({ projects: [placeA] })
    expect(await old).toBeNull()
  })
  it('inherits valid choice presentation, rejects invalid overrides and hides metadata', () => {
    const schema = { fields: { destination: { widget: 'search', grid_columns: 4, badge: 'hide' }, nanny: { widget: 'bad', grid_columns: 0, badge: '' } } }
    expect(buyerChoicePresentation(schema, 'destination', { widget: 'cards' })).toEqual({ widget: 'search', gridColumns: 4, badge: false })
    expect(buyerChoicePresentation(schema, 'nanny', { widget: 'segmented', gridColumns: 2, badge: false })).toEqual({ widget: 'segmented', gridColumns: 2, badge: false })
    expect(buyerChoicePresentation({ fields: { destination: { grid_columns: 1.5 } } }, 'destination').gridColumns).toBe(3)
  })
  it('removes only selected parents and clears children back to broad branches', () => {
    expect(setBuyerCategories([typeA, { unit_category: 'OTHER', unit_type: '' }], ['OTHER'])).toEqual([{ unit_category: 'OTHER', unit_type: '' }])
    expect(setBuyerTypes([typeA], 'CAT-ID', [])).toEqual([{ unit_category: 'CAT-ID', unit_type: '' }])
    expect(setBuyerDestinations([placeA, placeB], ['COAST-ID'])).toEqual([placeB])
    expect(setBuyerDevelopers([placeA, placeB], 'CAIRO-ID', [])).toEqual([placeB, { destination: 'CAIRO-ID', developer: '', project: '' }])
    expect(setBuyerProjects([placeA, placeB], 'CAIRO-ID', [], [])).toEqual([placeB, { destination: 'CAIRO-ID', developer: 'DEV-A-ID', project: '' }])
  })
  it('resolves a Compound to its real parents without creating cross-products or deleting explicit broad alternatives', () => {
    const broad = { destination: 'CAIRO-ID', developer: '', project: '', keep_broad: 1 }
    const result = setBuyerProjects([broad, placeB], 'CAIRO-ID', ['COMPOUND-A-ID'], [{ name: 'COMPOUND-A-ID', destination: 'CAIRO-ID', developer: 'DEV-A-ID' }])
    expect(result).toEqual([broad, placeB, placeA])
    expect(setBuyerProjects(result, 'CAIRO-ID', ['UNKNOWN'], [])).toContainEqual(broad)
    expect(setBuyerTypes([{ unit_category: 'CAT-ID', unit_type: '', keep_broad: 1 }], 'CAT-ID', ['APT-ID'])).toContainEqual({ unit_category: 'CAT-ID', unit_type: '', keep_broad: 1 })
  })
  it('excludes hidden fresh filters from validation and payload without changing saved history', () => {
    const schema = { fields: { min_beds: { mode: 'Hidden' }, finishing_type: { mode: 'Hidden' } } }
    const draft = { minBeds: 0, preferredFinishing: 'Old' }
    expect(buyerDraftForPolicy(draft, schema)).toEqual({ minBeds: '', preferredFinishing: '' })
    expect(buyerDraftForPolicy(draft, schema, true)).toEqual(draft)
    expect(buyerPayloadForPolicy({ min_beds: 0, finishing_type: 'Old', place_choices: [placeA] }, schema)).toEqual({ place_choices: [placeA] })
    expect(draft).toEqual({ minBeds: 0, preferredFinishing: 'Old' })
  })
})

describe('Internal suggestion review', () => {
  const interest = {
    name: 'INT',
    is_active: true,
    workflow_status: 'Requested',
    allowed_actions: [
      {
        action_type: 'Add Interest',
        purpose: 'Match Requested Unit',
        interest_rows: ['WRONG'],
      },
    ],
  }
  const suggestion = { interest: 'INT', unit: 'UNIT', score: 80 }
  it('routes only through an allowed scoped Match Requested Unit action', () => {
    expect(suggestionReviewAction(interest, suggestion)).toEqual({
      action_type: 'Add Interest',
      purpose: 'Match Requested Unit',
      interest_rows: ['INT'],
      interest_row_names: ['INT'],
      suggested_unit: 'UNIT',
    })
  })
  it('rejects other scopes, closed rows, locked requests or absent allowed action', () => {
    expect(
      suggestionReviewAction(interest, { ...suggestion, interest: 'OTHER' }),
    ).toBeNull()
    expect(
      suggestionReviewAction(
        { ...interest, workflow_status: 'Fulfilled' },
        suggestion,
      ),
    ).toBeNull()
    expect(
      suggestionReviewAction({ ...interest, current_action: {} }, suggestion),
    ).toBeNull()
    expect(
      suggestionReviewAction({ ...interest, allowed_actions: [] }, suggestion),
    ).toBeNull()
  })
})
