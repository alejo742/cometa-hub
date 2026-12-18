# Progress

_Prototype + connected pilot. Last updated 2026-12-11._

## Done
- Project started empty except `.env`, which is preserved and was never read.
- Planning pack read. It is kept outside this project; nothing private was copied into the source.
- Verified public brand tokens from the reference site's stylesheet (see `src/design/BRAND_PROVENANCE.md`).
- Scaffolded React + TypeScript + Vite.
- Pure domain modules: meeting intervals, money, request state machine and mock extraction.
- Typed mock repository with idempotent submit, synthetic fixtures and selectors.
- Member surfaces: Mi espacio, Mis gestiones (receipt, response and conditional flows), Mi trayectoria, Comunidad, meeting finder and Recursos.
- Staff workspace: review queue and detail, request configuration, benefits (new category as data, awards, payments) and the resource editor.
- Motion lab (8 experiments, A/B, keep/change/remove), intensity settings, reduced motion and Ajustes.
- Checks: typecheck ✓, build ✓, 34/34 unit tests ✓, 117/117 browser QA checks at 1280 px and 390 px (with reduced motion) ✓, npm audit 0 ✓.
- README and DEVELOPMENT_REPORT written. Preview running on http://127.0.0.1:4173.

- Supabase + auth (branch `worktree-supabase-auth`):
  - schema with RLS, state-machine functions and a private evidence bucket;
  - sign-in, magic link, "not linked" screen and demo mode;
  - async API layer and signed previews.
- Supabase checks: 47/47 pgTAP, 122/122 demo QA, 25/25 connected QA (local stack), lint clean.
- Migration and synthetic seed applied to the hosted project.

- 2026-12-11: merged the Supabase branch into `master` and pushed it to GitHub (`origin/master`). Removed the stale worktree.
- 2026-12-11 (`fix/open-items`):
  - meeting slots that start off the grid;
  - staff nav highlight on the review detail;
  - waiving from «Asignaciones abiertas»;
  - route code-splitting;
  - axe-core and keyboard QA (`npm run qa:a11y`) and the accessibility fixes it found.
  - Checks: 36/36 unit, 125/125 journey QA, 38/38 a11y QA.

- 2026-12-17 (`fix/layout-audit`): screen-by-screen layout pass with `npm run qa:layout` (21 screens/states × 5 widths).
  - Fixed overflow: grid stacks, table `sr-only`, role switch, staff tables.
  - Added a border/radius hierarchy and moved inline px spacing onto tokens.
  - Shared edge for header, page and footer; `.field-grid` / `.choice-grid` for forms.
  - Demo clock fixed to the fixtures' week.
  - Checks: no overflow, 36/36 unit, 125/125 journeys, 38/38 a11y.

## Now
- Alejandro: link your account (`select public.admin_link_user('<your email>', 'p-valeria', true);` in the SQL editor), then set the auth Site URL and redirect URLs in the Supabase dashboard.
- Waiting for review of the motion and design choices (see DEVELOPMENT_REPORT §4).

## Blockers
- None for the prototype.
- Open items:
  - "Wosker" font licensing (Anton stands in).
  - Official logo assets.
  - A real screen-reader pass and testing on a touch device; the automated axe and keyboard checks pass.
