import { describe, expect, it } from 'vitest'
import { unitFinancialPreview } from '../../src/utils/unitFinancialPreview'
describe('non-persisting financial preview', () => {
  it('keeps unknown prices unset and never mutates inputs or historical totals', () => {
    const doc = { total_selling_price: 123, remaining_maintenance: 50 }
    expect(unitFinancialPreview(doc).totals).toEqual({ total_maintenance: 50, total_at_contract: null, over_gross: null, down_payment: null, total_selling_price: null })
    expect(doc).toEqual({ total_selling_price: 123, remaining_maintenance: 50 })
  })
  it('matches component-first net totals, includes only paid maintenance and updates live inputs', () => {
    const doc = { paid: 100, remaining: 200, over_price: 50, over_type: 'Net', maintenance_included: 1, paid_maintenance: 10, remaining_maintenance: 20 }
    expect(unitFinancialPreview(doc).totals).toEqual({ total_maintenance: 30, total_at_contract: 300, over_gross: 61.25, down_payment: 171.25, total_selling_price: 371.25 })
    doc.maintenance_included = 0
    expect(unitFinancialPreview(doc).totals.total_selling_price).toBe(361.25)
  })
  it('reverses gross, reconciles pennies and rejects invalid or insufficient amounts', () => {
    expect(unitFinancialPreview({ paid: 100, remaining: 200, over_price: 61.25, over_type: 'Gross' }).totals.total_selling_price).toBe(361.25)
    expect(unitFinancialPreview({ paid: '0.005', remaining: 0, over_price: 0 }).totals.total_at_contract).toBe(0.01)
    expect(unitFinancialPreview({ paid: 100, over_price: 0, over_type: 'Gross' }).error).toContain('too small')
    for (const paid of [-1, NaN, Infinity, 'invalid']) expect(unitFinancialPreview({ paid }).error).toContain('valid nonnegative')
  })
})
