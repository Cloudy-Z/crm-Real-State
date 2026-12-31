import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp, defineComponent, h, nextTick, ref } from 'vue'
import PropertyChoice from '../../src/components/Controls/PropertyChoice.vue'

const mounted = []
afterEach(() => {
  for (const { app, host } of mounted.splice(0)) {
    app.unmount()
    host.remove()
  }
})
function mount(props = {}) {
  const value = ref(props.modelValue ?? null)
  const state = ref(props)
  const updates = vi.fn()
  const submit = vi.fn()
  const host = document.createElement('div')
  document.body.append(host)
  const app = createApp(
    defineComponent({
      setup: () => () =>
        h(
          'form',
          {
            onSubmit: (event) => {
              event.preventDefault()
              submit()
            },
          },
          [
            h(PropertyChoice, {
              ...state.value,
              modelValue: value.value,
              'onUpdate:modelValue': (next) => {
                value.value = next
                updates(next)
              },
            }),
            h('select', { required: true }, [
              h('option', { value: '' }, 'Next action'),
            ]),
          ],
        ),
    }),
  )
  app.config.globalProperties.__ = globalThis.__
  app.mount(host)
  mounted.push({ app, host })
  const click = async (value) => {
    host.querySelector(`[data-choice-value="${value}"]`).click()
    await nextTick()
  }
  return { host, value, state, updates, submit, click }
}
const options = [
  { value: 0, label: 'Studio' },
  { value: false, label: 'No restriction' },
  {
    value: 'villa',
    label: 'Villa',
    description: 'Detached home',
    badge: 'Primary',
  },
]

describe('shared PropertyChoice', () => {
  it('preserves scalar zero/false and clears to null, never submitting a form', async () => {
    const { host, value, click, submit } = mount({
      options,
      clearable: true,
      label: 'Property',
    })
    await click(0)
    expect(value.value).toBe(0)
    expect(
      host
        .querySelector('[data-choice-value="0"]')
        .getAttribute('aria-pressed'),
    ).toBe('true')
    await click(false)
    expect(value.value).toBe(false)
    await click(false)
    expect(value.value).toBeNull()
    expect(submit).not.toHaveBeenCalled()
    for (const button of host.querySelectorAll('button'))
      expect(button.type).toBe('button')
  })
  it('emits typed arrays, removes chips, and does not remove a disabled option on clear', async () => {
    const { host, value, click } = mount({
      options: [
        ...options,
        { value: 'locked', label: 'Locked', disabled: true },
      ],
      modelValue: ['locked'],
      multiple: true,
      clearable: true,
      label: 'Choices',
    })
    await click(0)
    await click(false)
    expect(value.value).toEqual(['locked', 0, false])
    host.querySelector('[aria-label="Remove Studio"]').click()
    await nextTick()
    expect(value.value).toEqual(['locked', false])
    host.querySelector('[aria-label="Clear Choices"]').click()
    await nextTick()
    expect(value.value).toEqual(['locked'])
  })
  it('filters large sets while retaining selected chips and prevents Enter submit', async () => {
    const { host, value, submit } = mount({
      options: Array.from({ length: 12 }, (_, index) => ({
        value: index,
        label: `Destination ${index}`,
        description: index === 3 ? 'Coast' : '',
      })),
      modelValue: [0],
      multiple: true,
    })
    const search = host.querySelector('input[type="search"]')
    expect(search).not.toBeNull()
    search.value = 'coast'
    search.dispatchEvent(new Event('input', { bubbles: true }))
    await nextTick()
    expect(
      host.querySelectorAll('[data-choice-option]:not(.choice-leave-active)'),
    ).toHaveLength(1)
    expect(value.value).toEqual([0])
    expect(
      host.querySelector('[aria-label="Remove Destination 0"]'),
    ).not.toBeNull()
    const enter = new KeyboardEvent('keydown', {
      key: 'Enter',
      bubbles: true,
      cancelable: true,
    })
    search.dispatchEvent(enter)
    expect(enter.defaultPrevented).toBe(true)
    expect(submit).not.toHaveBeenCalled()
  })
  it('provides search card grid even for small sets and hides all metadata with badge=false', async () => {
    const { host } = mount({
      options,
      widget: 'search',
      badge: false,
      gridColumns: 4,
    })
    expect(host.querySelector('input[type="search"]')).not.toBeNull()
    expect(host.querySelector('.choice-grid')).not.toBeNull()
    expect(host.querySelectorAll('.choice-card')).toHaveLength(3)
    expect(host.textContent).not.toContain('Detached home')
    expect(host.textContent).not.toContain('Primary')
    expect(
      host
        .querySelector('.choice-options')
        .style.getPropertyValue('--choice-columns'),
    ).toBe('4')
  })
  it('uses keyboard arrows, Home/End and skips disabled choices without changing the value', async () => {
    const { host, value } = mount({
      options: [
        ...options,
        { value: 'disabled', label: 'Disabled', disabled: true },
      ],
      modelValue: 0,
      widget: 'pills',
    })
    const buttons = [
      ...host.querySelectorAll('[data-choice-option]:not(:disabled)'),
    ]
    buttons[0].focus()
    buttons[0].dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'ArrowRight',
        bubbles: true,
        cancelable: true,
      }),
    )
    expect(document.activeElement).toBe(buttons[1])
    buttons[1].dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'End',
        bubbles: true,
        cancelable: true,
      }),
    )
    expect(document.activeElement).toBe(buttons[2])
    buttons[2].dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Home',
        bubbles: true,
        cancelable: true,
      }),
    )
    expect(document.activeElement).toBe(buttons[0])
    expect(value.value).toBe(0)
  })
  it('renders skeletons without losing selections and refuses updates while loading/disabled', async () => {
    const { host, value, state, updates } = mount({
      options,
      modelValue: [false],
      multiple: true,
      loading: true,
      clearable: true,
      gridColumns: 2,
    })
    expect(host.querySelectorAll('.choice-skeleton')).toHaveLength(2)
    expect(
      host.querySelector('[role="status"]').getAttribute('aria-label'),
    ).toBe('Loading choices')
    expect(
      host.querySelector('[aria-label="Remove No restriction"]').disabled,
    ).toBe(true)
    state.value = { ...state.value, loading: false, disabled: true }
    await nextTick()
    host.querySelector('[data-choice-value="0"]').click()
    expect(value.value).toEqual([false])
    expect(updates).not.toHaveBeenCalled()
  })
})
