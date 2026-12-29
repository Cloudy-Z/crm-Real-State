/* eslint-disable vue/no-reserved-component-names -- Registers the existing app-global Frappe Button in the acceptance harness. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, nextTick } from 'vue'
import { Button } from 'frappe-ui'
import RealEstateControlPanel from '../../src/components/Settings/RealEstateControlPanel.vue'
import {
  controlPanelDraft,
  openRealEstateControlPanel,
} from '../../src/utils/realEstateControlPanel'

const mocks = vi.hoisted(() => ({ call: vi.fn(), links: vi.fn() }))
vi.mock('../../src/stores/users', () => ({
  usersStore: () => ({
    isManager: () => true,
    getUser: () => ({ name: 'Manager' }),
  }),
}))
vi.mock('../../src/utils/index.js', () => ({ isTranslatable: () => false }))
vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock('frappe-ui', async () => {
  const { reactive } = await import('vue')
  const Button = (
    await import('../../node_modules/frappe-ui/src/components/Button/Button.vue')
  ).default
  const FormControl = (
    await import('../../node_modules/frappe-ui/src/components/FormControl/FormControl.vue')
  ).default
  const Dialog = (
    await import('../../node_modules/frappe-ui/src/components/Dialog/Dialog.vue')
  ).default
  const Popover = (
    await import('../../node_modules/frappe-ui/src/components/Popover/Popover.vue')
  ).default
  const FeatherIcon = (
    await import('../../node_modules/frappe-ui/src/components/FeatherIcon.vue')
  ).default
  return {
    Button,
    FormControl,
    Dialog,
    Popover,
    FeatherIcon,
    call: mocks.call,
    createResource: (options) =>
      reactive({
        data: [],
        params: options.params,
        update(update) {
          this.params = update.params
        },
        async reload() {
          mocks.links(this.params)
          this.data = options.transform([
            { value: 'Villa', label: 'Villa' },
            { value: 'Office', label: 'Office' },
          ])
        },
      }),
  }
})
const field = {
  key: 'bedrooms',
  label: 'No. of Beds',
  modes: ['Default', 'Optional', 'Required', 'Hidden'],
  column: 3,
  position: 10,
  section: 'Specifications',
  help: 'Room type flags remain authoritative.',
}
const configuration = (rules) => ({
  revision: rules?.length ? 'rev-2' : 'rev-1',
  rules: rules || [],
  catalog: { Unit: [field], Owner: [field], Interest: [] },
  previous_available: true,
})
let app, host
async function settle(ms = 0) {
  await nextTick()
  await new Promise((resolve) => setTimeout(resolve, ms))
  await nextTick()
}
function button(label) {
  return [...document.querySelectorAll('button')].find(
    (element) => element.textContent.trim() === label,
  )
}
function input(label) {
  const element = [...host.querySelectorAll('label')].find(
    (element) => element.textContent.trim() === label && element.htmlFor,
  )
  return element && host.querySelector(`#${element.htmlFor}`)
}
beforeEach(() => {
  controlPanelDraft.value = null
  mocks.call.mockReset()
  mocks.links.mockReset()
  mocks.call.mockImplementation(async (method, args) => {
    if (method.endsWith('.get_configuration')) return configuration()
    if (method.endsWith('.save_configuration')) return configuration(args.rules)
    if (method.endsWith('.get_form_schema'))
      return { revision: 'rev-1', fields: {}, type_settings: [] }
    throw new Error(method)
  })
  openRealEstateControlPanel('Villa')
  host = document.createElement('div')
  document.body.append(host)
  app = createApp(RealEstateControlPanel)
  app.config.globalProperties.__ = globalThis.__
  app.component('Button', Button)
  app.mount(host)
})
afterEach(() => {
  app.unmount()
  host.remove()
})

describe('real Frappe controls in the production editor', () => {
  it('provides actual labeled inputs and native modes, preserves numeric controls and saves from the real accessible review dialog', async () => {
    await settle(20)
    const trigger = host.querySelector('button[aria-label="Unit Type"]')
    expect(trigger).not.toBeNull()
    expect(trigger.textContent).toContain('Villa')
    expect(trigger.type).toBe('button')
    const mode = host.querySelector('select[aria-label="Mode for No. of Beds"]')
    expect(mode).not.toBeNull()
    mode.value = 'Required'
    mode.dispatchEvent(new Event('change', { bubbles: true }))
    const label = input('Label for No. of Beds')
    expect(label).not.toBeNull()
    label.value = 'Bedrooms'
    label.dispatchEvent(new Event('input', { bubbles: true }))
    const order = input('Order for No. of Beds')
    expect(order.type).toBe('number')
    expect(order.min).toBe('0')
    expect(order.max).toBe('999')
    order.value = '20'
    order.dispatchEvent(new Event('input', { bubbles: true }))
    await settle(350)
    expect(controlPanelDraft.value.rules[0]).toMatchObject({
      mode: 'Required',
      label: 'Bedrooms',
      position: 20,
    })
    button('Review & activate').click()
    await settle(30)
    const dialog = document.querySelector('[role="dialog"]')
    expect(dialog).not.toBeNull()
    expect(dialog.textContent).toContain('Review & activate')
    expect(dialog.textContent).toContain('Expected revision: rev-1')
    expect(document.querySelector('[data-field="bedrooms"]')).not.toBeNull()
    button('Activate configuration').click()
    await settle(30)
    expect(mocks.call).toHaveBeenCalledWith(
      'real_estate_crm_customs.form_policy.save_configuration',
      expect.objectContaining({ expected_revision: 'rev-1' }),
    )
    expect(host.textContent).toContain('Revision rev-2')
  })
  it('uses the real permission-aware Link search and opens its list with the labeled trigger', async () => {
    await settle(350)
    const trigger = host.querySelector('button[aria-label="Unit Type"]')
    trigger.click()
    await settle(350)
    expect(mocks.links).toHaveBeenCalledWith(
      expect.objectContaining({ doctype: 'Real Estate Unit Type', txt: '' }),
    )
    expect(document.querySelector('[role="listbox"]')).not.toBeNull()
    const office = [...document.querySelectorAll('[role="option"]')].find(
      (element) => element.textContent.trim() === 'Office',
    )
    expect(office).not.toBeNull()
    office.dispatchEvent(
      new MouseEvent('mousedown', { bubbles: true, button: 0 }),
    )
    await settle(30)
    expect(controlPanelDraft.value.selection.target).toBe('Office')
    expect(trigger.textContent).toContain('Office')
  })
})
