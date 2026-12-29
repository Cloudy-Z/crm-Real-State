import { describe, expect, it } from 'vitest'
import {
  buyerPolicyField,
  buyerPolicyMissing,
  buyerPolicyParams,
  clearHiddenBuyerDraft,
  hiddenBuyerCriteria,
  latestBuyerPolicyLoader,
} from '../../src/utils/buyerCriteria'

const schema = (fields = {}) => ({ revision: 'r', fields, type_settings: [] })

describe('Buyer shared Interest form policy', () => {
  it('sends explicit types and only category-only broad alternatives, including empty arrays', () => {
    const params = buyerPolicyParams({
      typeChoices: [
        { unit_category: 'CAT', unit_type: 'T' },
        { unit_category: 'CAT', unit_type: '' },
        { unit_category: 'OPEN', unit_type: '' },
      ],
    })
    expect(params).toEqual({
      context: 'Interest',
      unit_types: ['T'],
      unit_categories: ['OPEN'],
      inventory_type: '',
    })
    expect(
      buyerPolicyParams({
        typeChoices: [
          { unit_category: 'CAT', unit_type: 'T' },
          { unit_category: 'CAT', keep_broad: 1 },
        ],
      }).unit_categories,
    ).toEqual(['CAT'])
    expect(buyerPolicyParams({})).toEqual({
      context: 'Interest',
      unit_types: [],
      unit_categories: [],
      inventory_type: '',
    })
  })
  it('uses physical source rather than legacy category, with Rent and Both semantics', () => {
    expect(
      buyerPolicyParams({ interestCategory: 'Brokerage Request' })
        .inventory_type,
    ).toBe('')
    expect(
      buyerPolicyParams({
        dealType: 'Rent',
        interestCategory: 'Resale',
        inventorySearchScope: 'Both',
      }).inventory_type,
    ).toBe('Resale')
    expect(
      buyerPolicyParams({
        interestCategory: 'Resale',
        inventorySearchScope: 'Primary',
      }).inventory_type,
    ).toBe('Primary')
    expect(
      buyerPolicyParams({
        interestCategory: 'Primary',
        inventorySearchScope: 'Both',
      }).inventory_type,
    ).toBe('')
    expect(
      buyerPolicyParams({
        interestCategory: 'International',
        inventorySearchScope: 'Both',
      }).inventory_type,
    ).toBe('International')
  })
  it('inherits default label/order and uses configured effective metadata', () => {
    expect(buyerPolicyField(schema(), 'min_beds')).toEqual({
      mode: 'Default',
      label: '9. No. of Beds — minimum',
      position: 90,
    })
    expect(
      buyerPolicyField(
        schema({
          min_beds: { mode: 'Required', label: 'Bedrooms', position: 5 },
        }),
        'min_beds',
      ),
    ).toEqual({ mode: 'Required', label: 'Bedrooms', position: 5 })
  })
  it('checks shared location branches and explicit zero beds, not merely one filled branch', () => {
    const fields = {
      developer: { mode: 'Required' },
      project: { mode: 'Required' },
      min_beds: { mode: 'Required', label: 'Bedrooms' },
      nanny: { mode: 'Required' },
    }
    const source = {
      placeChoices: [
        { destination: 'D', developer: 'DEV', project: 'P' },
        { destination: 'OTHER' },
      ],
      minBeds: 0,
      nanny: 'Any',
    }
    expect(buyerPolicyMissing(source, schema(fields))).toEqual([
      '5. Developer — per destination',
      '6. Compound / Phase — linked to its actual parents',
      '10. Nanny',
    ])
    source.placeChoices.pop()
    source.nanny = 'Required'
    expect(buyerPolicyMissing(source, schema(fields))).toEqual([])
    source.minBeds = ''
    expect(buyerPolicyMissing(source, schema(fields))).toEqual(['Bedrooms'])
  })
  it('clears only hidden new-draft filters without losing destinations or derived project parents', () => {
    const source = {
      placeChoices: [
        { destination: 'D', developer: 'DEV', project: 'P' },
        { destination: 'OTHER', developer: 'OTHER-DEV', project: '' },
      ],
      preferredFinishing: 'Fully Finished',
      minBeds: 0,
      nanny: 'Required',
    }
    const configured = schema({
      developer: { mode: 'Hidden' },
      finishing_type: { mode: 'Hidden' },
      min_beds: { mode: 'Hidden' },
      nanny: { mode: 'Hidden' },
    })
    expect(hiddenBuyerCriteria(source, configured)).toEqual([
      'developer',
      'finishing_type',
      'min_beds',
      'nanny',
    ])
    const patch = clearHiddenBuyerDraft(source, configured)
    expect(patch.placeChoices).toEqual([
      { destination: 'D', developer: 'DEV', project: 'P' },
      { destination: 'OTHER', developer: '', project: '' },
    ])
    expect(patch.minBeds).toBe('')
    expect(patch.nanny).toBe('Any')
    expect(source.minBeds).toBe(0)
    expect(source.placeChoices[1].developer).toBe('OTHER-DEV')
  })
  it('rejects malformed schemas and ignores out-of-order replies', async () => {
    let resolveOld
    const load = latestBuyerPolicyLoader((_method, params) =>
      params.unit_types[0] === 'OLD'
        ? new Promise((resolve) => {
            resolveOld = resolve
          })
        : Promise.resolve(schema({ nanny: { mode: 'Required' } })),
    )
    const old = load({ typeChoices: [{ unit_type: 'OLD' }] })
    expect(await load({ typeChoices: [] })).toEqual(
      schema({ nanny: { mode: 'Required' } }),
    )
    resolveOld(schema({ nanny: { mode: 'Hidden' } }))
    expect(await old).toBeNull()
    await expect(latestBuyerPolicyLoader(async () => ({}))({})).rejects.toThrow(
      'Buyer field settings',
    )
  })
})
