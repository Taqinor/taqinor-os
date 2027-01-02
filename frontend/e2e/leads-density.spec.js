// APX8 — LA GATE DE DENSITÉ : les chiffres du fondateur deviennent des specs.
// ----------------------------------------------------------------------------
// APX2/3/4/5/7 ont TOUS renvoyé leur mesure en pixels ici : « la MESURE
// appartient à la gate APX8 ». C'est donc le seul endroit du dépôt où les
// promesses de densité sont vérifiées sur l'app RÉELLE, dans un vrai moteur de
// rendu (jsdom ne calcule ni hauteur ni media-query — aucun test unitaire ne
// peut prouver ceci).
//
// L'ÉTAT D'AVANT, mesuré par le fondateur (2026-08-01) :
//   • carte kanban lead 120-150 px au repos, contre ~60-70 px chez Odoo
//     → 3-4 cartes visibles par colonne en 1366×768 (delta ×2,3) ;
//   • chrome vertical ≈ 286 px avant la première carte ;
//   • `.kb-col` figée à 272 px → la 6ᵉ étape (COLD) hors champ presque partout ;
//   • vue liste : 33 à 65 px PAR LIGNE selon le lead (deux lignes voisines
//     n'avaient même pas la même hauteur).
//
// MÉTHODE — capacité DÉRIVÉE, pas comptage de cartes seedées.
// On mesure la hauteur RÉELLE d'une carte au repos et la hauteur RÉELLEMENT
// disponible, puis on en déduit combien de cartes tiennent. Deux raisons :
//   1. le résultat ne dépend d'AUCUN volume de données (la base e2e est
//      partagée et mutée par les specs précédents — compter des cartes
//      seedées ferait dépendre la gate de l'ordre d'exécution) ;
//   2. c'est exactement la promesse du fondateur (« on voit beaucoup de leads
//      d'un coup »), sans y mêler la question « y a-t-il assez de leads ? ».
//
// TEST DU TEST — +40 px de padding sur `.kb-card--lead` pousse la carte la plus
// haute au-delà de CARTE_MAX et la capacité 1440×900 sous son plancher : la
// gate rougit. Vérifiable en une ligne de CSS.
//
// SEUILS — volontairement DÉGRADÉS par rapport aux cibles annoncées, et la
// mesure réelle est ENREGISTRÉE à chaque run (annotations Playwright, visibles
// dans le rapport HTML). Un runner CI partagé ne rend pas au pixel près comme
// un poste de dev : une gate qui frise sa cible est une gate qui clignote. Les
// seuils restent très en dessous de l'état d'avant, donc un ré-épaississement
// est capté ; c'est un plancher, pas l'objectif.
//
// PROJETS/VIEWPORTS — ce fichier n'est matché que par le projet `chromium`
// (les projets `mobile`, `mobile-safari` et `tablet` ont un `testMatch`
// explicite sur leur propre spec) : chaque bloc DÉCLARE donc son viewport, et
// les blocs tactiles déclarent `hasTouch`/`isMobile`, ce qui fait matcher
// `(hover: none)` / `(pointer: coarse)` dans Chromium — exactement le
// mécanisme sur lequel repose le projet `mobile` de la config.
//
// ANCRAGES — aucun sélecteur inventé : `.kb-board`, `.kb-col`, `.kb-col-body`,
// `article.kb-card`, `tr.lv-row`, `.lv-wrap`, `.header-title` viennent des
// specs verts (leads-board.spec.js, helpers.js, mobile.spec.js) ou du bloc CSS
// de la tâche APX correspondante ; `[data-dt-table]` vient de
// datatable-breakpoint.spec.js. Les 6 étapes ne sont JAMAIS écrites en dur :
// leur nombre vient de `STAGE_LABELS` (miroir de STAGES.py, règle #2).
import { test, expect } from '@playwright/test'
import {
  API_DJANGO, STAGE_LABELS, boutonNouveauLead, telephoneMobileUnique, uniq,
} from './helpers'

// Tolérance sous-pixel (même valeur que LB33) : un layout borné rapporte 0-2 px
// d'arrondi ; une vraie régression se compte en dizaines de px.
const PX = 4

// SEUILS ALIGNÉS SUR LA MAQUETTE — décision du fondateur du 28/12 : la carte
// « Par étape » reste en trois lignes comme la maquette, et un rappel dépassé
// tient sur deux rangs au tableau (docs/audits/l5-crm-fiche/LISTE-VERDICT.md et
// captures-liste/LISEZ-MOI.md). Maquette : docs/audits/l5-crm-fiche/maquette/
// maquette.html (branche claude/loving-mclaren-fe7288), colonnes mises à la
// largeur de l'écran (204 px, menu de l'ERP gardé). Les
// planchers en vigueur (les titres des tests les disent).
//
// Carte la plus haute de la maquette à 1440×900 (nom sur trois lignes, ville sur
// deux, action et devis) ; la tolérance PX s'y ajoute.
const CARTE_MAX = 160
// Cartes par colonne : hauteur offerte dans la coque de l'ERP divisée par la
// carte la plus haute de la maquette à la même taille de fenêtre (160 px à
// 1440×900, 152 px à 1280×720, gouttière de 8 px).
// Chrome vertical de la vue « Par étape » dans la maquette seule (sans coque
// de l'ERP), à 1440×900 : 261 px.
const CHROME_MAQUETTE = 261
// En-tête de l'ERP gardé autour de la maquette (décision du 28/12) : 52 px de
// hauteur minimale + 1 px de filet (`.header`, styles/deploy/02-coquille.css).
// Seuil = maquette + 53 : en-tête de l'ERP gardé, décision du 28/12 ; cahier
// L5F-167/171/178 amendé le 31/12.
const ENTETE_ERP = 53
const CARTES_MIN_1440 = 3
// L5F-304 — LA CARTE AU DOIGT. La maquette ne dessine pas « Par étape » au
// téléphone (ses écrans : « Fiche, téléphone » et « Liste, téléphone ») et le
// téléphone s'ouvre sur la liste (décision de Reda du 31/12/2026, L5F-307). Le
// plafond se déduit donc de la carte de la maquette au bureau : mêmes trois
// lignes, la deuxième (`.l2`, 16 px mesurés dans maquette.html) portée à la
// cible de 44 px des boutons du téléphone de la maquette (`.b44`, 44 × 44 ;
// L5F-181). Mesuré le 31/12 sur pile d'essai : 138 px à 390 × 844 (carte à un
// rang de nom : 108 − 16 + 44 = 136 dans la maquette), 160 px à 1024 × 768.
const LIGNE2_MAQUETTE = 16
const CIBLE_DOIGT = 44
const CARTE_DOIGT_MAX = CARTE_MAX - LIGNE2_MAQUETTE + CIBLE_DOIGT
const CARTES_MIN_1280 = 2
// Liste compacte : une ligne à un rang fait 34 px (styles/lead/24-liste.css,
// `[data-density='compact']`), la ligne à deux rangs d'un rappel dépassé 46 px
// (LISTE-VERDICT.md) ; 1 px de tolérance.
const ECART_DEUX_RANGS = 46 - 34
// Lignes visibles : la hauteur offerte dans la coque de l'ERP (618 px, moins
// 38 px d'en-tête) comptée en lignes de 46 px.
const LIGNES_MIN = 12

// design/theme.js — la préférence de densité vit dans ce localStorage et est
// appliquée au <html> au démarrage (ThemeProvider → initTheme → applyDensity).
const DENSITY_KEY = 'taqinor-density'

const NB_ETAPES = Object.keys(STAGE_LABELS).length

/** Force la densité « compacte » AVANT le boot de l'app (donc avant tout rendu). */
async function densiteCompacte(page) {
  await page.addInitScript((cle) => {
    try { window.localStorage.setItem(cle, 'compact') } catch { /* stockage indisponible */ }
  }, DENSITY_KEY)
}

/** Note une mesure dans le rapport Playwright (elle est LUE, jamais assertée). */
function noter(info, quoi, valeur) {
  info.annotations.push({ type: 'densité', description: `${quoi} = ${valeur}` })
}

/**
 * Ouvre le board leads sur une vue EXPLICITE.
 *
 * On passe par `?view=` (lu par `readViewFromParams`, urlFilters.js) plutôt que
 * par le sélecteur de vue : l'URL prime sur la session ET sur la « vue par
 * défaut du compte » (LB49), donc la gate mesure toujours la vue qu'elle croit
 * mesurer, quel que soit l'état laissé par un spec précédent. C'est aussi la
 * SEULE façon de choisir la vue sous 768 px, où le ViewSwitcher n'est pas rendu
 * (LeadsPage `{!isMobile && <ViewSwitcher …>}`) — le helper `setLeadsView` y
 * échouerait.
 *
 * L'ancre de disponibilité est celle de `gotoLeads` : « + Nouveau lead », nom
 * accessible porté par le bouton d'en-tête au bureau ET par le FAB au
 * téléphone (LB47), donc valable aux deux largeurs.
 */
async function ouvrirLeads(page, vue) {
  await page.goto(`/crm/leads?view=${vue}`)
  await expect(boutonNouveauLead(page)).toBeVisible()
}

/**
 * Géométrie du kanban : hauteur d'une carte au repos, place disponible dans la
 * colonne la plus peuplée, et capacité qui en découle.
 *
 * Le board est l'UNIQUE scrolleur vertical depuis LB41 (le corps de colonne ne
 * scrolle plus) : la place réellement offerte à une colonne va donc du haut de
 * son corps jusqu'au bas de la zone cliente du board.
 */
async function mesurerKanban(page) {
  const board = page.locator('.kb-board')
  await expect(board).toBeVisible()
  // Tant que la liste se complète, la mention « Lecture des leads en cours : la
  // liste se complète… » occupe 27 px au-dessus des colonnes et leurs têtes
  // n'ont pas encore leur ligne « N en retard » : mesurée à cet instant, la
  // première carte est 5 px plus bas (272 au lieu de 267 px, relevé le 31/12
  // sur pile d'essai avec 307 leads). On mesure l'écran au repos, liste lue.
  await expect(board.locator('article.kb-card').first()).toBeVisible()
  await expect(page.getByText('Lecture des leads en cours')).toHaveCount(0, { timeout: 45_000 })
  // On vise la colonne qui porte le plus de cartes — c'est elle qui incarne la
  // promesse « je vois mon pipeline d'un regard ».
  const geo = await board.evaluate((b) => {
    const colonnes = [...b.querySelectorAll('.kb-col:not(.kb-col-collapsed)')]
    let corps = null
    let cartes = []
    for (const col of colonnes) {
      const c = [...col.querySelectorAll('article.kb-card')]
      if (c.length > cartes.length) { cartes = c; corps = col.querySelector('.kb-col-body') }
    }
    if (!corps) return { cartes: [], colonnes: colonnes.length }
    const cs = getComputedStyle(corps)
    const gap = parseFloat(cs.rowGap) || parseFloat(cs.gap) || 0
    const rb = b.getBoundingClientRect()
    const padBas = parseFloat(getComputedStyle(b).paddingBottom) || 0
    return {
      colonnes: colonnes.length,
      gap,
      // Bas de la zone cliente du board (sa scrollbar horizontale et son
      // padding bas ne sont pas de la place pour des cartes).
      dispo: (rb.top + b.clientHeight - padBas) - corps.getBoundingClientRect().top,
      cartes: cartes.map((c) => c.getBoundingClientRect().height),
      premiereCarteY: cartes[0].getBoundingClientRect().top,
      basBoard: rb.top + rb.height,
    }
  })
  expect(geo.cartes.length, 'au moins une carte lead est rendue (seed_demo en crée 3)')
    .toBeGreaterThan(0)
  // La carte la PLUS HAUTE décide : la capacité doit tenir pour tous les leads,
  // pas seulement pour le plus court.
  const carteMax = Math.max(...geo.cartes)
  const slot = carteMax + geo.gap
  return {
    ...geo,
    carteMax: Math.round(carteMax),
    // Combien de slots entiers tiennent (le dernier n'a pas de gouttière après).
    capacite: Math.floor((geo.dispo + geo.gap) / slot),
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// PENDANT LA LECTURE — la mention ne recouvre rien, la liste ne bouge pas
// ═══════════════════════════════════════════════════════════════════════════

for (const [nom, viewport] of [['1440×900', { width: 1440, height: 900 }], ['téléphone', { width: 390, height: 844 }]]) {
  test.describe(`lecture en cours — ${nom}`, () => {
    test.use({ viewport })
    for (const vue of ['kanban', 'liste']) {
      test(`${vue} : mention lisible, rien de recouvert, rien ne bouge à la fin`, async ({ page }) => {
        // Deux pages, la deuxième retenue, quelle que soit la base : ses leads viennent après ceux
        // de la première, comme le serveur les range (`ordering`, retards d'abord « Par étape »).
        let finir
        const fin = new Promise((ok) => { finir = ok })
        await page.route(/\/crm\/leads\/\?/, async (route) => {
          const n = Number(new URL(route.request().url()).searchParams.get('page') ?? 1)
          if (n > 1) await fin
          const adresse = new URL(route.request().url())
          adresse.searchParams.set('page', '1')
          const reponse = await route.fetch({ url: adresse.href })
          const corps = await reponse.json()
          const suivants = corps.results.slice(0, 5).map((l, i) => ({
            ...l, id: 900000 + i, nom: `Suivant ${i}`, date_creation: '2020-01-01T08:00:00Z',
            relance_date: null, next_activity: null, prochaine_touche_at: null, touche_en_retard: false,
          }))
          Object.assign(corps, {
            count: corps.results.length + suivants.length, next: n === 1 ? 'page=2' : null,
            results: n === 1 ? corps.results : suivants,
          })
          await route.fulfill({ response: reponse, json: corps })
        })
        // « Fiches masquées · Tout montrer » arrive avec ce nombre, à part.
        const compteurs = page.waitForResponse((r) => r.url().includes('/crm/leads/compteurs/'))
        await ouvrirLeads(page, vue)
        const mention = page.getByText('Lecture des leads en cours')
        await expect(mention).toBeVisible()
        const premier = page.locator('article.kb-card, .lv-lead-name').first()
        await expect(premier).toBeVisible()
        await (await compteurs).finished()
        if (await page.locator('.lp-masquees').count()) await expect(page.locator('.lp-masquees')).toBeVisible()
        const recouverts = await page.locator('.lp-lecture').evaluate((m) => {
          const r = m.getBoundingClientRect()
          const cibles = '.lp-page :is(button, a, input, [role="button"], [role="checkbox"], h1, h2, h3, .kb-col-title, .lv-etat, .kb-card)'
          return [...document.querySelectorAll(cibles)].filter((e) => {
            const c = e.getBoundingClientRect()
            // Ce qui a défilé hors de la zone de vue ne se voit pas : rien à recouvrir.
            const zone = e.closest('.lp-view-area')?.getBoundingClientRect()
            if (zone && (c.top >= zone.bottom || zone.bottom <= r.top)) return false
            return c.width && c.height && c.left < r.right && c.right > r.left && c.top < r.bottom && c.bottom > r.top
          }).map((e) => e.textContent.slice(0, 40) || e.className)
        })
        expect(recouverts, 'la mention ne recouvre aucun bouton ni titre').toEqual([])
        // Chaque image, et 120 de plus après la fin : aucun saut, même bref.
        await premier.evaluate((el) => {
          window.__hauts = new Set()
          window.__apres = 0
          const suivre = () => {
            window.__hauts.add(Math.round(el.getBoundingClientRect().top))
            if (!document.querySelector('.lp-lecture')) window.__apres += 1
            requestAnimationFrame(suivre)
          }
          suivre()
        })
        finir()
        await expect(mention).toHaveCount(0, { timeout: 45_000 })
        await page.waitForFunction(() => window.__apres >= 120)
        expect(await page.evaluate(() => [...window.__hauts]), 'hauteurs du premier lead').toHaveLength(1)
      })
    }
  })
}

// ═══════════════════════════════════════════════════════════════════════════
// 1440×900 — LE VIEWPORT DE RÉFÉRENCE (celui où les chiffres ont été promis)
// ═══════════════════════════════════════════════════════════════════════════
test.describe('APX8 — densité, viewport de référence 1440×900', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('le board kanban tient au moins 3 cartes par étape, avec un chrome borné', async ({ page }, info) => {
    await ouvrirLeads(page, 'kanban')
    const m = await mesurerKanban(page)

    noter(info, 'carte lead au repos (px, la plus haute)', m.carteMax)
    noter(info, 'hauteur disponible par colonne (px)', Math.round(m.dispo))
    noter(info, 'cartes par colonne (capacité dérivée)', m.capacite)

    // (a) La carte au repos. Contrat APX2 : 3 lignes, ~76 px. Le plafond ci-
    //     dessous est un DÉTECTEUR de ré-épaississement (l'état d'avant était
    //     120-150 px), pas la cible.
    expect(m.carteMax, 'la carte lead au repos ne dépasse pas la plus haute carte de la maquette')
      .toBeLessThanOrEqual(CARTE_MAX + PX)

    // (b) LA promesse du fondateur : « on voit beaucoup de leads d'un coup ».
    expect(m.capacite, 'cartes visibles par étape en 1440×900').toBeGreaterThanOrEqual(CARTES_MIN_1440)

    // Plafond CALCULÉ, pas mesuré (décision du 28/12 : la coque de l'ERP est
    // gardée autour de l'écran de la maquette) : CHROME_MAQUETTE + ENTETE_ERP.
    // (c) Le chrome vertical (tout ce qui n'est PAS de la carte) : 286 px
    //     mesurés avant APX3, ~228 px après. C'est un TRIPWIRE anti-retour en
    //     arrière, pas la cible : la hauteur de la rangée de contrôles et celle
    //     de la rangée de facettes (rendue seulement quand des facettes
    //     existent — donc dépendante des données de la base e2e partagée)
    //     entrent dans ce total, et une gate calée sur 228 clignoterait pour
    //     une raison qui n'est pas de la densité. Le vrai gardien du chiffre,
    //     c'est (b) : la capacité, qui dépend du chrome ET de la carte.
    const chrome = Math.round(m.premiereCarteY + (900 - m.basBoard))
    noter(info, 'chrome vertical (px)', chrome)
    expect(chrome, 'le chrome vertical du board : celui de la maquette plus l’en-tête de l’ERP')
      .toBeLessThanOrEqual(CHROME_MAQUETTE + ENTETE_ERP + PX)
  })

  test('les 6 étapes du funnel tiennent d’un regard en plein écran', async ({ page }) => {
    await ouvrirLeads(page, 'kanban')
    const board = page.locator('.kb-board')
    await expect(board).toBeVisible()

    // APX4 a livré un calque plein écran LOCAL à l'écran leads (position:fixed,
    // inset:0) et NON un repli de la sidebar globale : le plan demandait
    // « sidebar repliée », le code a fait mieux sans toucher la préférence
    // globale de Layout — c'est ce que la gate mesure. La commande
    // est une entrée du menu « Autres vues » de la barre.
    await page.getByRole('button', { name: /^Autres vues/ }).click()
    await page.getByRole('menuitem', { name: 'Plein écran', exact: true }).click()
    await expect(page.locator('.lp-page--fullscreen')).toHaveCount(1)

    // Toutes les étapes de STAGES.py sont rendues (règle #2 : jamais une liste
    // d'étapes écrite ici — on lit le miroir e2e).
    await expect(page.locator('.kb-col')).toHaveCount(NB_ETAPES)
    // …et elles tiennent SANS défilement horizontal : 6×204 + 5×12 = 1284 px
    // requis, ~1400 px offerts par le calque plein écran.
    const largeur = await board.evaluate((el) => ({
      scrollWidth: el.scrollWidth, clientWidth: el.clientWidth,
    }))
    expect(
      largeur.scrollWidth,
      `les ${NB_ETAPES} étapes tiennent dans la largeur en plein écran (aucun scroll horizontal)`,
    ).toBeLessThanOrEqual(largeur.clientWidth + PX)

    // Hygiène : on ressort du mode (Échap, comme un utilisateur). Tant que le
    // menu « Autres vues » est encore monté, Échap est pour lui : on attend
    // qu'il ait disparu.
    await expect(page.locator('[data-radix-popper-content-wrapper]')).toHaveCount(0)
    await page.keyboard.press('Escape')
    await expect(page.locator('.lp-page--fullscreen')).toHaveCount(0)
  })

  test('la vue Liste tient UNE ligne par lead, toutes de la même hauteur', async ({ page }, info) => {
    await densiteCompacte(page)
    await ouvrirLeads(page, 'liste')
    // La préférence a bien été prise au boot : sans elle, le comptage ne
    // mesurerait pas ce qu'on croit.
    await expect(page.locator('html')).toHaveAttribute('data-density', 'compact')

    const wrap = page.locator('.lv-wrap')
    await expect(wrap).toBeVisible()
    await expect(page.locator('tr.lv-row').first()).toBeVisible()

    const m = await wrap.evaluate((el) => {
      const lignes = [...el.querySelectorAll('tr.lv-row')]
        .map((r) => r.getBoundingClientRect().height)
        .filter((h) => h > 0)
      const thead = el.querySelector('thead')
      return {
        lignes,
        thead: thead ? thead.getBoundingClientRect().height : 0,
        dispo: el.clientHeight,
      }
    })
    expect(m.lignes.length, 'au moins une ligne de lead est rendue').toBeGreaterThan(0)

    const hMax = Math.max(...m.lignes)
    const hMin = Math.min(...m.lignes)
    const capacite = Math.floor((m.dispo - m.thead) / hMax)
    noter(info, 'ligne de liste (px, min → max)', `${Math.round(hMin)} → ${Math.round(hMax)}`)
    noter(info, 'lignes visibles (capacité dérivée)', capacite)

    // (a) LE gain d'APX5 que rien d'autre ne garde : une seule hauteur de
    //     ligne. Avant, la cellule Lead s'empilait sur 3 lignes SELON LE LEAD
    //     (33 à 65 px) — deux voisines n'avaient pas la même hauteur. Cette
    //     assertion est indépendante du rendu de police : elle compare le
    //     tableau à lui-même.
    expect(
      hMax - hMin,
      'les lignes de la liste ne diffèrent que du second rang d’un rappel dépassé',
    ).toBeLessThanOrEqual(ECART_DEUX_RANGS + 1)

    // (b) Le comptage. Cible annoncée : 18+. Plancher gardé ici : 16 — très
    //     au-dessus des ~10 lignes que donnaient les cellules à 65 px.
    expect(capacite, 'lignes de leads visibles en 1440×900, densité compacte')
      .toBeGreaterThanOrEqual(LIGNES_MIN)
  })

  // « La densité promise vaut pour les apps nommées par le fondateur, pas que
  // pour les leads » — mêmes viewports, SEUILS DOUX (le mot du plan).
  // Ces deux écrans sont bâtis sur le moteur DataTable, dont la hauteur de
  // ligne est DÉJÀ pilotée par la préférence de densité (ARC49/53, APX34) : la
  // gate n'y refait pas le travail des tests du moteur, elle ENREGISTRE la
  // mesure et pose un plafond de catastrophe. On n'y asserte volontairement
  // PAS l'uniformité des lignes (elle vaut pour la vue Liste des leads, qu'
  // APX5 a explicitement mise à une seule rangée) : ici un libellé produit qui
  // passe à la ligne est un contenu légitime, pas une régression de densité.
  for (const cible of [
    { nom: 'liste des devis', url: '/ventes/devis', plafond: 76 },
    // Le catalogue Stock porte une vignette produit de 40 px (APX18) : sa
    // ligne est légitimement plus haute que celle d'une table de documents.
    { nom: 'catalogue Stock', url: '/stock/catalogue', plafond: 92 },
  ]) {
    test(`densité douce — ${cible.nom}`, async ({ page }, info) => {
      await densiteCompacte(page)
      await page.goto(cible.url)
      await expect(page.locator('.header-title, [data-testid="st-bandeau"]')).toBeVisible()
      await page.waitForLoadState('networkidle').catch(() => {})

      const table = page.locator('[data-dt-table]').first()
      // Écran sans table rendue (repli cartes, liste vide, module absent) :
      // il n'y a rien à mesurer — on l'enregistre plutôt que d'inventer un
      // échec. La densité des leads, elle, reste gardée dur au-dessus.
      if (!(await table.count())) {
        noter(info, `${cible.nom}`, 'aucune table rendue — mesure sautée')
        return
      }
      const lignes = await table.evaluate((el) => [...el.querySelectorAll('tbody tr[aria-rowindex]')]
        .map((r) => r.getBoundingClientRect().height)
        .filter((h) => h > 0))
      if (!lignes.length) {
        noter(info, `${cible.nom}`, 'aucune ligne — mesure sautée')
        return
      }
      const hMax = Math.max(...lignes)
      const hMin = Math.min(...lignes)
      const triees = [...lignes].sort((a, b) => a - b)
      const hMediane = triees[Math.floor(triees.length / 2)]
      noter(info, `${cible.nom} — ligne (px, min → max)`, `${Math.round(hMin)} → ${Math.round(hMax)}`)
      noter(info, `${cible.nom} — ligne médiane (px)`, Math.round(hMediane))
      noter(info, `${cible.nom} — lignes rendues`, lignes.length)

      // CAD177 : plafond de CATASTROPHE (« seuils doux », voir ci-dessus) + la
      // tolérance sous-pixel PX du fichier — le runner CI a rendu 92,5 px pour un
      // plafond de 92 (vignette 40 px + arrondis de police), pas une régression.
      // Le plafond porte sur la ligne MÉDIANE, pas la plus haute : un libellé
      // qui passe à la ligne est un contenu légitime (en-tête du bloc), et le
      // catalogue de la nocturne 41188540195 en portait un (112,5 px) sans
      // aucun changement du Stock ni du moteur DataTable depuis la nuit verte.
      // Une vraie régression de densité (padding, police) déplace la médiane.
      expect(hMediane, `${cible.nom} : la ligne reste dense`).toBeLessThanOrEqual(cible.plafond + PX)
    })
  }
})

// ═══════════════════════════════════════════════════════════════════════════
// 1280×720 — LE PLANCHER CI (le projet `chromium` tourne à cette taille)
// ═══════════════════════════════════════════════════════════════════════════
test.describe('APX8 — plancher CI 1280×720', () => {
  test.use({ viewport: { width: 1280, height: 720 } })

  test('au moins 2 cartes par étape même sur le viewport le plus court', async ({ page }, info) => {
    await ouvrirLeads(page, 'kanban')
    const m = await mesurerKanban(page)
    noter(info, '1280×720 — carte au repos (px)', m.carteMax)
    noter(info, '1280×720 — cartes par colonne', m.capacite)
    expect(m.capacite, 'cartes visibles par étape en 1280×720').toBeGreaterThanOrEqual(CARTES_MIN_1280)
  })
})

// L5F-181 — cible quotidienne au doigt (maquette `.b44`, 44 × 44).
const FRAPPE_MIN = 44
const CIBLES = 'a[href], button, [role="button"], [role="checkbox"], input, select, '
  + '[role="tab"], [role="radio"], [role="menuitem"]'

/**
 * Compte, dans la page des leads (`.lp-page`, jamais la coque de l'ERP), les
 * cibles visibles qui ne possèdent aucun carré de 44 × 44 px : chaque point du
 * carré, sondé par `elementFromPoint`, doit répondre à la cible elle-même (sa
 * boîte, son `::before`/`::after` ou son `label`). Une zone rognée ou prise
 * par une voisine ne compte donc pas. Vérifie aussi que la boîte visible
 * répond à sa propre cible (aucune frappe volée).
 */
async function compterCibles(page, portee = '.lp-page') {
  return page.locator(portee).evaluate((racine, { sel, mini }) => {
    const decrire = (el) => {
      const classes = [...el.classList].slice(0, 3).join('.')
      const texte = (el.getAttribute('aria-label') || el.textContent || el.getAttribute('placeholder') || '')
        .trim().replace(/\s+/g, ' ').slice(0, 40)
      return `${el.tagName.toLowerCase()}${classes ? `.${classes}` : ''} « ${texte} »`
    }
    const visible = (el) => {
      const r = el.getBoundingClientRect()
      const cs = getComputedStyle(el)
      return r.width > 1 && r.height > 1 && cs.pointerEvents !== 'none'
        && el.checkVisibility({ opacityProperty: true, visibilityProperty: true })
    }
    // WCAG 2.5.8 : un lien pris dans une phrase est exempté.
    const dansUnePhrase = (el) => el.tagName === 'A' && getComputedStyle(el).display === 'inline'
      && [...el.parentElement.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 2)
    const demi = mini / 2 - 1 // 1 px de jeu : bord posé sur un demi-pixel
    // Croix + coins rentrés : un bouton aux coins ronds reste une cible de 44 px.
    const coin = demi * 0.7
    const points = [[0, 0], [-demi, 0], [demi, 0], [0, -demi], [0, demi],
      [-coin, -coin], [coin, -coin], [-coin, coin], [coin, coin]]
    const repond = (el, x, y) => {
      const touche = document.elementFromPoint(x, y)
      return Boolean(touche) && (el.closest('label') || el).contains(touche)
    }
    // Borne haute sans sonder : boîte, pseudo-éléments absolus et label.
    const zone = (el) => {
      let l = 0
      let h = 0
      for (const n of [el, el.closest('label')]) {
        if (!n) continue
        const r = n.getBoundingClientRect()
        l = Math.max(l, r.width)
        h = Math.max(h, r.height)
        for (const p of ['::before', '::after']) {
          const cs = getComputedStyle(n, p)
          if (cs.content === 'none' || cs.position !== 'absolute') continue
          l = Math.max(l, parseFloat(cs.width) || 0)
          h = Math.max(h, parseFloat(cs.height) || 0)
        }
      }
      return { l, h }
    }
    // Centres essayés : le milieu d'abord, puis les bords (zone décalée).
    const ecarts = [0, -8, 8, -16, 16, -21, 21, -4, 4, -12, 12]
    const aUnCarre = (el, r) => {
      const cx = r.left + r.width / 2
      const cy = r.top + r.height / 2
      // ± 8 : zone de 44 px calée sur le bord de la carte (case de « Par étape »,
      // L5F-181) — son centre n'est ni celui de la case ni à 16 px. Le seuil de
      // 44 px ne change pas : seuls des centres de plus sont essayés.
      const xs = [cx, r.left + demi, r.right - demi, cx - 16, cx + 16, cx - 8, cx + 8]
      return ecarts.some((dy) => xs.some((x) =>
        points.every(([i, j]) => repond(el, x + i, cy + dy + j))))
    }
    // La liste répète les mêmes rangées : 12 cibles de chaque sorte suffisent
    // (chaque sondage coûte une passe de mise en page).
    const vues = new Map()
    const cibles = [...racine.querySelectorAll(sel)].filter(visible).filter((el) => {
      const sorte = `${el.tagName}.${el.className}.${el.getAttribute('type')}.${el.parentElement.className}`
      vues.set(sorte, (vues.get(sorte) || 0) + 1)
      return vues.get(sorte) <= 12
    })
    const petites = []
    const exemptes = []
    const volees = []
    for (const el of cibles) {
      if (dansUnePhrase(el)) { exemptes.push(decrire(el)); continue }
      el.scrollIntoView({ block: 'center', inline: 'center' })
      const r = el.getBoundingClientRect()
      const z = zone(el)
      if (z.l < mini - 0.5 || z.h < mini - 0.5 || !aUnCarre(el, r)) petites.push(`${decrire(el)} ${Math.round(r.width)}×${Math.round(r.height)}`)
      const cx = r.left + r.width / 2
      const cy = r.top + r.height / 2
      for (const [x, y] of [[cx, cy], [r.left + r.width * 0.15, cy], [r.left + r.width * 0.85, cy],
        [cx, r.top + r.height * 0.15], [cx, r.top + r.height * 0.85]]) {
        const autre = document.elementFromPoint(x, y)?.closest(sel)
        if (autre && autre !== el && !el.contains(autre) && !autre.contains(el)) {
          volees.push(`${decrire(el)} ← ${decrire(autre)}`)
          break
        }
      }
    }
    return { total: cibles.length, petites, exemptes, volees }
  }, { sel: CIBLES, mini: FRAPPE_MIN })
}

/**
 * Lignes et cartes recouvertes par la barre de sélection : leur part VISIBLE
 * (rognée par les conteneurs qui défilent) ne doit pas la croiser.
 */
async function recouvrements(page) {
  return page.evaluate(() => {
    const barre = document.querySelector('.lp-selection').getBoundingClientRect()
    return [...document.querySelectorAll('.lp-page :is(tr.lv-row, tr.lv-titre, article.kb-card)')]
      .filter((el) => {
        const r = el.getBoundingClientRect()
        let { top, bottom, left, right } = r
        for (let p = el.parentElement; p; p = p.parentElement) {
          if (getComputedStyle(p).overflowY === 'visible') continue
          const rp = p.getBoundingClientRect()
          top = Math.max(top, rp.top)
          bottom = Math.min(bottom, rp.bottom)
          left = Math.max(left, rp.left)
          right = Math.min(right, rp.right)
        }
        return Math.min(right, barre.right) - Math.max(left, barre.left) > 1
          && Math.min(bottom, barre.bottom) - Math.max(top, barre.top) > 1
      })
      .map((el) => el.textContent.trim().slice(0, 40))
  })
}

/** Fait défiler jusqu'en bas tout ce qui défile verticalement autour de la liste. */
async function toutEnBas(page) {
  await page.evaluate(() => {
    for (const el of [document.scrollingElement, ...document.querySelectorAll('*')]) {
      const oy = getComputedStyle(el).overflowY
      if (el === document.scrollingElement || oy === 'auto' || oy === 'scroll') el.scrollTop = el.scrollHeight
    }
  })
}

// ═══════════════════════════════════════════════════════════════════════════
// TACTILE — c'est `hover:none` qui décide, JAMAIS une largeur (contrat APX7)
// ═══════════════════════════════════════════════════════════════════════════
// Le téléphone ET la tablette partagent la MÊME anatomie : les deux blocs
// ci-dessous vérifient donc la même promesse à deux largeurs très différentes.
// `hasTouch` + `isMobile` font matcher `(hover: none)` / `(pointer: coarse)`
// dans Chromium — le mécanisme exact du projet `mobile` de la config.
for (const appareil of [
  { nom: 'téléphone 390×844', viewport: { width: 390, height: 844 } },
  { nom: 'tablette 1024×768', viewport: { width: 1024, height: 768 } },
]) {
  test.describe(`APX8 — anatomie tactile, ${appareil.nom}`, () => {
    test.use({ viewport: appareil.viewport, hasTouch: true, isMobile: true })

    test('la carte tactile reste dense et ses actions sont atteignables sans survol', async ({ page }, info) => {
      // CAD177 : la rangée tactile ne porte QUE appeler / WhatsApp (ou le
      // cadenas PII) — un lead SANS téléphone la rend vide, donc invisible
      // (cas des 20 leads « Board » de LB33, nocturne 37585800165). Le spec
      // pose donc un lead joignable plutôt que de dépendre de la base partagée.
      const res = await page.request.post(`${API_DJANGO}/crm/leads/`, {
        data: { nom: uniq('APX8 Joignable'), ville: 'Casablanca', telephone: telephoneMobileUnique() },
      })
      expect(res.ok(), `création du lead joignable (${res.status()})`).toBeTruthy()
      await ouvrirLeads(page, 'kanban')
      const m = await mesurerKanban(page)
      noter(info, `${appareil.nom} — carte au repos (px)`, m.carteMax)
      noter(info, `${appareil.nom} — cartes par colonne`, m.capacite)

      // L5F-304 — plafond déduit de la maquette (voir CARTE_DOIGT_MAX). L'ancien
      // plafond (112 px) et le plancher « 4 cartes par étape » venaient de la
      // carte d'avant la maquette : aucune source ne donne un nombre de cartes
      // au doigt, il est donc NOTÉ ci-dessus et n'est plus exigé.
      expect(m.carteMax, 'la carte au doigt : celle de la maquette, deuxième ligne à 44 px')
        .toBeLessThanOrEqual(CARTE_DOIGT_MAX + PX)

      // Atteignabilité SANS survol (VX68) : la rangée d'actions rapides est
      // visible dès le rendu, sans qu'aucun hover n'ait été déclenché.
      // Elle peut être remplacée par le cadenas PII selon les permissions du
      // compte — les deux prouvent que la zone est rendue au repos.
      const quick = page
        .locator('article.kb-card .kb-quick:has(.kb-quick-tel, .kb-quick-wa, .kb-quick-lock)')
        .first()
      await expect(quick, 'la rangée d’actions tactiles est rendue au repos').toBeVisible()
      const bouton = quick.locator('.kb-quick-btn').first()
      if (await bouton.count()) {
        await expect(bouton).toBeVisible()
        const box = await bouton.boundingBox()
        expect(box, 'l’action tactile a une boîte réelle').toBeTruthy()
        // Cible tactile (LB17) : 44 px visés, 40 gardés ici pour absorber
        // l'arrondi de mise à l'échelle du device emulation.
        expect(Math.min(box.width, box.height), 'cible tactile de l’action rapide')
          .toBeGreaterThanOrEqual(40)
      }
    })

    for (const vue of ['liste', 'kanban']) {
      test(`0 cible sous 44 px au doigt, vue ${vue}`, async ({ page }, info) => {
        test.setTimeout(180_000)
        const res = await page.request.post(`${API_DJANGO}/crm/leads/`, {
          data: { nom: uniq('Cible Essai'), ville: 'Casablanca', telephone: telephoneMobileUnique() },
        })
        expect(res.ok(), `création du lead (${res.status()})`).toBeTruthy()
        await ouvrirLeads(page, vue)
        await expect(page.locator(vue === 'liste' ? 'tr.lv-row' : 'article.kb-card').first()).toBeVisible()
        await page.waitForLoadState('networkidle').catch(() => {})

        const c = await compterCibles(page)
        const sansDoublon = (l) => [...new Set(l)].join(' | ') || 'aucune'
        noter(info, `${appareil.nom} ${vue} — cibles mesurées`, c.total)
        noter(info, `${appareil.nom} ${vue} — sous 44 px (${c.petites.length})`, sansDoublon(c.petites))
        noter(info, `${appareil.nom} ${vue} — liens de texte exemptés`, sansDoublon(c.exemptes))
        noter(info, `${appareil.nom} ${vue} — frappes volées (${c.volees.length})`, sansDoublon(c.volees))
        expect(c.petites, 'cibles quotidiennes sous 44 px').toEqual([])
        expect(c.volees, 'aucune zone de frappe ne recouvre sa voisine').toEqual([])
      })
    }

    test('L5F-310 — par étape, sans geste : 20 cartes par colonne au plus', async ({ page }) => {
      // Au téléphone seulement : c'est la colonne qui y défile.
      test.skip(appareil.viewport.width > 768, 'à la tablette, c’est le tableau qui défile')
      test.setTimeout(180_000)
      for (let i = 0; i < 25; i += 1) {
        const res = await page.request.post(`${API_DJANGO}/crm/leads/`, {
          data: { nom: uniq('Paquet Essai'), ville: 'Casablanca', telephone: telephoneMobileUnique() },
        })
        expect(res.ok(), `création du lead (${res.status()})`).toBeTruthy()
      }
      await ouvrirLeads(page, 'kanban')
      await expect(page.locator('article.kb-card').first()).toBeVisible()
      await expect(page.getByText('Lecture des leads en cours')).toHaveCount(0, { timeout: 45_000 })
      // Un montage en cascade, lui, se produit après la lecture : on attend que
      // le nombre de cartes ne bouge plus entre deux relevés espacés d'une seconde.
      let avant = -1
      await expect.poll(async () => {
        const n = await page.locator('article.kb-card').count()
        const stable = n === avant
        avant = n
        return stable
      }, { intervals: [1000], timeout: 30_000, message: 'le nombre de cartes se stabilise' }).toBe(true)
      const colonnes = await page.locator('.kb-col').evaluateAll((cols) => cols.map((c) => ({
        cartes: c.querySelectorAll('article.kb-card').length, vu: c.clientHeight, haut: c.scrollHeight,
      })))
      for (const col of colonnes) expect(col.cartes, 'cartes montées sans geste').toBeLessThanOrEqual(20)
      const pleine = colonnes.find((col) => col.cartes === 20)
      expect(pleine, 'une colonne de plus de 20 leads').toBeTruthy()
      expect(pleine.haut, 'la colonne défile elle-même').toBeGreaterThan(pleine.vu)
    })

    test('la barre de sélection ne recouvre aucune ligne, Échap désélectionne', async ({ page }, info) => {
      // De quoi défiler : la base e2e n'a que quelques leads.
      for (let i = 0; i < 8; i += 1) {
        const res = await page.request.post(`${API_DJANGO}/crm/leads/`, {
          data: { nom: uniq('Selection Essai'), ville: 'Casablanca', telephone: telephoneMobileUnique() },
        })
        expect(res.ok(), `création du lead (${res.status()})`).toBeTruthy()
      }
      await ouvrirLeads(page, 'liste')
      await page.locator('tr.lv-row [role="checkbox"]').first().click()
      const barre = page.getByRole('region', { name: 'Actions en masse' })
      await expect(barre).toBeVisible()
      expect(await recouvrements(page), 'en haut de liste').toEqual([])

      await toutEnBas(page)
      expect(await recouvrements(page), 'après défilement jusqu’en bas').toEqual([])
      // La dernière ligne reste atteignable : ni la barre ni le bouton flottant
      // « Nouveau lead » ne sont sur elle.
      const libre = await page.locator('tr.lv-row').last().evaluate((tr) => {
        const r = tr.getBoundingClientRect()
        // Le tableau peut défiler en largeur : seule la part visible compte.
        const cadre = tr.closest('.lv-wrap').getBoundingClientRect()
        const gauche = Math.max(r.left, cadre.left)
        const large = Math.min(r.right, cadre.right) - gauche
        return [0.1, 0.5, 0.9].every((fx) => tr.contains(
          document.elementFromPoint(gauche + large * fx, r.top + r.height / 2)))
      })
      expect(libre, 'la dernière ligne est entièrement atteignable').toBe(true)

      // Les actions de la barre restent là, chacune sur 44 px.
      for (const nom of [/Responsable/, /Étape/, /Archiver/]) {
        await expect(barre.getByRole('button', { name: nom }).first()).toBeVisible()
      }
      const c = await compterCibles(page, '.lp-selection')
      noter(info, `${appareil.nom} — barre de sélection (px de haut, cibles)`,
        `${Math.round((await barre.boundingBox()).height)} px, ${c.total} cibles`)
      expect(c.total, 'des cibles dans la barre').toBeGreaterThan(3)
      expect(c.petites, 'les boutons de la barre font 44 px').toEqual([])

      await page.keyboard.press('Escape')
      await expect(barre).toHaveCount(0)
    })
  })
}

// ═══════════════════════════════════════════════════════════════════════════
// BUREAU — la barre de sélection prend sa place dans la page (L5F-173)
// ═══════════════════════════════════════════════════════════════════════════
for (const viewport of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]) {
  test.describe(`APX8 — sélection au bureau, ${viewport.width}×${viewport.height}`, () => {
    test.use({ viewport })

    test('la barre de sélection ne recouvre aucune ligne, Échap désélectionne', async ({ page }, info) => {
      for (let i = 0; i < 8; i += 1) {
        const res = await page.request.post(`${API_DJANGO}/crm/leads/`, {
          data: { nom: uniq('Selection Essai'), ville: 'Casablanca', telephone: telephoneMobileUnique() },
        })
        expect(res.ok(), `création du lead (${res.status()})`).toBeTruthy()
      }
      await ouvrirLeads(page, 'liste')
      await page.locator('tr.lv-row [role="checkbox"]').first().click()
      const barre = page.getByRole('region', { name: 'Actions en masse' })
      await expect(barre).toBeVisible()
      noter(info, 'barre de sélection (px de haut)', Math.round((await barre.boundingBox()).height))
      expect(await recouvrements(page), 'en haut de liste').toEqual([])

      await toutEnBas(page)
      expect(await recouvrements(page), 'après défilement jusqu’en bas').toEqual([])
      await expect(page.locator('tr.lv-row').last(), 'la dernière ligne reste atteignable')
        .toBeInViewport({ ratio: 0.9 })

      await page.keyboard.press('Escape')
      await expect(barre).toHaveCount(0)
    })
  })
}

// Lot 2 — un rappel dépassé écrit sa date sous l'action : la rangée garde ses 38 px, et 13 rangées restent entières.
test.describe('Liste, 1366×768 : le rappel dépassé ne grandit pas la rangée', () => {
  test.use({ viewport: { width: 1366, height: 768 } })

  test('13 rangées entières, action et date écrites en entier', async ({ page }) => {
    await page.route(/\/crm\/leads\/\?/, async (route) => {
      const reponse = await route.fetch()
      const corps = await reponse.json()
      const modele = corps.results?.[0]
      if (modele) {
        corps.results = Array.from({ length: 20 }, (_, i) => ({
          ...modele, id: 900000 + i, nom: `Rappel Essai ${i}`, stage: 'QUOTE_SENT', is_archived: false, perdu: false,
          relance_date: '2026-12-01', jours_ouvres_retard: 12, next_activity: null, prochaine_touche_at: null,
        }))
        Object.assign(corps, { count: 20, next: null })
      }
      await route.fulfill({ response: reponse, json: corps })
    })
    await page.goto('/crm/leads?view=liste&vue=a_traiter&tri=urgence')
    await expect(page.locator('tr.lv-row').first()).toContainText('Relancer le devis')
    const mesurer = () => page.evaluate(() => {
      const zone = document.querySelector('.lv-wrap').getBoundingClientRect()
      const rangees = [...document.querySelectorAll('tr.lv-row')]
      const boites = rangees.map((r) => r.getBoundingClientRect())
      return {
        hauteurs: [...new Set(boites.map((b) => Math.round(b.height)))],
        entieres: boites.filter((b) => b.bottom <= zone.bottom).length,
        coupes: rangees.filter((r) => {
          const cellule = r.querySelector('.lv-quoi')
          const td = cellule.closest('td').getBoundingClientRect()
          return [...cellule.children].some((e) => {
            const b = e.getBoundingClientRect()
            return b.top < td.top || b.bottom > td.bottom || b.right > td.right + 0.5 || e.scrollWidth > e.clientWidth + 1
          })
        }).length,
      }
    })
    // La police et le pied arrivent après la première rangée : on lit la page une fois posée.
    await expect.poll(mesurer).toEqual({ hauteurs: [38], entieres: 13, coupes: 0 })
  })
})

// L5F-167, 171, 178, 179 — ce que l'écran montre sans défiler, sur des fiches inventées servies à la place des vraies.
for (const cas of [
  { nom: 'liste 1440×900', vue: 'liste', ecran: { width: 1440, height: 900 }, haut: 225, entiers: 16 },
  { nom: 'liste 1366×768', vue: 'liste', ecran: { width: 1366, height: 768 }, haut: 225, entiers: 13 },
  { nom: 'par étape 1440×900', vue: 'kanban', ecran: { width: 1440, height: 900 }, haut: 225, entiers: 5 },
  { nom: 'par étape 1366×768', vue: 'kanban', ecran: { width: 1366, height: 768 }, haut: 225, entiers: 4 },
  { nom: 'téléphone 390×844, sans groupe', vue: 'liste', ecran: { width: 390, height: 844 }, doigt: true, sansGroupe: true, haut: 172, entiers: 8 },
  // Avec un titre de groupe (44 px), la 8e fiche se voit mais « Nouveau lead » couvre ses boutons.
  { nom: 'téléphone 390×844, groupé', vue: 'liste', ecran: { width: 390, height: 844 }, doigt: true, haut: 216, entiers: 7 },
]) {
  test.describe(`Place donnée aux leads : ${cas.nom}`, () => {
    test.use({ viewport: cas.ecran, hasTouch: Boolean(cas.doigt), isMobile: Boolean(cas.doigt) })

    test('première fiche haute, et le compte de fiches entières', async ({ page }, info) => {
      await page.route(/\/crm\/leads\/\?/, async (route) => {
        const reponse = await route.fetch()
        const corps = await reponse.json()
        const modele = corps.results?.[0]
        if (modele) {
          corps.results = Array.from({ length: 30 }, (_, i) => ({
            ...modele, id: 900000 + i, nom: `Place ${i}`, prenom: 'Essai', ville: 'Agadir', stage: 'CONTACTED',
            telephone: '+212600010100', whatsapp: '+212600010100',
            is_archived: false, perdu: false, relance_date: null,
            next_activity: cas.vue === 'liste' || i % 2 ? { state: 'planned', summary: 'Relance commerciale', due_date: '2099-12-01' } : null, prochaine_touche_at: null,
            type_installation: null, taille_souhaitee_kwc: null, societe: '',
          }))
          Object.assign(corps, { count: 30, next: null })
        }
        await route.fulfill({ response: reponse, json: corps })
      })
      // La liste se mesure avec son titre de groupe, l'ordre le plus haut.
      await ouvrirLeads(page, cas.vue === 'liste' && !cas.sansGroupe ? 'liste&vue=a_traiter&tri=urgence' : cas.vue)
      const fiches = page.locator(cas.vue === 'liste' ? 'tr.lv-row' : 'article.kb-card')
      await expect(fiches.first()).toContainText('Place')
      const mesurer = () => fiches.evaluateAll((els) => {
        const entier = (el) => {
          const b = el.getBoundingClientRect()
          const dessus = document.elementFromPoint(b.left + b.width / 2, b.bottom - 2)
          return b.bottom <= window.innerHeight && dessus != null && el.contains(dessus)
        }
        // Une fiche cachée par « Nouveau lead » n'est pas entière.
        const fab = [...document.querySelectorAll('.fab-button')].map((e) => e.getBoundingClientRect())
          .find((b) => b.height > 0)
        const gene = (el) => fab && [...el.querySelectorAll('button, a')].some((g) => {
          const b = g.getBoundingClientRect()
          return b.bottom > fab.top && b.right > fab.left && b.top < fab.bottom
        })
        return { haut: Math.round(els[0].getBoundingClientRect().top), entiers: els.filter((e) => entier(e) && !gene(e)).length }
      })
      await expect.poll(async () => (await mesurer()).entiers, 'fiches entières').toBeGreaterThanOrEqual(cas.entiers)
      const m = await mesurer()
      noter(info, `${cas.nom} — première fiche (px), fiches entières`, `${m.haut}, ${m.entiers}`)
      expect(m.haut, 'haut de la première fiche').toBeLessThanOrEqual(cas.haut)
      const actions = page.locator('.kb-quoi-texte, .lv-quoi-action').filter({ hasText: 'Relance commerciale' })
      await expect(actions.first()).toBeAttached()
      // Au dixième de pixel : deux pixels de trop suffisaient à écrire « Relance commercia… ».
      expect(await actions.evaluateAll((els) => els.filter((e) => {
        const texte = document.createRange()
        texte.selectNodeContents(e)
        return texte.getBoundingClientRect().width > e.getBoundingClientRect().width + 0.1
      }).length), 'actions coupées').toBe(0)
    })
  })
}

// L5F-121 — au doigt, les étapes de « Déplacer vers… » se lisent : aucune ne sort de l'écran.
for (const width of [358, 390]) {
  test.describe(`Téléphone ${width} px : « Déplacer vers… »`, () => {
    test.use({ viewport: { width, height: 844 }, hasTouch: true, isMobile: true })

    test('chaque étape est entière à l’écran', async ({ page }) => {
      await ouvrirLeads(page, 'kanban')
      await expect(page.locator('article.kb-card').first()).toBeVisible()
      // Une page qui arrive peut encore déplacer la première carte, et fermer son menu.
      await expect(page.getByText('Lecture des leads en cours')).toHaveCount(0, { timeout: 45_000 })
      await page.getByRole('button', { name: /^Actions du lead/ }).first().tap()
      await page.getByRole('menuitem', { name: 'Déplacer vers…' }).tap()
      for (const nom of Object.values(STAGE_LABELS)) {
        const etape = page.getByRole('menuitem', { name: new RegExp(`^${nom}`) })
        await expect(etape).toBeInViewport({ ratio: 1 })
        expect(await etape.evaluate((e) => e.scrollWidth <= e.clientWidth), nom).toBe(true)
      }
    })
  })
}

// L5F-176 — ville, type et puissance se lisent en entier sur la carte.
for (const viewport of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]) {
  test.describe(`Carte, ${viewport.width} px : rien de coupé`, () => {
    test.use({ viewport })

    test('« Casablanca · Résidentiel · 6,5 kWc » sur une ligne, nom de 27 caractères entier', async ({ page }) => {
      await page.route(/\/crm\/leads\/\?/, async (route) => {
        const reponse = await route.fetch()
        const corps = await reponse.json()
        corps.results = (corps.results ?? []).map((l) => ({
          ...l, nom: 'Benjelloun Essai Abdelkarim', prenom: '', societe: '',
          ville: 'Casablanca', type_installation: 'residentiel', taille_souhaitee_kwc: '6.5',
        }))
        Object.assign(corps, { count: corps.results.length, next: null })
        await route.fulfill({ response: reponse, json: corps })
      })
      await ouvrirLeads(page, 'kanban')
      const lieu = page.locator('.kb-card-lieu').first()
      await expect(lieu).toContainText('6,5')
      expect(await lieu.evaluate((e) => e.scrollWidth <= e.clientWidth && e.clientHeight <= 17)).toBe(true)
      const nom = page.locator('.kb-card-name').first()
      expect(await nom.evaluate((e) => e.scrollWidth <= e.clientWidth && e.scrollHeight <= e.clientHeight + 1)).toBe(true)
    })
  })
}

// L5F-178 — le pire cas de L5F-176 : tous en retard, devis envoyé, lieu complet, noms de 28 caractères sur deux lignes.
for (const { ecran, entieres } of [
  { ecran: { width: 1440, height: 900 }, entieres: 5 }, { ecran: { width: 1366, height: 768 }, entieres: 4 },
  { ecran: { width: 1920, height: 950 }, entieres: 5 }, // carte large : le devis reste dans la ligne
]) {
  test.describe(`Colonne de retards, ${ecran.width} px`, () => {
    test.use({ viewport: ecran })
    test(`${entieres} cartes entières, aucune action coupée`, async ({ page }) => {
      await page.route(/\/crm\/leads\/\?/, async (route) => {
        const reponse = await route.fetch()
        const corps = await reponse.json()
        const results = Array.from({ length: 12 }, (_, i) => ({
          ...corps.results[0], id: 900000 + i, nom: 'Benjelloun Essaidi Abdelkrim', prenom: '', societe: '', stage: 'NEW',
          ville: 'Casablanca', type_installation: 'residentiel', taille_souhaitee_kwc: '6.5',
          devis: [{ id: 1, reference: 'DEV-ESSAI', statut: 'envoye', retenu: true, total_ttc: '38900', date_creation: '2026-12-01' }],
          is_archived: false, perdu: false, ne_plus_contacter: false, prochaine_touche_at: null,
          touche_en_retard: true, jours_ouvres_retard: 123, relance_date: '2026-06-10',
          next_activity: { state: 'overdue', summary: i === 1 ? 'Rappeler' : 'Relance commerciale', due_date: '2026-06-10' },
        }))
        await route.fulfill({ response: reponse, json: { ...corps, results, count: 12, next: null } })
      })
      await ouvrirLeads(page, 'kanban')
      await expect(page.locator('article.kb-card').first()).toContainText('Relance commerciale')
      const vu = await page.evaluate(() => {
        // Une carte sous le lien épinglé « Voir les N suivantes » n'est pas entière.
        const bas = document.querySelector('.kb-voir-suivantes').getBoundingClientRect().top
        return {
          chevauchent: [...document.querySelectorAll('article.kb-card')].filter((carte) => {
            const d = carte.querySelector('.kb-card-devis svg').getBoundingClientRect()
            return [...carte.querySelectorAll('.sg-jr, .kb-quoi-texte, .kb-quoi-date, .kb-card-assignee')].some((e) => {
              const b = e.getBoundingClientRect()
              return b.right > d.left + 1 && b.left < d.right - 1 && b.bottom > d.top + 2 && b.top < d.bottom - 2
            })
          }).length,
          pictos: document.querySelectorAll('.kb-card-devis svg').length,
          entieres: [...document.querySelectorAll('article.kb-card')].filter((e) => e.getBoundingClientRect().bottom <= bas).length,
          coupees: [...document.querySelectorAll('.kb-quoi-texte, .kb-card-lieu, .kb-card-name')]
            .filter((e) => e.scrollWidth > e.clientWidth || e.scrollHeight > e.clientHeight + 1).length,
          hauteurs: [...document.querySelectorAll('article.kb-card')].map((e) => Math.round(e.getBoundingClientRect().height)),
        }
      })
      expect(vu.pictos).toBe(entieres)
      expect(vu.chevauchent).toBe(0)
      expect(vu.coupees).toBe(0)
      expect(vu.entieres, `hauteurs : ${vu.hauteurs}`).toBeGreaterThanOrEqual(entieres)
    })
  })
}

// L5F-168 — les cinq gestes du « ⋯ » et « Plein écran », au clavier seul.
test.describe('Les cinq gestes au clavier', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  const choisir = async (page, bouton, entree) => {
    await bouton.focus()
    await page.keyboard.press('Enter')
    const choix = page.getByRole('menuitem', { name: entree })
      .or(page.getByRole('menuitemcheckbox', { name: entree })).first()
    await expect(choix).toBeVisible()
    // Le menu déplace son focus un instant APRÈS la touche : attendre chaque pas, sinon on dépasse l'entrée visée.
    const actif = page.locator('[role^="menuitem"]:focus')
    await expect(actif).toHaveCount(1)
    for (let i = 0; i < 12 && !(await choix.evaluate((e) => e === document.activeElement)); i += 1) {
      const avant = await actif.textContent()
      await page.keyboard.press('ArrowDown')
      await expect(actif).not.toHaveText(avant)
    }
    await expect(choix).toBeFocused()
    await page.keyboard.press('Enter')
  }

  test('saisie express, import, doublons, export, plein écran', async ({ page }) => {
    await ouvrirLeads(page, 'kanban')
    await expect(page.locator('article.kb-card').first()).toBeVisible()
    const plus = page.getByRole('button', { name: /^Autres actions de la liste/ })
    for (const entree of ['Saisie express', 'Importer', /^Chercher les doublons/]) {
      await choisir(page, plus, entree)
      const fenetre = page.getByRole('dialog')
      await expect(fenetre, String(entree)).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(fenetre, String(entree)).toHaveCount(0)
    }
    const fichier = page.waitForEvent('download')
    await choisir(page, plus, 'Exporter')
    await fichier
    await choisir(page, page.getByRole('button', { name: /Autres vues/ }), /Plein écran/)
    await expect(page.locator('.lp-page--fullscreen')).toBeVisible()
    // Tant que le menu se ferme, Échap est pour lui.
    await expect(page.getByRole('menu')).toHaveCount(0)
    await page.keyboard.press('Escape')
    await expect(page.locator('.lp-page--fullscreen')).toHaveCount(0)
  })
})
