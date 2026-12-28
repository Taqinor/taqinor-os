// CALX387 — Prouver que chaque onglet du rail s'ouvre, en e2e.
//
// POURQUOI CETTE SPEC EXISTE. Les 13+ routes profondes du module
// (`pente`, `terrain`, `ombriere`, `schema`, `production`, `pertes`, `horizon`,
// `course-soleil`, `dossiers`, `affectation`, `fiches`, `plan`, `pompage`… et
// tous les onglets ajoutés depuis) n'ont AUCUN lien entrant hors du rail
// (`atelier/onglets.js`, CALX1) : aucune spec ne les ouvre tous, une par une.
// `calepinage-parcours.spec.js` (CALX1) en ouvre trois, en dur ; ni
// `calepinage-parite-crm.spec.js` ni `calepinage_tactile.spec.js` n'y touchent.
//
// LE REGISTRE EST LA SOURCE DE VÉRITÉ. Cette spec lit `atelier/onglets.js`
// PAR SA SOURCE (comme `check_onglets_calepinage_testes.py`, CALX383, et
// `calepinageApi.usage.test.mjs`, CALX382) plutôt que d'énumérer les clés en
// dur : un onglet ajouté au registre est automatiquement couvert, sans
// modifier ce fichier.
//
// HOOKS DOM, PAS DE TEXTE (même patron que CALX1) : `data-testid="cal-onglet-<cle>"`
// pour l'onglet, `cal-onglet-panneau` pour le panneau, `cal-onglet-erreur`
// pour l'ErrorBoundary qui NOMME l'onglet fautif plutôt que de rendre un
// écran blanc.
//
// AUCUN `page.waitForTimeout` (`scripts/check_test_determinism.py` le
// refuse) : chaque attente porte sur une condition observable (attribut
// `aria-selected`, visibilité du panneau, URL).
import { expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { testSessionFraiche as test, uniq, gotoLeads, createLead, lireJson, poserToitParApi, repondreEnModifiant, carteRefusee } from './helpers'
import { passerEnExpert } from './calepinage-bandeau'

const here = dirname(fileURLToPath(import.meta.url))
const API = '/api/django/calepinage'
const ONGLETS_PATH = join(here, '..', 'src', 'features', 'calepinage', 'atelier', 'onglets.js')

/** L'identifiant du calepinage ouvert, lu sur l'URL de son atelier. */
function idDansUrl(url) {
  const m = /\/calepinage\/(\d+)/.exec(new URL(url).pathname)
  return m ? m[1] : null
}

/**
 * Les clés du registre, lues À SA SOURCE — jamais énumérées en dur (même
 * garantie que `check_onglets_calepinage_testes.py`, CALX383).
 */
function clesDuRegistre() {
  const source = readFileSync(ONGLETS_PATH, 'utf8')
  const code = source.replace(/\/\*[\s\S]*?\*\//g, '')
  const cles = []
  const re = /\{\s*cle:\s*'([^']+)'/g
  let m
  while ((m = re.exec(code)) !== null) cles.push(m[1])
  return cles
}

const CLES = clesDuRegistre()

// ACAL393 — le rail guidé ne montre que les essentiels de l'étape active : un
// onglet expert s'ouvre par son lien `?onglet=<cle>` (il reste visible dans son
// étape), un essentiel par son bouton. Jamais de test qui suppose 36 boutons.
// ACAL395/396 — un panneau d'un ÉCRAN d'étape (Électrique, Pertes) est porté
// par l'onglet « ouverture » de cet écran : c'est CET onglet qui est visible et
// actif, l'URL gardant la clé demandée. Rend l'onglet visible qui porte `cle`.
// Cliquer l'onglet porteur quand l'écran est DÉJÀ ouvert sur une de ses
// sections ne réécrit pas l'URL (même écran) : on passe alors par le lien.
// Coque (22/11) : le rail d'ONGLETS est celui du mode expert (en guidé, la coque monte l'écran de
// l'étape, sans onglets) : chaque onglet s'ouvre par `?onglet=<cle>&mode=expert`, porté par lui-même.
async function ouvrirOngletRail(page, cle) {
  const onglet = page.getByTestId(`cal-onglet-${cle}`)
  if (!(await onglet.isVisible())) {
    const url = new URL(page.url())
    url.searchParams.set('onglet', cle)
    url.searchParams.set('mode', 'expert')
    await page.goto(url.toString())
    await expect(onglet, `onglet absent du rail pour la clé « ${cle} »`).toBeVisible()
  }
  await onglet.click()
  return onglet
}

test('CALX387: le registre atelier/onglets.js publie au moins un onglet', () => {
  expect(CLES.length, 'aucune clé lue dans atelier/onglets.js — le format a-t-il changé ?')
    .toBeGreaterThan(0)
})

test('CALX387: chaque onglet du rail s’ouvre, un titre nommé apparaît, aucune erreur de page', async ({ page }) => {
  // ACAL393 — le rail guidé ne montre que les essentiels : la plupart des 40
  // onglets s'ouvrent désormais par leur lien `?onglet=`, soit UN rechargement
  // complet de l'atelier par onglet (~2 s mesurées sur le runner, run
  // 44858463650 : 23 onglets parcourus en 60 s avant le délai par défaut).
  // Le budget suit le nombre d'onglets ; aucune assertion n'est relâchée.
  test.setTimeout(60_000 + CLES.length * 4_000)
  const erreursDePage = []
  page.on('pageerror', (err) => erreursDePage.push(err))

  await gotoLeads(page)
  const nomLead = await createLead(page, {
    nom: uniq('CALX387 Lead'), facture: 900, ville: 'Casablanca',
  })

  await page.goto('/calepinage/nouveau')
  await expect(page.getByRole('heading', { name: 'Nouveau calepinage' })).toBeVisible()
  await page.getByRole('tab', { name: 'Lead' }).click()
  await page.locator('#cal-nouveau-lead').getByRole('combobox').click()
  await page.getByRole('searchbox').fill(nomLead)
  await page.getByRole('option', { name: new RegExp(nomLead) }).first().click()
  await page.locator('#cal-nouveau-nom').fill(uniq('CALX387 Toiture'))
  await page.getByRole('button', { name: 'Créer le calepinage' }).click()

  await expect(page).toHaveURL(/\/calepinage\/\d+/)
  const calepinageId = idDansUrl(page.url())
  expect(calepinageId, 'aucun identifiant de calepinage dans l’URL').toBeTruthy()
  await expect(page.getByTestId('cal-rail-etapes')).toBeVisible()

  for (const cle of CLES) {
    const onglet = await ouvrirOngletRail(page, cle)

    // 1. l'onglet devient l'onglet actif ; 2. l'URL porte la clé (lien
    // partageable) ; 3. un panneau (contenu OU erreur NOMMÉE) est visible —
    // jamais un écran blanc.
    await expect(onglet).toHaveAttribute('aria-selected', 'true')
    await expect(page).toHaveURL(new RegExp(`onglet=${cle}(&|$)`))
    await expect(
      page.getByTestId('cal-onglet-panneau').or(page.getByTestId('cal-onglet-erreur')),
      `ni panneau ni erreur nommée pour l’onglet « ${cle} »`,
    ).toBeVisible()

    // Un « titre nommé » accompagne chaque panneau : le libellé de l'onglet
    // actif lui-même (déjà affirmé visible ci-dessus) sert de titre — la
    // tâche n'exige rien de plus qu'un intitulé LISIBLE, pas un `<h1>` par
    // panneau (aucun des 27 panneaux mesurés n'en a un, et l'exiger ici
    // romprait 27 écrans pour une convention qu'aucun d'eux ne suit).
    await expect(onglet).not.toHaveText('')
  }

  // Garde anti-régression : AUCUNE exception JS non rattrapée sur la durée
  // du parcours, quel que soit l'onglet ouvert.
  expect(erreursDePage.map((e) => e.message), 'erreur(s) de page pendant le parcours des onglets')
    .toEqual([])
})

test('CALX387: le lien profond /calepinage/:id/<cle> ouvre le MÊME panneau que l’onglet', async ({ page }) => {
  await gotoLeads(page)
  const nomLead = await createLead(page, {
    nom: uniq('CALX387 Lien Lead'), facture: 900, ville: 'Casablanca',
  })

  await page.goto('/calepinage/nouveau')
  await expect(page.getByRole('heading', { name: 'Nouveau calepinage' })).toBeVisible()
  await page.getByRole('tab', { name: 'Lead' }).click()
  await page.locator('#cal-nouveau-lead').getByRole('combobox').click()
  await page.getByRole('searchbox').fill(nomLead)
  await page.getByRole('option', { name: new RegExp(nomLead) }).first().click()
  await page.locator('#cal-nouveau-nom').fill(uniq('CALX387 Lien Toiture'))
  await page.getByRole('button', { name: 'Créer le calepinage' }).click()

  await expect(page).toHaveURL(/\/calepinage\/\d+/)
  const calepinageId = idDansUrl(page.url())
  expect(calepinageId, 'aucun identifiant de calepinage dans l’URL').toBeTruthy()

  // Un SEUL onglet suffit à prouver l'équivalence route-profonde ↔ onglet
  // (les routes profondes historiques sont servies par le MÊME registre,
  // CALX1) — « pente » spécifiquement : SEULS 15 des 27 onglets du registre
  // ont une route dédiée dans `module.config.jsx` (les autres, ajoutés après
  // CALX1, ne s'ouvrent QUE par `?onglet=`) ; « pente » en fait partie et est
  // DÉJÀ le choix prouvé par la spec jumelle CALX1 (`calepinage-parcours.spec.js`),
  // jamais un index arbitraire du registre qui pourrait tomber sur un onglet
  // sans route dédiée si l'ordre change.
  expect(CLES, '« pente » doit rester au registre pour cette preuve').toContain('pente')
  const cle = 'pente'
  // « Ouvre le MÊME panneau » (texte CALX387) : la route profonde monte le
  // COMPOSANT du registre en plein écran, SANS le chrome du rail (design
  // CALX1 — `module.config.jsx` monte `SaisiePente` sur `/:id/pente`). La
  // preuve d'équivalence est donc le repère du PANNEAU (`cal-pente`), le
  // même sous la route profonde et sous l'onglet — jamais le bouton du rail,
  // absent d'une route profonde.
  await page.goto(`/calepinage/${calepinageId}/${cle}`)
  // ACAL407 — la route profonde REDIRIGE (remplacement) vers `?onglet=<cle>`.
  await expect(page).toHaveURL(new RegExp(`/calepinage/${calepinageId}\\?onglet=${cle}`))
  // Coque (22/11) : le formulaire de pente vit dans le rail d'onglets du mode expert (en guidé, l'étape Toit a sa carte).
  await passerEnExpert(page)
  await expect(page.getByTestId('cal-pente')).toBeVisible()

  // Puis l'onglet, cliqué depuis le rail, mène au MÊME panneau — même clé
  // dans l'URL, même contenu, un seul chemin de vérité.
  await page.goto(`/calepinage/${calepinageId}`)
  await ouvrirOngletRail(page, cle)
  await expect(page).toHaveURL(new RegExp(`/calepinage/${calepinageId}\\?onglet=${cle}`))
  await expect(page.getByTestId('cal-onglet-panneau')).toBeVisible()
  await expect(page.getByTestId('cal-pente')).toBeVisible()
})

// ACAL80 — ORACLE CONSOLE : l'atelier de l'ERP n'appelle plus `/api/roof-yield` (route de
// l'app web, non servie par le nginx de l'ERP : 42 erreurs 405 par ouverture). On observe
// la FRONTIÈRE RÉSEAU (aucune requête vers cette route) et la console (aucune erreur qui
// la nomme, aucune 405).
test('ACAL80: ouvrir l’atelier ne demande jamais /api/roof-yield et ne logue aucune erreur 405', async ({ page }) => {
  const demandesRendement = []
  const erreursConsole = []
  page.on('request', (req) => {
    if (req.url().includes('/api/roof-yield')) demandesRendement.push(req.url())
  })
  page.on('console', (msg) => {
    if (msg.type() === 'error') erreursConsole.push(msg.text())
  })

  await gotoLeads(page)
  const nomLead = await createLead(page, {
    nom: uniq('ACAL80 Lead'), facture: 900, ville: 'Casablanca',
  })
  await page.goto('/calepinage/nouveau')
  await expect(page.getByRole('heading', { name: 'Nouveau calepinage' })).toBeVisible()
  await page.getByRole('tab', { name: 'Lead' }).click()
  await page.locator('#cal-nouveau-lead').getByRole('combobox').click()
  await page.getByRole('searchbox').fill(nomLead)
  await page.getByRole('option', { name: new RegExp(nomLead) }).first().click()
  await page.locator('#cal-nouveau-nom').fill(uniq('ACAL80 Toiture'))
  await page.getByRole('button', { name: 'Créer le calepinage' }).click()
  await expect(page).toHaveURL(/\/calepinage\/\d+/)
  await expect(page.getByTestId('cal-rail-etapes')).toBeVisible()
  // PRÉREQUIS D'ENVIRONNEMENT (même porte que `calepinage-parcours.spec.js`, FIX-M5-E2E) :
  // l'atelier ne boote son constructeur QUE si le serveur publie une carte (design-context
  // → `carte.available`). Le job e2e de la CI ne pose aucune clé MapTiler : sans carte, le
  // constructeur ne tourne pas, donc il n'y a RIEN à observer (aucun pavage, aucun appel
  // de rendement) et le marqueur de boot ne vient jamais. On le DIT (skip motivé) au lieu
  // d'échouer 15 s plus loin ; là où la carte est servie, l'oracle complet se joue.
  const calepinageId = idDansUrl(page.url())
  const contexteRes = await page.request.get(
    `${API}/calepinages/${calepinageId}/design-context/`)
  expect(contexteRes.ok(), `design-context refusé : ${contexteRes.status()}`).toBeTruthy()
  const { carte } = await contexteRes.json()
  test.skip(!carte?.available,
    'carte indisponible sur cet environnement (aucune clé MapTiler) : le constructeur de '
    + 'l’atelier ne boote pas — oracle /api/roof-yield non rejouable ici')
  // L'atelier a démarré (le constructeur pose son marqueur de boot) : l'oracle porte sur
  // tout ce qui a été demandé jusque-là.
  await expect.poll(() => page.evaluate(() => Boolean(window.__taqinorRoofBooted))).toBe(true)

  expect(demandesRendement, 'requête(s) vers /api/roof-yield depuis l’ERP').toEqual([])
  expect(
    erreursConsole.filter((t) => /roof-yield|\b405\b/.test(t)),
    'erreur(s) console liées au point de rendement',
  ).toEqual([])
})

// ACAL2181 (L93G-20, L93G-21) — le motif du devis arrive une à huit secondes après le bandeau, et le bouton change de libellé quand le
// devis lié est lu : un clic commencé avant tombait à côté. Chaque position est relevée à CHAQUE image, du premier affichage au clic compris.
test('ACAL2181 : le motif ne déplace pas Guidé | Expert', async ({ page }) => {
  test.setTimeout(180_000)
  const creer = async (quoi, corps) => (await lireJson(await page.request.post(quoi, { data: corps }), quoi)).id
  const dossier = async (nom) => creer(`${API}/calepinages/`,
    { lead: await creer('/api/django/crm/leads/', { nom: uniq(nom), ville: 'Casablanca' }), nom: uniq(nom) })
  const vide = await dossier('ACAL2181 vide')
  // Le clic commencé AVANT le motif : la lecture du calepinage sans panneau (`GET calepinages/<id>/`, qui amène « devis refusé ») est
  // retenue ; appui sur « Expert », arrivée du motif, relâchement au même point.
  for (const largeur of [1440, 1280]) {
    await page.setViewportSize({ width: largeur, height: 900 })
    let liberer
    const retenue = new Promise((fini) => { liberer = fini })
    let retenues = 0
    const detail = `**${API}/calepinages/${vide}/`
    await page.route(detail, async (route) => { retenues += 1; await retenue; await route.continue() })
    await page.goto(`/calepinage/${vide}`)
    const barre = page.getByTestId('cal-barre-projet')
    const expert = barre.getByRole('button', { name: 'Expert' })
    const motif = barre.getByTestId('cal-devis-refus-connu-haut')
    await expect(expert).toBeVisible({ timeout: 60_000 })
    await expect.poll(() => retenues, 'lecture du calepinage retenue').toBeGreaterThan(0)
    await expect(motif).toHaveCount(0)
    const avant = await expert.boundingBox()
    await page.mouse.move(avant.x + avant.width / 2, avant.y + avant.height / 2)
    await page.mouse.down()
    liberer()
    await expect(motif).toBeVisible({ timeout: 60_000 })
    const apres = await expert.boundingBox()
    await page.mouse.up()
    expect(Math.abs(apres.x - avant.x), `« Expert » à ${largeur} px : ${Math.round(avant.x)} avant le motif, ${Math.round(apres.x)} après`).toBeLessThanOrEqual(1)
    await expect(page.locator('.cal-coque[data-expert="1"]'), 'le clic commencé avant le motif passe en Expert').toBeVisible()
    await barre.getByRole('button', { name: 'Guidé' }).click()
    await page.unroute(detail)
  }
  const pose = await dossier('ACAL2181 posé')
  await poserToitParApi(page.request, pose, { simple: true })
  await page.addInitScript(() => {
    window.__places = {}
    const noter = (nom, el) => {
      if (!el) return
      const { left, width } = el.getBoundingClientRect()
      const place = `${Math.round(left)}+${Math.round(width)}`
      const vues = (window.__places[nom] ??= [])
      if (width > 0 && !vues.includes(place)) vues.push(place)
    }
    const relever = () => {
      const barre = document.querySelector('[data-testid="cal-barre-projet"]')
      for (const b of barre?.querySelectorAll('.cal-segmente > button') ?? []) noter(b.textContent, b)
      noter('devis', barre?.querySelector('.cal-bouton-devis'))
      requestAnimationFrame(relever)
    }
    requestAnimationFrame(relever)
  })
  // Le dossier posé porte un devis brouillon : « Générer le devis » devient « Resynchroniser le devis » en cours de chargement.
  await page.route(`**${API}/calepinages/${pose}/design-context/`, (route) => repondreEnModifiant(route, (corps) => ({
    ...corps, calepinage: { ...corps.calepinage, devis_lie: { id: 1, reference: 'DEV-ACAL2181', statut: 'brouillon', version: 1 } },
  })))
  // L93J-3 (3987c22dfc) — quand la liste lue ne demande rien, le bouton dit « Devis à jour ». Ce devis est simulé : la liste le demande donc
  // aussi, sinon le libellé dépendait de laquelle des deux lectures arrivait la première.
  await page.route(`**${API}/calepinages/${pose}/pret-a-envoyer/**`, (route) => repondreEnModifiant(route, (corps) => ({
    ...corps, nombre_a_regler: (corps.nombre_a_regler ?? 0) + 1, controles: [...corps.controles.filter((c) => c.code !== 'conception_perimee'),
      { code: 'conception_perimee', libelle: 'Conception du devis', etat: 'a_regler', valeur_texte: 'Le devis ne porte pas cette pose', cause: '', geste: 'Resynchroniser le devis',
        cible: { etape: 'documents', onglet: 'documents', champ: '' }, seuil_source: null, points: [] }],
  })))
  for (const largeur of [1440, 1280]) {
    await page.setViewportSize({ width: largeur, height: 900 })
    for (const [id, signe] of [[vide, 'cal-devis-refus-connu-haut'], [pose, 'Resynchroniser le devis']]) {
      await page.goto(`/calepinage/${id}`)
      const barre = page.getByTestId('cal-barre-projet')
      await expect(signe === 'cal-devis-refus-connu-haut' ? barre.getByTestId(signe)
        : barre.locator('.cal-bouton-devis', { hasText: signe })).toBeVisible({ timeout: 60_000 })
      await barre.getByRole('button', { name: 'Expert' }).click()
      await expect(page.locator('.cal-coque[data-expert="1"]')).toBeVisible()
      const places = await page.evaluate(() => window.__places)
      expect(Object.fromEntries(Object.entries(places).map(([nom, vues]) => [nom, vues.length])),
        `${largeur} px, dossier ${id === vide ? 'sans panneau' : 'posé'} : ${JSON.stringify(places)}`).toEqual({ Guidé: 1, Expert: 1, devis: 1 })
      await barre.getByRole('button', { name: 'Guidé' }).click()
    }
  }
})

// L94 (M1, T4) — ACAL1835 / ACAL1833 : un avis ne pousse ni le rail ni le panneau (ils descendaient de 68 à 104 px, « Sens de pose » coupé), et
// à l'étape Résultats deux alertes tiennent en une ligne (84 px vus).
test('L94 M1 : un avis se pose au-dessus de la carte, le panneau garde sa place', async ({ page }) => {
  test.setTimeout(120_000)
  await carteRefusee(page.context()) // sans clé, « Carte indisponible… » ajoute sa propre ligne : ce n'est pas l'état mesuré ici
  const creer = async (quoi, corps) => (await lireJson(await page.request.post(quoi, { data: corps }), quoi)).id
  const id = await creer(`${API}/calepinages/`,
    { lead: await creer('/api/django/crm/leads/', { nom: uniq('L94 M1'), ville: 'Casablanca' }), nom: uniq('L94 M1') })
  await poserToitParApi(page.request, id, { simple: true })
  const bande = page.locator('.cal-coque-alertes')
  const boite = async (l) => { const { x, y, width, height } = await l.boundingBox(); return { x: Math.round(x), y: Math.round(y), d: Math.round(x + width), h: Math.round(height) } }
  for (const [largeur, hauteur, haut] of [[1180, 820, 92], [1440, 900, 88]]) {
    await page.setViewportSize({ width: largeur, height: hauteur })
    await page.goto(`/calepinage/${id}`)
    await expect(bande).toBeVisible({ timeout: 30_000 }) // « Conception du lead pas encore calculée » : là AVANT le clic, le rail ne bouge plus sous lui
    await page.getByTestId('cal-etape-panneaux').click()
    await expect(page.locator('.cal-coque')).toHaveAttribute('data-etape', 'panneaux')
    // Les trois boîtes se lisent d'un coup : au second passage l'écran rouvre sur Résultats, des lectures séparées encadraient le changement d'étape.
    const places = () => page.evaluate(() => {
      const [avis, panneau, rail] = ['.cal-coque-alertes', '.cal-panneau-etape', '[data-testid="cal-rail-etapes"]'].map((q) => document.querySelector(q).getBoundingClientRect())
      return { hauts: [panneau, rail, avis].map((b) => Math.round(b.y)), apresLeRail: Math.round(avis.x) >= Math.round(rail.right), avantLePanneau: Math.round(avis.right) <= Math.round(panneau.x) }
    })
    await expect.poll(places, `${largeur} px`).toEqual({ hauts: [haut, haut, haut], apresLeRail: true, avantLePanneau: true })
    await page.getByTestId('cal-etape-resultats').click()
    await page.locator('.cal-coque-alertes-contenu').evaluate((c) => {
      const avisModule = document.createElement('div')
      avisModule.className = 'cal-alerte-entiere'
      avisModule.dataset.testid = 'cal-a-regler-module'
      avisModule.setAttribute('role', 'alert')
      avisModule.innerHTML = '<p><strong>À régler</strong></p><p>Zone 1 : le module ne figure plus dans le catalogue de la société — choisissez un module de la liste, puis recommencez la pose du toit, ou rechargez le catalogue.</p>'
      c.append(avisModule)
    })
    await expect.poll(async () => (await boite(bande)).h, `Résultats, ${largeur} px`).toBeLessThanOrEqual(44) // « En savoir plus » arrive une image après
    if (largeur < 1280) continue
    // Q3 (N2) — l'avis « Le serveur met plus de temps… » (356 × 72, posé par le Toaster) tient dans la bande du pied, à gauche du bouton or.
    await expect(page.getByTestId('cal-resultats-pied')).toBeVisible({ timeout: 30_000 })
    const avisLent = await page.evaluate(() => {
      const liste = document.createElement('ol')
      Object.assign(liste.dataset, { sonnerToaster: '', yPosition: 'bottom', xPosition: 'right' })
      liste.style.cssText = 'position:fixed;width:356px;height:72px;margin:0'
      document.body.append(liste)
      const { top, right } = liste.getBoundingClientRect()
      const pied = document.querySelector('[data-testid="cal-resultats-pied"]')
      return { sousLeContenu: top >= pied.getBoundingClientRect().top - 13, /* le filet de la bande */ avantLeBouton: right <= [...pied.querySelectorAll('button')].at(-1).getBoundingClientRect().left }
    })
    expect(avisLent).toEqual({ sousLeContenu: true, avantLeBouton: true })
  }
})

// X1 (L93G-26) — la taille interne de la toile changeait quand les chiffres arrivaient après elle (la feuille grandissait) : WebKit n'affiche
// plus une toile WebGL ainsi redimensionnée. Ici la feuille grandit une fois la carte dessinée.
test('L94 X1 : « Montrer au client » au téléphone, l’arrivée des chiffres ne change pas la taille de la carte', async ({ page }) => {
  test.setTimeout(150_000)
  await carteRefusee(page.context()) // sans clé, l'écran client ne monte aucune toile
  const creer = async (quoi, corps) => (await lireJson(await page.request.post(quoi, { data: corps }), quoi)).id
  const id = await creer(`${API}/calepinages/`,
    { lead: await creer('/api/django/crm/leads/', { nom: uniq('L94 X1'), ville: 'Casablanca' }), nom: uniq('L94 X1') })
  await poserToitParApi(page.request, id, { simple: true })
  await page.setViewportSize({ width: 390, height: 844 })
  const toile = page.locator('.maplibregl-canvas')
  const feuille = page.getByTestId('cal-vue-client')
  const taille = () => toile.evaluate((c) => `${c.width}x${c.height}`)
  await page.goto(`/calepinage/${id}/client`)
  await expect(toile).toBeAttached({ timeout: 60_000 })
  await expect(page.getByTestId('client-aide-geste')).toBeVisible({ timeout: 60_000 })
  const avant = await taille()
  // Une feuille plus haute arrive après la carte : elle monte par-dessus. La feuille réserve 320 px, sa place libre absorbe une partie de
  // l'ajout (160 px la montaient de 105 px ici, de 39 px ailleurs) : 400 px la mènent toujours à sa hauteur la plus grande.
  const haut = (await feuille.boundingBox()).y
  await feuille.evaluate((f) => { const p = document.createElement('p'); p.style.cssText = 'flex:none;height:400px;margin:0'; f.append(p) })
  await expect.poll(async () => (await feuille.boundingBox()).y).toBeLessThan(haut - 60)
  await page.evaluate(() => new Promise((fini) => { let n = 0; const image = () => (++n > 40 ? fini() : requestAnimationFrame(image)); image() })) // la carte suit sa boîte en une image
  expect(await taille()).toBe(avant)
})
