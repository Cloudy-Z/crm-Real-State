# Real-estate CRM portal frontend

This Vue 3 portal belongs to the CRM fork (`develop`) and serves `/crm`. Frappe UI, Vue Router, Tailwind and Vite provide the UI platform. The companion `real_estate_crm_customs` app (`main`) owns schemas, workflow, matching, permissions, migrations and installed layouts.

Read the [repository agent guide](../AGENTS.md), [December form handoff](../docs/real-estate-december-intake.md) and backend [technical guide](https://github.com/Cloudy-Z/crm-Real-State-Customs/blob/main/docs/TECHNICAL_GUIDE.md) before changing business screens. The backend [Smart Match guide](https://github.com/Cloudy-Z/crm-Real-State-Customs/blob/main/docs/SMART_MATCH.md) covers forward scoring and internal reverse suggestions. Actual checks/deployment status are in [release validation](https://github.com/Cloudy-Z/crm-Real-State-Customs/blob/main/docs/RELEASE_VALIDATION.md).

## Local development

Use an existing Frappe site with both apps installed, not a new starter template. Install CRM before the custom app; deploy backend changes before frontend assets.

```bash
cd frontend
yarn install --frozen-lockfile
yarn dev
```

The Vite proxy expects a Frappe server, usually on port 8000; inspect `vite.config.js` for its development port/proxy and use the site's hostname. Do not disable production CSRF protection or change the router base to follow a generic starter example.

Fresh v16 install compatibility is in the portal Frappe app `crm/install.py`: add only missing Email Template fields; `reference_doctype` already exists in v16 core. Real-site checks are recorded centrally.

## Checks

```bash
yarn test:run
npx eslint <changed-source-files>
yarn build
```

Tests live in `tests/unit/`. Pure helpers belong in `src/utils/` with coverage; component wiring also needs role-based browser acceptance on v16. Keep the Yarn lockfile, avoid npm/pnpm artifacts and restore `auto-imports.d.ts`/`components.d.ts` only when a build merely regenerated them. Do not copy October totals into a December release claim.

## Real-estate boundaries

`BuyerRequirementCriteria.vue`/`buyerCriteria.js` share linked alternatives across discovery, Requested edit and Smart Match. `unitIntake.js` owns the Owner intake allowlist/context locks. Owner/source are fixed during Add Property; assigned ownership stays locked by the server. Fast Selling is Unit-only; Investor is Buyer-only. Either pricing path may save without an initial figure. Owner Price uses Collect Owner Price when amounts are missing.

Unit and Owner panels display server commercial readiness. Optional private packet media/installment declarations do not block internal matching. Owner approval, commercial readiness and packet completeness are separate. Suggestions need review through the existing scoped action and final atomic submit; they do not send offers or create Interests automatically. No public website, publishing route or feed is implemented.
