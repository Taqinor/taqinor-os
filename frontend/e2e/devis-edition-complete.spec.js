// EDC10 — Preuves EN DIRECT de l'Édition complète du devis (Groupe EDC,
// docs/plans/PLAN_AUDIT_TRANSVERSE.md) : l'écran RÉEL, servi par la pile
// locale, à trois largeurs d'écran. Chaque assertion correspond à un constat
// du 09/10/2026 (fondateur) : table qui tient sans défilement horizontal,
// barre horizontale collante quand elle déborde, Entrée qui n'enregistre
// jamais, Échap qui prévient, enregistrement qui ne quitte plus l'éditeur,
// page pleine sans débordement avec le rail replié.
import { readFileSync } from 'node:fs'
import { test, expect } from '@playwright/test'
import {
  gotoLeads, createLead, openLead, generateAutoDevis, uniq, API_DJANGO, lireJson, listeDe,
} from './helpers'

const GRAND_ECRAN = { width: 1600, height: 1000 }
const PORTABLE = { width: 1366, height: 768 }
// Sous ~900 px de conteneur la table déborde (somme des largeurs minimales
// des colonnes + colonne « Villa ») : c'est le cas qui exige la barre proxy.
const ETROIT = { width: 960, height: 700 }

/** Largeurs réelles du wrap de la table (débordement ⇔ scrollWidth > clientWidth). */
async function mesuresTable(page) {
  return page.locator('.lines-table-wrap').first().evaluate((el) => ({
    scrollWidth: el.scrollWidth, clientWidth: el.clientWidth,
  }))
}

/** Ouvre l'Édition complète depuis l'aperçu du panneau devis de la fiche lead. */
async function ouvrirEditionComplete(page) {
  await page.getByRole('button', { name: /Édition complète/ }).first().click()
  await expect(page.locator('.gen-root')).toBeVisible()
  // Jamais de passage par un aperçu intermédiaire : le canvas PDF a disparu.
  await expect(page.locator('.ldp-pdf-area canvas')).toHaveCount(0)
}

/** Le générateur et ses lignes sont montés (jamais mesurer une table vide),
 *  ET le catalogue produits est appliqué aux lignes : tant qu'il n'est pas
 *  arrivé, chaque picker affiche « — Produit — » et la colonne « Produit
 *  (stock) » fait 170 px ; une mesure prise à cet instant est un faux vert
 *  (nocturne 39568748738 : vert, puis 1 031 px dans 1 018 px les deux nuits
 *  suivantes sur le même commit — la largeur réelle est celle d'APRÈS le
 *  catalogue, voir EDC10 dans 44-edition-complete-edc.css). */
async function attendreLignes(page) {
  await expect(page.getByRole('toolbar', { name: /Actions du devis/ })).toBeVisible()
  const premiere = page.locator('tr[data-line-key]').first()
  await expect(premiere).toBeVisible()
  await expect(premiere.locator('td[data-label="Produit (stock)"] button')).not.toHaveText(/— Produit —/)
}

/** Rend l'éditeur « modifié ». La fenêtre de référence QJR581 (1,5 s après
 *  le chargement) absorbe une frappe trop précoce comme référence : on retape
 *  une valeur croissante jusqu'à ce que la pastille apparaisse. */
async function modifierJusquaPastille(page, champ) {
  let valeur = 2
  await expect.poll(async () => {
    valeur += 1
    await champ.fill(String(valeur))
    return page.getByTestId('gen-barre-non-enregistre').isVisible()
  }, { timeout: 15_000, intervals: [500] }).toBe(true)
}

test.describe('EDC10 — Édition complète du devis, en direct', () => {
  // Chaque parcours génère un devis automatique (rendu PDF ~30 s à froid) :
  // même budget que figures-parite.spec.js pour le même trajet.
  test.setTimeout(150_000)

  test('grand écran : table sans défilement, Entrée/Échap/Enregistrer ne jettent plus dehors', async ({ page }) => {
    await page.setViewportSize(GRAND_ECRAN)
    await gotoLeads(page)
    const nom = await createLead(page, { nom: uniq('EDC'), facture: 900 })
    await openLead(page, nom)
    await generateAutoDevis(page)
    await ouvrirEditionComplete(page)
    await attendreLignes(page)

    // (b) la table des lignes tient dans le panneau à 1 600 px — aucun
    // défilement horizontal, donc aucune barre proxy (celle de la table des
    // lignes : les tableaux d'étude en ont une aussi, dans une carte repliée).
    const m = await mesuresTable(page)
    expect(m.scrollWidth, `table ${m.scrollWidth}px dans ${m.clientWidth}px`).toBeLessThanOrEqual(m.clientWidth + 1)
    await expect(page.locator('.lines-table-wrap + .bdc-proxy')).toBeHidden()

    // La barre d'actions en tête est là, avec Enregistrer et Annuler.
    const barre = page.getByRole('toolbar', { name: /Actions du devis/ })
    await expect(barre.getByRole('button', { name: /Enregistrer/ })).toBeVisible()

    // (d) Entrée dans « Qté » : aucune soumission — aucune requête
    // replace-lines, l'éditeur reste monté.
    const ecritures = []
    page.on('request', (req) => { if (/replace-lines/.test(req.url())) ecritures.push(req.url()) })
    const lignes = page.locator('tr[data-line-key]')
    expect(await lignes.count(), 'un devis automatique a plusieurs lignes').toBeGreaterThan(1)
    const qte = lignes.first().locator('[data-role="line-qty"]')
    await qte.click()
    await qte.press('Enter')
    // Entrée a déplacé le focus sur la Qté de la ligne suivante (même colonne) :
    // la touche est traitée, et aucune écriture n'est partie.
    await expect(lignes.nth(1).locator('[data-role="line-qty"]')).toBeFocused()
    expect(ecritures).toHaveLength(0)
    await expect(page.locator('.gen-root')).toBeVisible()

    // (e) une frappe puis Échap : le dialogue « Quitter sans enregistrer ? »
    // s'affiche, « Rester » garde l'éditeur.
    await modifierJusquaPastille(page, qte)
    await qte.press('Escape')
    const dialogue = page.getByRole('alertdialog')
    await expect(dialogue).toBeVisible()
    await expect(dialogue).toContainText(/Quitter sans enregistrer/)
    await dialogue.getByRole('button', { name: /Rester/ }).click()
    await expect(dialogue).toBeHidden()
    await expect(page.locator('.gen-root')).toBeVisible()

    // (f) Enregistrer depuis la barre en tête : toast, éditeur toujours
    // monté, « Voir le PDF » offert ; la pastille s'éteint.
    await barre.getByRole('button', { name: /Enregistrer/ }).click()
    await expect(page.getByText(/Modifications enregistrées/)).toBeVisible({ timeout: 45_000 })
    await expect(page.locator('.gen-root')).toBeVisible()
    await expect(barre.getByRole('button', { name: /Voir le PDF/ })).toBeVisible()
    await expect(page.getByTestId('gen-barre-non-enregistre')).toBeHidden()
    expect(ecritures.length, 'un seul enregistrement').toBe(1)

    // Sans modification, Échap revient à l'aperçu (devis existant) sans dialogue.
    await page.keyboard.press('Escape')
    await expect(page.getByRole('alertdialog')).toHaveCount(0)
    await expect(page.locator('.ldp-pdf-area')).toBeVisible()
  })

  test('écran étroit : la barre horizontale collante est visible au milieu de la table', async ({ page }) => {
    await page.setViewportSize(GRAND_ECRAN)
    await gotoLeads(page)
    const nom = await createLead(page, { nom: uniq('EDCp'), facture: 900 })
    await openLead(page, nom)
    await generateAutoDevis(page)
    await ouvrirEditionComplete(page)
    await attendreLignes(page)

    // Colonne « Villa » en plus + conteneur étroit ⇒ la table déborde.
    await page.setViewportSize(ETROIT)
    const multi = page.locator('details', { hasText: 'Plusieurs propriétés' })
    if (!(await multi.evaluate((el) => el.open))) await multi.locator('summary').click()
    // Les options du Segmented sont des boutons radio (ui/Segmented.jsx).
    await page.getByRole('radio', { name: '+ Villas différentes' }).click()
    await expect.poll(async () => {
      const m = await mesuresTable(page)
      return m.scrollWidth > m.clientWidth + 1
    }, { message: 'la table doit déborder à 960 px avec la colonne Villa' }).toBe(true)

    // (c) descendre jusqu'au haut de la table : son pied est hors écran,
    // la barre proxy reste visible dans la fenêtre et pilote la table.
    const table = page.locator('.lines-table').first()
    await table.locator('thead').scrollIntoViewIfNeeded()
    // LA barre de la table des lignes (frère immédiat du wrap) — pas celle,
    // repliée, des tableaux d'étude plus haut dans le DOM.
    const proxy = page.locator('.lines-table-wrap + .bdc-proxy')
    await expect(proxy).toBeVisible()
    const boite = await proxy.boundingBox()
    expect(boite.y + boite.height).toBeLessThanOrEqual(ETROIT.height + 1)
    // Le pied de la table est hors écran : la barre est bien « à chaque hauteur ».
    const basTable = await table.evaluate((el) => el.getBoundingClientRect().bottom)
    expect(basTable).toBeGreaterThan(ETROIT.height)
    const avant = await page.locator('.lines-table-wrap').first().evaluate((el) => el.scrollLeft)
    await proxy.evaluate((el) => { el.scrollLeft = 120 })
    await expect.poll(() => page.locator('.lines-table-wrap').first().evaluate((el) => el.scrollLeft)).toBeGreaterThan(avant)
  })

  test('page pleine à 1 366 px : rail replié, table sans débordement', async ({ page }) => {
    await page.setViewportSize(GRAND_ECRAN)
    await gotoLeads(page)
    const nom = await createLead(page, { nom: uniq('EDCpage'), facture: 900 })
    await openLead(page, nom)
    await generateAutoDevis(page)
    const ref = (await page.locator('.ldp-ref').first().textContent())?.trim()
    expect(ref, 'référence du devis affichée dans le panneau').toBeTruthy()
    // La liste est triée `-date_creation` (Devis.Meta) : le devis qui vient
    // d'être créé est en page 1 ; on tolère deux pages de plus par prudence.
    let devis = null
    let url = `${API_DJANGO}/ventes/devis/`
    for (let page_ = 0; page_ < 3 && url && !devis; page_ += 1) {
      const corps = await lireJson(await page.request.get(url), 'liste des devis')
      devis = listeDe(corps).find((d) => d.reference === ref) || null
      url = corps?.next || null
    }
    expect(devis, `devis ${ref} retrouvé par l'API`).toBeTruthy()

    // (g) page pleine sur un portable avec barre latérale : le rail se replie
    // (container query) et la table tient.
    await page.setViewportSize(PORTABLE)
    await page.goto(`/ventes/devis/nouveau?edit=${devis.id}`)
    await expect(page.locator('.gen-root')).toBeVisible()
    await attendreLignes(page)
    await expect(page.locator('.gen-summary-rail')).toBeHidden()
    const m = await mesuresTable(page)
    expect(m.scrollWidth, `table ${m.scrollWidth}px dans ${m.clientWidth}px`).toBeLessThanOrEqual(m.clientWidth + 1)
  })
})

// ═══ Ventes L5, lot 5 — la GÉOMÉTRIE de l'éditeur sur 39 lignes, à 390, 1 024 et 1 440 px ═══
//   V-E-11 un seul bouton pour enregistrer ; total et bouton À L'ÉCRAN à toute hauteur ;
//   V-E-12 session expirée à l'enregistrement puis page rechargée : la saisie est retrouvée ;
//   V-E-15 le champ atteint au clavier n'est jamais caché par une barre collée.
// API ENTIÈREMENT simulée (`page.route`) : aucun devis n'est lu ni écrit sur la base.
const PRODUITS = [
  { id: 101, nom: 'Panneau Canadien Solar 715W', prix_vente: '1200', tva: '10', is_archived: false },
  { id: 102, nom: 'Onduleur réseau 5kW Monophasé', prix_vente: '9000', tva: '20', is_archived: false },
]
const DEVIS = {
  id: 42, reference: 'DEV-202610-0042', statut: 'brouillon', modifiable: true, raison_non_modifiable: '',
  revision_possible: false, is_active: true, lead: null, client: 9, client_nom: 'Karim',
  mode_installation: 'residentiel', taux_tva: '20.00', remise_globale: '0', updated_at: '2026-10-09T08:00:00Z',
  etude_params: { scenario: 'Sans batterie' },
  lignes: Array.from({ length: 39 }, (_, i) => ({
    id: i + 1, ordre: i, produit: i === 1 ? 102 : 101, designation: PRODUITS[i === 1 ? 1 : 0].nom,
    quantite: i === 1 ? '1' : '8', prix_unitaire: i === 1 ? '9000.00' : '1200.00',
    taux_tva: i === 1 ? '20.00' : '10.00', type_ligne: 'produit', optionnelle: false,
  })),
}
const OFFRES_TAILLES = {
  editable: true,
  ...JSON.parse(readFileSync(
    new URL('../../backend/django_core/apps/ventes/contract_samples/offres_tailles.json', import.meta.url), 'utf8')).exemple,
}
const TAILLES = [[390, 844], [1024, 768], [1440, 900]]

/** L'API simulée ; `session.expiree` : toute écriture est refusée en 401. */
async function simulerApi(page, session = { expiree: false }) {
  await page.addInitScript(() => localStorage.setItem('taqinor-pwa-install-dismissed', '1'))
  await page.route('**/api/django/**', (route) => {
    const url = new URL(route.request().url()).pathname
    const json = (corps, status = 200) => route.fulfill({ status, json: corps })
    if (session.expiree && route.request().method() !== 'GET') return json({ detail: 'Session expirée' }, 401)
    if (url.endsWith('/auth/me/')) {
      return json({
        id: 1, username: 'essai', role: 'admin', role_nom: 'Directeur', is_superuser: true, permissions: ['ventes_voir', 'devis_creer', 'ventes_creer', 'ventes_modifier', 'devis_modifier', 'stock_voir', 'crm_voir'],
        company: { id: 1, nom: 'TAQINOR' },
      })
    }
    if (url.endsWith('/stock/produits/')) return json({ results: PRODUITS, count: 2, next: null })
    if (url.endsWith('/ventes/devis/42/')) return json(DEVIS)
    // Le reste (cloche, thème, prise en main…) : absent. L'écran s'en passe.
    return json({ detail: 'Pas trouvé' }, 404)
  })
}

const ouvrir39 = async (page) => {
  await page.goto('/ventes/devis/nouveau?edit=42')
  await expect(page.locator('tr[data-line-key]')).toHaveCount(39)
}
const qte = (page, i) => page.locator('input[data-role="line-qty"]').nth(i)
const dansLEcran = (page, cible) => cible.evaluate((el) => {
  const r = el.getBoundingClientRect()
  const au = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
  return r.top >= 0 && r.bottom <= window.innerHeight && r.left >= 0 && r.right <= window.innerWidth
    && (el === au || el.contains(au) || Boolean(au?.contains(el)))
})

for (const [width, height] of TAILLES) {
  test.describe(`éditeur de devis à ${width} px`, () => {
    test.use({ storageState: { cookies: [], origins: [] }, viewport: { width, height }, hasTouch: width < 768 })

    test('V-E-11 — un bouton, et le total à l’écran sur toute la hauteur des 39 lignes', async ({ page }) => {
      await simulerApi(page)
      await ouvrir39(page)
      const boutons = page.locator('button[type="submit"]:is([form="gen-form"], #gen-form button)')
      await expect(boutons).toHaveCount(1)
      const total = page.getByTestId('gen-barre-total')
      // L'application défile dans `main`, pas dans la fenêtre.
      for (const part of [0, 0.25, 0.5, 0.75, 1]) {
        const position = await page.locator('main.layout-content').evaluate((el, p) => {
          el.scrollTo(0, (el.scrollHeight - el.clientHeight) * p)
          return el.scrollTop
        }, part)
        if (part) expect(position).toBeGreaterThan(500)
        await expect.poll(() => dansLEcran(page, total), { message: `total visible à ${part * 100} %` }).toBe(true)
        await expect.poll(() => dansLEcran(page, boutons), { message: `bouton visible à ${part * 100} %` }).toBe(true)
        if (width < 768) {
          // La bande repose sur la barre d'onglets : rien ne passe entre les deux.
          const ecart = await page.evaluate(() => document.querySelector('.bottom-tabbar').getBoundingClientRect().top
            - document.querySelector('.gen-barre-droite').getBoundingClientRect().bottom)
          expect(Math.abs(ecart), `bande posée sur la barre d’onglets à ${part * 100} %`).toBeLessThan(2)
        }
      }
      const entete = await page.evaluate(() => {
        const th = document.querySelector('.lines-table thead th')
        document.querySelector('main.layout-content').scrollTo(0, 0)
        return th && th.offsetParent ? th.getBoundingClientRect().bottom - document.querySelector('tr[data-line-key]').getBoundingClientRect().top : 0
      })
      expect(entete, 'l’en-tête du tableau ne barre pas la 1re ligne').toBeLessThan(2)
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
      const { height: h } = await boutons.boundingBox()
      expect(h).toBeGreaterThanOrEqual(width < 768 ? 48 : 32)
    })

    test('V-E-15 — Entrée de la 1re à la 39e quantité : le champ actif n’est jamais caché', async ({ page }) => {
      await simulerApi(page)
      await ouvrir39(page)
      await qte(page, 0).focus()
      for (let i = 1; i < 39; i += 1) {
        await page.keyboard.press('Enter')
        await expect(qte(page, i)).toBeFocused()
        await expect.poll(() => dansLEcran(page, qte(page, i)), { message: `ligne ${i + 1} visible` }).toBe(true)
      }
      // Tab, case après case, en descendant ; puis en remontant.
      await qte(page, 5).focus()
      for (let n = 0; n < 25; n += 1) {
        await page.keyboard.press('Tab')
        await expect.poll(() => dansLEcran(page, page.locator(':focus')), { message: `Tab n° ${n + 1} visible` }).toBe(true)
      }
      for (let i = 37; i >= 30; i -= 1) {
        await qte(page, i).focus()
        await expect.poll(() => dansLEcran(page, qte(page, i)), { message: `remontée, ligne ${i + 1} visible` }).toBe(true)
      }
    })

    test('V-E-12 — session expirée à l’enregistrement, page rechargée : la saisie est remise en place', async ({ page }) => {
      const session = { expiree: false }
      await simulerApi(page, session)
      page.on('dialog', (d) => d.accept())
      await ouvrir39(page)
      await qte(page, 38).fill('12.5')
      session.expiree = true
      const refus = page.waitForResponse((r) => r.status() === 401)
      await page.getByTestId('gen-barre-actions').getByRole('button', { name: /Enregistrer/ }).click()
      await refus
      session.expiree = false
      await ouvrir39(page)
      await expect(page.getByTestId('draft-repris-banner')).toBeVisible()
      await expect(qte(page, 38)).toHaveValue('12.5')
    })

    test('V-E-12 — devis créé, étude refusée, page rechargée : un seul devis', async ({ page }) => {
      const recus = []
      let etudeRefusee = true
      await simulerApi(page)
      await page.route('**/ventes/devis/**', (route) => {
        const requete = route.request()
        const url = new URL(requete.url()).pathname
        if (requete.method() === 'POST' && url.endsWith('/devis/atomic/')) {
          recus.push('création')
          return route.fulfill({ status: 201, json: DEVIS })
        }
        if (url.endsWith('/devis/42/etude-params/')) {
          recus.push('étude')
          return etudeRefusee ? route.fulfill({ status: 400, json: { detail: 'Étude refusée.' } })
            : route.fulfill({ json: { updated_at: DEVIS.updated_at } })
        }
        if (url.endsWith('/devis/42/replace-lines/')) { recus.push('modification'); return route.fulfill({ json: DEVIS }) }
        return route.fallback()
      })
      // Une saisie de création gardée sur l'appareil : client, factures, 39 lignes.
      await page.addInitScript((data) => {
        if (sessionStorage.getItem('semee')) return
        sessionStorage.setItem('semee', '1')
        localStorage.setItem('taqinor:draft:devis:new', JSON.stringify({ savedAt: new Date().toISOString(), auteur: 1, data }))
      }, {
        clientId: '9', fHiver: '1500', fEte: '1500', provenanceMois: Array(12).fill('tapee'), monthly: Array(12).fill(1500),
        lines: DEVIS.lignes.map((l, i) => ({
          _key: i + 1, produit: l.produit, designation: l.designation, quantite: l.quantite,
          prix_unit_ttc: '1320', taux_tva: l.taux_tva,
        })),
      })
      const barre = page.getByTestId('gen-barre-actions')
      await page.goto('/ventes/devis/nouveau')
      await expect(qte(page, 38)).toHaveValue('8')
      await barre.getByRole('button', { name: 'Créer le devis' }).click()
      await expect(page.getByTestId('reserve-enregistrement')).toBeVisible()
      await qte(page, 38).fill('12.5')

      await page.reload()
      await expect(page.getByTestId('draft-repris-banner')).toContainText('DEV-202610-0042 est déjà créé')
      await expect(qte(page, 38)).toHaveValue('12.5')
      await expect(page.getByRole('button', { name: 'Créer le devis' })).toHaveCount(0)
      etudeRefusee = false
      await barre.getByRole('button', { name: 'Enregistrer les modifications' }).click()
      await expect.poll(() => recus).toEqual(['création', 'étude', 'modification', 'étude'])
      // Tout est enregistré : « Nouveau devis » redevient vierge.
      await page.goto('/ventes/devis/nouveau')
      await expect(page.getByRole('button', { name: 'Créer le devis' })).toBeVisible()
      await expect(page.getByTestId('draft-repris-banner')).toHaveCount(0)
    })

    if (width < 768) {
      for (const [nom, adresse] of [['édition', '/ventes/devis/nouveau?edit=42'], ['création', '/ventes/devis/nouveau']]) {
        test(`F1 — ${nom} au téléphone : rien ne déborde, toute commande fait au moins 44 px`, async ({ page }) => {
          await simulerApi(page)
          // Un nom de catalogue réel, long : c'est lui qui élargissait les listes « Substituer ».
          const long = { ...PRODUITS[0], id: 977, nom: `${PRODUITS[0].nom} monocristallin bifacial N-Type TOPCon double verre cadre noir` }
          await page.route('**/stock/produits/**', (route) => route.fulfill({ json: { results: [...PRODUITS, long], count: 3, next: null } }))
          await page.route('**/ventes/devis/42/offres-tailles/', (route) => route.fulfill({ json: OFFRES_TAILLES }))
          await page.goto(adresse)
          await expect(page.locator('tr[data-line-key]').first()).toBeVisible()
          if (nom === 'édition') await expect(page.getByTestId('offres-tailles-cartes')).toBeVisible()
          const { deborde, coupes, petites } = await page.evaluate(() => {
            const racine = document.querySelector('.gen-root')
            const main = document.querySelector('main.layout-content')
            const nommer = (e, r) => `${e.tagName} « ${(e.getAttribute('aria-label') || e.textContent || e.id).trim().slice(0, 40)} » ${Math.round(r.width)}×${Math.round(r.height)}, x ${Math.round(r.left)}–${Math.round(r.right)}`
            const vus = [...racine.querySelectorAll('button, a[href], input, select, textarea, [role="combobox"]')]
              .filter((e) => e.checkVisibility() && e.tabIndex >= 0 && e.getAttribute('aria-hidden') !== 'true')
            return {
              deborde: main.scrollWidth - main.clientWidth,
              // La rangée des sections se balaie du doigt, exprès.
              coupes: vus.filter((e) => !e.closest('.gen-nav-liste')).map((e) => [e, e.getBoundingClientRect()])
                .filter(([, r]) => r.left < -0.5 || r.right > window.innerWidth + 0.5).map(([e, r]) => nommer(e, r)),
              // Une case à cocher se touche aussi par son libellé ; un lien dans une phrase suit le texte (WCAG 2.5.8) ;
              // un champ masqué de 1 px (choix de fichier) se touche par son bouton.
              petites: vus.filter((e) => !(e.tagName === 'A' && e.closest('p, li, span')))
                .map((e) => [e, ((e.matches('[type="checkbox"], [type="radio"]') && e.closest('label')) || e).getBoundingClientRect()])
                .filter(([, r]) => r.width > 1 && (r.width < 43.5 || r.height < 43.5)).map(([e, r]) => nommer(e, r)),
            }
          })
          expect.soft(deborde, 'défilement de côté').toBeLessThanOrEqual(0)
          expect.soft(coupes, 'commandes coupées').toEqual([])
          expect([...new Set(petites)], 'commandes trop petites au doigt').toEqual([])
        })
      }
    }
  })
}
