# CardioAI Dark Mode Implementation Report

## Status

The theme system is implemented and the application builds successfully. Light remains the default when the browser has no saved preference; System follows the operating system setting. The live prediction and database workflow was exercised with synthetic assessment data and the record created for that check was deleted.

## Architecture and preferences

- `src/components/theme-provider.tsx` owns the `light`, `dark`, and `system` preference. Explicit choices are stored in `localStorage` under `cardioai-theme`.
- An inline `beforeInteractive` initializer in the root layout applies the saved choice (or the OS preference) before page hydration. The document suppresses the expected root class hydration warning.
- The provider listens for `prefers-color-scheme` changes while System is selected and sets the root `dark` class and `color-scheme` property.
- `src/components/theme-switcher.tsx` provides labeled Sun, Moon, and Monitor buttons with `aria-pressed`, visible focus, and normal keyboard button behavior. It appears in the landing navigation, desktop sidebar, and mobile drawer.
- Installing `next-themes` with `npm.cmd install next-themes` was attempted. The npm registry returned `EACCES` on repeated requests in this restricted environment. The implementation therefore uses the small equivalent provider already created for this project; no dependency was added.

## Design tokens and component coverage

`src/app/globals.css` defines the shared page, card, raised surface, text, border, and chart-track tokens for light and dark themes, and sets Tailwind v4's `dark:` variant to follow the root class. It maps existing slate, brand, amber, teal, and red utilities onto restrained navy surfaces and readable text so the existing light palette remains intact.

Updated shared components include the application shell, theme control, cards, buttons, badges, inputs, selects, toasts, confirmation dialog, page header, and medical disclaimer. The landing page, dashboard, assessment, results, history, about, privacy, and not-found screens use the shared dark styling. Form values and validation remain unchanged. Results retain the existing prediction and risk classification values; the gauge track and tooltip now use theme-aware colors.

## Files created or modified

- `src/components/theme-provider.tsx` — preference store, system listener, and pre-hydration script.
- `src/components/theme-switcher.tsx` — accessible three-choice control.
- `src/app/layout.tsx`, `src/app/globals.css` — root integration and theme tokens.
- `src/components/layout/app-shell.tsx`, `src/app/page.tsx` — desktop/mobile and landing navigation controls.
- `src/components/ui/card.tsx`, `button.tsx`, `badge.tsx`, `input.tsx`, `select.tsx` — core control surfaces.
- `src/features/results/results-view.tsx` — theme-aware gauge track and tooltip.
- `tests/unit/theme.test.ts` — saved preference and system-preference bootstrap tests.
- `vitest.config.ts` — portable alias path resolution using `import.meta.url`.
- `documentation/DARK_MODE_IMPLEMENTATION_REPORT.md` — this report.

## Verification

- Theme initializer tests cover saved Dark, saved Light overriding a dark OS setting, and both System outcomes.
- TypeScript: `node_modules/.bin/tsc.cmd --noEmit` passed.
- ESLint: `node_modules/.bin/eslint.cmd src tests vitest.config.ts` passed. Running ESLint against the whole repository initially hit an access-denied `.pytest_cache`; the app and test sources lint cleanly.
- Vitest: `node_modules/.bin/vitest.cmd run --configLoader native` passed, 36 tests across 6 files. The native config loader is used because the default esbuild config loader could not traverse a restricted parent directory in this environment.
- Python ML and FastAPI tests: `python -m pytest --basetemp=./.pytest-tmp ml/tests ml_service/tests` passed, 16 tests. Pytest emitted an upstream Starlette/httpx deprecation warning.
- Production build: `npm.cmd run build` passed and generated all application routes.
- The local FastAPI health endpoint returned `status=ok` and `model_loaded=true`.
- A synthetic assessment returned a real model probability, persisted to Neon, appeared in the same session's history, and its test record was deleted afterward. The request exercised the existing CSRF same-origin header and session cookie.
- A running Next.js development server responded at port 3000 before and after the production build; the ML service is running at port 8000.
- Local HTTP requests returned 200 for the landing page and each implemented app route, and 404 for an unknown route. The rendered landing response included the theme bootstrap and all three accessible theme labels.

## Responsive and accessibility verification

Theme controls have accessible names and pressed-state announcements, remain native keyboard-operable buttons, and use visible focus rings. Shared fields retain focus and disabled styles, and risk categories continue to use explicit text labels as well as distinct colors. The body theme transition is disabled under `prefers-reduced-motion`.

The requested visual browser checks at 375, 390, 768, 1024, 1366, and 1920 pixels could not be completed: the managed browser access host was unavailable in this session. Therefore, viewport-specific overflow, contrast ratios, and visual dialog/chart placement are not claimed as verified. The server and routes were checked over localhost HTTP, but that is not a substitute for interactive browser inspection.

## Remaining limitations

- `next-themes` could not be fetched because registry access is denied; the in-repo provider covers persistence, system detection, and pre-hydration application.
- Automated keyboard/contrast measurement and interactive browser tests remain outstanding until browser access is available.
- Neon history deletion, session isolation, and CSRF negative cases are covered by existing automated API tests; the live smoke test verified persistence, same-session retrieval, and cleanup for one synthetic record.
