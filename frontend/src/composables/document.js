import { ref } from 'vue'
import { resolvePopupDoctype } from '@/utils/popupSubmission'

export const showCreateDocumentModal = ref(false)
export const createDocumentDoctype = ref('')
export const createDocumentData = ref({})
export const createDocumentCallback = ref(null)

export function createDocument(doctype, obj, close, callback) {
  const target = resolvePopupDoctype(doctype)
  if (target) {
    if (typeof close === 'function') close()
    createDocumentDoctype.value = target
    createDocumentData.value = obj || {}
    createDocumentCallback.value = typeof callback === 'function' ? callback : null
    showCreateDocumentModal.value = true
  }
}
