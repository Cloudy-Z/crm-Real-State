import { ref } from 'vue'
import { toast } from 'frappe-ui'
import { popupErrorMessage } from '@/utils/popupSubmission'

const show = ref(false)
const doctype = ref('')
const name = ref('')
const title = ref('')
const defaults = ref({})
const callbacks = ref({})

function showModal({
  name: _name = null,
  doctype: _doctype,
  title: _title = '',
  defaults: _defaults = {},
  callbacks: _callbacks = {},
}) {
  name.value = _name
  doctype.value = _doctype
  title.value = _title
  defaults.value = _defaults
  callbacks.value = _callbacks
  show.value = true
}

async function triggerCallback(event, ...args) {
  const callback = callbacks.value?.[event]
  if (typeof callback !== 'function') return
  try {
    await callback(...args)
  } catch (err) {
    toast.error(__('Document saved, but a follow-up failed: {0}', [
      popupErrorMessage(err, __('Could not complete callback')),
    ]))
  }
}

export function useDoctypeModal() {
  return {
    show,
    doctype,
    name,
    title,
    defaults,
    showModal,
    triggerCallback,
  }
}
