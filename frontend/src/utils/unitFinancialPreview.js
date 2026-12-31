// UI estimate only. The Unit controller owns all saved financial projections.
// Integer minor units mirror component-first ROUND_HALF_UP without floating-point
// drift; historical Unit screens must never use this to rewrite stored amounts.
const supplied = value => value !== undefined && value !== null && value !== ''
const halfUp = (numerator, denominator) => (numerator + denominator / 2n) / denominator
function minor(value) {
  if (!supplied(value)) return 0n
  let text = String(value)
  if (/e/i.test(text) && Number.isFinite(Number(text))) text = Number(text).toFixed(8)
  const match = /^(\d+)(?:\.(\d*))?$/.exec(text)
  if (!match) return null
  const fraction = (match[2] || '').padEnd(3, '0')
  return BigInt(match[1]) * 100n + BigInt(fraction.slice(0, 2)) + (Number(fraction[2]) >= 5 ? 1n : 0n)
}
export function unitFinancialPreview(doc) {
  const keys = ['paid', 'remaining', 'over_price', 'paid_maintenance', 'remaining_maintenance']
  const values = Object.fromEntries(keys.map(key => [key, minor(doc[key])]))
  if (Object.values(values).includes(null)) return { error: 'Enter valid nonnegative amounts to preview totals.', totals: {} }
  const { paid, remaining, over_price: over, paid_maintenance: maintenance, remaining_maintenance: maintenanceRemaining } = values
  const totals = { total_maintenance: supplied(doc.paid_maintenance) || supplied(doc.remaining_maintenance) ? Number(maintenance + maintenanceRemaining) / 100 : null }
  if (![doc.paid, doc.remaining, doc.over_price].some(supplied)) return { error: '', totals: { ...totals, total_at_contract: null, over_gross: null, down_payment: null, total_selling_price: null } }
  const gross = doc.over_type === 'Gross'
  const numerator = 40n * over - 2n * paid - remaining
  if (gross && numerator < 0n) return { error: 'Gross Over Price is too small to cover the calculated tax and commission.', totals: {} }
  const net = gross ? halfUp(numerator, 41n) : over
  const tax = halfUp(paid, 40n), commission = gross ? over - net - tax : halfUp(paid + net + remaining, 40n)
  const grossOver = net + tax + commission
  const included = [true, 1, '1'].includes(doc.maintenance_included)
  const down = paid + grossOver + (included ? maintenance : 0n)
  return { error: '', totals: { ...totals, total_at_contract: Number(paid + remaining) / 100, over_gross: Number(grossOver) / 100, down_payment: Number(down) / 100, total_selling_price: Number(down + remaining) / 100 } }
}
