import { defineConfig, devices } from '@playwright/test'

// ── Taqinor OS — E2E (Playwright) ──────────────────────────────────────────
// The suite drives the REAL built app (vite preview, same-origin proxy to a
// throwaway Django + Postgres + Redis + MinIO stack — never production). See
// .github/workflows/ci.yml (job `e2e`) for how the stack is brought up in CI
// and `e2e/README.md` for running it locally.
//
// One shared, freshly-seeded database (manage.py seed_demo) backs the whole
// run, so the suite is SERIAL (workers: 1, fullyParallel: false) — that keeps
// the mutating flows (create lead, move stage, merge doublons…) deterministic
// instead of racing each other over the same rows.

const BASE_URL = process.env.E2E_BASE_URL || 'http://localhost:4173'
const AUTH_FILE = 'e2e/.auth/admin.json'

export default defineConfig({
  testDir: './e2e',
  // Each spec is independent but they share one seeded DB → run them in order.
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  // No retries: with one shared mutable DB, a silent retry would re-run a
  // mutation against already-changed data. Specs lean on Playwright's
  // auto-waiting instead. A genuine failure should be seen, not papered over.
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: process.env.CI
    ? [['github'], ['list'], ['html', { open: 'never' }]]
    : [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
  },

  projects: [
    // 1) Log in once through the real login UI, save the cookie jar.
    { name: 'setup', testMatch: /auth\.setup\.js/ },

    // 2) Desktop flows, pre-authenticated via the saved storage state.
    //    (login.spec.js opts back out to an empty state to test the UI cold.)
    //    QAH7 — monkey.spec.js is carved out into its own project below (like
    //    mobile.spec.js) so `npx playwright test` (all projects, e2e-full's
    //    path) never runs it TWICE.
    {
      name: 'chromium',
      // AMET90 — les specs d'acceptation (e2e/acceptation/) sont exclues PAR MOTIF.
      testIgnore: [/(auth\.setup|mobile\.spec|monkey\.spec)\.js/, /[\\/]acceptation[\\/]/],
      dependencies: ['setup'],
      use: { ...devices['Desktop Chrome'], storageState: AUTH_FILE },
    },

    // QAH7 — marcheur aléatoire gremlins.js (matrice e2e complète). JAMAIS
    // référencé par le job `e2e-shard` de ci.yml (qui liste ses fichiers de
    // spec explicitement — voir cette invocation), donc exclu de fait du
    // shard par-merge sans aucun `--grep-invert` ; inclus par `e2e-full` de
    // release-verify.yml (`npx playwright test --grep-invert @visual`, qui
    // tourne TOUS les projets faute de `--project`). Un budget par écran très
    // supérieur au smoke (voir monkey.spec.js) — jamais dans le chemin rapide.
    {
      name: 'monkey',
      testMatch: /monkey\.spec\.js/,
      dependencies: ['setup'],
      use: { ...devices['Desktop Chrome'], storageState: AUTH_FILE },
    },

    // 3) Mobile pass at an iPhone viewport (E16). Chromium with isMobile so we
    //    don't need to install a second browser engine — the FAST smoke path.
    {
      name: 'mobile',
      testMatch: /mobile\.spec\.js/,
      dependencies: ['setup'],
      use: {
        browserName: 'chromium',
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 3,
        isMobile: true,
        hasTouch: true,
        userAgent:
          'Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) ' +
          'AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 ' +
          'Mobile/15E148 Safari/604.1',
        storageState: AUTH_FILE,
      },
    },

    // 4) VX68 — Safari RÉEL : le projet `mobile` ci-dessus est Chromium déguisé
    //    en iPhone (aucun moteur WebKit), donc rien de ce qui ne casse QUE sur
    //    Safari (window.open post-await de VX48, sticky, backdrop-blur…) n'y est
    //    jamais capté. Ce projet exécute le MÊME spec mobile sur WebKit réel
    //    (iPhone 13). PR-only/matrice complète — jamais dans le smoke par-merge.
    {
      name: 'mobile-safari',
      testMatch: /mobile\.spec\.js/,
      dependencies: ['setup'],
      use: {
        ...devices['iPhone 13'],
        storageState: AUTH_FILE,
      },
    },

    // Lot 53 — les choix « téléphone court » du calepinage (scène courte, bandeaux du brouillon et du site non
    // localisé, carte du soleil ouverte, « Prêt à envoyer ? » qui défile) mesurés AUSSI sur WebKit réel : les MÊMES
    // tests que `chromium` (étiquette `@webkit`, aucun test dupliqué). Chaque test pose sa taille d'écran.
    // Hors du shard par-merge (`--project=chromium`), joué par `e2e-full` (tous projets) ou nommément.
    {
      name: 'calepinage-webkit',
      testMatch: /calepinage-(mesures-ecran|parcours)\.spec\.js/,
      grep: /@webkit/,
      dependencies: ['setup'],
      use: {
        ...devices['iPhone 13'],
        storageState: AUTH_FILE,
      },
    },

    // 4-ter) N1 (suivi commercial) — les mesures du suivi au téléphone étiquetées `@webkit`, jouées sur WebKit
    // réel : le défilement n'y suit pas les règles de Chromium (pas d'ancrage). Mêmes tests, aucun dupliqué.
    {
      name: 'suivi-webkit',
      testMatch: /suivi-telephone\.spec\.js/,
      grep: /@webkit/,
      dependencies: ['setup'],
      use: {
        ...devices['iPhone 13'],
        storageState: AUTH_FILE,
      },
    },

    // 5) VX68 — Tablette (iPad gen 7 paysage, WebKit) : viewport 768-1024 jamais
    //    couvert. Le spec tablet vérifie l'absence de débordement + que les
    //    affordances tri/actions restent atteignables SANS survol (pas de hover
    //    sur écran tactile). PR-only/matrice complète.
    {
      name: 'tablet',
      testMatch: /tablet\.spec\.js/,
      dependencies: ['setup'],
      use: {
        ...devices['iPad (gen 7) landscape'],
        storageState: AUTH_FILE,
      },
    },

    // AMET90 — specs d'ACCEPTATION en direct (CLAUDE.md 3-bis), jouées par
    // l'orchestrateur sur la pile locale via `scripts/acceptation.ps1 <G>`
    // (qui pose E2E_ACCEPTATION=1). Projet ABSENT sans cette variable : ni le
    // shard par-merge ni `e2e-full` (tous projets, sans --project) ne le voient.
    // Trace + capture TOUJOURS ; service worker bloqué (l'interception réseau
    // des étapes hors-ligne doit voir chaque requête de la page).
    ...(process.env.E2E_ACCEPTATION ? [{
      name: 'acceptation',
      testMatch: /[\\/]acceptation[\\/][^\\/]+\.spec\.js$/,
      dependencies: ['setup'],
      use: {
        ...devices['Desktop Chrome'],
        storageState: AUTH_FILE,
        serviceWorkers: 'block',
        trace: 'on',
      },
    }] : []),
  ],

  // Serve the built app. E2E_PROXY makes vite preview forward /api/django to
  // Django (started separately in CI), so everything is one origin.
  webServer: {
    command: 'npm run preview -- --port 4173 --strictPort',
    url: BASE_URL,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: {
      E2E_PROXY: '1',
      E2E_API_TARGET: process.env.E2E_API_TARGET || 'http://127.0.0.1:8000',
    },
  },
})
