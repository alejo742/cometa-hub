# Cometa Hub · local prototype

A reviewable prototype of a personal space for the Cometa community. Members see what needs attention, keep their trajectory current and find people to talk to. Staff get a review workspace. The interface is in Spanish.

**Synthetic data only.** Nothing is uploaded, sent, booked or paid. The proposed product details are a prototype for review, not approved Cometa policy. The prototype is not deployed.

## Run

```bash
npm install
npm run build && npm run preview   # stable preview: http://127.0.0.1:4173
# or, while editing:
npm run dev                        # http://127.0.0.1:5173
```

Both servers bind to `127.0.0.1` only. The existing `.env` is never read by the app: Vite exposes only variables prefixed `COMETA_PROTOTYPE_PUBLIC_`, and none exist.

## Checks

```bash
npm run typecheck   # TypeScript, strict
npm test            # Vitest: meeting intervals, request transitions, idempotency, money
npm run qa          # Playwright + local Chrome: four journeys at 1280px and 390px (needs the preview running)
```

QA screenshots are written to `qa-screenshots/`, which git ignores.

## Map

| Path | What |
| --- | --- |
| `src/domain/` | Pure typed logic: `meetings.ts` (free/busy intervals), `money.ts`, `requests.ts` (state machine), `extraction.ts` (mock), `time.ts` (IANA zones) |
| `src/data/` | Synthetic `fixtures.ts`, the in-memory `repository.ts` and its `selectors.ts` |
| `src/motion/experiments.ts` | Motion manifest: experiments, variants and review states |
| `src/styles/tokens.css` | Design and motion tokens. Provenance is in `src/design/BRAND_PROVENANCE.md` |
| `src/pages/` | Member pages, `staff/` workspace, `MotionLab.tsx`, `Settings.tsx` |
| `qa/` | Browser journey script and synthetic test files |

## Routes

Member: `/` Mi espacio · `/gestiones` · `/trayectoria` · `/comunidad` · `/comunidad/reunion` · `/recursos`
Staff: `/staff` · `/staff/solicitudes` · `/staff/beneficios` · `/staff/recursos`
Both: `/motion` (motion lab) · `/ajustes`

The **Miembro / Staff** switch in the yellow banner is a prototype control. It changes the view only and provides no access control.

See `DEVELOPMENT_REPORT.md` for what is simulated, the known limitations and the open review choices.
