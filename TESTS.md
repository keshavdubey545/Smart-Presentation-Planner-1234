# Test Report (`TESTS.md`)

Executed with **Vitest v5.1.2 + Supertest** against an isolated in-memory SQLite database (`:memory:`) seeded with `seedDatabase(db)` and with `GEMINI_API_KEY` unset so `/suggest` exercises the labelled mock path deterministically.

## Six Core Scenarios (Plus Auth & Self-Test Checks)

| ID | Scenario | Steps | Expected | Actual | Pass/Fail |
| --- | --- | --- | --- | --- | --- |
| T1 | Zero & invalid duration rejection | Log in as Alex; `POST /api/presentations` with `duration_minutes` = `0`, `-5`, `2.5`, `""`, `"abc"`, `null` | HTTP `400`, `error: "validation_error"`, `field: "duration_minutes"`, DB row count unchanged | All 6 invalid values returned HTTP `400` with `field: "duration_minutes"`, and `COUNT(*) FROM presentations` remained unchanged | **PASS** |
| T2 | Valid presentation creation | `POST /api/presentations` as Alex (`"Q3 Product Roadmap & Launch Plan"`, `"Executive Leadership"`, `12` min), then `GET /api/presentations/:id` | HTTP `201` and presentation persisted for owner | HTTP `201` returned created presentation ID and `GET` retrieved the persisted record | **PASS** |
| T3 | Slide reordering | Bulk-create 4 slides (`First`, `Second`, `Third`, `Fourth`), then `PUT /api/presentations/:id/slides/reorder` with `[4th, 1st, 3rd, 2nd]` | HTTP `200` and continuous `sequence` `1, 2, 3, 4` in requested order | HTTP `200`, returned titles `["Fourth", "First", "Third", "Second"]` with sequences `[1, 2, 3, 4]` | **PASS** |
| T4 | Overrun detection & trim autofix | Fetch seeded `"Quarterly Update - over time"`, verify `computeTimeSummary` status `"over"`, then `POST /api/presentations/:id/autofix?mode=trim` | Summary detects `"over"`, `autofix` returns `200` with `sum === duration*60` and all slides `>= 5s` | Seeded plan detected as `"over"`, `autofix` returned `200` with `totalSeconds === 600` (`exact`) and all slides `>= 5s` | **PASS** |
| T5 | Ownership & auth enforcement | Priya sends `GET`, `PUT`, `DELETE` on Alex's presentation; Alex requests `/api/presentations/999999`; unauthenticated request to `/api/presentations/:id` | Priya gets `403`, unknown ID gets `404`, unauthenticated gets `401` | Priya received `403` on `GET`/`PUT`/`DELETE`; unknown ID returned `404`; unauthenticated returned `401` | **PASS** |
| T6 | Suggest outline mock & scaling | `POST /api/presentations/:id/suggest` on a 7-min (`420s`) presentation with `GEMINI_API_KEY` unset | HTTP `200`, `source: "mock"`, valid slides summing to `420s`, DB slides remain `0` | HTTP `200`, `source: "mock"`, slides passed validation and summed to `420s`, and DB still had `0` slides | **PASS** |

## Real Command Output (`npm test`)

```text
> react-example@0.0.0 test
> vitest run

 RUN  v5.1.2 /app/applet

 ✓ tests/shared.test.ts (5 tests) 14ms
 ✓ tests/api.test.ts (8 tests) 3178ms
   ✓ Smart Presentation Planner API integration suite (8)
     ✓ 0) seeds Alex (4 plans) and Priya (1 plan) idempotently, and respects DEMO_MODE gating 385ms
     ✓ 1) POST /api/presentations with duration 0 and invalid values (-5, 2.5, "", "abc", null) -> 400 and writes nothing 349ms
     ✓ 2) creates a valid presentation -> 201 and persisted for the owner 308ms
     ✓ 3) reorders slides -> 200 and sequence is continuous 1..N in requested order 313ms
     ✓ 4) detects overrun on seeded over-time plan and POST /autofix?mode=trim makes sum === duration*60 with all slides >= 5s 312ms
     ✓ 5) blocks Priya GET/PUT/DELETE on Alex presentation (403), unknown id -> 404, unauthenticated -> 401 407ms
     ✓ 6) POST /suggest uses labelled mock when GEMINI_API_KEY unset, passes validation, and sums to exact budget 321ms
     ✓ 7) supports register, sample-data copy for current user, and POST /api/selftest 780ms

 Test Files  2 passed (2)
      Tests  13 passed (13)
   Start at  08:39:38
   Duration  4.01s (tests 82%, import 11%, transform 6%)
```

## Real Contrast Check Output (`npm run check:contrast`)

```text
> react-example@0.0.0 check:contrast
> tsx scripts/check-contrast.ts

All 42 token pairs passed WCAG AA (>= 4.5:1) with zero near-black colors.
```
