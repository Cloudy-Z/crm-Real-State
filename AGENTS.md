# CRM — Project Context

### Enhanced pre-release · 30 December 2026

Use the paired `enhanced-pre-release` branches. Start with [the branch handoff](https://github.com/Cloudy-Z/crm-Real-State-Customs/blob/enhanced-pre-release/docs/ENHANCED_PRE_RELEASE.md) and its acceptance checklist. These rules supersede earlier December examples. Do not push these changes to `main` or `develop` or deploy without separate authorization.

- For this Frappe v16 branch, keep `frappe = ">=16.0.0-dev,<17.0.0"` under `[tool.bench.frappe-dependencies]` in the root `pyproject.toml`. Check it after upstream merges: Frappe Cloud rejects a prerelease upper bound. Run `bench validate-dependencies` on the test bench.
- Runtime market policy comes from `market_policy.py`, the Settings Single and the same version-locked publication API as form rules. New domestic purchases default to Both. Keep historic scope and each selected Unit’s actual source. Use active Buyer + Unit + transaction for identity. Saved matching criteria are locked; edit before matching. Finish a request only by explicit choice.
- `delivery_policy.py` and `MonthPicker.vue` use `YYYY-MM` and indexed month projections. Preserve historic full dates. Never parse a contract signature as a delivery month. Default to manager-confirmed handover. Forecast alone is not readiness.
- Offer preparation is not dispatch. Confirm through `confirm_lead_offer_sent`; keep both linked calendars and Unit showing rows synchronized. Matched is an active stage. Prior wins never outrank active work.
- Owner defaults do not override Sale/Rent choices. Verify evidence explicitly. Per-side approval, shared legal proof and the physical lock are separate. Reservation cancels stale Unit tasks; release reconciles them. A lease release hold requires Owner reconfirmation and has no grace period.

## What this project is

Frappe CRM frontend. Vue 3 + frappe-ui. The backend is Frappe Python. Scripts in
`frontend/` only; Python in `crm/` (Frappe app). No build step for Form Scripts —
they run as evaluated strings in the browser.

---

## Where to read before working

| Task | Read first |
|---|---|
| What are we building next | [PLAN.md](./.pi/PLAN.md) |
| Stable API contracts (setFieldProperty, formDialog, helpers) | [SPEC.md](./.pi/SPEC.md) |
| Why code is the way it is (decisions, bugs fixed, history) | [ARCHIVE.md](./.pi/ARCHIVE.md) |
| Form scripting user guide | [feats/form-scripting/guide.md](./.pi/feats/form-scripting/guide.md) |
| formDialog() API reference | [feats/form-scripting/form-dialog.md](./.pi/feats/form-scripting/form-dialog.md) |

---

## Key files

### Scripting engine
| File | Role |
|---|---|
| `frontend/src/data/document.js` | `useDocument` — loads doc, wires script, patches `save.submit`, exposes triggers |
| `frontend/src/data/script.js` | `getScript` — fetches Form Script records, evaluates class via `new Function`, injects helpers, `setupHelperMethods` |
| `frontend/src/utils/scriptHelpers.js` | `createDocProxy`, `getClassNames` — extracted pure helpers |

### Field rendering
| File | Role |
|---|---|
| `frontend/src/components/FieldLayout/FieldLayout.vue` | Tab/section/column layout. Accepts `context` prop for standalone mode (no useDocument) |
| `frontend/src/components/FieldLayout/Field.vue` | Renders a single field. Calls `useDocument` unless `fieldLayoutContext` is injected |
| `frontend/src/components/FieldLayout/Section.vue` | Section with CollapsibleSection |
| `frontend/src/components/FieldLayout/Column.vue` | Column wrapper |

### Form dialog system
| File | Role |
|---|---|
| `frontend/src/components/Modals/FieldLayoutDialog.vue` | Dialog shell + standalone FieldLayout + local reactive doc |
| `frontend/src/components/Modals/FieldLayoutDialogContainer.vue` | Renders dialog entries from reactive array |
| `frontend/src/utils/renderFieldLayoutDialog.js` | `formDialog()` — pushes to array, returns Promise |
| `frontend/src/components/Modals/GlobalModals.vue` | Mounts FieldLayoutDialogContainer + other app-wide modals |

### Field transforms & validation
| File | Role |
|---|---|
| `frontend/src/utils/fieldTransforms.js` | `processField()`, `findMissingMandatory()`, `parseLinkFilters()` — pure, tested |
| `frontend/src/utils/expressions.js` | `evaluateDependsOnValue()`, `evaluateExpression()` |

### Meta & stores
| File | Role |
|---|---|
| `frontend/src/stores/meta.js` | `getMeta(doctype)` — fetches DocType meta, exposes `getFields()`, formatters |
| `frontend/src/stores/global.js` | `$dialog`, `$socket`, `makeCall` |

---

## Tests

```bash
cd frontend
yarn test:run      # single run
yarn test          # watch mode
```

- Run the full suite before release; actual December counts/results are in backend [release validation](https://github.com/Cloudy-Z/crm-Real-State-Customs/blob/enhanced-pre-release/docs/RELEASE_VALIDATION.md). Do not reuse October totals.
- Location: `frontend/tests/unit/`
- Mostly pure utility tests; `autocompleteFormSafety.test.js` mounts components (Vue plugin enabled in Vitest)
- Add tests in `tests/unit/` when adding pure logic to `src/utils/`

---

## Commit style

```
feat: short description
fix: short description
refactor: short description
test: short description
docs: short description
```

Multiple logical commits per PR — one commit per coherent change, not one giant commit.
Pre-commit hooks run prettier + eslint + oxlint automatically. If they modify a file,
`git add` the file again and re-commit.

---

## Docs structure

```
PLAN.md          — future only (phases 3B, 4, 5, 6)
SPEC.md          — stable contracts
ARCHIVE.md       — completed phases + decision rationale
feats/           — user-facing feature docs
archives/        — old docs preserved verbatim
```

When a phase completes: move its spec from PLAN.md to ARCHIVE.md, update SPEC.md if
the API surface changed.

---

## Real-estate customization (read this before touching real-estate screens)

This fork is the **portal UI** of a real-estate CRM. The business rules, data model, migrations and API live in the companion custom app **`Cloudy-Z/crm-Real-State-Customs`** (branch `main`, app `real_estate_crm_customs`). Read these two files there first:

- `AGENTS.md`: invariants, workflow model, incident log and safe-change procedures (AI-agent knowledge base).
- `docs/TECHNICAL_GUIDE.md`: the full human-readable technical guide, with diagrams.

Snapshot: December implementation, reviewed 29 December 2026, backend `main` and portal `develop`. Deploy/migrate custom app before the portal. Implementation does not claim a completed deployment.

### 29 December: manager-configured popups

Read the [Control Panel operator and API guide](https://github.com/Cloudy-Z/crm-Real-State-Customs/blob/enhanced-pre-release/docs/CRM_CONTROL_PANEL.md) first. The sections below describe the **baseline**, not a second source of mandatory, order or label rules. Managers edit a safe catalog in CRM Settings or from a saved Unit Type. Never add a per-type switch by translated name, expose a script editor, write settings directly, or reset manager layouts on migration. One published revision is shared across users. Scope order is Global → Category → Type, general then exact inventory, Unit then Owner at each level. Interest is a separate shared context for discovery, requirement edit and Smart Match. Require agreement across alternative types before hiding or requiring a shared criterion.

Use `components/Settings/RealEstateControlPanel.vue` and `utils/realEstateControlPanel.js` for the manager editor and shortcut. Reuse `utils/unitIntake.js` and `utils/buyerCriteria.js` for runtime fields. Reject obsolete replies, expose failed loads with retry, and exclude new hidden inputs from validation and payloads without erasing saved values. Do not require a complete request for a Smart Match search. Validate Buyer actions on final submit and keep backend enforcement authoritative. Test all four entry points and a manager/agent role switch.

### 29 December: physical intake and document checks

Keep Buyer’s ten ordered criteria separate from the three physical columns. The first ends with contract Unit Number, the second groups floors and areas, and the third ends with workflow-controlled Availability (omit this in Owner intake). Derive Fast Selling badges and count from readable Units only. Never create a competing Lead field.

Use the active Unit Type’s `is_land`, `room_counts_applicable` and `can_exist_outside_compound` independently. Do not infer vacancy. Only explicit `is_empty_land` on valid land permits missing finishing and layout. Require positive land area for commercial use, preserve stored project links and never silently erase historic fields. Keep Destination and issued SKU protections.

Recheck `packet_ready` separately from `ready`. Layout is required except on confirmed empty land. Require a Payment Sheet when outstanding and use the site date: Building Design until handover, Unit Pictures when Ready to Move, even for empty land. Never publish or serialize private File URLs through readiness. Use `unitIntake.js` for field policy and payloads on both entry paths. Reject stale master responses. Keep `building_design` in the private field-scoped uploader alongside `unit_layout`, `unit_photo` and `payment_sheet`. The back end validates the actual File. Test narrow screens and switching types before submitting.

Read the [portal handoff](docs/real-estate-december-intake.md), [backend contract](https://github.com/Cloudy-Z/crm-Real-State-Customs/blob/enhanced-pre-release/docs/proposals/2026-12-buyer-unit-intake/README.md), [Smart Match](https://github.com/Cloudy-Z/crm-Real-State-Customs/blob/enhanced-pre-release/docs/SMART_MATCH.md) and [release validation](https://github.com/Cloudy-Z/crm-Real-State-Customs/blob/enhanced-pre-release/docs/RELEASE_VALIDATION.md). Buyer alternatives are linked child rows, not arrays in scalar Links. A physical Unit has one type/location. Fast Selling is Unit-only; Investor is Buyer-only.

Owner intake fixes current Owner and Resale source; assigned Owner cannot be changed/cleared by ordinary updates. Both price paths may save unpriced. Owner Price waits on **Price Decision — Collect Owner Price** when figures are absent. Owner approval, live commercial readiness and optional private packet completeness are separate. Primary/historical stock also passes commercial readiness. Missing packet layout/sheet/photo/design and Unknown installments do not block otherwise valid internal matching. No public property website, feed or publishing work is included. Suggestions remain candidates reviewed through Match Requested Unit and final atomic submit; they do not create offers/Interests automatically.

### Rules that bind this UI

1. **The server is the authority.** Every rule shown here is also enforced in the custom app. Never add a UI-only rule, and never bypass server validation.
2. **Role = `party_type` only**, with exactly `Buyer` or `Owner`. Use `src/utils/leadRole.js` (`OWNER_ROLE`, `isOwnerLead`, route helpers). Legacy `Seller` values and `/sellers` links are only mapped to Owner for compatibility.
3. **Lead status and qualification (`interest_status`) are read-only.** Never render them as editable.
4. **Buyer actions use one popup with one atomic submit**: `LeadUnifiedActionDialog.vue` → `submit_lead_action_bundle`. Fields appear step by step. All requirement fields must be fillable **before** a Next Action is chosen. Next Action is validated only at final submit. Notes are optional.
5. **Every non-submit `<button>` inside a `<form>` must have `type="button"`.** A missing type caused the "cannot fill requirement until Next Action is chosen" bug (`components/frappe-ui/Autocomplete.vue`, tests in `tests/unit/autocompleteFormSafety.test.js`).
6. **Interests are created only inside the action cycle.** There is no direct "Add Interest" button elsewhere.
7. **Owners own Units; Buyers link Units only through Interests.** `OwnerListingWorkflow.vue` is a separate Owner panel; never force its actions into the Buyer Interest popup. Add Property opens the full Unit section layout and calls `owner_workflow.create_owner_unit`. Owner Unit actions call `submit_owner_action`; the server is the evidence and Buyer-visibility authority. Ownership proof, Owner ID, signed listing agreement and signed Buyer contract upload privately. Optional Unit layout/payment sheet/photo also stay private and Unit/field-bound; preserve File association in upload controls. Owner legal and packet evidence cannot be aliases.
8. **Phone fields** use `components/Controls/PhoneInput.vue` (country selector with flags, `libphonenumber-js`), which stores the Desk format `+CC-NUMBER`.
9. Use **Yarn** with the existing lockfile. Do not commit pnpm or npm artifacts. Restore `frontend/auto-imports.d.ts` and `frontend/components.d.ts` if a build only regenerated them.

### Real-estate file map (`frontend/src`)

| File | Responsibility |
|---|---|
| `pages/Lead.vue` | Lead page (Buyer and Owner variants), Owner workflow resource/action dialogs, flags/actions card, Properties tab, full Add Property intake and requirement dialogs. |
| `components/OwnerListingWorkflow.vue` | Owner-only guided panel: calls, Unit cards, pricing/documents/availability actions and Buyer counters. |
| `components/LeadUnifiedActionDialog.vue` | The single Buyer action popup: results, requirements (Category Buy/Rent, linked type/place alternatives, beds/Nanny, budgets and International details), Smart Match, meetings, closing, Next Action. |
| `components/Modals/UnitSelectionDialog.vue` | Smart Match picker with dependent filters, scores, reasons and gaps, multi-select. |
| `components/LeadInterestWorkboard.vue` | One row per Interest with its legal row actions. |
| `components/LeadActionWeb.vue`, `LeadSmartEvents.vue`, `LeadProgressGraph.vue`, `LeadInterestGroups.vue` | Current action, prioritised events, ideal-versus-actual graph, grouped Interests. |
| `pages/RealEstateList.vue`, `pages/RealEstateForm.vue` | Generic list/form pages for the 7 masters; dependent filters, Compound Phases, manager Return to Market and Unit View/Buyer insight cards. `RealEstateForm.vue` must call `owner_workflow.log_unit_view` once per opened Unit because `frappe.client.get` does not write View Log. |
| `components/BuyerRequirementCriteria.vue`, `components/Modals/BuyerRequirementEditDialog.vue` | Shared linked alternatives in discovery, Requested edit and picker. |
| `components/BuyerUnitSuggestions.vue` | Authorized internal suggestions with reasons/gaps and guided review. |
| `utils/buyerCriteria.js` | Choice normalization, branch-preserving add/remove, explicit clears, summaries and suggestion review action. |
| `utils/unitIntake.js` | Owner payload allowlist, locks, layout transformation, project synchronization and commercial reason labels. |
| `utils/realEstate.js` | `REAL_ESTATE_ENTITIES` (routes, columns, summary fields), dependent filter rules, Data Import doctype map. |
| `utils/interestWorkflow.js` | Requirement snapshot, payload builders, Deal Type / Unit Category / rent budget helpers. |
| `utils/leadRole.js` | Buyer and Owner roles and routes (`/buyers`, `/owners`; `/sellers` redirects). |
| `router.js`, `components/Layouts/AppSidebar.vue`, `components/Mobile/MobileSidebar.vue` | Routes and sidebar entries for Buyers, Owners and the masters. |

### Owner recovery and v16 compatibility

Add Property requires an Interested Owner and routes direct/current-open Add Property through one atomic service; another open Lead action blocks intake. Availability Verification offers Review Documents → Documents Pending for legal evidence rebinding/renewal. Still Available checks current evidence before renewal. Preserve backend timestamp synchronization around nested Owner rollups. Portal `crm/install.py` adds only missing Email Template fields because v16 already owns `reference_doctype`. The shared release record holds actual real-site outcomes.

### Adding a real-estate master page
Add an entry to `REAL_ESTATE_ENTITIES` in `utils/realEstate.js`, add sidebar entries (desktop and mobile), make sure the Data Import map includes it, add the DocType to the backend master lists, and update `tests/unit/realEstateConfig.test.js`.

### Verify before committing

```bash
cd frontend
yarn install --frozen-lockfile
yarn test:run
npx eslint <changed files>
yarn build
git checkout -- auto-imports.d.ts components.d.ts   # if only regenerated
```

Deploy order on Frappe Cloud: custom app first (migrate), then this fork, then a hard refresh in the browser.
