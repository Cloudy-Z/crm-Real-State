# Portal handoff: December Buyer and Unit forms

> **Enhanced pre-release:** Use the paired `enhanced-pre-release` branches and the [branch handoff](https://github.com/Cloudy-Z/crm-Real-State-Customs/blob/enhanced-pre-release/docs/ENHANCED_PRE_RELEASE.md). Earlier release notes are historical.

This handoff describes the paired working trees reviewed on 31 December 2026: real-estate card controls, progressive intake, manager presentation/document policy, private listing eligibility and safer action popups. It records implementation and test coverage, not completed deployment or passing test results. Actual checks belong in [release validation](https://github.com/Cloudy-Z/crm-Real-State-Customs/blob/enhanced-pre-release/docs/RELEASE_VALIDATION.md).

Read the backend [Progressive forms and listing guide](https://github.com/Cloudy-Z/crm-Real-State-Customs/blob/enhanced-pre-release/docs/PROGRESSIVE_FORMS_AND_LISTING.md), [Control Panel guide](https://github.com/Cloudy-Z/crm-Real-State-Customs/blob/enhanced-pre-release/docs/CRM_CONTROL_PANEL.md), [Buyer/Unit contract and editable diagrams](https://github.com/Cloudy-Z/crm-Real-State-Customs/blob/enhanced-pre-release/docs/proposals/2026-12-buyer-unit-intake/README.md) and [Smart Match guide](https://github.com/Cloudy-Z/crm-Real-State-Customs/blob/enhanced-pre-release/docs/SMART_MATCH.md). The server remains authoritative. **List on Website is a private eligibility opt-in; no public property website, external feed or connector is implemented.**

## Operator flow

1. **Manager:** Open Settings → Customization → Real Estate Control Panel, or Configure popup fields on a saved Unit Type. Select scope, inventory source and Unit, Owner or Interest context. Adjust supported field presentation and listing document rules, preview examples, then Review & activate. Changes share one revision with market/form policy. Resolve a version conflict before activation; restore rolls back the shared configuration, not just one editor section.
2. **Unit or Owner intake:** Choose classification, location and property details in order. For Owner Add Property, qualify the Owner as Interested first and finish any different open Lead action. Owner and Resale source are locked. Select Sale, Rent or both through Available for; Owner intent only supplies defaults. Prices may remain unset.
3. **Listing Documents:** At the last intake stage, click or drop one private file per applicable document. Keep List on Website off to save internally without completing the listing checklist. Uploads are staged until final save; they do not save or mutate a Unit early. Complete Owner pricing, legal evidence and approval separately before opting in.
4. **Buyer:** Choose Buy/Rent and inventory scope, then type/location alternatives and any useful refinements. A broad search can precede a complete requirement. Select Units, or choose Requested Unit — No Suitable Match. Choose Next Action and submit once; no request or Interest is saved by searching alone.
5. **Saved request:** Edit only when unlocked. Match Requested Unit uses its saved criteria. Review suggestions or manual matches, then choose Keep searching or explicitly Finish this request. Final submit rechecks permissions, live readiness and availability.
6. **After saving:** Refresh the Unit/workflow context and review its document badge and any paused-listing reason. If a saved record's follow-up fails, reload that record instead of creating it again. For a generic quick-add with an unconfirmed save, check for the record before canceling and starting a fresh attempt.

### Phone and desktop Lead actions

Both route sizes use `pages/Lead.vue`. Compact headers and tabs retain Interest for Buyers, Properties for Owners, Events and the read-only status. Both shells initialize the same steps through `composables/useCRMOnboarding.js`; a phone must not depend on mounting the desktop sidebar first.

**Do Now** opens the result dialog for the saved successor without an extra planning step. It does not call the customer. Only an explicit **Start Call** gesture invokes the external dialer or provider. A delayed `tel:` navigation after submission intercepted the first click on Answered in Chromium. Replaying the saved action must never redial. **Schedule for Later** records the Event instead of opening the immediate dialog.

## Configure fields and listing policy without a rebuild

`components/Settings/RealEstateControlPanel.vue` uses the manager APIs; `utils/realEstateControlPanel.js` holds the draft, validation, change summaries and shortcut. `PresentationPolicyEditor.vue` adds supported `widget`, `grid_columns` and `badge` overrides. The server catalog determines which attributes each field accepts. Styles are cards, pills, segmented buttons or searchable choices; choice grids support one to four columns where allowed. Empty style/badge and zero grid size inherit. Destination always remains a card grid, with filtering rather than a dropdown or pills.

Presentation never changes canonical values, required answers, permissions or workflow locks. Buyer classification identities and listing/pricing choices have presentation-only catalog rows where specified; do not expose mode, label or order edits for those rows. Sparse historical rules remain valid. Scope order stays Global → Category → Type, general then exact inventory, Unit then Owner at each level. Interest is shared by discovery, Requested edit and Smart Match. Alternative branches retain only agreed presentation/field rules; mixed-policy limits are explained instead of silently hiding constraints.

`ListingPolicyEditor.vue` maps derived delivery statuses into Ready to Move and Awaiting handover groups. Overlap has an explicit rule: Ready to Move wins, Awaiting handover wins or require both groups. For each document, configure a plain-text label, trigger (`always`, `outstanding`, `rtm`, `pending`, `never`), required/warning severity, confirmed-empty-land exclusion and exact Unit Type exclusions. Keep the four standard keys; disable them rather than remove them. Custom documents receive stable keys and are stored in `website_documents`. Published custom keys cannot be removed through this editor; only new, unpublished custom rows can be removed. Renaming a label never changes evidence identity.

Form, market and listing changes use the existing review, conflict, discard and one-previous-snapshot restore flow. Drafts stay in memory while navigating settings, not browser storage. The manager listing example is illustrative, not File validation or permission to publish. Server validation rejects unsupported attributes, unsafe/reserved keys and invalid exclusions. The initial rollout requires backend migration and rebuilt portal assets; later policy edits do not require a rebuild. Do not overwrite manager layouts during migration or write Settings directly.

If `listing_policy_invalid` is set, the editor displays defaults to review. The runtime flag `policy_invalid` keeps opt-in blocked until a manager explicitly activates a valid replacement. Recreate local requirements first. Merely opening the editor does not change the stored policy.

## Agent screens and shared components

| Surface | Current behavior | Main source under `frontend/src` |
|---|---|---|
| Buyer Lead/action | Buyer-only Investor flag; card-based results and criteria; unmatched request and final atomic submit | `pages/Lead.vue`, `components/LeadUnifiedActionDialog.vue`, `components/BuyerRequirementCriteria.vue` |
| Requested edit / Smart Match | Shared linked alternatives, optional broad search, saved-request locking and guided suggestion review | `components/Modals/BuyerRequirementEditDialog.vue`, `components/Modals/UnitSelectionDialog.vue`, `components/BuyerUnitSuggestions.vue` |
| Unit form | Progressive new intake, historical section layout, workflow-controlled Availability, commercial reasons and shared Listing Documents | `pages/RealEstateForm.vue`, `components/UnitIntakeLayout.vue`, `utils/unitIntake.js` |
| Owner Add Property | Same progressive Unit intake/checklist, fixed Owner/Resale source, separate Owner legal/price workflow | `pages/Lead.vue`, `components/OwnerListingWorkflow.vue` |
| Unit list | Authorized batch readiness badge with document/warning/commercial tooltip and retry | `pages/RealEstateList.vue`, `utils/websiteListing.js` |
| Shared fields | Scoped property presentation, typed values, permission-aware choices and safe parent cascade | `components/Controls/PropertyChoice.vue`, `components/PropertyField/`, `components/FieldLayout/` |
| Shared dialogs | Isolated draft snapshots, awaited submit, pending-dismissal guards and readable failure states | `components/Modals/FieldLayoutDialog.vue`, `utils/renderFieldLayoutDialog.js`, `utils/popupSubmission.js` |

`PropertyChoice.vue` preserves scalar zero/false and typed multi-choice arrays, selected chips, disabled current options and explicit clearing. Search appears for long sets or searchable style. Buttons do not submit their enclosing form; Arrow keys, Home/End and visible focus support keyboard navigation. Skeletons, empty/error states, responsive grids and reduced-motion styles accompany the controls.

`PropertyField` applies only to recognized real-estate fields, canonical party/action controls or explicit opt-ins. It does not replace every upstream CRM Link/Select. Room shortcuts are not a ceiling: a custom integer input accepts larger nonnegative counts, and blank is distinct from zero. Available for preserves Sale + Rent and historical Rent while preventing newly prohibited Rent. Investor remains Buyer-only; Fast Selling remains Unit-only.

Each `FieldLayout` owns its permission-aware option store; there is no cross-user/global result cache. Category and parent geography filter choices, and extra Link restrictions still use the normal permission-aware list API. Only a fresh explicit parent input may auto-select a sole valid, empty, visible, unlocked child. Initial loads, cleared/broad choices, multiple alternatives and stale responses do not prefill or erase history. Unit `owner_lead` keeps Owner-filtered search but disables unsafe nested generic Lead creation.

## Progressive Unit and Add Property intake

`UnitIntakeLayout.vue` and `unitIntakeStep` share four stages. Classification requires Unit Category, inventory source and an active matching Unit Type. Location requires Destination and applicable Compound/Developer; standalone types follow their schema. Property details require Unit Number, delivery month and finishing unless explicitly confirmed empty land. Pricing & documents then opens the financial fields and shared checklist. These are presentation gates, not a substitute for final backend validation.

| Physical property column | Baseline wide-screen order |
|---|---|
| Core and location | Unit Category → Inventory Type → Unit Type → Destination → Developer → Compound → Finishing Status → Delivery Month → Unit Number (per contract) |
| Dimensions | Floor → Floors → BUA, Area Unit, land, garden, roof and terrace areas |
| Specifications and status | No. of Beds → No. of Baths → Nanny → Driver → Storage → Parking → Availability Status |

Use installed backend layouts, not a second hard-coded field catalog. New intake reveals applicable sections while preserving physical column order; a long flat financial section can be balanced across columns. Saved Units retain their historical section layout. Raw listing upload fields/table/switch are replaced by Listing Documents on both paths. Owner intake omits Availability, locks the current Owner and Resale source, and keeps Pricing Method. A normal new Resale Unit requires an Owner; Primary intake hides that link.

The active Unit Type answers three independent questions: `can_exist_outside_compound`, `room_counts_applicable` and `is_land`. Never infer vacancy from a translated label, missing Compound or zero rooms. Destination remains required. Standalone non-land types do not acquire land exemptions. Standalone land hides Developer/Compound by default unless an applicable manager rule requests them; saved Compound links remain visible. Land/non-room types omit their inapplicable room/specification controls. Only explicit `is_empty_land` on valid land waives BUA, finishing and the default Layout requirement. Positive land area is still required for commercial readiness. Resolve conflicting building/room values without silently deleting history.

`createUnitIntakeDependencies` tracks current Compound geography and one-time Owner defaults with timeout, retry and disposal. A late lookup cannot overwrite a changed parent or an explicit Available for choice. `unitIntake.js` protects locks, hidden-field validation and payloads. Unreadable/failed type settings never grant a waiver. Missing layout or pending/failed dependencies block submission with guidance.

The live price preview uses `unitFinancialPreview.js` only for estimates. Unknown amounts stay Not set; invalid inputs have a readable error. It never mutates saved totals or prices. The server recalculates Original = Paid + Remaining, Down = Paid + Gross Over + included Paid Maintenance, and Total Selling Price = Down + Remaining. Remaining maintenance stays separate. Net/Gross rounding belongs to the backend contract.

## Buyer requests, alternatives and recovery

Buyer criteria retain the baseline order: Unit Category → Market → Unit Type → Destination → Developer → Compound → Finishing Status → Delivery Month → No. of Beds → Nanny, with Buy/Rent selected first. Domestic Buy defaults to Both; Rent uses eligible Owner Resale Units. International stays separate. Refinements appear when relevant; Developer is optional and a Compound/Phase may be selected directly. Searching does not require all final-save mandatory answers or a Next Action.

Type rows are OR alternatives, as are place rows. One row from each list must match, and populated fields within a row must agree. Selecting a Compound resolves only its branch's parents. A parent Compound includes Phases; one Phase excludes siblings. Specific children replace broad parents unless explicitly retained. Empty arrays clear; omitted fields preserve. Do not flatten alternatives into arrays on scalar Links or manufacture every type/place combination. Minimum beds distinguishes blank from zero; Required Nanny cannot treat unknown as present. International Real Estate requires the exact Destination Country. Non-property International subtypes retain their history without inventory matching.

Requested Unit — No Suitable Match clears selected Units and sends `requested_unit: 1` with `units: []` only through `submit_lead_action_bundle`. Next Action is checked at final submit. Failed atomic submissions retain the draft and client request ID for retry. Saved matching criteria are locked: cancel/complete the open action and edit the unlocked request before changing constraints. Keep searching is the default; `fulfill_request` is sent only for an explicit Finish choice. A legacy Brokerage Request needs its main budget set in an unlocked edit before linking domestic inventory.

Suggestions remain candidates until scoped Match Requested Unit and final submit recheck access, open request, commercial readiness, criteria and Unit availability. Search/review creates no offer, WhatsApp send, reservation, Event or Interest. Empty results, permission failures and stale selections keep manual Smart Match available.

The paired backend fixes the post-request context failure for ordinary v16 users. Fetched Lead Interest dictionaries are hydrated as Frappe Documents before `has_permission`, which needs DocType metadata and linked children. `_visible_interests` supplies one permission-filtered projection to context rows, workboard and action facts, with authorized bulk Unit/Owner reads. Do not bypass permissions or use Administrator-only success as acceptance. Atomic bundle replay returns the saved same-Lead successor action/Event instead of rebuilding it from the retry draft. The UI follows only an immediate open saved successor, not a scheduled/completed replay.

## Owner workflow and private listing eligibility

Owner Add Property requires an Interested Owner and uses one atomic path whether opened directly or from the current Add Property action. A different open Lead action blocks intake. The server supplies Owner, Resale source and initial Available status; ordinary updates cannot change/clear an assigned Owner. Validated first assignment remains possible for unowned inventory. `listing_purpose` is the canonical value behind Available for, not a second agent-facing Listing Purpose selector. Owner intent never rewrites existing Unit choices.

Both Owner Price and Agent Pricing may start unpriced. Missing applicable Owner Price figures lead to Pricing Requested / Price Decision — Collect Owner Price. Owner Set Price, Re-price or Declined continue the guided workflow; Agent Pricing still requires proposal/basis and Owner decision. Approval per transaction, shared legal proof, live commercial readiness and website document completeness are separate.

Owner result, assignment and dedicated reschedule dialogs now await the endpoint inside `onSubmit`, so a rejection stays inline with the draft intact. Owner action/reschedule attempts retain captured Lead, action version and client request ID. Initial qualification appears only for an answered initial call; stale qualification is omitted for other call results/follow-ups. Meeting results are Completed/Cancelled; use the dedicated Reschedule operation to enter a future time. Availability Verification → Review Documents returns to Documents Pending for rebinding/renewal. Still Available rechecks current evidence/price before renewal. A successful write with a failed refresh is reported separately; reload before another action.

`ListingDocuments.vue` uses the active policy immediately for the applicable cards, then debounced `website_listing.preview_listing` for authoritative attachment results. The standard defaults are:

| Default condition | Required private document |
|---|---|
| Every Unit except confirmed empty land | Layout (`unit_layout`), not a generic Compound plan |
| Positive Remaining or explicit Outstanding installments | Payment Sheet (`payment_sheet`) |
| Ready to Move under the active handover mode | Unit Pictures (`unit_photo`) |
| Off Plan, Due this month, Overdue or Legacy Ready (Unconfirmed) | Building Design (`building_design`) |

The manager can change these mappings/triggers/exclusions/severities. Under the defaults, empty land waives only Layout; a future empty parcel with a balance still needs Building Design and Payment Sheet. The site month and Confirmed/Calendar handover policy drive status, never Availability or the signed contract date. Missing/invalid delivery does not guess a media group. Unknown installments are not proof of settlement and remain a separate private packet signal.

Missing required documents block a new website opt-in; warnings are explanatory. The browser does not implement a second commercial gate: the backend rechecks structural/commercial eligibility, live legal File content, approval and reservation status on save. Dual Sale + Rent website eligibility requires both price approvals, even when internal matching can use one approved side. `inventory_readiness` still returns independent commercial `ready`/`missing` and private `packet_ready`/`packet_missing`. Missing marketing documents do not block otherwise valid internal matching, and keeping List on Website off permits an internal save subject to normal Unit/evidence validation.

If a previously opted-in Unit becomes invalid, the server clears `list_on_website` and records `website_unlisted_reason` instead of blocking a sale, rental, withdrawal or genuine correction. After-commit File/policy rechecks and daily bounded worker rechecks can also pause it. Fix the cause and explicitly opt in again; no automatic relisting occurs.

## Uploads, badges and privacy

`ListingDocumentUpload.vue` accepts click or single-file drag/drop, shows pending/error state, and offers Retry upload. `uploadPrivateListingFile` uses same-origin `/api/method/upload_file`, CSRF and `is_private: 1`, without DocType/name/field binding. It rejects non-private responses. New Unit and Owner intake can therefore stage documents before insert; the final authorized Unit transaction validates and claims each File under locks. Canceling a form does not create a Unit or claim its uploads; the uploaded unbound File can remain. Do not assume cancel deletes it.

Built-ins bind to their exact Unit field. Custom rows bind to the parent Unit as `website_documents.<document_key>`, independent of row order/name or display label. Supplied Files must be private, valid-content, current-user staged or already exact-bound. No cross-Unit/key reuse, legal/packet aliases, public/remote URL substitution or rebinding. Late upload results cannot attach after a policy/type change or unmount. New hidden staged evidence is excluded from payloads; unchanged historical references are preserved rather than erased when requirements change. Missing/corrupt saved evidence remains missing for readiness, not an approval.

`RealEstateList.vue` batches only visible Unit names, deduplicates rerenders and chunks calls to `website_listing.list_readiness` at 100 names. Page/filter refreshes invalidate stale results. Badges distinguish Missing Docs (count), Ready for Website, Commercial review needed and unavailable/checking states. The tooltip separates document warnings from commercial blockers; Ready for Website is readiness, not proof the opt-in is on. Failure exposes Retry readiness check rather than an apparent success.

Listing policy/preview/batch endpoints require permissions and do not serialize private File URLs, filenames, Owner personal data or a public inventory feed. File URLs remain only in the authorized staged/save payloads. Any future connector must recheck both opt-in and live readiness; an indexed flag alone is not proof.

## Shared popup lifecycle safety

`FieldLayoutDialog.vue` deep-snapshots nested draft/default values, validates available layout/dependencies and waits for submit before closing. Pending default/custom submissions are mutually guarded; X, Escape, overlay and Cancel cannot dismiss an in-flight save. Errors are readable and retain input. Custom actions still receive `{ data, validate, close }`; do not break this scripting contract.

Generic CreateDocumentModal, DoctypeModal and LeadModal use `popupSubmission.js`. A new draft strips only parent identity/system fields while preserving child metadata and prompt `__newname`; a validated target DocType wins after hooks. Hook, validation and confirmed server rejection release loading and permit correction. Locking starts before async hooks, preventing double-click inserts. Reopening starts a fresh draft; optional close/callback arguments are type-checked. GlobalModals keeps a pending quick-add mounted and consumes its captured callback once.

Plain `frappe.client.insert` is not idempotent. A network/gateway/lost-response result after an insert attempt is **Save not confirmed**, not a retryable validation error. Keep the draft, check whether the record exists, then cancel/start fresh only after checking. A confirmed saved record with failed callback/navigation is reported as saved and cannot be inserted again. Lead follow-up errors identify the saved Lead. Call Log create-Lead is separately protected by a locked Call Log and reuse of its existing readable Lead link. Do not generalize that protection to all inserts.

`RealEstateForm.vue` uses the same new-document payload and insert guard for full-page creation. In `CallLogDetailModal.vue`, the **CRM Call Log** Form Script `onCreateLead(log, details, close)` runs before creation; the snake-case alias is a fallback, not a second call. The dispatcher awaits each controller and stops on `false`. The server defaults to the incoming caller or outgoing destination and preserves an explicit mobile. Once linked, a failed navigation does not undo the link. Note/Task associations keep the original call ID. `composables/doctypeModal.js` awaits post-save callbacks and reports association failures separately from the successful insert/update.

## Troubleshooting and v16 compatibility

| Symptom | Operator/developer pointer |
|---|---|
| Save disabled or later intake step missing | Check active Unit Type/schema, Destination/Compound requirements and details-stage guidance. Retry form settings/layout/property details; do not waive permission errors. |
| Lookup failed after changing a parent | Retry the current lookup. `PropertyField`, `buyerCriteria.js` and Unit dependency helpers reject stale replies and preserve draft/sibling values. |
| Cannot opt in / listing paused | Separate missing required docs from commercial/Owner legal/price checks. Turn List on Website off for an internal save. Fix the pause reason, then opt in explicitly. |
| Upload failed | Retry the file; check connection/session, size limit (HTTP 413), private response and supported content. Another user's staged upload or another Unit/key's File cannot be claimed. |
| Requested save/context fails for Sales User | Check the paired backend `_visible_interests` Document hydration and Unit/Owner permissions. Test ordinary-user context, not just Administrator. |
| Lost atomic action reply | Retry the same request ID; inspect the saved successor and context. Never synthesize a new action from stale browser data. Generic insert uncertainty instead requires checking for the record first. |
| Saved but refresh/callback/navigation failed | Reload the named record/workflow before starting another action. Do not insert again. |
| Worker pause has not appeared | Check backend File hooks, after-commit queue and daily recheck jobs on a test bench; readiness reads still evaluate current evidence. |
| Cloud dependency validation fails | Keep `frappe = ">=16.0.0-dev,<17.0.0"` under `[tool.bench.frappe-dependencies]`. Use the paired branch revision and run `bench validate-dependencies` on the test bench; do not reset the site. |
| Email Template field conflict / Owner TimestampMismatch | `crm/install.py` adds only missing fields; v16 owns `reference_doctype`. Preserve backend timestamp synchronization around nested Owner rollups. |

Delivery controls/imports use `YYYY-MM`; historic full dates remain intact. A signed contract date is a full date and never a delivery month. Default handover needs manager confirmation. Backend migration precedes the portal asset rebuild and browser hard refresh, only under separate deployment authorization.

## New tests and release verification

The working tree includes the following coverage; presence is not a passing result:

| Portal tests under `frontend/tests/unit/` | Coverage |
|---|---|
| `propertyChoice.test.js`, `propertyFieldHelpers.test.js`, `propertyFieldVue.test.js`, `propertyFieldLayoutVue.test.js` | Typed zero/false, keyboard/form safety, runtime styles, role/locks, per-form permissions, safe cascades and stale/retry behavior |
| `buyerFlow.test.js`, `buyerCriteria.test.js`, `buyerActionRecovery.test.js` | Progressive/broad discovery, linked alternatives, hidden saved constraints, Requested atomic failure/retry and saved successor recovery |
| `controlPanelExtension.test.js` | Sparse presentation wire, catalog locks, manager preview/review, shared revision conflicts/restore and listing editor validation |
| `unitFinancialPreview.test.js`, `unitIntakeDependencies.test.js`, `unitIntakeVue.test.js`, `unitTypeIntake.test.js` | Non-persisting totals, progressive stage/type applicability, stale dependencies, timeout/retry and historical locks |
| `websiteListing.test.js`, `listingDocumentsVue.test.js` | Policy-only requirements, exact preview/payloads, private unbound upload, hidden/historical evidence, batch readiness and FieldLayoutDialog submit guards |
| `ownerPopupSubmission.test.js` | Awaited Owner result/assignment/reschedule, stable request/version context, rejection drafts and qualification/result boundaries |
| `sharedPopupSafety.acceptance.js` | Actual quick-add/create/edit components, async hooks/callbacks, fresh drafts, pending-close guards and non-idempotent insert uncertainty |

The paired backend adds `test_control_panel_extension.py`, `test_listing_policy.py`, `test_listing_evidence.py`, `test_website_legal_evidence.py` and `test_owner_popup_submission.py`; request replay coverage extends `test_buyer_action_recovery.py`. Portal Python coverage extends `crm/fcrm/doctype/crm_call_log/test_crm_call_log.py`. Backend `tools/check_request_cycle.py` and `tools/check_website_listing.py` are disposable-local-site diagnostics, not production commands or recorded outcomes.

From `frontend/`, run the normal suite with `yarn test:run`. The shared popup acceptance file has its own configuration and must also be run with `yarn test:run --config tests/sharedPopupSafety.vitest.config.js`; the `.acceptance.js` file is not picked up by the normal `.test.js` glob. Run changed-code lint/build and fresh/upgraded v16, manager/agent, File/provider, workers and action race cases on the authorized test bench. Preserve the Yarn lockfile and avoid generated declaration-only changes. Record actual output centrally before claiming totals, readiness or deployment success. No tests/build/deployment were run for this documentation-only update.
