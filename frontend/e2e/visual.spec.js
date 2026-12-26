import { test, expect } from '@playwright/test'

// ── Régression VISUELLE (@visual) ───────────────────────────────────────────
// Ces captures tournent UNIQUEMENT dans release-verify.yml (manuel + nightly),
// jamais dans le smoke e2e par-merge (ci.yml). Au tout premier run il n'existe
// pas de baseline : `--update-snapshots` les génère, et le workflow les uploade
// en artefact `visual-baselines`. Le fondateur relit ces images puis les commit
// sous e2e/**-snapshots/ — la comparaison pixel devient alors un vrai garde-fou.
//
// Le projet `chromium` est pré-authentifié (storageState) et dépend de `setup`,
// donc ces tests s'exécutent connectés sur la base démo déterministe (seed_demo).

// Tolérance commune : la base démo est déterministe mais l'anti-aliasing varie.
const SHOT = { fullPage: true, animations: 'disabled', maxDiffPixelRatio: 0.02 }

// ── Précondition de TOUTES les captures : mode présentation ÉTEINT ──────────
// Nocturnes 39568748738 (21/10), 39747525775 (22/10) et 39924022026 (23/10),
// même commit : 12 captures sur 16 rouges une nuit sur deux. L'écran capturé
// portait le bandeau « Mode présentation actif — les coordonnées des clients
// sont masquées » (NTDMO10 : drapeau `mode_presentation_actif` de la SOCIÉTÉ,
// persisté côté serveur, servi par /auth/me/), qui décale toute la colonne
// principale et masque les noms de clients des listes — login et tableau de
// bord, sans bandeau ni client, restaient verts. Qui l'allume : le marcheur
// aléatoire `monkey.spec.js` (projet `monkey`, matrice complète qui précède
// cette étape) clique la case « Activer le mode présentation » de /parametres
// des dizaines de fois par nuit (journal gunicorn : 74, 64 puis 75 `PATCH
// /companies/1/`) ; la PARITÉ du dernier clic décide de l'état que trouve la
// capture (dernière réponse 206 octets = `true` les deux nuits rouges, 207 =
// `false` la nuit verte). Les baselines committées sont celles de l'écran SANS
// bandeau : on éteint le mode avant chaque capture, par le PATCH même que fait
// PresentationModeToggle.jsx — même écran chaque nuit, quel que soit l'état
// laissé par la matrice. Sans session (captures `login`, storageState vide),
// /auth/me/ répond 401 et il n'y a rien à éteindre.
test.beforeEach(async ({ page }) => {
  const me = await page.request.get('/api/django/auth/me/')
  if (!me.ok()) return
  const moi = await me.json()
  if (!moi?.company_mode_presentation_actif) return
  const eteint = await page.request.patch(`/api/django/companies/${moi.company_id}/`, {
    data: { mode_presentation_actif: false },
  })
  expect(eteint.ok(), `mode présentation éteint avant la capture (${eteint.status()})`).toBeTruthy()
})

test('dashboard — capture de référence', { tag: '@visual' }, async ({ page }) => {
  // Le tour produit « Votre tableau de bord » (ProductTour, NTDMO14) s'ouvre
  // pour un utilisateur de moins de 30 jours et n'est pas marqué vu par le
  // seed : la baseline du 11/10 le portait, celle du 16/10 non (nocturne
  // 38870650403). On le marque VU côté serveur avant la capture : même
  // écran chaque nuit, que la base démo soit fraîche ou restaurée du cache.
  const tours = await (await page.request.get('/api/django/onboarding/tours/')).json()
  const dashboard = (Array.isArray(tours) ? tours : []).find((t) => t.ecran_cible === '/dashboard')
  if (dashboard && !dashboard.vu) {
    const vu = await page.request.post(`/api/django/onboarding/tours/${dashboard.tour_key}/vu/`)
    expect(vu.ok(), 'tour du tableau de bord marqué vu').toBeTruthy()
  }
  await page.goto('/dashboard')
  await expect(page.getByRole('heading', { name: 'Tableau de bord' })).toBeVisible()
  await expect(page).toHaveScreenshot('dashboard.png', SHOT)
})

// ── VX70 — Extension étroite : 5 écrans clés supplémentaires, CLAIR + SOMBRE ──
// On garde le tag @visual (tier release-verify, jamais le smoke par-merge) et la
// même tolérance. Le thème sombre est forcé au boot via localStorage
// (taqinor-theme=dark, appliqué par le ThemeProvider au montage). Contenus
// dynamiques masqués au besoin, animations coupées. PAS de couverture
// exhaustive — uniquement les surfaces à plus fort blast-radius.

// Chaque cas : un chemin, un « prêt » (heading/élément à attendre), et un nom.
const SCREENS = [
  {
    name: 'devis-list',
    path: '/ventes/devis',
    ready: (page) => expect(page.getByRole('heading', { name: 'Devis' })).toBeVisible(),
  },
  {
    name: 'leads-kanban',
    path: '/crm/leads',
    ready: async (page) => {
      await expect(page.locator('.header-title')).toBeVisible()
      await page.waitForLoadState('networkidle').catch(() => {})
    },
  },
  {
    name: 'devis-generator',
    path: '/ventes/devis/nouveau',
    ready: (page) => expect(
      page.getByRole('heading', { name: 'Générateur de Devis Solaire' }),
    ).toBeVisible(),
  },
  {
    name: 'facture-list',
    path: '/ventes/factures',
    ready: async (page) => {
      await expect(page.locator('.header-title')).toBeVisible()
      await page.waitForLoadState('networkidle').catch(() => {})
    },
  },
]

for (const { name, path, ready } of SCREENS) {
  test(`${name} — capture clair`, { tag: '@visual' }, async ({ page }) => {
    await page.goto(path)
    await ready(page)
    await expect(page).toHaveScreenshot(`${name}-light.png`, SHOT)
  })

  test(`${name} — capture sombre`, { tag: '@visual' }, async ({ page }) => {
    await page.addInitScript(() => {
      try { localStorage.setItem('taqinor-theme', 'dark') } catch { /* mode privé */ }
    })
    await page.goto(path)
    await ready(page)
    await expect(page).toHaveScreenshot(`${name}-dark.png`, SHOT)
  })
}

// ── APX36 — goldens qui prouvent « le plus beau » (pas trente) ──────────────
// La taxe de baselines est une décision livrée : on étend la régression
// visuelle de quelques écrans seulement, jamais d'un de plus — les signatures
// d'app que le groupe APX a construites, chacune clair + sombre :
//   • le board leads COMPACT (APX2/3/4/7) — le seul écran dont la beauté EST
//     la densité ; le `leads-kanban` déjà capturé plus haut est en densité
//     confortable et vue par défaut, celui-ci force la densité compacte et la
//     vue kanban par l'URL, donc les deux goldens ne font pas doublon ;
//   • le catalogue Stock (APX18/19) — jauges de niveau + vignettes produit.
// (Le cockpit finance/APX35 — `/comptabilite` — a quitté cette liste avec le
// module `compta`, sorti du MVP solaire par le Groupe SOLMVP — SOLMVP42,
// 2026-09-21 ; il n'existe plus d'écran à cette route.)
//
// LA DENSITÉ, ELLE, N'EST PAS PROUVÉE ICI : elle l'est par les assertions
// MESURÉES de `leads-density.spec.js` (APX8), qui sont robustes. Un golden ne
// sait dire que « ça a changé » ; il n'a jamais su dire « 7 cartes tiennent ».
//
// MASQUES — tout ce qui dérive de l'HORLOGE est masqué (âge d'un lead,
// pastille de stagnation) : sans cela le golden se mettrait à diverger tout
// seul d'un jour à l'autre, et une baseline qui rougit sans raison est une
// baseline qu'on finit par ignorer. Un masque dont le sélecteur ne matche rien
// est inerte — aucun de ces masques ne peut faire échouer la capture.
const APX_SCREENS = [
  {
    name: 'apx-leads-board',
    path: '/crm/leads?view=kanban',
    compact: true,
    ready: async (page) => {
      await expect(page.locator('.kb-board')).toBeVisible()
      await page.waitForLoadState('networkidle').catch(() => {})
    },
    mask: (page) => [page.locator('.kb-age-pill'), page.locator('.kb-rot-dot')],
  },
  {
    name: 'apx-stock-catalogue',
    path: '/stock/catalogue',
    ready: async (page) => {
      await expect(page.locator('[data-testid="st-bandeau"]')).toBeVisible()
      await page.waitForLoadState('networkidle').catch(() => {})
    },
    mask: () => [],
  },
]

for (const { name, path, ready, mask, compact } of APX_SCREENS) {
  for (const theme of ['light', 'dark']) {
    test(`${name} — capture ${theme}`, { tag: '@visual' }, async ({ page }) => {
      // Préférences posées AVANT le boot (design/theme.js les lit au montage).
      if (theme === 'dark') {
        await page.addInitScript(() => {
          try { localStorage.setItem('taqinor-theme', 'dark') } catch { /* mode privé */ }
        })
      }
      if (compact) {
        await page.addInitScript(() => {
          try { localStorage.setItem('taqinor-density', 'compact') } catch { /* mode privé */ }
        })
      }
      await page.goto(path)
      await ready(page)
      await expect(page).toHaveScreenshot(
        `${name}-${theme}.png`,
        { ...SHOT, mask: mask(page) },
      )
    })
  }
}

// Login : écran public, capturé cold (sans état d'authentification), clair + sombre.
test.describe('login — capture (clair + sombre)', () => {
  test.use({ storageState: { cookies: [], origins: [] } })

  test('login — capture clair', { tag: '@visual' }, async ({ page }) => {
    await page.goto('/login')
    await expect(page.getByPlaceholder('Entrez votre identifiant')).toBeVisible()
    await expect(page).toHaveScreenshot('login-light.png', SHOT)
  })

  test('login — capture sombre', { tag: '@visual' }, async ({ page }) => {
    await page.addInitScript(() => {
      try { localStorage.setItem('taqinor-theme', 'dark') } catch { /* mode privé */ }
    })
    await page.goto('/login')
    await expect(page.getByPlaceholder('Entrez votre identifiant')).toBeVisible()
    await expect(page).toHaveScreenshot('login-dark.png', SHOT)
  })
})
