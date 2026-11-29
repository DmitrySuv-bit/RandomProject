# AGENTS.md

Notes for AI agents working in this repo.

`README.md` (Russian) is the authoritative description of features, the distribution
algorithm and data storage. `PLAN.md` is the historical v1 plan — its stack and data model
are outdated; do not treat it as a spec.

## Project

Browser-only SPA that builds balanced teams from a participant list. Vite 8 + React 19 +
TypeScript 7, Tailwind 4, Zustand 5 (persist → localStorage), @dnd-kit, Vitest + Testing
Library + happy-dom, oxlint, Prettier. No backend and no router — tabs are store state.

## Commands

```bash
npm run dev                             # http://localhost:5173
npm test                                # vitest run (all)
npx vitest run src/domain/csv.test.ts   # one file
npx vitest run -t "pattern"             # tests whose name matches
npm run typecheck                       # tsc -b
npm run lint                            # oxlint --deny-warnings — warnings fail
npm run format                          # prettier --write . — run before pushing
npm run format:check
npm run build                           # tsc -b && vite build → dist/
```

CI (`.github/workflows/deploy.yml`, on push to `master`, Node 22) runs
lint → format:check → test → build and then deploys to GitHub Pages. The CI build is
`npm run build -- --base=/RandomProject/`; pass that flag only for a manual deploy — local
`dev`/`preview` expect the site at the root. Markdown is excluded from Prettier.

## Testing

- Vitest's default environment is `node`. Any test that needs a DOM must start with
  `// @vitest-environment happy-dom` on line 1 (every `*.test.tsx`, plus
  `domain/keyboard.test.ts`).
- `src/test/setup.ts` fakes `window`/`localStorage` in node because zustand `persist`
  captures them at store creation. It runs through `setupFiles`, before any store import.
- Component tests call `setupUiTests()` from `@/test/ui` at module top level: resets the
  stores before each test and runs Testing Library `cleanup` after. Helpers there include
  `addPeople()` and `cp1251File()` (a Windows-1251 CSV, as Excel saves it).
- `distribute()` is random unless given a seed: `distribute(participants, settings, { seed })`.
- Tests are colocated as `*.test.ts(x)` next to the source. `tsconfig.app.json` has only
  `vite/client` types, so `Buffer`/`process`/`node:` imports are unavailable in `src/`.

## Architecture

Dependencies flow one way only:

```
domain/        pure logic (ranks, rules, CSV, nicknames, declensions) — no React, no stores
distribution/  the algorithm (validate → clusters → draft → optimize → report); imports domain/
stores/        Zustand: app-store (persisted), theme-store (persisted), ui-store (tab only)
pages/, components/   UI; read stores, call domain/ and distribution/
```

- `stores/app-store.ts` holds all app state and its mutations. It persists under
  `random-team-data` (version 1) with a custom `merge()` that migrates older saves (legacy
  rank ids, missing `included`, the old result shape). If you change the persisted shape,
  extend `merge()` — there is no `migrate` function and existing users' data must keep
  loading. `DEFAULT_SETTINGS` is exported for tests.
- The report is **not** persisted: `result` is a `TeamsSnapshot` (teams + `createdAt` +
  `sourceSignature`). `ResultsPage` recomputes it with `computeReport(...)` and
  `impossibleRuleReasons(...)` on every change, including manual moves.
- `distribute()` throws on invalid input; call `validateDistributionInput()` first
  (`ResultsPage` does).
- `pages/ResultsPage.tsx` is `React.lazy`-loaded in `App.tsx` to keep dnd-kit out of the
  initial bundle. It uses a named export.
- Dark mode is the `dark` class on `<html>`. An inline script in `index.html` parses the
  persisted theme JSON before first paint to avoid a flash — keep it in sync if the
  `theme-store` shape changes.
- `animate-*` classes and `.app-shell` are plain CSS in `src/index.css`, not a Tailwind plugin.

## Conventions

- All user-facing text, code comments and test names are in **Russian**.
- Imports: `@/` alias for anything outside the current directory, `./` within it; never `../`.
- `.tsx` component files export only components and types (oxlint
  `react/only-export-components`, enforced by `--deny-warnings`). Put non-component helpers
  and hooks in a sibling `.ts` (`PositionBadge.tsx` + `position-badge.ts`, `useRovingRadio.ts`).
- `tsconfig.app.json` sets `verbatimModuleSyntax` and `erasableSyntaxOnly`: use
  `import type`; no enums, namespaces or parameter properties.
