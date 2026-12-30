# Portal handoff: December Buyer and Unit forms

> **Enhanced pre-release:** See the [paired-branch guide and acceptance checklist](https://github.com/Cloudy-Z/crm-Real-State-Customs/blob/enhanced-pre-release/docs/ENHANCED_PRE_RELEASE.md) for current workflows and upgrade precautions. Earlier release notes are historical.

The December working tree implements linked Buyer criteria, unpriced Unit intake and internal suggestion review. This handoff describes paired `enhanced-pre-release` branches, reviewed on 29 December 2026. Actual checks and deployment status belong in [release validation](https://github.com/Cloudy-Z/crm-Real-State-Customs/blob/enhanced-pre-release/docs/RELEASE_VALIDATION.md), not an October baseline.

Read the [backend contract and editable diagrams](https://github.com/Cloudy-Z/crm-Real-State-Customs/blob/enhanced-pre-release/docs/proposals/2026-12-buyer-unit-intake/README.md), [Smart Match guide](https://github.com/Cloudy-Z/crm-Real-State-Customs/blob/enhanced-pre-release/docs/SMART_MATCH.md) and [acceptance checklist](https://github.com/Cloudy-Z/crm-Real-State-Customs/blob/enhanced-pre-release/docs/proposals/2026-12-buyer-unit-intake/acceptance.md). Hidden/disabled controls are convenience; server validation is authoritative. No public website or publishing work is included.

## Configure fields without a rebuild

Use **Settings → Customization → Real Estate Control Panel** or **Configure popup fields** on an existing Unit Type. A manager can find a field, set supported overrides, preview, copy and review before activation. [Manager instructions and examples](https://github.com/Cloudy-Z/crm-Real-State-Customs/blob/enhanced-pre-release/docs/CRM_CONTROL_PANEL.md) explain the server-approved modes, inherited values and one-revision restore. The orders described below are defaults. The first release needs backend migration and portal assets; later configuration changes do not.

`components/Settings/RealEstateControlPanel.vue` uses the manager API. `utils/realEstateControlPanel.js` opens the settings page and tracks the selection. New Unit and Owner forms progressively disclose classification, location and details through `utils/unitIntake.js`. `utils/buyerCriteria.js` requests the shared Interest policy for `BuyerRequirementCriteria.vue` in actions, edits and search. Wait for the current lookup and retry on errors. Never trust a stale response after a type change. Unchanged historical constraints remain meaningful even when their controls are hidden. Search can run before mandatory answers, but final submission must pass the server checks.

## Agent screens and shared components

| Surface | Current behavior | Main source under `frontend/src` |
|---|---|---|
| Buyer Lead | Buyer-only Investor flag; readable history; duplicate Lead Data criteria hidden. Fast Selling is Unit-only. | `pages/Lead.vue`, `components/LeadInterestWorkboard.vue`, installed layouts |
| Guided Buyer action | Category Buy/Rent, ordered linked criteria, conditional budgets/International details, unmet request and final atomic submit | `components/LeadUnifiedActionDialog.vue`, `components/BuyerRequirementCriteria.vue`, `utils/interestWorkflow.js` |
| Requested edit | Same criteria component, linked alternatives instead of flattened scalar Links | `components/Modals/BuyerRequirementEditDialog.vue`, `utils/buyerCriteria.js` |
| Smart Match | Shared criteria, multiple physical Unit selections, scores/reasons/gaps and manual route | `components/Modals/UnitSelectionDialog.vue`, `components/BuyerUnitSuggestions.vue` |
| Unit form | Single type/location, permitted standalone geography, workflow-controlled Availability and server Ready for inventory reasons | `pages/RealEstateForm.vue`, `utils/realEstate.js`, `utils/unitIntake.js` |
| Owner Add Property | Full sectioned intake, current Owner and Resale source locked, Availability omitted, either path may start unpriced | `pages/Lead.vue`, `components/OwnerListingWorkflow.vue`, `utils/unitIntake.js` |

Buyer order: Unit Category → Market → Unit Type → Destination → Developer → Compound → Finishing Status → Delivery Month → No. of Beds → Nanny. Domestic purchases search both sources by default. Rent uses eligible Owner Resale Units. Both scope remains domestic. Buyer choices are alternatives; physical Units stay single-valued.

## 29 December: Unit and Add Property

| Physical property column | Order on a wide screen |
|---|---|
| Core and location | Unit Category → Inventory Type → Unit Type → Destination → Developer → Compound → Finishing Status → Delivery Month → Unit Number (per contract) |
| Dimensions | Floor → Floors → built-up area (BUA), Area Unit, land, garden, roof and terrace areas |
| Specifications and status | No. of Beds → No. of Baths → Nanny → Driver → Storage → Parking → Availability Status |

The general Unit form shows workflow-controlled Availability Status. Owner Add Property omits it, locks the Owner and Resale source, and keeps Pricing Method. Available for exposes Sale and Rent toggles on one property. Owner intent is a default only. Fast Selling is a Unit tag. The Owner panel counts only tagged Units returned to the current user; it does not create an Owner flag.

The Unit Type master answers three independent questions. `can_exist_outside_compound` permits a standalone address, `room_counts_applicable` controls room data, and `is_land` permits the agent to confirm empty land. Never infer these from a translated label, a missing Compound, or zero rooms. Destination remains required. Gas stations and schools can be standalone without receiving the land exemption.

For standalone land, hide Developer and Compound on new intake by default. A manager can explicitly request the applicable location fields. Keep a saved Compound link visible. Hide room details for non-room types. Land also omits floors, garden, roof, terrace, storage and parking. Only an explicit **Confirmed Empty Land** (`is_empty_land`) on a land type removes the need for BUA, finishing and layout. Enter a positive land area for commercial readiness. Resolve conflicting building or room values before confirming; do not clear historical data automatically. Unconfirmed land still needs finishing and a layout for the respective gates.

Use the backend layouts, not a second hard-coded form. `unitIntake.js` checks active type settings, filters fields and protects the submitted copy. Test rapid category and type changes on both `Lead.vue` and `RealEstateForm.vue`: stale replies must not restore a cleared parent or make a hidden draft mandatory. Do not turn an unreadable master into a waiver. The document controls appear on saved Units; Owner cards show commercial and packet gaps separately.

## Alternative branches and guided review

`buyerCriteria.js` and `BuyerRequirementCriteria.vue` share discovery, Requested edit and picker representation. Type rows are OR alternatives; place rows are OR alternatives. One row from each list must match; populated fields within a row must all agree. Selecting a Compound resolves only that branch's parents. A parent Compound includes Phases; one Phase excludes siblings. Do not pass arrays to scalar Link controls or form every combination from flattened lists.

Specific children replace broad parents unless explicitly retained. Empty arrays clear; omitted fields preserve. Remove only dependent choices and cancel stale lookups without losing siblings. Use separate requirements for type/location pairing restrictions. Minimum beds distinguishes blank from zero; Required Nanny cannot treat unknown as present. International Real Estate needs the exact Country linked on Destination. Non-property subtypes do not use inventory matching.

Suggestions are internal candidates, not linked Interests or offers. Review opens the existing scoped Match Requested Unit action. Final submit rechecks access, open request, live commercial readiness, criteria and Unit availability before fulfillment. Suggestions create no automatic WhatsApp, reservation, Event, counter or Lead status. Keep manual Smart Match available after empty results, permission failures or stale selections; never turn an API refusal into apparent success.

## Owner context and price follow-up

`unitIntake.js` allowlists the Owner payload. The server supplies Owner, Resale source and initial Available status and rejects conflicts. Ordinary updates cannot change or clear an assigned Owner through any entry point. Validated first assignment remains possible for unowned inventory. Listing Purpose has no agent-facing input, column/filter/card or picker control; its stored value governs rent/sale. Owner intent supplies only new Unit defaults, not a rewrite of existing Units.

Both Owner Price and Agent Pricing may start without a figure. Owner Price with missing applicable amounts is Pricing Requested with **Price Decision — Collect Owner Price**. Outcomes are Owner Set Price, Re-price or Declined. Completing the figure moves to Documents Pending; Re-price switches to Agent Pricing. Priced Owner Price intake proceeds to Documents Collection. Agent Pricing retains proposal/basis and Owner decision even if an indicative figure was entered. The Owner Lead uses its existing Pricing rollup.

The financial group uses Over Type Net/Gross, Over Price, Paid, Remaining, Original / Total at Contract, Down Payment, Total Selling Price, Maintenance Included, Paid Maintenance, Remaining Maintenance and Total Maintenance, plus monthly/daily rent. Totals come from the server. Original = Paid + Remaining. Down = Paid + Gross Over + included Paid Maintenance. Total Selling Price = Down + Remaining; remaining maintenance stays separate. Gross Over includes Over Net plus tax and commission. The backend contract contains rounding rules and a Net/Gross worked example. Missing figures render as unknown, not bargains. Never reprice history in a serializer or mutate calculated totals in Vue.

Owner Add Property requires an Interested Owner and uses one atomic action path whether opened directly or from the current Add Property action. A different open Lead action must be completed first. Retrying the same client request does not duplicate intake or its successor.

Availability Verification offers **Review Documents** to move the Unit to Documents Pending and schedule Listing Documents. Use it to rebind older legal Files to the correct Unit/evidence area, replace missing evidence or renew an expired agreement. **Still Available** rechecks the legal/price gate before renewing verification; it cannot approve expired or missing evidence.

## Commercial readiness and optional private packet

Owner approval, commercial readiness and private packet completeness are separate. Owner Listed requires private legal evidence/agreement and applicable price. `inventory_readiness.get_inventory_readiness` returns live `ready`/`missing` and separate `packet_ready`/`packet_missing`. Owner cards and Unit form use commercial reasons. Primary and historical stock also pass the live commercial gate; blank Owner lifecycle does not bypass it.

| Condition at the time of the check | Required private evidence |
|---|---|
| Every Unit except confirmed empty land | Unit-specific Layout (`unit_layout`), not a Compound plan |
| Outstanding installments or positive Remaining | Payment Sheet (`payment_sheet`) and a consistent Outstanding declaration |
| Ready to Move under the handover policy | Unit Pictures (`unit_photo`) |
| Awaiting handover | Building Design (`building_design`, PDF or supported image) |

These rules accumulate. **Empty land waives only Layout among the documents.** A future empty parcel with a balance still needs Building Design and a Payment Sheet. Once handover is confirmed the media requirement changes to Unit Pictures. A missing or invalid date blocks readiness; the server does not guess the media. Declare installments as None or Outstanding; Unknown is not proof of settlement. Missing marketing files do not block otherwise eligible internal matching. A complete packet is a private checklist for a future website, not permission to publish or expose attachments.

Keep legal and packet evidence separate. Files must be distinct, valid private Files associated with the exact Unit and evidence field. No legal aliases, cross-Unit reuse, public/remote URL substitution or generic Compound plan. New intake omits packet uploads; attach them after saving. Field/upload components preserve private flags and field identity. Readiness responses return reasons, never raw private URLs or Owner details.

## Fresh v16 installation and Owner save compatibility

**Frappe Cloud version check:** The CRM app declares `frappe = ">=16.0.0-dev,<17.0.0"` in the root `pyproject.toml`. A prerelease upper bound can invalidate the range before installation starts. If Cloud rejects the old range, select the latest `enhanced-pre-release` revision of `crm-Real-State` and retry the failed operation. No SQL or site reset is required. See [Frappe Cloud app versioning](https://docs.frappe.io/cloud/custom-apps/app-versioning/versioning).

Portal `crm/install.py` adds only missing Email Template fields; v16 core already provides `reference_doctype`. Do not recreate it as a custom field. Owner actions retain timestamp synchronization around nested Unit/Owner Lead rollup saves to avoid `TimestampMismatch`. Actual real-site pass results and limits are in the shared validation record.

## Maintenance and release verification

Keep criteria policy in shared helpers, not copies in Lead, edit and picker. Keep Unit transforms/locks/allowlists in `unitIntake.js`. Non-submit form buttons need `type="button"`. Server readiness and final binding remain authoritative; Vue is not a second workflow engine. Scripting platform contracts in [the stable spec](../.pi/SPEC.md) remain separate.

Use Yarn and the existing lockfile. Run unit tests, changed-file lint and build; restore generated declarations only if merely regenerated. Deploy/migrate backend before portal rebuild, then hard refresh. Run fresh/upgraded v16, role, File, worker and scheduled-job cases from the shared checklist. Update both agent guides, technical guide and editable diagrams with contract changes. Record actual results centrally before asserting test totals or deployment success.
