---
name: unit-reports-builder
description: >-
  Standard procedure and architectural invariants for building custom unit
  dashboards and form-driven reports inside the CDI Portal Unit Workspace
  REPORTS HUB tab (e.g. Social Media, Corporate Event, Digital Design,
  Content PR, 3D, Rapid Prototyping). Use whenever a unit requests a bespoke
  report, charts, or quarterly/monthly tables derived from public or internal
  form data.
---

# Unit Reports Builder (CDI Portal — REPORTS HUB)

Follow this runbook whenever creating or updating a custom unit report in the
CDI Portal (`UnitWorkspacePage.tsx` → `REPORTS HUB`).

## Step 1: Inspect Live Form Schema First
Before proposing or coding any field mapping, query the unit's live
`form_schema` from Cloudflare D1 (`cdi-db`):

```bash
npx wrangler d1 execute cdi-db --remote \
  --command "SELECT id, name, public_label, form_schema FROM units WHERE LOWER(name) LIKE '%<unit_keyword>%'" --json
```

Verify exact field `id`, `label`, `type`, `options`, and `scope` (`public` vs
`internal`) and flag any naming gaps to the user before coding.

## Step 2: Component Isolation & Mounting
1. Create a dedicated component: `src/components/<UnitName>Reports.tsx`.
2. Accept the standard props interface (matching `SocialMediaReports` and
   `CorporateEventReports`):
   ```ts
   interface UnitReportsProps {
     jobs: any[];
     user: any;
     currentUnit: string;
     allUsers?: any[];
     unitFormSchema?: any[];
   }
   ```
3. Mount conditionally in `src/pages/UnitWorkspacePage.tsx` inside
   `activeTab === 'reports'` based on `currentUnit` without disturbing Social
   Media, Corporate Event, or other units.

## Step 3: Historical Snapshot & Dynamic Category Invariants
1. **Extract from Ticket Snapshots:** Always read answers from each ticket's
   saved `job.additional_data` (`unit_scopes`, `selected_services`,
   `unit_specifications`, `custom_fields`) — NEVER discard historical values
   that were later removed from `units.form_schema`.
2. **Dynamic Future Categories:** In addition to the unit's core approved
   categories, auto-create dynamic buckets (`custom:<normalized>`) for any new
   category string added in future quarters/months:
   - In Full Year / Quarterly tables: display `—` for quarters with `0` records
     and cumulative totals in `Total <Year>`.
   - In single-quarter bar charts: hide dynamic extra categories whose count is
     `0` in that selected quarter.
3. **Deduplicate Within a Single Ticket:** Prevent the same ticket from
   double-counting the same bucket if duplicate keys appear in
   `additional_data`.

## Step 4: Counting Accuracy & Overlap Rules
1. Exclude `rejected` and `cancelled` tickets by default; provide a clean
   `All Active & Completed` vs `Completed Only` scope switch.
2. Always display one clear **Unique Activities** total (count each `job.id`
   once).
3. Never sum overlapping multi-select category tags into the unique total. Keep
   overlapping metrics (e.g. Agreements, VIPs, Stakeholders) in clearly
   separated cards/rows with a short overlap footnote.

## Step 5: Visual & Chart Standards
1. **Doughnut / Pie Charts:** ALWAYS render slices using **SVG `<path>` annular
   arc geometry** (`polarToCartesian` outer/inner arcs with `stroke="#ffffff"
   strokeWidth={1.5}` and inline percentage labels, plus a `<circle>` fallback
   for a single 100% slice). NEVER use `stroke-dasharray` on `<circle>` (causes
   a 12 o'clock seam notch artifact).
2. **Standard Control Bar & Sub-Tabs:**
   - Year selector + optional Quarter/Month filter.
   - **`Preview Sample Data`** toggle (with clear amber `SAMPLE DATA PREVIEW`
     banner) whenever the unit has no live submissions yet.
   - **`Export CSV`** and **`Print / PDF`** buttons in the top bar, **PLUS an individual `Export PDF` button (`html-to-image` + `jsPDF`) on every report section card** so staff can download each chart/table cleanly into slides.
   - Standard 3 sub-tabs:
     1. `<Unit> Executive Dashboard` (custom charts & tables)
     2. `Individual Staff KPI`
     3. `Weekly Activity Log` (embedded `<ReportsPage embeddedUnit={currentUnit} />`)

## Step 6: Verification
1. Run `npm run build` and ensure 0 TypeScript / Vite errors.
2. Verify Sample Data Preview mode, Live Data mode (empty state + real ticket),
   quarter filtering, and untouched behavior on existing unit reports.
3. Deploy via `npx wrangler deploy` and commit/push to GitHub.
