export function isDeliveryMonth(value) {
  const text = String(value || '')
  if (!/^\d{4}-\d{2}(?:-\d{2})?$/.test(text)) return false
  const [year, month, day] = text.split('-').map(Number)
  if (year < 1 || month < 1 || month > 12) return false
  if (day !== undefined) {
    const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
    const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
    if (day < 1 || day > days[month - 1]) return false
  }
  return true
}

export function deliveryMonthValue(value) {
  return isDeliveryMonth(value) ? String(value).slice(0, 7) : ''
}

export function formatDeliveryMonth(value, locale = undefined) {
  const monthValue = deliveryMonthValue(value)
  if (!monthValue) return value || '—'
  const [year, month] = monthValue.split('-').map(Number)
  const display = new Date(0)
  display.setUTCFullYear(year, month - 1, 1)
  return new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(display)
}

export function isDeliveryField(fieldname) {
  return ['delivery_date', 'requested_delivery_date', 'preferred_delivery_date'].includes(fieldname)
}
