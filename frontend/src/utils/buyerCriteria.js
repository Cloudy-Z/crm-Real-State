// Choices are alternatives, never a Cartesian product of flattened Link values.
const owns = (value, key) => Object.prototype.hasOwnProperty.call(value, key)
const clean = (value) => (typeof value === 'string' ? value.trim() : '')
const unique = (rows, fields) => {
  const seen = new Set()
  return rows.filter((row) => {
    const key = JSON.stringify(fields.map((field) => row[field] || ''))
    if (seen.has(key)) {
      if (row.keep_broad)
        rows.find(
          (item) =>
            JSON.stringify(fields.map((field) => item[field] || '')) === key,
        ).keep_broad = 1
      return false
    }
    seen.add(key)
    return true
  })
}

export function typeChoicesFrom(source = {}) {
  const key = owns(source, 'type_choices') ? 'type_choices' : 'typeChoices'
  if (owns(source, key)) {
    return unique(
      (Array.isArray(source[key]) ? source[key] : [])
        .map((row) => ({
          unit_category: clean(row.unit_category),
          unit_type: clean(row.unit_type),
          ...(row.keep_broad ? { keep_broad: 1 } : {}),
        }))
        .filter((row) => row.unit_category || row.unit_type),
      ['unit_category', 'unit_type'],
    )
  }
  const unit_category = clean(
    source.requested_unit_category ||
      source.preferred_unit_category ||
      source.unit_category ||
      source.preferredUnitCategory,
  )
  const unit_type = clean(
    source.requested_unit_type ||
      source.preferred_unit_type ||
      source.unit_type ||
      source.preferredUnitType,
  )
  return unit_category || unit_type ? [{ unit_category, unit_type }] : []
}

export function placeChoicesFrom(source = {}) {
  const key = owns(source, 'place_choices') ? 'place_choices' : 'placeChoices'
  if (owns(source, key)) {
    return unique(
      (Array.isArray(source[key]) ? source[key] : [])
        .map((row) => ({
          destination: clean(row.destination),
          developer: clean(row.developer),
          project: clean(row.project),
          ...(row.keep_broad ? { keep_broad: 1 } : {}),
        }))
        .filter((row) => row.destination || row.developer || row.project),
      ['destination', 'developer', 'project'],
    )
  }
  const destination = clean(
    source.requested_destination ||
      source.preferred_destination ||
      source.destination ||
      source.preferredDestination,
  )
  const developer = clean(
    source.requested_developer ||
      source.preferred_developer ||
      source.developer ||
      source.preferredDeveloper,
  )
  const project = clean(
    source.requested_project ||
      source.preferred_compound ||
      source.project ||
      source.preferredProject,
  )
  return destination || developer || project
    ? [{ destination, developer, project }]
    : []
}

export function addTypeChoice(choices, choice, keepBroader = false) {
  const rows = typeChoicesFrom({ type_choices: choices })
  if (!choice.unit_category) return rows
  return typeChoicesFrom({
    type_choices: [
      ...rows.filter(
        (row) =>
          keepBroader ||
          row.keep_broad ||
          !choice.unit_type ||
          row.unit_category !== choice.unit_category ||
          row.unit_type,
      ),
      keepBroader ? { ...choice, keep_broad: 1 } : choice,
    ],
  })
}

export function addPlaceChoice(choices, choice, keepBroader = false) {
  const rows = placeChoicesFrom({ place_choices: choices })
  if (!choice.destination) return rows
  return placeChoicesFrom({
    place_choices: [
      ...rows.filter((row) => {
        if (
          keepBroader ||
          row.keep_broad ||
          row.destination !== choice.destination
        )
          return true
        if (
          !row.developer &&
          !row.project &&
          (choice.developer || choice.project)
        )
          return false
        if (
          choice.project &&
          row.developer === choice.developer &&
          !row.project
        )
          return false
        return true
      }),
      keepBroader ? { ...choice, keep_broad: 1 } : choice,
    ],
  })
}

export function removeTypeCategory(choices, category) {
  return typeChoicesFrom({ type_choices: choices }).filter(
    (row) => row.unit_category !== category,
  )
}

export function removeDestination(choices, destination) {
  return placeChoicesFrom({ place_choices: choices }).filter(
    (row) => row.destination !== destination,
  )
}

export function normalizeMinBeds(value) {
  if (value === '' || value === null || value === undefined) return null
  const raw = String(value).trim()
  return /^\d+$/.test(raw) &&
    Number.isSafeInteger(Number(raw)) &&
    Number(raw) <= 10000
    ? Number(raw)
    : null
}

export function linkedCriteriaPayload(draft = {}) {
  return {
    type_choices: typeChoicesFrom(draft),
    place_choices: placeChoicesFrom(draft),
    min_beds: normalizeMinBeds(draft.minBeds ?? draft.min_beds),
    nanny:
      (draft.nanny || draft.requested_nanny) === 'Required'
        ? 'Required'
        : 'Any',
  }
}

export function buyerInventoryLabel(source = {}) {
  if ((source.dealType || source.deal_type) === 'Rent') return 'Rent'
  const category =
    source.interestCategory || source.interest_category || source.category
  return category === 'Brokerage Request' ? 'Resale' : category || ''
}

export function choiceLabels(source = {}) {
  return {
    types: typeChoicesFrom(source)
      .map((row) =>
        [row.unit_category, row.unit_type || 'Any type']
          .filter(Boolean)
          .join(' / '),
      )
      .join(' OR '),
    places: placeChoicesFrom(source)
      .map((row) =>
        [row.destination, row.developer, row.project]
          .filter(Boolean)
          .join(' / '),
      )
      .join(' OR '),
  }
}

export function unitMatchesLinkedChoices(unit, criteria = {}) {
  const types = typeChoicesFrom(criteria)
  const places = placeChoicesFrom(criteria)
  if (
    types.length &&
    !types.some(
      (row) =>
        (!row.unit_category || unit.unit_category === row.unit_category) &&
        (!row.unit_type ||
          (unit.physical_unit_type || unit.unit_type) === row.unit_type),
    )
  )
    return false
  if (
    places.length &&
    !places.some(
      (row) =>
        (!row.destination || unit.destination === row.destination) &&
        (!row.developer || unit.developer === row.developer) &&
        (!row.project ||
          [unit.project, unit.project_name, unit.master_compound].includes(
            row.project,
          )),
    )
  )
    return false
  const beds = normalizeMinBeds(criteria.minBeds ?? criteria.min_beds)
  if (
    beds !== null &&
    (unit.room_counts_confirmed === 0 ||
      unit.room_counts_confirmed === '0' ||
      unit.bedrooms === null ||
      unit.bedrooms === undefined ||
      unit.bedrooms === '' ||
      Number(unit.bedrooms) < beds)
  )
    return false
  if (
    criteria.nanny === 'Required' &&
    ![1, true, '1'].includes(unit.has_nanny_room)
  )
    return false
  return true
}

// A late lookup must never replace options for a newer parent selection.
export function latestChoiceLoader(callEndpoint) {
  let version = 0
  return async (params) => {
    const request = ++version
    const result = await callEndpoint(
      'real_estate_crm_customs.api.get_requirement_choice_options',
      params,
    )
    return request === version ? result : null
  }
}

export function suggestionReviewAction(interest, suggestion) {
  if (
    !interest?.is_active ||
    interest.workflow_status !== 'Requested' ||
    interest.current_action
  )
    return null
  const action = (interest.allowed_actions || []).find(
    (item) =>
      item.action_type === 'Add Interest' &&
      item.purpose === 'Match Requested Unit',
  )
  if (!action || suggestion.interest !== interest.name || !suggestion.unit)
    return null
  return {
    ...action,
    interest_rows: [interest.name],
    interest_row_names: [interest.name],
    suggested_unit: suggestion.unit,
  }
}

// Interest policies configure shared criteria, not per-type matching branches.
export const BUYER_POLICY_FIELDS = Object.freeze({
  developer: {
    label: '5. Developer — optional, per destination',
    position: 50,
  },
  project: {
    label: '6. Compound / Phase — optional, linked to its actual parents',
    position: 60,
  },
  finishing_type: { label: '7. Finishing Status', position: 70 },
  delivery_date: {
    label: '8. Delivery Date — latest acceptable',
    position: 80,
  },
  min_beds: { label: '9. No. of Beds — minimum', position: 90 },
  nanny: { label: '10. Nanny', position: 100 },
})

export function buyerPolicyParams(source = {}) {
  const rows = typeChoicesFrom(source)
  const specificCategories = new Set(
    rows.filter((row) => row.unit_type).map((row) => row.unit_category),
  )
  // A legacy Brokerage Request is not proof of a physical Resale source.
  const inventory =
    source.interestCategory || source.interest_category || source.category || ''
  const renting = (source.dealType || source.deal_type) === 'Rent'
  const scope = source.inventorySearchScope ?? source.inventory_search_scope
  return {
    context: 'Interest',
    unit_types: [...new Set(rows.map((row) => row.unit_type).filter(Boolean))],
    unit_categories: [
      ...new Set(
        rows
          .filter(
            (row) =>
              !row.unit_type &&
              (!specificCategories.has(row.unit_category) || row.keep_broad),
          )
          .map((row) => row.unit_category)
          .filter(Boolean),
      ),
    ],
    inventory_type:
      renting || inventory === 'Rent'
        ? 'Resale'
        : inventory === 'International'
          ? 'International'
          : scope === 'Both'
            ? ''
            : ['Resale', 'Primary'].includes(scope)
              ? scope
              : ['Resale', 'Primary'].includes(inventory)
                ? inventory
                : '',
  }
}

export function buyerPolicyField(schema, key) {
  const base = BUYER_POLICY_FIELDS[key]
  const override = schema?.fields?.[key] || {}
  return {
    mode: override.mode || 'Default',
    label:
      override.label ||
      (override.mode === 'Required'
        ? base.label.replace('optional, ', '')
        : base.label),
    position:
      Number(override.position) > 0 ? Number(override.position) : base.position,
  }
}

export function buyerPolicyMissing(source, schema) {
  const places = placeChoicesFrom(source)
  const present = {
    developer: places.length > 0 && places.every((row) => row.developer),
    project: places.length > 0 && places.every((row) => row.project),
    finishing_type: Boolean(
      source.preferredFinishing ?? source.requested_finishing_type,
    ),
    delivery_date: Boolean(
      source.preferredDeliveryDate ?? source.requested_delivery_date,
    ),
    min_beds:
      normalizeMinBeds(source.minBeds ?? source.requested_min_beds) !== null,
    nanny: (source.nanny || source.requested_nanny) === 'Required',
  }
  return Object.keys(BUYER_POLICY_FIELDS)
    .filter(
      (key) =>
        buyerPolicyField(schema, key).mode === 'Required' && !present[key],
    )
    .map((key) => buyerPolicyField(schema, key).label)
}

export function hiddenBuyerCriteria(source, schema) {
  const places = placeChoicesFrom(source)
  const values = {
    developer: places.some((row) => row.developer && !row.project),
    project: places.some((row) => row.project),
    finishing_type: Boolean(source.preferredFinishing),
    delivery_date: Boolean(source.preferredDeliveryDate),
    min_beds: normalizeMinBeds(source.minBeds) !== null,
    nanny: source.nanny === 'Required',
  }
  return Object.keys(values).filter(
    (key) => values[key] && buyerPolicyField(schema, key).mode === 'Hidden',
  )
}

export function clearHiddenBuyerDraft(source, schema) {
  const patch = {}
  const hidden = (key) => buyerPolicyField(schema, key).mode === 'Hidden'
  if (hidden('project') || hidden('developer')) {
    // Keep a selected Compound's actual Developer; it is a relational parent,
    // not a newly introduced hidden filter. Never create a cross-product.
    patch.placeChoices = placeChoicesFrom(source).map((row) => ({
      ...row,
      project: hidden('project') ? '' : row.project,
      developer:
        hidden('developer') && (hidden('project') || !row.project)
          ? ''
          : row.developer,
    }))
  }
  if (hidden('finishing_type')) patch.preferredFinishing = ''
  if (hidden('delivery_date')) patch.preferredDeliveryDate = ''
  if (hidden('min_beds')) patch.minBeds = ''
  if (hidden('nanny')) patch.nanny = 'Any'
  return patch
}

export function latestBuyerPolicyLoader(callEndpoint) {
  let version = 0
  return async (source) => {
    const request = ++version
    const result = await callEndpoint(
      'real_estate_crm_customs.form_policy.get_form_schema',
      buyerPolicyParams(source),
    )
    if (request !== version) return null
    if (
      !result ||
      !result.fields ||
      typeof result.revision !== 'string' ||
      typeof result.fields !== 'object' ||
      Array.isArray(result.fields) ||
      !Array.isArray(result.type_settings)
    )
      throw new Error('Could not load Buyer field settings.')
    return result
  }
}
