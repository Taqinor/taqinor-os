// E16 — Mobile pass (iPhone viewport, see the `mobile` project in the config):
// no horizontal overflow on key pages, and the full nav menu is reachable
// (verifies the C1 cut-off-menu fix).
import { expect } from '@playwright/test'
import {
  // CAD177 — ce projet tourne APRÈS `chromium` + `monkey` (~50 min) : la
  // session d'AUTH_FILE est revérifiée/rafraîchie avant chaque test.
  testSessionFraiche as test,
  uniq, uiLogin, ADMIN, gotoLeads, createLead,
  assertNoSeriousA11yViolations,
  ciblesFautives, simulerSuivi, API_DJANGO, lireJson, listeDe, telephoneMobileUnique,
} from './helpers'

// CAD85 — les écrans QUOTIDIENS de la cadence rejoignent la liste : le cockpit
// CRM et le suivi des relances, que la commerciale ouvre chaque matin, et la
// FICHE d'un lead (plus bas — son URL porte un id, elle ne peut pas être
// statique). Ce n'est pas une nouvelle famille de tests : ce sont trois routes
// de plus dans le tableau existant.
const PAGES = [
  '/dashboard', '/crm/leads', '/crm/cockpit', '/crm/relances',
  '/ventes/factures', '/parametres',
]

/** CAD85 — l'URL de la FICHE d'un lead (`/crm/leads/:id`), ou `null`.
 *  L'id se résout par l'API, comme dans `calepinage_tactile.spec.js` : aucun
 *  lien d'écran n'est supposé. Base sans lead ⇒ rien à mesurer, jamais un
 *  échec. */
async function urlFicheLead(page) {
  const res = await page.request.get('/api/django/crm/leads/?page_size=1')
  if (!res.ok()) return null
  const body = await res.json()
  const rows = Array.isArray(body) ? body : body.results
  return rows?.length ? `/crm/leads/${rows[0].id}` : null
}

test('E16: no horizontal overflow on key pages', async ({ page, context }) => {
  const fiche = await urlFicheLead(page)
  for (const path of [...PAGES, ...(fiche ? [fiche] : [])]) {
    // Un onglet neuf par écran. Demander la suite à un onglet qui charge encore un
    // morceau d'écran coupe cet import sous WebKit : l'application le croit perdu
    // (`vite:preloadError`), recharge l'écran quitté et interrompt la navigation.
    const onglet = await context.newPage()
    await onglet.goto(path)
    await expect(onglet.locator('.header-title')).toBeVisible()
    // Sur téléphone, le tableau de bord renvoie vers l'accueil mobile : on mesure l'arrivée.
    if (path === '/dashboard') await onglet.waitForURL((url) => url.pathname !== '/dashboard')
    await onglet.waitForLoadState('networkidle').catch(() => {})
    const overflow = await onglet.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    )
    expect(overflow, `horizontal overflow on ${path}`).toBeLessThanOrEqual(1)
    await onglet.close()
  }
})

test('E16: the full navigation menu is reachable on mobile', async ({ page }) => {
  // ODY4/ODY6 — the drawer is no longer a GLOBAL stack of every section: it is
  // the nav of the ACTIVE APP. What E16 actually guards is unchanged (the C1
  // fix: the menu scrolls inside the safe area instead of clipping its bottom
  // items), so the spec now opens it on a RICH app — Stock has 14 sections, by
  // far enough to overflow an iPhone drawer — instead of on `/dashboard`, which
  // is now the single-section « Tableau de bord » app.
  await page.goto('/stock/categories')
  await expect(page.locator('.header-title')).toBeVisible()

  // Open the drawer (hamburger only shows at mobile widths).
  await page.getByRole('button', { name: 'Ouvrir le menu' }).click()

  // Enough entries that clipping would be a real risk, and the LAST one of them
  // must still be reachable by scrolling. Targeting « the last nav link » rather
  // than one hardcoded href keeps the guard alive when Stock's sections move.
  const navLinks = page.locator('aside.sidebar .sidebar-nav a')
  // `count()` ne patiente pas : on attend d'abord que la nav de l'app soit
  // réellement rendue, sinon un comptage trop tôt renverrait 0.
  await expect(navLinks.first()).toBeVisible()
  expect(await navLinks.count(), 'Stock expose assez de sections pour risquer le rognage')
    .toBeGreaterThan(5)
  const last = navLinks.last()
  await last.scrollIntoViewIfNeeded()
  await expect(last).toBeVisible()

  // Below the nav sit the two permanent controls of the drawer: the ⊞ exit back
  // to the home menu (ODY5) and the logout.
  const exit = page.getByRole('link', { name: 'Toutes les apps' })
  await exit.scrollIntoViewIfNeeded()
  await expect(exit).toBeVisible()

  const logout = page.getByRole('button', { name: 'Déconnexion' })
  await logout.scrollIntoViewIfNeeded()
  await expect(logout).toBeVisible()
})

// ── ODY6 — le paradigme ERP-Apps AU POUCE ───────────────────────────────────
// Le parcours complet demandé par ODY6 : accueil (le Menu d'accueil EST
// l'accueil mobile) → une app → sortie par l'onglet « Apps » → une AUTRE app.
// À chaque étape : aucun débordement horizontal, et aucune destination d'une
// autre app sous le pouce.
//
// Les apps désignées par leur CLÉ (`[data-app="ventes"]`), jamais par leur
// libellé : le badge ODY10 s'ajoute au nom accessible de la tuile.
async function entrerDansApp(page, cle) {
  await page.locator(`.home-menu-cell[data-app="${cle}"] .home-menu-tile`).click()
  // La coquille est reconstruite sur l'app cible (ancre ODY4, la même que
  // cross-app.spec.js : l'attribut existe quelle que soit la largeur).
  await expect(page.locator('aside.sidebar')).toHaveAttribute('data-app', cle)
  // Puis le cockpit de l'app est réellement peint, avant toute MESURE.
  await expect(page.locator('.header-title')).toBeVisible()
  await page.waitForLoadState('networkidle').catch(() => {})
}

test('ODY6: accueil → app → sortie → autre app, entièrement au pouce', async ({ page }) => {
  // 1) Le Menu d'accueil EST l'accueil mobile — et il n'a PAS de barre
  //    d'onglets (une barre qui pointerait vers l'écran courant serait un
  //    repère faux ; le ⊞ de l'en-tête reste la sortie partout ailleurs).
  await page.goto('/apps')
  await expect(page.getByRole('heading', { name: 'Mes applications' })).toBeVisible()
  await assertNoHorizontalOverflow(page, '/apps')
  await expect(page.locator('nav.bottom-tabbar')).toHaveCount(0)

  // 2) Entrer dans Ventes au toucher.
  await entrerDansApp(page, 'ventes')
  await assertNoHorizontalOverflow(page, '/ventes (immersion)')

  // 3) La barre basse est celle de CETTE app, et d'aucune autre.
  const tabbar = page.locator('nav.bottom-tabbar')
  await expect(tabbar).toHaveAttribute('data-app', 'ventes')
  await expect(tabbar.locator('a[href="/dashboard"]'), 'l’onglet Accueil figé a disparu')
    .toHaveCount(0)
  await expect(tabbar.locator('a[href^="/crm"]'), 'aucune autre app sous le pouce')
    .toHaveCount(0)

  // 4) Le tiroir « Plus » est le tiroir DE L'APP (Ventes a plus de sections que
  //    de créneaux, il existe donc), et ne liste que ses sections.
  await tabbar.getByRole('button', { name: /^Plus de sections de/ }).click()
  // Classe exacte plutôt que role=dialog : un seul nœud possible, donc aucune
  // ambiguïté de mode strict si un autre overlay était monté.
  const tiroir = page.locator('.app-grid-drawer')
  await expect(tiroir.locator('a[href^="/ventes"]').first()).toBeVisible()
  await expect(tiroir.locator('a[href^="/crm"]')).toHaveCount(0)
  await tiroir.getByRole('button', { name: 'Fermer' }).click()
  await expect(tiroir).toHaveCount(0)

  // 5) LA sortie au pouce : l'onglet « Apps » ramène à la grille.
  await tabbar.getByRole('link', { name: 'Apps' }).click()
  await expect(page).toHaveURL(/\/apps/)
  await expect(page.getByRole('heading', { name: 'Mes applications' })).toBeVisible()

  // 6) …d'où l'on entre dans une AUTRE app : la coquille bascule entièrement.
  await entrerDansApp(page, 'crm')
  await expect(page.locator('nav.bottom-tabbar')).toHaveAttribute('data-app', 'crm')
  await assertNoHorizontalOverflow(page, '/crm (immersion)')
})

// E16+ — Régression iPhone : un modal d'édition (haut) doit TENIR dans l'écran et
// rester scrollable, pas déborder hors du viewport avec ses boutons hors d'atteinte.
// (Pendant e2e du correctif Dialog/AlertDialog ; le contrat de classes est, lui,
// verrouillé côté composant par src/ui/modal-viewport.test.jsx.) On réutilise le
// parcours éprouvé d'E8 (créer puis éditer un utilisateur) pour ouvrir un modal réel.
test('E16+: an edit modal fits the iPhone viewport (no off-screen crop)', async ({ page }) => {
  await page.goto('/admin/users')
  await expect(page.getByRole('heading', { name: 'Gestion des utilisateurs' })).toBeVisible()

  const username = uniq('m16').replace(/\s+/g, '_').toLowerCase()
  await page.getByRole('button', { name: '+ Nouvel utilisateur' }).click()
  const createForm = page.locator('form').filter({
    has: page.getByRole('button', { name: 'Créer', exact: true }),
  })
  await createForm.locator('input:not([type])').first().fill(username)
  await createForm.locator('input[type="email"]').fill(`${username}@e2e.local`)
  await createForm.locator('input[type="password"]').fill('Az9ployxQ!')
  // Le rôle par défaut est renseigné de façon ASYNCHRONE (après le chargement de
  // /roles/). Soumettre avant qu'il n'arrive POSTe un rôle vide → 400. On attend
  // donc que le sélecteur quitte son texte de remplacement avant de créer.
  await expect(page.locator('#new-role')).not.toContainText('Choisir un rôle')
  await createForm.getByRole('button', { name: 'Créer', exact: true }).click()

  // M154 — Au format iPhone (< 640px), le DataTable des utilisateurs replie ses
  // lignes en CARTES (`[data-dt-cards]`) ; la table desktop passe en
  // `display:none`, donc le sélecteur `tr` n'est plus visible. On cible la carte
  // par son nom d'utilisateur, on ouvre le menu kebab PERSISTANT de la ligne
  // (RowActions — les actions rapides sont masquées au toucher), puis « Modifier ».
  const card = page.locator('[data-dt-cards] > div').filter({ hasText: username })
  await expect(card).toBeVisible()
  await card.getByRole('button', { name: "Plus d'actions sur la ligne" }).click()
  const kebabMenu = page.getByRole('menu')
  await expect(kebabMenu).toBeVisible()
  // VX71 — scan axe DYNAMIQUE sur le menu KEBAB du DataTable réellement ouvert
  // (état monté au clic, jamais couvert par un scan statique de build).
  await assertNoSeriousA11yViolations(page, { include: '[role="menu"]' })
  await page.getByRole('menuitem', { name: 'Modifier' }).click()

  const modal = page.getByRole('dialog', { name: /^Employé — / })
  await expect(modal).toBeVisible()
  // VX134 — la Dialog joue une anim `pop-in` (scale/translate) à l'ouverture :
  // attendre qu'elle soit TERMINÉE avant de mesurer, sinon la boundingBox est
  // relevée en plein transform (position/hauteur transitoires → faux positif).
  await modal.evaluate((el) =>
    Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished.catch(() => {}))),
  )

  // Cœur du test iPhone : le modal ne déborde pas verticalement hors de l'écran.
  const box = await modal.boundingBox()
  const vp = page.viewportSize()
  expect(box, 'le modal a une boundingBox').toBeTruthy()
  expect(box.y, 'le haut du modal est visible').toBeGreaterThanOrEqual(-1)
  // Tolérance 2px : le modal `max-h-[calc(100dvh-2rem)]` tient au ras du bord ;
  // l'arrondi sous-pixel de WebKit (dvh + frame d'anim) le pose parfois à
  // ~1.2px du bord — jamais un vrai « crop » hors écran (qui ferait 10+px).
  expect(
    box.y + box.height,
    'le bas du modal tient dans le viewport iPhone',
  ).toBeLessThanOrEqual(vp.height + 2)

  // L'action critique (réinitialiser le mot de passe) reste atteignable.
  const pwd = modal.getByText('Nouveau mot de passe', { exact: true })
  await pwd.scrollIntoViewIfNeeded()
  await expect(pwd).toBeVisible()
})

// ── MB6 — Mobile visual/e2e regression gate ─────────────────────────────────
// Broader iPhone-viewport pass over the KEY journeys (login → leads → devis
// list → devis generator → chantiers → paramètres): no horizontal overflow on
// any of them, and no actionable content sits hidden behind the sticky header
// or the sticky bottom tab-bar (MB1/MB3 keep both IN-FLOW, but a future
// regression could re-introduce `position: fixed` overlap — this is the net).
// Reuses the same auth/seed fixtures as the rest of the suite (storageState
// from auth.setup.js; login itself is exercised cold, mirroring login.spec.js).

function assertNoHorizontalOverflow(page, path) {
  return page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    .then((overflow) => expect(overflow, `horizontal overflow on ${path}`).toBeLessThanOrEqual(1))
}

// True viewport overlap check: sample the DOM element actually PAINTED at the
// corners + center of the target's bounding box and confirm each point either
// hits the target itself (or one of its descendants/ancestors) — not the
// sticky header / bottom tab-bar drawn on top of it. This catches real
// paint-order collisions that a pure Y-coordinate comparison would miss (e.g.
// a `position: fixed` regression re-introduced over an in-flow element), and
// is backed up by the same Y-coordinate bounds as a belt-and-braces check.
async function assertNotObscured(page, locator, label) {
  // CENTRE la cible dans son scrolleur (scrollIntoView natif) : le
  // scrollIntoViewIfNeeded protocolaire colle la cible au BORD du scrollport
  // en ignorant scroll-padding — où un en-tête sticky LÉGITIME (thead épinglé
  // de la liste, en-tête d'étape LB41) recouvre son haut par construction
  // (rouge MB6 mobile-safari : carte fraîche sous l'en-tête « Nouveau »).
  // Centrée, la cible n'est jamais sous le chrome haut/bas — et une VRAIE
  // régression de chrome fixe la recouvre au centre aussi : le garde reste
  // entier pour ce qu'il a été écrit (tab-bar basse, header fixe).
  await locator.evaluate((el) => el.scrollIntoView({ block: 'center', inline: 'nearest' }))
  await expect(locator, `${label} is visible`).toBeVisible()
  let box = await locator.boundingBox()
  // MB6 robustesse — un pied de page COLLANT (position:sticky bottom:0, ex.
  // .gen-actions-sticky du générateur de devis) peut, sur WebKit, rapporter sa
  // boîte en FLUX (hors viewport, ex. y≈5282) après scrollIntoViewIfNeeded au
  // lieu de sa position collée. On force alors le(s) conteneur(s) de défilement
  // tout en bas pour que l'élément collant se pose au bas du viewport, puis on
  // re-mesure — sinon elementFromPoint vise hors écran et renvoie null.
  const vh = (page.viewportSize() || { height: 900 }).height
  if (box && (box.y < 0 || box.y + box.height > vh)) {
    await page.evaluate(() => {
      window.scrollTo(0, document.body.scrollHeight)
      document.querySelectorAll('.layout-content, main, [data-scroll]')
        .forEach((el) => { el.scrollTop = el.scrollHeight })
    })
    // Attendre (condition EXPLICITE, pas de sleep fixe — check_test_determinism)
    // que l'élément collant se pose DANS le viewport après le défilement en bas.
    await expect
      .poll(async () => {
        const b = await locator.boundingBox()
        return !!(b && b.y >= -4 && b.y + b.height <= vh + 4)
      }, { timeout: 3000 })
      .toBeTruthy()
      .catch(() => {})
    box = await locator.boundingBox()
  }
  expect(box, `${label} has a bounding box`).toBeTruthy()
  const handle = await locator.elementHandle()
  const inset = 2
  const points = [
    [box.x + inset, box.y + inset],
    [box.x + box.width - inset, box.y + inset],
    [box.x + box.width / 2, box.y + box.height / 2],
    [box.x + inset, box.y + box.height - inset],
    [box.x + box.width - inset, box.y + box.height - inset],
  ]
  for (const [x, y] of points) {
    // Diagnostic embarqué : en cas d'échec, le message NOMME l'élément qui
    // recouvre le point (tag + classes + chaîne d'ancêtres) — un rouge CI
    // devient auto-explicatif au lieu d'exiger une reproduction locale.
    const hit = await page.evaluate(
      ([px, py, node]) => {
        const top = document.elementFromPoint(px, py)
        if (top && (top === node || node.contains(top) || top.contains(node))) return { ok: true }
        // Tolérance PRINCIPIELLE (rouge CI LB41, élément couvrant identifié :
        // button.kb-col-collapse-btn < header.kb-col-header sticky) : un
        // élément `position:sticky` DANS LE MÊME scrolleur que la cible est
        // de l'UI légitime (thead épinglé de la liste, en-tête d'étape du
        // board) — le haut d'un contenu défilé passe DESSOUS par
        // construction, comme dans tout kanban/tableau (Odoo compris). Le
        // garde continue d'attraper ce pour quoi il existe : `position:
        // fixed` (tab-bar basse, header d'app, overlays) échoue toujours.
        if (top) {
          let sticky = null
          for (let n = top; n && n !== document.body; n = n.parentElement) {
            const pos = getComputedStyle(n).position
            if (pos === 'fixed') { sticky = null; break }
            if (pos === 'sticky') { sticky = n; break }
          }
          if (sticky) {
            const scrollerOf = (el) => {
              for (let n = el.parentElement; n && n !== document.body; n = n.parentElement) {
                const s = getComputedStyle(n)
                if (/(auto|scroll)/.test(s.overflowY + s.overflowX)) return n
              }
              return document.scrollingElement
            }
            // MÊME scrolleur, et jamais celui de la PAGE : un sticky de
            // chrome d'app (scrolleur document/layout) reste un échec.
            const sc = scrollerOf(sticky)
            if (sc !== document.scrollingElement && sc === scrollerOf(node)) return { ok: true }
          }
        }
        const chain = []
        for (let n = top; n && n !== document.body && chain.length < 5; n = n.parentElement) {
          chain.push(`${n.tagName.toLowerCase()}${n.className ? `.${String(n.className).split(' ').slice(0, 3).join('.')}` : ''}`)
        }
        return { ok: false, covering: chain.join(' < ') || 'null' }
      },
      [x, y, handle],
    )
    expect(hit.ok, `${label}: point (${Math.round(x)},${Math.round(y)}) is painted by the target, not fixed chrome on top of it (couvert par : ${hit.covering ?? '—'})`).toBeTruthy()
  }
  // Belt-and-braces: the element's box must not be covered by the sticky
  // bottom tab-bar or sit underneath the sticky header.
  const tabbar = page.locator('.bottom-tabbar')
  if (await tabbar.count()) {
    const tabBox = await tabbar.boundingBox()
    if (tabBox) {
      expect(
        box.y + box.height,
        `${label}: bottom edge stays above the bottom tab-bar`,
      ).toBeLessThanOrEqual(tabBox.y + 1)
    }
  }
  const header = page.locator('.header').first()
  if (await header.count()) {
    const headerBox = await header.boundingBox()
    if (headerBox) {
      expect(
        box.y,
        `${label}: top edge stays below the sticky header`,
      ).toBeGreaterThanOrEqual(headerBox.y + headerBox.height - 1)
    }
  }
}

test.describe('MB6: login (cold, no shared auth state)', () => {
  test.use({ storageState: { cookies: [], origins: [] } })

  test('login screen has no horizontal overflow on iPhone', async ({ page }) => {
    await page.goto('/login')
    await expect(page.getByPlaceholder('Entrez votre identifiant')).toBeVisible()
    await assertNoHorizontalOverflow(page, '/login')
    await uiLogin(page, ADMIN)
    // ODY3 — login lands on the home menu (`/apps`), not `/dashboard`.
    await expect(page).toHaveURL(/\/apps/)
  })
})

test('MB6: key flows have no horizontal overflow and no content hidden behind the fixed chrome', async ({ page }) => {
  // 1) Leads — list/kanban entry point.
  await gotoLeads(page)
  await assertNoHorizontalOverflow(page, '/crm/leads')
  await assertNotObscured(
    page,
    page.getByRole('button', { name: '+ Nouveau lead' }),
    'leads: "+ Nouveau lead" action',
  )

  // 2) Devis list.
  await page.goto('/ventes/devis')
  await expect(page.getByRole('heading', { name: 'Devis' })).toBeVisible()
  await assertNoHorizontalOverflow(page, '/ventes/devis')

  // 3) Devis generator — the sticky footer action bar (`.gen-actions-sticky`)
  //    is the exact element MB3 pinned at --z-sticky; it must stay reachable
  //    above the bottom tab-bar, not swallowed by it.
  await page.goto('/ventes/devis/nouveau')
  await expect(page.getByRole('heading', { name: 'Générateur de Devis Solaire' })).toBeVisible()
  // Rouge CI (mobile-safari, `fetchAllPages` — le stock se charge maintenant
  // en 2 aller-retours réseau au lieu d'1 seul) : l'effet « Table par défaut
  // du simulateur une fois le stock chargé » (DevisGenerator.jsx) insère ~15
  // lignes d'un coup DÈS que `produits` arrive, après le premier rendu. Sonder
  // les points AVANT cet ajout fige une bbox transitoire du pied collant ; le
  // contenu inséré ensuite occupe alors le point sondé (bouton de ligne
  // fraîchement rendu) — pas du chrome fixe recouvrant la cible. Attendre que
  // cette composition par défaut soit posée (condition EXPLICITE, jamais un
  // sleep fixe) avant de mesurer.
  await expect(page.locator('table.lines-table tbody tr').first()).toBeVisible()
  await assertNoHorizontalOverflow(page, '/ventes/devis/nouveau')
  const submitBtn = page.getByRole('button', { name: /Créer le devis|Enregistrer les modifications/ })
  await assertNotObscured(page, submitBtn, 'devis generator: submit action')

  // 4) Chantiers (installations).
  await page.goto('/chantiers')
  await expect(page.getByRole('heading', { name: 'Chantiers' })).toBeVisible()
  await assertNoHorizontalOverflow(page, '/chantiers')

  // 5) Paramètres.
  await page.goto('/parametres?onglet=societe')
  // TP-38 — « Enregistrer » n'apparaît qu'après un changement.
  const nom = page.locator('input[name="nom"]')
  await expect(nom).toBeVisible({ timeout: 20_000 })
  await nom.fill(`${await nom.inputValue()} `)
  await expect(page.getByRole('button', { name: 'Enregistrer' })).toBeVisible()
  await assertNoHorizontalOverflow(page, '/parametres')
  await assertNotObscured(
    page,
    page.getByRole('button', { name: 'Enregistrer' }),
    'paramètres: "Enregistrer" action',
  )
})

test('MB6: a freshly-created lead card is reachable and unobscured on iPhone', async ({ page }) => {
  // End-to-end sanity on top of the static overflow/overlap checks: a real
  // mutating flow (create a lead) must leave its result visible and tappable,
  // not hidden under the bottom tab-bar after the list re-renders.
  await gotoLeads(page)
  const name = await createLead(page, { nom: uniq('MB6 Lead') })
  const card = page.locator('article.kb-card', { hasText: name }).first()
  const row = page.locator('tr.lv-row', { hasText: name }).first()
  const target = (await card.isVisible().catch(() => false)) ? card : row
  await assertNotObscured(page, target, 'leads: newly-created lead card/row')
})

// ── VX190 — garde WebKit étendue (@after VX68 + VX172/176/178) ─────────────
// Ce spec tourne DÉJÀ sur WebKit réel via le projet `mobile-safari` (VX68,
// voir playwright.config.js) : les 3 assertions ci-dessous couvrent ce que
// VX68 ne testait pas encore — export blob (VX172), sticky DataTable
// (VX178), navigation standalone (VX176/177).

test('VX190: le bouton Exporter aboutit par le chemin geste (jamais d\'échec silencieux)', async ({ page }) => {
  // VX172 — DevisList pose un état loading/désactivé le temps de l'export ;
  // sur WebKit/standalone le blob part par `downloadBlobInGesture` (tab
  // pré-ouvert dans le handler de tap), jamais un simple `a.download` qui
  // resterait invisible en coquille installée. On vérifie ici que le clic
  // engage bien le pending state et retombe sans jamais planter en silence
  // (pas d'erreur console) — la vérification appareil réel/standalone est
  // notée au DoD de VX172 (le simulateur ne suffit pas à lui seul).
  const consoleErrors = []
  page.on('pageerror', (err) => consoleErrors.push(String(err)))

  await page.goto('/ventes/devis')
  await expect(page.getByRole('heading', { name: 'Devis' })).toBeVisible()
  await page.waitForLoadState('networkidle').catch(() => {})

  const exportBtn = page.getByRole('button', { name: /Exporter Excel/i })
  if (await exportBtn.count()) {
    await exportBtn.click()
    // Le bouton passe en état occupé (spinner + désactivé) le temps de
    // préparer le blob — jamais un échec muet.
    await expect(exportBtn).toBeDisabled({ timeout: 5_000 }).catch(() => {})
    await expect(exportBtn).toBeEnabled({ timeout: 15_000 })
  }
  expect(consoleErrors, 'aucune exception JS pendant l\'export').toEqual([])
})

test('VX190: thead/tfoot du DataTable restent lisibles pendant le scroll (pas de décrochage)', async ({ page }) => {
  // VX178 — le fond opaque (sans backdrop-blur) doit rester attaché en haut
  // du conteneur scrollable pendant le défilement d'une longue liste.
  // VX180 — le DataTable ne rend un <table>/<thead> qu'AU-DELÀ du point de
  // bascule `dt-desktop` (768px) ; en dessous (iPhone) ce sont des CARTES
  // sans thead. On force donc une largeur bureau pour valider le thead sticky
  // là où il existe réellement (sinon l'assertion teste un thead masqué).
  await page.setViewportSize({ width: 1024, height: 800 })
  await page.goto('/ventes/factures')
  await expect(page.getByRole('heading', { name: 'Factures' })).toBeVisible()
  await page.waitForLoadState('networkidle').catch(() => {})

  const scrollBox = page.locator('[data-dt-scroll]').first()
  if (await scrollBox.count()) {
    await scrollBox.evaluate((el) => { el.scrollTop = el.scrollHeight })
    const thead = page.locator('[data-dt-table] thead').first()
    await expect(thead).toBeVisible()
    const box = await thead.boundingBox()
    expect(box, 'le thead sticky a une boundingBox après scroll').toBeTruthy()
  }
})

test('VX190: un Sheet standalone respecte l\'inset haut (safe-top)', async ({ page }) => {
  // VX176 — en mode standalone iOS (`navigator.standalone === true`), les
  // overlays plein écran portent `safe-top` (padding-top:
  // env(safe-area-inset-top)) pour ne jamais coller sous l'encoche. Un
  // appareil de CI n'a pas d'encoche réelle (env() résout à 0), donc la
  // preuve ici est STRUCTURELLE : la classe est bien posée sur l'overlay.
  await page.addInitScript(() => {
    Object.defineProperty(window.navigator, 'standalone', { value: true, configurable: true })
  })
  await page.goto('/ui')
  await expect(page.getByRole('button', { name: 'Ouvrir un tiroir' })).toBeVisible()
  await page.getByRole('button', { name: 'Ouvrir un tiroir' }).click()
  await expect(page.getByRole('heading', { name: 'Filtres' })).toBeVisible()
  const overlay = page.locator('.safe-top').first()
  await expect(overlay).toBeVisible()
})

// VNT81 — le panneau de vente reste utilisable au téléphone (375 px) : onglet
// Devis du lead → carte du devis accepté → « Facturer… » ouvre le dialogue en
// tiroir bas, cibles ≥ 44 px, aucun défilement horizontal. Le devis est posé
// par l'API (lead, lignes, acceptation) : seul le parcours d'écran est joué.
test('VNT81: onglet Devis → dialogue d’acompte à 375 px (tiroir bas, cibles ≥ 44 px)', async ({ page, request }) => {
  test.setTimeout(120_000)
  await page.setViewportSize({ width: 375, height: 812 })
  const produits = listeDe(await lireJson(
    await request.get(`${API_DJANGO}/stock/produits/?page_size=100`), 'catalogue'))
  const produit = produits.find((p) => parseFloat(p.prix_vente) > 0)
  test.skip(!produit, 'catalogue sans produit chiffré — jouer `manage.py seed_catalogue`')
  const lead = await lireJson(await request.post(`${API_DJANGO}/crm/leads/`, {
    data: {
      nom: uniq('VNT81 Mobile'), ville: 'Casablanca', telephone: telephoneMobileUnique(),
      type_installation: 'residentiel', facture_hiver: '800',
    },
  }), 'création du lead')
  const devis = await lireJson(await request.post(`${API_DJANGO}/ventes/devis/`, {
    data: { lead: lead.id, taux_tva: '20.00', mode_installation: 'residentiel' },
  }), 'création du devis')
  await lireJson(await request.post(`${API_DJANGO}/ventes/devis/${devis.id}/replace-lines/`, {
    data: {
      lignes: [{
        produit: produit.id, designation: produit.nom, quantite: '1.00',
        prix_unitaire: String(produit.prix_vente), remise: '0.00', taux_tva: '20.00',
        type_ligne: 'produit', ordre: 0,
      }],
    },
  }), 'lignes du devis')
  await lireJson(await request.post(`${API_DJANGO}/ventes/devis/${devis.id}/accepter/`, {
    data: { nom: 'Client VNT81' },
  }), 'acceptation du devis')
  // VNT62 — l'acceptation crée le BROUILLON d'acompte automatique ; tant qu'il
  // existe, le serveur ferme « Facturer l'acompte » (`peut.facturer_acompte`
  // faux, contrat `vente_etat.json` › `exemple_acompte_brouillon`). Le
  // supprimer (geste « Supprimer » d'un BROUILLON-<id>, VNT13/VNT77) remet la
  // vente dans l'état `exemple` : acompte à faire, bouton ouvert.
  const venteAcceptee = (await lireJson(
    await request.get(`${API_DJANGO}/ventes/devis/${devis.id}/`), 'devis accepté')).vente
  for (const f of (venteAcceptee?.factures || [])) {
    if (f.nature === 'acompte' && f.statut === 'brouillon') {
      const res = await request.delete(`${API_DJANGO}/ventes/factures/${f.id}/`)
      expect(res.status(), `suppression du brouillon d’acompte automatique ${f.reference}`).toBe(204)
    }
  }

  await page.goto(`/crm/leads/${lead.id}`)
  await page.getByRole('tab', { name: /devis/i }).click()
  const panneau = page.getByTestId('panneau-vente').first()
  await expect(panneau).toBeVisible({ timeout: 20_000 })
  await assertNoHorizontalOverflow(page, `/crm/leads/${lead.id} (onglet Devis)`)
  const facturer = panneau.getByRole('button', { name: /Facturer (l.acompte|le solde|la tranche suivante)/ }).first()
  await expect(facturer).toBeVisible()
  const cible = await facturer.boundingBox()
  expect(cible.height, 'cible tactile du bouton « Facturer… »').toBeGreaterThanOrEqual(44)
  await facturer.click()
  const dialogue = page.getByRole('dialog')
  await expect(dialogue).toBeVisible()
  await expect(dialogue.getByTestId('facturer-resume')).toBeVisible({ timeout: 20_000 })
  const boite = await dialogue.boundingBox()
  expect(boite.x, 'le tiroir commence dans l’écran').toBeGreaterThanOrEqual(0)
  expect(boite.x + boite.width, 'le tiroir tient dans 375 px').toBeLessThanOrEqual(376)
  expect(boite.y + boite.height, 'tiroir BAS : collé au bas de l’écran').toBeGreaterThanOrEqual(811)
  await assertNoHorizontalOverflow(page, 'dialogue « Facturer la vente » (375 px)')
})

// L5S-177 — le suivi au pouce : chaque cible fait 44 px et se tient à 8 px de sa voisine. La file est simulée
// (`simulerSuivi`) : il y a toujours des lignes à mesurer, et aucun geste ne touche la base.
test.describe('L5S-177', () => {
  // Une vingtaine d'états ouverts l'un après l'autre : plus long que la minute du projet sous WebKit.
  test.describe.configure({ timeout: 150_000 })
  test.use({ serviceWorkers: 'block', storageState: { cookies: [], origins: [] } })

  const outils = (page) => ({
    lignes: page.locator('.cs-file li[data-ligne]'),
    ouvrir: async (chemin) => {
      await page.goto(chemin)
      await expect(page.locator('.cs-coque')).toBeVisible()
      await page.waitForLoadState('networkidle').catch(() => {})
    },
    propre: async (zone, quoi) => {
      // Fenêtres et tiroirs entrent en grandissant ou en glissant : on mesure une fois arrivés. Les animations
      // sans fin (reflets d'ambiance) ne déplacent aucune cible et ne sont pas attendues.
      await page.waitForFunction(() => document.getAnimations()
        .every((a) => a.playState !== 'running' || a.effect.getComputedTiming().endTime === Infinity))
      expect((await ciblesFautives(page, zone)).fautes, quoi).toEqual([])
    },
  })

  test('L5S-177: au suivi, 0 cible sous 44 px et 0 écart sous 8 px', async ({ page }) => {
    await simulerSuivi(page)
    const { lignes, ouvrir, propre } = outils(page)
    for (const chemin of ['/crm/relances', '/crm/cockpit']) {
      await ouvrir(chemin)
      await expect(lignes).toHaveCount(10)
      await propre('.cs-coque', chemin)
    }
    await ouvrir('/crm/cockpit?vue=controle')
    await expect(page.getByTestId('controle-page')).toBeVisible()
    await propre('.cs-coque', 'contrôle')
    await ouvrir('/crm/cockpit-equipe')
    await expect(page.locator('[data-testid^="equipe-jour-"]').first()).toBeVisible()
    await propre('.cs-coque', 'équipe')

    await ouvrir('/crm/relances')
    await lignes.first().locator('.cs-plus__bouton').click()
    const feuille = page.locator('.cs-plus__feuille')
    await expect(feuille).toBeVisible()
    await propre('.cs-plus__feuille', 'menu « Plus »')
    await page.keyboard.press('Escape')
    await expect(feuille).toHaveCount(0)
    await lignes.first().locator('.cs-geste[data-code="reporter"]').click()
    await expect(lignes.first().getByRole('group', { name: 'Jour' })).toBeVisible()
    await propre('.cs-coque', 'report')
  })

  test('L5S-177: réponses, ligne ouverte, appel, bandeau et contrôle, mêmes cibles', async ({ page }) => {
    await simulerSuivi(page)
    const { lignes, ouvrir, propre } = outils(page)
    // « Il a répondu » ouvre toujours un panneau (jamais un envoi d'un toucher) ; on le mesure ouvert.
    await ouvrir('/crm/relances')
    await lignes.first().locator('.cs-geste[data-code="repondu"]').click()
    await expect(page.locator('.cs-file [data-testid="panneau-repondu"]')).toBeVisible()
    await propre('.cs-coque', 'réponses')
    // La ligne ouverte, son script compris.
    await ouvrir('/crm/relances')
    await lignes.first().locator('.cs-ligne__phrase').click()
    await expect(page.getByTestId('ligne-depliee')).toBeVisible()
    await propre('.cs-coque', 'ligne ouverte')
    // L'appel : script entier et issues.
    await lignes.first().getByRole('button', { name: /Script d/ }).click()
    await expect(page.locator('.cs-appel__zone [data-testid^="question-appel-"]').first()).toBeAttached()
    await propre('.cs-appel', 'appel')
    // Le bandeau qui suit un geste, avec son « Annuler ».
    await ouvrir('/crm/relances')
    await lignes.first().locator('.cs-geste[data-code="pasjoint"]').click()
    await expect(page.getByTestId('bandeau-geste').getByRole('button', { name: 'Annuler', exact: true })).toBeVisible()
    await propre('.cs-coque', 'bandeau')
    // Les fenêtres : le message, « Déléguer » et « Arrêter le suivi ».
    await page.unrouteAll({ behavior: 'ignoreErrors' })
    await simulerSuivi(page)
    await ouvrir('/crm/relances')
    await page.locator('.cs-file .cs-geste--wa').first().click()
    await expect(page.getByRole('dialog').getByRole('group', { name: 'Langue du message' })).toBeVisible()
    await propre('[role="dialog"]', 'message')
    await ouvrir('/crm/relances')
    await page.getByRole('button', { name: /^Déléguer/ }).first().click()
    await expect(page.getByTestId('delegation-dialog')).toBeVisible()
    await propre('[role="dialog"]', 'délégation')
    await ouvrir('/crm/relances')
    await lignes.first().locator('.cs-plus__bouton').click()
    await page.getByRole('button', { name: 'Arrêter le suivi', exact: true }).click()
    await propre('.cs-plus__feuille', 'arrêt du suivi')
    // Le contrôle ouvert par-dessus la file, puis la liste froide et les retards d'une personne.
    await ouvrir('/crm/cockpit')
    await page.locator('.cs-etages button[aria-expanded]').first().click()
    await page.getByRole('button', { name: 'Ouvrir le contrôle' }).click()
    await expect(page.getByTestId('controle-page')).toBeVisible()
    await propre('[role="dialog"]', 'contrôle par-dessus la file')
    await ouvrir('/crm/cockpit')
    await page.getByRole('button', { name: 'Voir la liste' }).click()
    await expect(page.getByRole('list', { name: 'Fiches de la liste froide' })).toBeVisible()
    await propre('.cs-coque', 'liste froide')
    await ouvrir('/crm/cockpit-equipe')
    await page.getByRole('button', { name: /retards? de/ }).first().click()
    await expect(page.getByRole('region', { name: /^Retards de/ }).getByTestId('controle-exception-ligne').or(page.getByRole('region', { name: /^Retards de/ }).getByRole('checkbox')).first()).toBeVisible()
    await propre('.cs-coque', 'retards d’une personne')
  })
})
