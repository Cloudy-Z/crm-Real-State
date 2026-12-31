import { computed, ref } from 'vue'

export function resolvePopupDoctype(doctype) {
  return typeof doctype === 'string' ? doctype.trim() : ''
}

// Only the new parent loses identity. Child row metadata and __newname (prompt
// autonaming) must survive for Frappe and the existing form scripts.
export function newDocumentPayload(doctype, data = {}) {
  const target = resolvePopupDoctype(doctype)
  if (!target) throw new Error(__('Select a document type before creating'))

  const doc = JSON.parse(JSON.stringify(data || {}))
  for (const field of [
    'name', 'owner', 'creation', 'modified', 'modified_by', 'docstatus', 'idx',
    'parent', 'parenttype', 'parentfield', '__islocal', '__unsaved', '__newDocument',
  ]) {
    delete doc[field]
  }
  return { ...doc, doctype: target }
}

export function newDocumentDraft(doctype, defaults = {}) {
  return { ...newDocumentPayload(doctype, defaults), __newDocument: true }
}

export function popupErrorMessage(error, fallback) {
  const source = error?.error || error
  const messages = Array.isArray(source?.messages)
    ? source.messages.filter((message) => typeof message === 'string' && message)
    : []
  if (messages.length) {
    if (source.exc_type === 'MandatoryError') {
      return __('Mandatory field error: {0}', [
        messages.map((message) => message.split(': ').at(-1).trim()).join(', '),
      ])
    }
    return messages.join('\n')
  }
  return (typeof source === 'string' && source) || source?.message || fallback
}

// Dialog sends X, Escape and outside-click through the same model setter.
// Successful save handlers close the original model explicitly instead.
export function usePopupDialogModel(model, loading) {
  return computed({
    get: () => model.value,
    set: (open) => {
      if (!open && loading.value) return
      model.value = open
    },
  })
}

function isConfirmedRejection(error) {
  const source = error?.error || error
  const status = source?.status || error?.status || source?.response?.status
  if (source?.exc_type) return true
  if (status === 408) return false
  if (status >= 500) return false
  return (status >= 400 && status < 500) ||
    source?.messages?.some?.((message) => typeof message === 'string' && message)
}

export function usePopupSubmission(fallback) {
  const loading = ref(false)
  const error = ref(null)
  const saved = ref(false)
  const uncertain = ref(false)
  let insertAttempted = false

  function reset() {
    if (loading.value) return false
    error.value = null
    saved.value = false
    uncertain.value = false
    return true
  }

  // Call only after hooks, validation and payload construction have succeeded.
  // Plain frappe.client.insert is not idempotent: a missing reply is not a
  // confirmed failure and must not enable a blind second insert.
  async function insert(write) {
    insertAttempted = true
    return write()
  }

  async function submit(save, afterSave) {
    if (loading.value || saved.value || uncertain.value) return
    loading.value = true
    error.value = null
    insertAttempted = false
    try {
      const result = await save()
      // Some document save wrappers stop validation by resolving undefined.
      if (!result?.name) throw new Error(fallback)
      saved.value = true
      if (typeof afterSave === 'function') await afterSave(result)
      return result
    } catch (err) {
      const message = popupErrorMessage(err, fallback)
      if (saved.value) {
        error.value = __('Document saved, but a follow-up failed: {0}', [message])
      } else if (insertAttempted && !isConfirmedRejection(err)) {
        uncertain.value = true
        error.value = __('Save not confirmed. Check for the record before creating again. Do not repeat this save; cancel and start a fresh attempt only after checking.')
      } else {
        error.value = message
      }
    } finally {
      loading.value = false
    }
  }

  return { loading, error, saved, uncertain, reset, insert, submit }
}
