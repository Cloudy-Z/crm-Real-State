import { describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, ref } from 'vue'
import OwnerListingWorkflow from '../../src/components/OwnerListingWorkflow.vue'

vi.mock('frappe-ui', () => ({ Button: { template: '<button />' } }))

describe('Owner Fast Selling summary', () => {
  it('counts tagged Unit cards, ignores string zero, and updates when inventory changes', async () => {
    const units = ref([
      { name: 'A', fast_selling: '0' },
      { name: 'B', fast_selling: 1, readiness: { ready: true, missing: [], packet_ready: false, packet_missing: ['building_design'] } },
    ])
    const el = document.createElement('div')
    const app = createApp(() => h(OwnerListingWorkflow, { context: { units: units.value } }))
    app.config.globalProperties.__ = (text) => text
    app.mount(el)
    try {
      expect(el.textContent).toContain('Fast Selling Units: 1')
      const cards = el.querySelectorAll('article')
      expect(cards[0].textContent).not.toContain('Fast Selling')
      expect(cards[1].textContent).toContain('Fast Selling')
      expect(cards[1].textContent).toContain('Ready for inventory')
      expect(cards[1].textContent).toContain('Listing Documents')
      expect(cards[1].textContent).toContain('does not replace Owner approval')
      expect(cards[1].textContent).not.toContain('Private sales packet')
      units.value = [units.value[0]]
      await nextTick()
      expect(el.textContent).not.toContain('Fast Selling')
    } finally {
      app.unmount()
    }
  })
})
