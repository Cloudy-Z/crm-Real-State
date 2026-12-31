export const LISTING_METHOD = 'real_estate_crm_customs.website_listing'
export const BUILTIN_DOCUMENTS = ['unit_layout', 'payment_sheet', 'unit_photo', 'building_design']
const previewKeys = ['name', 'physical_unit_type', 'unit_category', 'is_empty_land', 'delivery_date', 'handover_confirmed', 'remaining', 'installments_status', 'status', 'listing_purpose', ...BUILTIN_DOCUMENTS, 'website_documents']
export const isChecked = value => value === true || value === 1 || value === '1'
const present = value => value !== undefined && value !== null && value !== ''

export function listingPreviewValues(doc, { existing = Boolean(doc.name) } = {}) {
  // Read even absent keys through the reactive proxy before checking ownership;
  // adding a first attachment must invalidate an earlier missing-doc preview.
  return Object.fromEntries(previewKeys.filter(key => doc[key] !== undefined && (key !== 'name' || existing) && Object.hasOwn(doc, key)).map(key => [key, key === 'website_documents'
    ? (Array.isArray(doc[key]) ? doc[key] : []).filter(row => row && typeof row === 'object').map(row => Object.fromEntries(['document_key', 'file'].filter(field => row[field] !== undefined && Object.hasOwn(row, field)).map(field => [field, row[field]])))
    : doc[key]]))
}

export function validListingPolicy(result) {
  return Boolean(result && typeof result.revision === 'string' && result.policy && ['rtm', 'pending', 'both'].includes(result.policy.precedence) && Array.isArray(result.policy.rtm_statuses) && Array.isArray(result.policy.pending_statuses) && Array.isArray(result.policy.documents) && result.policy.documents.every(document => document && typeof document.key === 'string' && typeof document.label === 'string' && ['always', 'outstanding', 'rtm', 'pending', 'never'].includes(document.trigger) && ['required', 'warning'].includes(document.severity) && typeof document.custom === 'boolean' && Array.isArray(document.exclude_types)) && typeof result.today === 'string' && result.delivery_labels && ['Confirmed', 'Calendar'].includes(result.handover_mode))
}

function month(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}(?:-\d{2})?$/.test(value)) return null
  const [year, m, day] = value.split('-').map(Number)
  if (year < 1 || m < 1 || m > 12 || (day !== undefined && (day < 1 || day > new Date(Date.UTC(year, m, 0)).getUTCDate()))) return null
  return value.slice(0, 7)
}

// Delivery labels, status sets and document triggers all come from the policy.
// No document-to-trigger assignment or translated Unit Type mapping lives here.
export function listingDeliveryStatus(doc, policy) {
  const delivery = month(doc.delivery_date), today = month(policy?.today)
  if (!delivery || !today) return ''
  const labels = policy.delivery_labels || {}
  if (isChecked(doc.handover_confirmed) || (policy.handover_mode === 'Calendar' && delivery <= today)) return labels.confirmed || ''
  if (isChecked(doc.delivery_legacy_ready)) return labels.legacy || ''
  return labels[delivery > today ? 'future' : delivery === today ? 'current' : 'past'] || ''
}

export function documentFile(doc, document) {
  return document.custom ? (Array.isArray(doc.website_documents) ? doc.website_documents : []).find(row => row?.document_key === document.key)?.file || '' : doc[document.key] || ''
}

export function applicableListingDocuments(doc, policy, typeSettings) {
  if (!validListingPolicy(policy)) return []
  const status = listingDeliveryStatus(doc, policy)
  let rtm = Boolean(status && policy.policy.rtm_statuses?.includes(status))
  let pending = Boolean(status && policy.policy.pending_statuses?.includes(status))
  if (rtm && pending && policy.policy.precedence !== 'both') {
    if (policy.policy.precedence === 'pending') rtm = false
    else pending = false
  }
  const emptyLand = Boolean(typeSettings && typeSettings.name === doc.physical_unit_type && isChecked(typeSettings.is_active) && isChecked(typeSettings.is_land) && isChecked(doc.is_empty_land))
  const triggers = { always: true, never: false, outstanding: Number(doc.remaining) > 0 || doc.installments_status === 'Outstanding', rtm, pending }
  return policy.policy.documents.filter(document => triggers[document.trigger] && !(document.exclude_empty_land && emptyLand) && !document.exclude_types?.includes(doc.physical_unit_type)).map(document => ({ ...document, attached: Boolean(documentFile(doc, document)) }))
}

export function validListingPreview(result) {
  return Boolean(result && Array.isArray(result.documents) && result.documents.every(document => typeof document.key === 'string' && typeof document.label === 'string' && ['required', 'warning'].includes(document.severity) && typeof document.attached === 'boolean' && typeof document.custom === 'boolean') && ['missing', 'warnings', 'blockers'].every(key => Array.isArray(result[key]) && result[key].every(value => typeof value === 'string')) && typeof result.ready === 'boolean' && typeof result.listed === 'boolean' && typeof result.revision === 'string')
}

export function listingEvidencePayload(doc, original = {}, documents = []) {
  const applicable = new Set(documents.map(document => document.key))
  const payload = { list_on_website: isChecked(doc.list_on_website) ? 1 : 0 }
  for (const key of BUILTIN_DOCUMENTS) {
    if (applicable.has(key) && Object.hasOwn(doc, key)) payload[key] = doc[key]
    else if (Object.hasOwn(original, key)) payload[key] = original[key]
  }
  if (Object.hasOwn(doc, 'website_documents') || Object.hasOwn(original, 'website_documents')) {
    const rows = Array.isArray(doc.website_documents) ? doc.website_documents : []
    const saved = Array.isArray(original.website_documents) ? original.website_documents : []
    const keys = new Set([...saved, ...rows].map(row => row.document_key))
    payload.website_documents = [...keys].flatMap(key => {
      const row = (applicable.has(key) ? rows : saved).find(item => item.document_key === key)
      return row ? [{ ...row, document_key: key, file: row.file || '' }] : []
    })
  }
  return payload
}

export function listingPublicationError(doc, state, { existingListed = false, uploadPending = false, uploadErrors = false } = {}) {
  // A changed existing publication is revalidated/unlisted by the server. Never
  // strand historical saves or internal drafts behind a browser readiness gate.
  if (!isChecked(doc.list_on_website) || existingListed) return ''
  if (uploadPending) return 'Wait for the document uploads to finish, or turn off List on Website to save internally.'
  if (uploadErrors) return 'Retry the failed document uploads, or turn off List on Website to save internally.'
  if (state.pending) return 'Checking listing documents. Wait a moment, or turn off List on Website to save internally.'
  if (state.error || !state.preview) return 'Retry the listing document check, or turn off List on Website to save internally.'
  if (state.preview.missing.length) return 'Attach the missing required documents below, or turn off List on Website to save internally.'
  // Commercial blockers are explanatory, not a second frontend commercial gate.
  return ''
}

const timeout = (promise, ms = 15000) => new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('Request timed out')), ms)
  Promise.resolve(promise).then(resolve, reject).finally(() => clearTimeout(timer))
})

export function createListingPreview(call, state = {}, { delay = 220 } = {}) {
  Object.assign(state, { policy: null, policyPending: false, policyError: '', preview: null, pending: false, error: '' })
  let sequence = 0, policySequence = 0, timer, currentKey = '', stopped = false
  let policyFlight
  async function loadPolicy({ force = false } = {}) {
    if (stopped) return
    if (!force && (state.policy || policyFlight)) return policyFlight
    const request = ++policySequence
    state.policyPending = true
    state.policyError = ''
    policyFlight = (async () => {
      try {
        const result = await timeout(call(`${LISTING_METHOD}.get_listing_policy`, {}))
        if (stopped || request !== policySequence) return
        if (!validListingPolicy(result)) throw new Error('Invalid policy')
        state.policy = result
      } catch {
        if (!stopped && request === policySequence) state.policyError = 'Listing document policy is unavailable. Retry; your entered values are preserved.'
      } finally {
        if (!stopped && request === policySequence) { state.policyPending = false; policyFlight = null }
      }
    })()
    return policyFlight
  }
  function update(doc, { force = false, existing = Boolean(doc.name) } = {}) {
    const values = listingPreviewValues(doc, { existing })
    const key = JSON.stringify(values)
    if (stopped || (!force && key === currentKey)) return
    currentKey = key
    const request = ++sequence
    clearTimeout(timer)
    state.preview = null
    state.pending = true
    state.error = ''
    timer = setTimeout(async () => {
      try {
        const result = await timeout(call(`${LISTING_METHOD}.preview_listing`, { values }))
        if (stopped || request !== sequence) return
        if (!validListingPreview(result)) throw new Error('Invalid preview')
        state.preview = result
        if (state.policy && state.policy.revision !== result.revision) loadPolicy({ force: true })
      } catch {
        if (!stopped && request === sequence) state.error = 'Could not check listing documents. Retry the check, or save internally with List on Website off.'
      } finally {
        if (!stopped && request === sequence) state.pending = false
      }
    }, force ? 0 : delay)
  }
  function dispose() { stopped = true; ++sequence; ++policySequence; clearTimeout(timer) }
  return { state, loadPolicy, update, retry(doc, options) { loadPolicy({ force: true }); update(doc, { ...options, force: true }) }, dispose }
}

export async function uploadPrivateListingFile(file, { signal, fetcher = fetch } = {}) {
  if (!file || !present(file.name) || !file.size) throw new Error('Choose a non-empty file to upload.')
  const form = new FormData()
  form.append('file', file, file.name)
  form.append('is_private', '1')
  // Deliberately unbound: no doctype/docname/fieldname; no early Unit writes.
  const headers = { Accept: 'application/json' }
  if (window.csrf_token && window.csrf_token !== '{{ csrf_token }}') headers['X-Frappe-CSRF-Token'] = window.csrf_token
  const response = await fetcher('/api/method/upload_file', { method: 'POST', credentials: 'same-origin', headers, body: form, signal })
  if (!response.ok) throw new Error(response.status === 413 ? 'This file exceeds the site upload limit. Choose a smaller file.' : 'Upload failed. Check your connection and session, then retry.')
  const result = (await response.json()).message
  if (!result || !isChecked(result.is_private) || typeof result.file_url !== 'string' || !result.file_url.startsWith('/private/files/')) throw new Error('The server did not return a private upload. Retry or contact your administrator.')
  return result.file_url
}

export function listingReadinessLabel(result) {
  if (!result) return 'Readiness unavailable'
  if (result.missing?.length) return `Missing Docs (${result.missing.length})`
  return result.ready ? 'Ready for Website' : 'Commercial review needed'
}
export function listingReadinessTooltip(result) {
  if (!result) return 'Listing readiness could not be checked. Retry the batch check.'
  return [...(result.missing?.length ? [`Missing documents: ${result.missing.join(', ')}`] : ['No required documents missing.']), ...(result.warnings?.length ? [`Document warnings: ${result.warnings.join(', ')}`] : []), ...(result.blockers?.length ? [`Commercial checks: ${result.blockers.map(code => code.replaceAll('_', ' ')).join(', ')}`] : [])].join('\n')
}

export function createListingReadinessBatch(call, state = {}) {
  Object.assign(state, { results: {}, pending: false, error: '' })
  let sequence = 0, lastKey = ''
  async function update(names, { force = false } = {}) {
    const unique = [...new Set(names.filter(name => typeof name === 'string' && name))]
    const key = JSON.stringify(unique)
    if (!force && key === lastKey) return
    lastKey = key
    const request = ++sequence
    state.results = {}
    state.error = ''
    state.pending = Boolean(unique.length)
    try {
      for (let index = 0; index < unique.length; index += 100) {
        const batch = unique.slice(index, index + 100)
        const result = await timeout(call(`${LISTING_METHOD}.list_readiness`, { names: batch }))
        if (request !== sequence) return
        if (!result || typeof result !== 'object' || Array.isArray(result)) throw new Error('Invalid readiness')
        for (const name of batch) {
          const row = result[name]
          if (row && ['missing', 'warnings', 'blockers'].every(field => Array.isArray(row[field]) && row[field].every(value => typeof value === 'string')) && typeof row.ready === 'boolean' && typeof row.listed === 'boolean') state.results[name] = row
        }
      }
    } catch {
      if (request === sequence) state.error = 'Some website readiness checks failed. Retry the batch check.'
    } finally { if (request === sequence) state.pending = false }
  }
  return { state, update, invalidate() { ++sequence; lastKey = ''; Object.assign(state, { results: {}, pending: false, error: '' }) } }
}
