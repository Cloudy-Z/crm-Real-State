import { describe, it, expect } from 'vitest'
import { createApp, nextTick } from 'vue'
import MonthPicker from '../../src/components/Controls/MonthPicker.vue'
import { deliveryMonthValue, formatDeliveryMonth, isDeliveryMonth, isDeliveryField } from '../../src/utils/deliveryMonth'
import { isIsoCalendarDate, isIsoDateOnOrBeforeToday } from '../../src/utils/interestWorkflow'

// Month controls never manufacture a day or mutate the loaded historical value.
describe('delivery month contract', () => {
  it('accepts new months and historical exact days, rejects invalid values', () => {
    for (const value of ['2028-06', '2028-06-29', '2028-02-29', '0001-01']) expect(isDeliveryMonth(value)).toBe(true)
    for (const value of ['2028', '2028-13', '0000-01', 'June 2028', '2027-02-29', '2028-06-01T00:00:00']) expect(isDeliveryMonth(value)).toBe(false)
    expect(deliveryMonthValue('2028-06-29')).toBe('2028-06')
    expect(formatDeliveryMonth('2028-06-29', 'en')).toBe('June 2028')
    expect(formatDeliveryMonth('2028-12', 'en')).toBe('December 2028')
    expect(formatDeliveryMonth('2029-01', 'en')).toBe('January 2029')
  })
  it('keeps contracts, agreements and appointments exact', () => {
    expect(isDeliveryField('contract_signed_date')).toBe(false)
    expect(isDeliveryField('listing_agreement_signed_on')).toBe(false)
    expect(isDeliveryField('scheduled_start')).toBe(false)
    expect(isIsoCalendarDate('2028-06')).toBe(false)
    expect(isIsoCalendarDate('2028-06-29')).toBe(true)
    expect(isIsoDateOnOrBeforeToday('2028-06', new Date(2028, 6, 1))).toBe(false)
  })
  it('does not emit on mount and emits only YYYY-MM on user input', async () => {
    const changes = []
    const host = document.createElement('div')
    document.body.appendChild(host)
    const app = createApp(MonthPicker, {value: '2028-06-29', onChange: value => changes.push(value)})
    app.config.globalProperties.__ = text => text
    app.mount(host)
    await nextTick()
    const input = host.querySelector('input')
    expect(input.type).toBe('month')
    expect(input.value).toBe('2028-06')
    expect(changes).toEqual([])
    input.value = '2028-07'
    input.dispatchEvent(new Event('input', {bubbles: true}))
    expect(changes).toEqual(['2028-07'])
    app.unmount()
    host.remove()
  })
})
