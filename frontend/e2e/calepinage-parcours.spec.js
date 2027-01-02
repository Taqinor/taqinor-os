// CAL221 — Parcours AUTONOME du module Calepinage, de bout en bout :
// ouvrir /calepinage → créer un calepinage depuis un LEAD → enregistrer une
// variante → la retenir → générer le devis (action CAL24).
//
// POURQUOI CETTE SPEC EXISTE. La suite Playwright couvre l'AO
// (`ao-parcours.spec.js`), le devis (`devis.spec.js`) et le calepinage TACTILE
// (`calepinage_tactile.spec.js`), mais aucun parcours calepinage AUTONOME : la
// porte du module (CAL34), son écran de création (CAL36), son comparatif de
// variantes (CAL42) et sa sortie devis (CAL38) n'étaient jamais traversés
// ensemble. Une porte qui s'ouvre et un bouton qui répond ne prouvent rien tant
// que le chemin complet n'est pas parcouru une fois.
//
// HOOKS DOM STABLES, JAMAIS UN TEXTE TRADUIT quand un hook existe : les
// `data-testid` `cal-*` et les `id` `cal-nouveau-*` sont posés par les écrans
// eux-mêmes (`features/calepinage/*`). Les rares libellés cités (« Créer le
// calepinage », « Retenir ») sont des noms ACCESSIBLES de boutons, pas des
// textes décoratifs.
//
// MODE STRICT PLAYWRIGHT — les DEUX éléments sont appariés quand un libellé est
// ambigu : « Calepinages » est à la fois l'entrée de nav du module et le titre
// de la liste ; « Nouveau calepinage » est à la fois l'entrée de nav et le
// titre de l'écran de création. Chaque locator est donc porté par son RÔLE
// (`link` vs `heading`), jamais par `getByText`.
//
// UNE VARIANTE EST ENREGISTRÉE PAR L'API, PAS PAR L'ÉCRAN — et c'est dit plutôt
// que caché : aucun écran du module n'expose aujourd'hui de geste « enregistrer
// une variante » (le comparatif CAL42 compare et RETIENT ; l'atelier ne publie
// pas encore ce bouton). La spec utilise donc le contexte de requête
// AUTHENTIFIÉ de Playwright (mêmes cookies que la page) pour poser la variante
// par `POST /api/django/calepinage/calepinages/<id>/variantes/`, exactement
// comme d'autres specs sèment leur donnée ; les gestes suivants (retenir,
// générer le devis) passent, eux, par l'INTERFACE RÉELLE.
import { expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { testSessionFraiche as test, uniq, gotoLeads, createLead, openLead, closeLeadModal, sondeCarte, API_DJANGO, lireJson, assurerSessionPage, poserToitParApi, repondreEnModifiant, listeDe, telephoneMobileUnique } from './helpers'
import { passerEnExpert } from './calepinage-bandeau'
import { poserBanc } from './calepinage-maquettes.banc'

const API = '/api/django/calepinage'
const ATTENTE_DEVIS_MS = 200_000 // l'écran attend la fin de la simulation, 12 relances de 15 s au plus (BoutonDevis.jsx), avant de créer le devis ou de dire le refus

/** L'identifiant du calepinage ouvert, lu sur l'URL de son atelier. */
function idDansUrl(url) {
  const m = /\/calepinage\/(\d+)/.exec(new URL(url).pathname)
  return m ? m[1] : null
}

// ACAL393 — le rail guidé ne montre que les essentiels de l'étape active : un
// onglet expert s'ouvre par son lien `?onglet=<cle>` (il reste visible dans son
// étape), un essentiel par son bouton. Jamais de test qui suppose 36 boutons.
// Coque (22/11) : le rail d'ONGLETS est celui du mode expert (en guidé, la coque monte l'écran de
// l'étape, sans onglets) — un onglet s'ouvre donc par son lien `?onglet=<cle>&mode=expert`.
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
}

test('CAL221: /calepinage → créer depuis un lead → variante → retenir → devis', async ({ page }) => {
  test.setTimeout(420_000)
  // ── 0. Un lead FRAIS, jamais un enregistrement partagé qu'on mute ───────
  await gotoLeads(page)
  const nomLead = await createLead(page, {
    nom: uniq('CAL221 Lead'), facture: 900, ville: 'Casablanca',
  })

  // ── 1. LA PORTE AUTONOME DU MODULE (CAL34) ─────────────────────────────
  await page.goto('/calepinage')
  // Appariement strict : l'entrée de NAV et le TITRE portent le même mot.
  await expect(page.getByRole('link', { name: 'Calepinages' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Calepinages' })).toBeVisible()

  // ── 2. CRÉER DEPUIS UN LEAD (CAL36) ────────────────────────────────────
  // Idem : le lien de nav, puis le titre de l'écran atteint.
  await page.getByRole('link', { name: 'Nouveau calepinage' }).click()
  await expect(page.getByRole('heading', { name: 'Nouveau calepinage' })).toBeVisible()

  // L'onglet « Lead » est l'onglet par défaut ; on le désigne explicitement
  // pour que la spec reste vraie le jour où l'ordre des onglets change.
  await page.getByRole('tab', { name: 'Lead' }).click()
  await page.locator('#cal-nouveau-lead').getByRole('combobox').click()
  await page.getByRole('searchbox').fill(nomLead)
  await page.getByRole('option', { name: new RegExp(nomLead) }).first().click()

  const nomCalepinage = uniq('CAL221 Toiture')
  await page.locator('#cal-nouveau-nom').fill(nomCalepinage)
  await page.getByRole('button', { name: 'Créer le calepinage' }).click()

  // ── 3. L'ATELIER DU CALEPINAGE CRÉÉ ────────────────────────────────────
  await expect(page).toHaveURL(/\/calepinage\/\d+/)
  // Coque (22/11) : le bloc de l'atelier vit sous « Avancé » en guidé — monté, pas visible.
  await expect(page.getByTestId('cal-atelier-panneaux')).toBeAttached()
  const calepinageId = idDansUrl(page.url())
  expect(calepinageId, 'aucun identifiant de calepinage dans l’URL').toBeTruthy()
  // Lot 73 (toit-vide) — un toit tracé, posé par l'API puis atelier rechargé : sans toit, la garde « aucun toit tracé » ferme
  // les étapes après le Toit en Guidé (ACAL2168) et l'onglet demandé retombe sur « pente ».
  // Lot 97 (fiche L96H-ACAL1286) — `simple` : le toit seul, sans le champ au sol ni l'ombrière de l'exemple. Avec eux le
  // dossier porte 148 panneaux (106,56 kWc), que « Retenir » refuse à bon droit là où le catalogue n'a pas l'onduleur
  // pour eux (409, raison dite à l'écran) : ce parcours joue une variante retenue, pas un refus électrique.
  await poserToitParApi(page.request, calepinageId, { simple: true })
  await page.reload()
  await expect(page.getByTestId('cal-rail-etapes')).toBeVisible()

  // ── 4. ENREGISTRER UNE VARIANTE (CAL21, par l'API — voir l'en-tête) ────
  // ACON26 — on ne retient qu'une variante DESSINÉE (roof_layout absent ou
  // {} ⇒ 409 nommé). La variante porte donc la conception COURANTE du
  // calepinage, exactement comme le geste « Enregistrer la variante » de
  // VariantesCompare.jsx ; `zones` garantit un document non vide sur un
  // calepinage tout juste créé.
  // La conception se lit sur `layout/` : le détail du calepinage ne la sert pas, et une variante vide, retenue,
  // effaçait la pose (sans aucun panneau, « Générer le devis » est inactif).
  const lu = await page.request.get(`${API}/calepinages/${calepinageId}/layout/`)
  expect(lu.ok(), `GET layout (${lu.status()})`).toBeTruthy()
  const courant = (await lu.json())?.roof_layout
  const conception = {
    ...(courant && typeof courant === 'object' ? courant : {}),
    zones: Array.isArray(courant?.zones) ? courant.zones : [],
  }
  const creation = await page.request.post(
    `${API}/calepinages/${calepinageId}/variantes/`,
    { data: { nom: 'CAL221 Variante', roof_layout: conception } },
  )
  expect(creation.ok(),
    `le serveur a refusé la variante : ${creation.status()} ${await creation.text()}`)
    .toBeTruthy()

  // ── 5. LA RETENIR, PAR L'ÉCRAN (CAL42) ─────────────────────────────────
  // Coque (22/11) : les liens de l'atelier vivent sous « Avancé » en guidé.
  await page.getByTestId('cal-rail-avance').click()
  await page.getByTestId('cal-lien-variantes').click()
  await expect(page).toHaveURL(/\/calepinage\/\d+\?onglet=variantes/)
  const tableau = page.getByTestId('cal-tableau-variantes')
  await expect(tableau).toBeVisible()

  // Mode strict : plusieurs colonnes peuvent porter un bouton « Retenir ».
  // On agit sur la PREMIÈRE, explicitement, plutôt que sur un locator ambigu.
  const aRetenir = tableau.getByRole('button', { name: 'Retenir' })
  if (await aRetenir.count() > 0) {
    await aRetenir.first().click()
  }
  // Après le geste, une variante EST retenue : la colonne l'annonce et son
  // bouton a disparu (le comparatif rend « Retenue », pas un bouton de plus).
  await expect(page.locator('[data-testid^="cal-retenue-"]').first()).toBeVisible()

  // ── 6. GÉNÉRER LE DEVIS (CAL24/CAL38), par l'écran ─────────────────────
  // Coque (22/11) : le bouton de devis du bloc de l'atelier est celui du mode expert (en guidé, il est à l'étape Documents).
  await page.goto(`/calepinage/${calepinageId}?mode=expert`)
  const bloc = page.getByTestId('cal-bouton-devis')
  await expect(bloc).toBeVisible()

  // La sortie devis a DEUX visages selon qu'un devis est déjà lié au
  // calepinage : « Générer le devis » (aucun devis) ou « Resynchroniser le
  // devis » (déjà lié). On apparie les DEUX plutôt que d'en supposer un.
  const generer = page.getByTestId('cal-generer-devis')
  const resynchroniser = page.getByTestId('cal-resynchroniser-devis')
  await expect(generer.or(resynchroniser)).toBeVisible()

  if (await generer.count() > 0) {
    await generer.click()
    // Le geste aboutit : soit le devis est créé (l'écran navigue vers sa conception,
    // ou bascule sur la resynchronisation), soit le SERVEUR refuse en NOMMANT le champ
    // fautif — jamais un bouton muet.
    await expect.poll(async () => /\/ventes\/devis\/\d+\/design/.test(page.url())
      || await resynchroniser.or(page.getByTestId(/^cal-devis-(refus|conflit-plus)$/)).first().isVisible(),
    { timeout: ATTENTE_DEVIS_MS }).toBe(true)
  } else {
    // Déjà lié : le parcours s'achève sur la resynchronisation, qui est la
    // MÊME sortie CAL24/CAL25 côté serveur.
    await expect(resynchroniser).toBeEnabled()
  }
})

// CALX1 — LE RAIL D'ONGLETS : trois onglets ouverts À LA SUITE, sur le même
// écran, sans jamais taper une URL.
//
// POURQUOI. Treize écrans du module étaient déclarés dans `module.config.jsx`
// et servis par le routeur sans qu'aucun `Link` ni `navigate` du dépôt n'y
// mène : livrés, et introuvables. Le test unitaire prouve que le registre
// monte le bon composant ; cette spec prouve l'autre moitié — qu'un
// utilisateur les ATTEINT depuis l'atelier, en un clic chacun, et que l'URL
// garde la trace de l'onglet ouvert (`?onglet=<cle>`, lien partageable).
//
// HOOKS DOM, PAS DE TEXTE : les onglets portent `data-testid="cal-onglet-<cle>"`
// (`features/calepinage/atelier/Rail.jsx`) et le panneau
// `data-testid="cal-onglet-panneau"`. Les clés citées ici sont celles du
// registre `atelier/onglets.js` ; ce sont AUSSI les derniers segments des
// routes profondes historiques, qui restent servies.
//
// TROIS ONGLETS SANS DONNÉE DE CALCUL : « Pente », « Horizon lointain » et
// « Dossiers réglementaires » s'ouvrent sur un calepinage tout juste créé.
// On n'attend AUCUN chiffre — un calepinage neuf n'a rien calculé, et exiger
// un résultat ici ferait de cette spec un test du moteur.
test('CALX1: l’atelier ouvre trois onglets de suite, sans quitter l’écran', async ({ page }) => {
  await gotoLeads(page)
  const nomLead = await createLead(page, {
    nom: uniq('CALX1 Lead'), facture: 900, ville: 'Casablanca',
  })

  await page.goto('/calepinage/nouveau')
  await expect(page.getByRole('heading', { name: 'Nouveau calepinage' })).toBeVisible()
  await page.getByRole('tab', { name: 'Lead' }).click()
  await page.locator('#cal-nouveau-lead').getByRole('combobox').click()
  await page.getByRole('searchbox').fill(nomLead)
  await page.getByRole('option', { name: new RegExp(nomLead) }).first().click()
  await page.locator('#cal-nouveau-nom').fill(uniq('CALX1 Toiture'))
  await page.getByRole('button', { name: 'Créer le calepinage' }).click()

  await expect(page).toHaveURL(/\/calepinage\/\d+/)
  // Coque : en guidé, le rail des étapes (à gauche) ; le rail d'onglets vit dans « Avancé » / expert.
  const rail = page.getByTestId('cal-rail-etapes')
  await expect(rail).toBeVisible()
  // Sans `?onglet=`, aucun panneau d'onglet n'est ouvert (la coque montre l'écran de l'étape).
  await expect(page.getByTestId('cal-onglet-panneau')).toHaveCount(0)

  const calepinageId = idDansUrl(page.url())
  expect(calepinageId, 'aucun identifiant de calepinage dans l’URL').toBeTruthy()

  for (const cle of ['pente', 'horizon', 'dossiers']) {
    await ouvrirOngletRail(page, cle)
    // 1. l'onglet devient l'onglet actif ; 2. son panneau s'affiche ;
    // 3. l'URL porte la clé — un lien copié ici rouvre le même onglet.
    await expect(page.getByTestId(`cal-onglet-${cle}`)).toHaveAttribute('aria-selected', 'true')
    await expect(page.getByTestId('cal-onglet-panneau')).toBeVisible()
    await expect(page).toHaveURL(new RegExp(`onglet=${cle}`))
    // Jamais un écran blanc : soit le panneau a du contenu, soit il NOMME son
    // échec (`cal-onglet-erreur`) — les deux sont visibles, aucun ne l'est pas.
    await expect(page.getByTestId('cal-onglet-erreur')).toHaveCount(0)
  }

  // La route profonde historique reste servie : le lien envoyé hier s'ouvre
  // encore aujourd'hui, sur le même écran que l'onglet.
  // Un toit avec ses panneaux : sans pose, le motif du devis inactif remplit la barre du haut et Guidé | Expert passe dans « Plus ».
  await poserToitParApi(page.request, calepinageId)
  await page.goto(`/calepinage/${calepinageId}/pente`)
  await expect(page).toHaveURL(/onglet=pente/)
  // Coque (22/11) : le formulaire de pente vit dans le rail d'onglets du mode expert (l'étape Toit guidée a sa carte).
  await page.getByTestId('cal-barre-projet').getByRole('button', { name: 'Expert' }).click()
  await expect(page.getByTestId('cal-pente')).toBeVisible()
})

// CALX130 — LE PARCOURS ENRICHI DU LOT 2, DE BOUT EN BOUT.
//
// POURQUOI CETTE SPEC EXISTE. Les gestes ajoutés par le lot 2 (angles droits CALX89,
// insertion de sommet CALX91, obstacle polygonal CALX103, cible d'optimisation CALX114,
// course du soleil CALX118, correction de type d'arête CALX94, choix de module CALX109)
// avaient chacun leur vitest, mais aucune traversée COMPLÈTE ne prouvait qu'un utilisateur
// réel les enchaîne sur le MÊME calepinage, les enregistre, et les retrouve intacts à la
// réouverture — exactement le piège que PACT10 nomme (l'écran AO du 03/08/2026, 0 clé sur 6
// concordante, faute d'un contrat/parcours vérifié de bout en bout).
//
// FIX-RP9 — CALX94/CALX109 ÉTAIENT INJOIGNABLES, ET C'EST MAINTENANT CORRIGÉ. Les deux
// panneaux s'ancrent sur `ctx.dom.areasWindowEl` (`apps/web/src/scripts/roofPro11/edgesUi.ts:249`,
// `.../zones.ts:691-692`), lui-même lu depuis `#rp9-areas-window`
// (`apps/web/src/scripts/roof-tool-pro11.ts:357`). Cet id n'existait QUE dans la page de
// démonstration `apps/web/src/pages/preview/toiture-3d-pro-11.astro:739` — la page RÉELLE
// `pages/ventes/ToitureDesign.jsx`, servie par `/calepinage/:id` comme par `/devis-design/:id`,
// ne rendait NULLE PART ce conteneur (CALX109 listait pourtant `ToitureDesign.jsx` parmi ses
// fichiers : un reliquat d'acceptation). Le conteneur (même contenu/emplacement que la page
// publique) est maintenant posé dans `ToitureDesign.jsx`, juste après `#rp9-results` — les deux
// gestes sont donc joués ci-dessous, avec preuve de persistance comme les cinq autres.
test('CALX130: angles droits, sommet inséré, obstacle polygonal, cible d’optimisation, course du soleil, arête corrigée, module choisi — relus à l’identique', async ({ page }) => {
  // ── 0. Un lead FRAIS, un calepinage FRAIS créé depuis lui (même patron que CAL221) ──
  await page.context().addInitScript(sondeCarte) // H7 — la carte de l'atelier, lue pour l'amener à l'échelle d'un toit (1bis)
  await gotoLeads(page)
  const nomLead = await createLead(page, {
    nom: uniq('CALX130 Lead'), facture: 900, ville: 'Casablanca',
  })

  // ── 0bis. CALX109 — UN MODULE RÉEL DU CATALOGUE, posé par l'API (même patron que la
  // variante CAL221 : l'écran ne sait pas SAISIR une fiche technique, seul le geste de
  // CHOIX se joue à l'écran). Fiche complète (longueur/largeur/puissance crête) pour que
  // `apps.stock.selectors.dimensions_de_pose` la rende SÉLECTIONNABLE (jamais grisée) —
  // posé AVANT la création du calepinage : le catalogue est lu une fois, à l'ouverture de
  // l'atelier (`calepinageApi.calepinages.modulesDisponibles`).
  const nomModule = uniq('CALX109 Module')
  const produitRes = await page.request.post('/api/django/stock/produits/', {
    data: { nom: nomModule, prix_vente: '1000.00' },
  })
  expect(produitRes.ok(),
    `produit module refusé : ${produitRes.status()} ${await produitRes.text()}`).toBeTruthy()
  const { id: produitId } = await produitRes.json()
  const ficheRes = await page.request.post('/api/django/stock/fiches-techniques/', {
    data: {
      produit: produitId, type_fiche: 'module',
      longueur_mm: 2384, largeur_mm: 1303, pmax_wc: 720,
    },
  })
  expect(ficheRes.ok(),
    `fiche technique refusée : ${ficheRes.status()} ${await ficheRes.text()}`).toBeTruthy()
  const moduleIdAttendu = `produit-${produitId}`

  await page.goto('/calepinage/nouveau')
  await expect(page.getByRole('heading', { name: 'Nouveau calepinage' })).toBeVisible()
  await page.getByRole('tab', { name: 'Lead' }).click()
  await page.locator('#cal-nouveau-lead').getByRole('combobox').click()
  await page.getByRole('searchbox').fill(nomLead)
  await page.getByRole('option', { name: new RegExp(nomLead) }).first().click()
  await page.locator('#cal-nouveau-nom').fill(uniq('CALX130 Toiture'))
  await page.getByRole('button', { name: 'Créer le calepinage' }).click()

  await expect(page).toHaveURL(/\/calepinage\/\d+/)
  const calepinageId = idDansUrl(page.url())
  expect(calepinageId, 'aucun identifiant de calepinage dans l’URL').toBeTruthy()

  // ── 0ter. PRÉREQUIS D'ENVIRONNEMENT : UNE CARTE SERVIE (FIX-M5-E2E). ─────
  // Tous les gestes ci-dessous vivent dans le CONSTRUCTEUR (`initRoofToolPro8`
  // → `createMapDraw`, qui crée lui-même `#rp9-snap-angle`). Or l'atelier ne le
  // boote QUE si le serveur publie une carte (`design-context` → `carte`, lue
  // par `_config_carte()` dans `PUBLIC_MAPTILER_KEY`) ; sans elle il s'arrête
  // en NOMMANT la panne (`ToitureDesign.jsx` `bootCalepinage`) — et `#rp9-map`,
  // simple conteneur JSX, reste « visible » quand même. Le job e2e de la CI ne
  // pose AUCUNE clé MapTiler (secret non provisionné) : ce parcours n'y est
  // donc pas rejouable, et il le DIT (skip motivé) au lieu d'échouer 15 s plus
  // loin sur une puce jamais créée. La vérité vient du SERVEUR (même porte que
  // l'écran), jamais d'une variable devinée côté spec : là où la carte est
  // servie, le parcours complet se joue, inchangé.
  const contexteRes = await page.request.get(
    `${API}/calepinages/${calepinageId}/design-context/`)
  expect(contexteRes.ok(),
    `design-context refusé : ${contexteRes.status()}`).toBeTruthy()
  const { carte } = await contexteRes.json()
  if (!carte?.available) {
    // Même sans carte, l'écran ne montre jamais une carte morte muette.
    await expect(page.getByRole('alert').filter({ hasText: 'clé MapTiler' })).toBeVisible()
  }
  test.skip(!carte?.available,
    'carte indisponible sur cet environnement (le serveur ne publie aucune clé MapTiler) : '
    + 'le constructeur de l’atelier ne boote pas — gestes CALX89…CALX109 non rejouables ici')

  // Coque (22/11) : les contrôles du constructeur (`#rp9-snap-angle`, `#rp9-obs-*`, `#rp9-results`, rangées sous
  // la carte) sont ceux du mode EXPERT (« Avancé » en guidé est une feuille à part, sans eux).
  if (!(await page.getByTestId('cal-mode-expert').isChecked())) await passerEnExpert(page)

  // ── 1. LA CARTE ──────────────────────────────────────────────────────────
  const map = page.locator('#rp9-map')
  await expect(map).toBeVisible({ timeout: 20_000 })
  // ── 1bis. À L'ÉCHELLE D'UN TOIT (H7). Le lead de cette spec n'a pas de position GPS : l'atelier ouvre la carte au
  // niveau du PAYS (« carte au niveau Maroc »), où le rectangle de 220 × 150 px couvrirait ~140 000 km² — le pavage
  // le refuse et aucun geste suivant n'a de sens. La navigation n'est pas le sujet de ce parcours (les gestes le
  // sont) : la carte est amenée au zoom 20, centre inchangé, vue de dessus, par la sonde (même que ACAL440). ──
  await expect.poll(() => page.evaluate(() => Boolean(window.__carte440?.())), { timeout: 60_000 }).toBe(true)
  await page.evaluate(() => window.__carte440().jumpTo({ zoom: 20, pitch: 0, bearing: 0 }))
  const alEchelle = () => expect.poll(() => page.evaluate(() => { // un recadrage de l'ouverture peut suivre le saut : il est alors refait
    const m = window.__carte440()
    if (!m.isMoving() && Math.abs(m.getZoom() - 20) >= 0.01) m.jumpTo({ zoom: 20, pitch: 0, bearing: 0 })
    return !m.isMoving() && Math.abs(m.getZoom() - 20) < 0.01
  }), { timeout: 30_000 }).toBe(true)
  await alEchelle()
  // La coque se met en page en plusieurs temps (bandeau, feuille, rangées) : on ne mesure la carte qu'une fois
  // sa boîte ET celle de la rangée « Terminer le tracé » identiques sur deux lectures successives.
  const lireBoites = async () => ({
    carte: await map.boundingBox(),
    garde: (await page.locator('#rp9-finish').locator('..').boundingBox())?.y ?? null,
  })
  let box = null
  let gardeY = null
  for (let essai = 0, avant = ''; essai < 40; essai += 1) {
    const l = await lireBoites()
    const cle = JSON.stringify(l)
    if (l.carte && cle === avant) { box = l.carte; gardeY = l.garde; break }
    avant = cle
    await page.waitForFunction((t) => performance.now() - t > 250, await page.evaluate(() => performance.now()), { polling: 50 })
  }
  expect(box, 'le canvas de la carte doit avoir une taille stable').toBeTruthy()
  const cx = box.x + box.width / 2

  // ── 2. CALX89 — ANGLES DROITS, armés AVANT le tracé (puce créée par le
  // constructeur lui-même, `mapDraw.ts ensureAngleChip`, éteinte par défaut). ──
  const angleChip = page.locator('#rp9-snap-angle')
  await expect(angleChip).toBeVisible()
  await angleChip.click()
  await expect(angleChip).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('#rp9-status')).toContainText('Angles droits', { timeout: 5_000 })

  // ── 3. TRACER un rectangle À LA SOURIS. Même chemin que le tap tactile
  // (CAL107 : « le `click` de MapLibre est synthétisé après un tap sans glissé —
  // même chemin que l'ajout d'un sommet de tracé ») : on rejoue exactement le
  // patron de `calepinage_tactile.spec.js`, souris au lieu du doigt. ──────────
  // Coque (22/11) : « Terminer le tracé » / « Annuler le dernier point » sont remontés au-dessus de la barre
  // d'outils (L1) ; le rectangle se trace AU-DESSUS d'eux (même surface qu'avant : 220 × 150 px).
  const haut = box.y + 60
  const garde = (gardeY ?? (box.y + box.height)) - 44 // la rangée (44 px) n'apparaît qu'au premier point : elle couvrait le 4e coin sur une carte basse
  const h = Math.max(80, Math.min(150, garde - 16 - haut))
  const demi = Math.round(16500 / h)
  const corners = [
    { x: cx - demi, y: haut },
    { x: cx + demi, y: haut },
    { x: cx + demi, y: haut + h },
    { x: cx - demi, y: haut + h },
  ]
  await alEchelle() // un recadrage tardif de l'ouverture (niveau pays) rendait le tracé « trop grand »
  // Les coins en coordonnées de la carte : le contour fermé, l'atelier RECADRE le toit dans la zone libre (ACAL1801), les
  // pixels cliqués ne sont plus ceux du toit — le milieu de l'arête se relit par la carte après le recadrage.
  const coinsGeo = await page.evaluate((cs) => {
    const m = window.__carte440()
    const r = m.getContainer().getBoundingClientRect()
    return cs.map((c) => m.unproject([c.x - r.left, c.y - r.top]).toArray())
  }, corners)
  const undoPoint = page.locator('#rp9-undo-point')
  for (const pt of corners) {
    await page.mouse.click(pt.x, pt.y)
    await expect(undoPoint).toBeEnabled({ timeout: 10_000 })
    // Fenêtre anti-double-clic (W77, 240 ms) laissée s'écouler avant le coin
    // suivant, sinon deux clics rapprochés seraient lus comme UN double-clic.
    await page.waitForFunction(
      (since) => Date.now() - since >= 260, Date.now(), { polling: 50 },
    )
  }
  const finishBtn = page.locator('#rp9-finish')
  await expect(finishBtn).toBeEnabled({ timeout: 10_000 })
  await finishBtn.click()
  await expect(page.locator('#rp9-config')).toBeVisible({ timeout: 10_000 })

  // ── 4. CALX91 — INSÉRER UN SOMMET au milieu du premier côté : double-clic
  // sur l'arête (projeté orthogonal, `obstaclesUi.ts insererSommetAu`), actif
  // uniquement une fois le contour fermé. ──────────────────────────────────
  await expect.poll(() => page.evaluate(() => !window.__carte440().isMoving()), { timeout: 30_000 }).toBe(true)
  const milieuDe = (geo) => page.evaluate((g) => {
    const m = window.__carte440()
    const r = m.getContainer().getBoundingClientRect()
    const [p, q] = [m.project(g[0]), m.project(g[1])]
    return { x: r.left + (p.x + q.x) / 2, y: r.top + (p.y + q.y) / 2 }
  }, geo)
  const milieuArete = await milieuDe(coinsGeo)
  await page.mouse.dblclick(milieuArete.x, milieuArete.y)
  await expect(page.locator('#rp9-status')).toContainText('Sommet inséré', { timeout: 5_000 })

  // ── 5. CALX103 — POSER UN OBSTACLE POLYGONAL : clics successifs, double-clic
  // pour fermer (même geste que le tracé du toit, même garde `isSimplePolygon`). ──
  const polyBtn = page.locator('#rp9-obs-polygone')
  await expect(polyBtn).toBeVisible()
  await polyBtn.click()
  await expect(polyBtn).toHaveAttribute('aria-pressed', 'true')
  // Lot 97 (fiche L96H-ACAL1286) — les trois points se placent sur le toit TEL QU'IL EST À L'ÉCRAN après son recadrage
  // (ACAL1801), autour de son centre et à un sixième de ses côtés : placés avec les pixels d'avant le recadrage, le
  // troisième tombait sur le bord du toit et le double-clic qui ferme l'obstacle touchait le contour.
  const obsPts = await page.evaluate((coins) => {
    const m = window.__carte440()
    const r = m.getContainer().getBoundingClientRect()
    const px = coins.map((c) => m.project(c))
    const centre = { x: r.left + px.reduce((t, p) => t + p.x, 0) / 4, y: r.top + px.reduce((t, p) => t + p.y, 0) / 4 }
    const dx = Math.abs(px[1].x - px[0].x) / 6
    const dy = Math.abs(px[3].y - px[0].y) / 6
    return [
      { x: centre.x - dx, y: centre.y - dy },
      { x: centre.x + dx, y: centre.y - dy },
      { x: centre.x, y: centre.y + dy },
    ]
  }, coinsGeo)
  expect(Math.min(obsPts[1].x - obsPts[0].x, obsPts[2].y - obsPts[0].y), 'le toit recadré est assez grand pour un obstacle').toBeGreaterThan(12)
  for (const pt of obsPts) {
    await page.mouse.click(pt.x, pt.y)
  }
  await page.mouse.dblclick(obsPts[2].x, obsPts[2].y)
  await expect(page.locator('#rp9-obs-edit')).toBeVisible({ timeout: 10_000 })
  await expect(page.locator('#rp9-obs-dims')).toContainText('polygone', { timeout: 5_000 })

  // ── 6. CALX114 — RÉGLER LA CIBLE D'OPTIMISATION : puce créée par le module
  // (`matrix.ts renderCibleChips`), apparue dans `#rp9-results` dès la fermeture
  // du tracé (toit plat par défaut → la matrice se peint tout de suite). ─────
  // Coque : la recommandation (`#rp9-results`, où vivent les puces de cible) accompagne l'étape Panneaux.
  await page.getByTestId('cal-etape-panneaux').click()
  const cibleChip = page.locator('[data-cible="compte"]')
  const comparer = page.locator('details:has(> #rp9-compare-wrap)') // le comparatif, où vivent les puces, s'ouvre replié
  if (!(await comparer.evaluate((d) => d.open))) await comparer.locator('> summary').click()
  await expect(cibleChip).toBeVisible({ timeout: 10_000 })
  await expect(cibleChip).toHaveAttribute('aria-pressed', 'false')
  await cibleChip.click()
  await expect(cibleChip).toHaveAttribute('aria-pressed', 'true')

  // ── 7. CALX118 — OUVRIR L'ONGLET COURSE DU SOLEIL (même patron que CALX1 :
  // hook DOM `data-testid`, jamais un texte traduit). ─────────────────────
  await page.getByTestId('cal-etape-toit').click() // l'onglet vit à l'étape Toit : depuis Panneaux, son lien rechargeait l'atelier et le tracé non enregistré
  await expect(page.getByTestId('cal-onglet-course-soleil')).toBeVisible()
  await ouvrirOngletRail(page, 'course-soleil')
  await expect(page.getByTestId('cal-onglet-course-soleil')).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByTestId('cal-onglet-panneau')).toBeVisible()
  await expect(page.getByTestId('cal-onglet-erreur')).toHaveCount(0)

  // ── 7bis. CALX94 — CORRIGER LE TYPE D'UNE ARÊTE : clic au milieu du côté BAS (le sommet
  // CALX91 est sur le côté HAUT, l'obstacle près du centre). ─────────────────────────────
  const edgeModeBtn = page.locator('#rp9-edge-mode')
  await expect(edgeModeBtn).toBeVisible({ timeout: 10_000 })
  await edgeModeBtn.click()
  await expect(edgeModeBtn).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(() => page.evaluate(() => !window.__carte440().isMoving()), { timeout: 30_000 }).toBe(true)
  const milieuBas = await milieuDe(coinsGeo.slice(2))
  await page.mouse.click(milieuBas.x, milieuBas.y)
  const edgeInfo = page.locator('#rp9-edge-info')
  await expect(edgeInfo).toContainText('Arête nº', { timeout: 5_000 })
  // L'arête sélectionnée est NOMMÉE dans le texte — on lit son numéro plutôt que de
  // supposer un index (CALX91 a déjà décalé l'ordre des sommets en insérant un point).
  const infoArete = (await edgeInfo.textContent()) ?? ''
  const numeroArete = Number(/Arête nº(\d+)/.exec(infoArete)?.[1])
  expect(numeroArete, `numéro d’arête introuvable dans « ${infoArete} »`).toBeGreaterThan(0)
  await page.locator('#rp9-edge-type').selectOption('faitage')
  await expect(edgeInfo).toContainText('Faîtage', { timeout: 5_000 })
  await expect(edgeInfo).toContainText('corrigé à la main', { timeout: 5_000 })
  await edgeModeBtn.click() // désarme le mode — rend le clic carte au tracé/obstacles
  await expect(edgeModeBtn).toHaveAttribute('aria-pressed', 'false')

  // ── 7ter. CALX109 — CHOISIR UN MODULE DU STOCK sur le pan actif : celui posé en 0bis
  // (fiche complète) est SÉLECTIONNABLE — jamais l'un des modèles grisés. ─────────
  const moduleSelect = page.locator('#rp9-pan-module-select')
  await expect(moduleSelect).toBeVisible({ timeout: 10_000 })
  await moduleSelect.selectOption({ label: nomModule })
  await expect(page.locator('#rp9-status')).toContainText('choisi pour tout le toit', { timeout: 10_000 })

  // ── 8. ENREGISTRER le calepinage (CAL37, bouton unique du BANDEAU du projet
  // depuis la coque — ACAL1286 —, JAMAIS un statut ni un devis touché — règle #4). ─────
  const bandeau = page.getByTestId('cal-barre-projet')
  const enregistrer = bandeau.getByRole('button', { name: 'Enregistrer le calepinage' })
  await expect(enregistrer).toBeVisible()
  await enregistrer.click()
  await expect(page.getByTestId('cal-erreur-enregistrement')).toHaveCount(0, { timeout: 15_000 })
  // Enregistré : le bouton disparaît, l'état « ✓ Enregistré … » le remplace (rien n'a changé depuis).
  await expect(bandeau.getByTestId('cal-etat-enregistrement')).toContainText(/Enregistré/, { timeout: 15_000 })
  await expect(page.getByRole('button', { name: 'Enregistrer le calepinage' })).toHaveCount(0) // nulle part sur la page

  // ── 9. RELU À L'IDENTIQUE, PAR LE DOCUMENT SERVEUR : obstacle polygonal (CALX85/103), cible
  // (CALX88/114), arête corrigée (CALX94), module choisi (CALX109). ─────────────────────────
  const detail = await page.request.get(`${API}/calepinages/${calepinageId}/layout/`) // la fiche ne sert plus le document
  expect(detail.ok(), `GET calepinage (${detail.status()})`).toBeTruthy()
  const layout = (await detail.json())?.roof_layout ?? {}
  const zones = Array.isArray(layout.zones) ? layout.zones : []
  const aUnObstaclePolygonal = zones.some(
    (z) => Array.isArray(z.obstacles)
      && z.obstacles.some((o) => o.forme === 'polygone' && Array.isArray(o.contour)),
  )
  expect(aUnObstaclePolygonal, 'l’obstacle polygonal doit survivre à l’enregistrement').toBeTruthy()
  expect(layout.optimisation?.cible, 'la cible d’optimisation doit survivre à l’enregistrement').toBe('compte')

  // CALX94 — l'arête corrigée à la main (index 0-based = le numéro lu à l'écran − 1)
  // porte le type choisi ET `manuel: true` — jamais re-déduite en silence.
  const areteEcrite = zones
    .flatMap((z) => (Array.isArray(z.edges) ? z.edges : []))
    .find((e) => e.index === numeroArete - 1)
  expect(areteEcrite, `aucune arête nº${numeroArete} enregistrée parmi ${JSON.stringify(zones.map((z) => z.edges))}`)
    .toBeTruthy()
  expect(areteEcrite?.type, 'le type corrigé (Faîtage) doit survivre à l’enregistrement').toBe('faitage')
  expect(areteEcrite?.manuel, 'la correction doit rester marquée manuelle').toBe(true)

  // CALX109 — le module choisi voyage dans `zones[].geometry.moduleId` (contrat CALX82).
  const moduleEcrit = zones.some((z) => z.geometry?.moduleId === moduleIdAttendu)
  expect(moduleEcrit,
    `moduleId « ${moduleIdAttendu} » introuvable parmi ${JSON.stringify(zones.map((z) => z.geometry?.moduleId))}`)
    .toBeTruthy()

  // ── 10. ROUVRIR LE CALEPINAGE — la cible reste affichée par l'ÉCRAN, cette
  // fois par une VRAIE réhydratation (`prefill.ts semerOptimisationDepuisDocument`),
  // pas seulement lue sur le document serveur. ─────────────────────────────
  // Coque (22/11) : ce test agit sur les contrôles du constructeur — en expert ils sont tous visibles, comme avant.
  await page.goto(`/calepinage/${calepinageId}?mode=expert`)
  await expect(page.locator('#rp9-config')).toBeVisible({ timeout: 20_000 })
  await page.getByTestId('cal-etape-panneaux').click()
  await comparer.locator('> summary').click()
  const cibleChipRouverte = page.locator('[data-cible="compte"]')
  await expect(cibleChipRouverte).toBeVisible({ timeout: 10_000 })
  await expect(cibleChipRouverte).toHaveAttribute('aria-pressed', 'true')
})

// CALX386 — LE PARCOURS COMPLET, DE L'ATELIER AU RETOUR CRM.
//
// POURQUOI CETTE SPEC EXISTE. CAL221 (ci-dessus) traverse création → variante
// (semée par l'API) → retenir → devis, mais son PROPRE en-tête le disait déjà
// à l'écriture de CALX386 : ni la conception, ni la simulation, ni
// l'électrique, ni les documents, ni le retour CRM n'étaient jamais
// traversés — et `e2e-shard` ne joue cette spec QUE dans `release-verify.yml`
// (nightly/manuel), jamais sur une PR. Ce test ajoute les maillons manquants,
// PAR L'INTERFACE, sur un calepinage frais.
//
// TRAVERSÉE, PAS RÉUSSITE FORCÉE. Un calepinage tout juste créé depuis un
// lead n'a NI toiture tracée, NI postes de pertes saisis : `BoutonLancerSimulation`
// (`production/PanneauProduction.jsx`) est lui-même DÉSACTIVÉ tant que
// `pertes`/`cascade.etapes` sont vides (CALX48 — « sans poste de perte, le
// bouton est inactif »), et le générateur de devis peut tout aussi
// légitimement REFUSER en NOMMANT le champ (`roof_layout` absent) que
// réussir. Exiger un résultat chiffré à chaque étape ferait de cette spec un
// test du MOTEUR, pas du PARCOURS — exactement la distinction que l'en-tête
// de CALX1 pose déjà pour « Pente »/« Horizon lointain »/« Dossiers
// réglementaires ». Chaque étape est donc affirmée SOIT servie, SOIT NOMMÉE
// (jamais un écran blanc) — la garde `check_calepinage_actions_consommees.py`
// (CALX381) et les tests unitaires des panneaux couvrent déjà la RÉUSSITE
// chiffrée sur des données préparées.
//
// LE RETOUR CRM : `BlocCalepinageDevis` (`features/ventes/BlocCalepinageDevis.jsx`,
// CAL40) est monté dans l'Édition complète du devis (`DevisGenerator.jsx`
// en `?edit=`, QJR540), ouverte depuis `DevisList.jsx` par le menu « Plus
// d'actions » → « Éditer » d'UNE ligne — jamais depuis l'espace de travail du
// lead (`LeadWorkspace.jsx` ouvre le devis en conception 3D, un écran
// DIFFÉRENT). La spec revient donc au lead (preuve que le geste CRM reste
// joignable), PUIS ouvre le devis généré par sa ligne dans la liste — les
// DEUX preuves attendues par la tâche, dans l'ordre où l'application les rend
// réellement disponibles.
test('CALX386: atelier → simulation → électrique → documents → devis → retour CRM', async ({ page }) => {
  test.setTimeout(420_000)
  await gotoLeads(page)
  const nomLead = await createLead(page, {
    nom: uniq('CALX386 Lead'), facture: 900, ville: 'Casablanca',
  })

  // ── 1. CRÉER DEPUIS LE LEAD ET OUVRIR L'ATELIER (LA CONCEPTION) ─────────
  // Sans `?onglet=`, l'atelier rend sa vue par défaut — la conception 3D
  // elle-même (`AtelierPanneaux.jsx`) : c'est CETTE vue que la tâche nomme
  // « Conception », pas un onglet séparé du registre.
  await page.goto('/calepinage/nouveau')
  await expect(page.getByRole('heading', { name: 'Nouveau calepinage' })).toBeVisible()
  await page.getByRole('tab', { name: 'Lead' }).click()
  await page.locator('#cal-nouveau-lead').getByRole('combobox').click()
  await page.getByRole('searchbox').fill(nomLead)
  await page.getByRole('option', { name: new RegExp(nomLead) }).first().click()
  await page.locator('#cal-nouveau-nom').fill(uniq('CALX386 Toiture'))
  await page.getByRole('button', { name: 'Créer le calepinage' }).click()

  await expect(page).toHaveURL(/\/calepinage\/\d+/)
  // Coque : le bloc de l'atelier est monté dans le volet « Avancé » (replié en guidé).
  await expect(page.getByTestId('cal-atelier-panneaux')).toBeAttached()
  const calepinageId = idDansUrl(page.url())
  expect(calepinageId, 'aucun identifiant de calepinage dans l’URL').toBeTruthy()
  // Lot 73 (toit-vide) — un toit tracé, posé par l'API puis atelier rechargé : sans toit, la garde « aucun toit tracé » ferme
  // les étapes après le Toit en Guidé (ACAL2168) et l'onglet demandé retombe sur « pente ».
  await poserToitParApi(page.request, calepinageId)
  await page.reload()
  await expect(page.getByTestId('cal-rail-etapes')).toBeVisible()

  // ── 2. SIMULATION (onglet « Production », CALX5/CALX48) ────────────────
  await ouvrirOngletRail(page, 'production')
  await expect(page.getByTestId('cal-onglet-production')).toHaveAttribute('aria-selected', 'true')
  const panneauProduction = page.getByTestId('cal236-panneau')
  await expect(panneauProduction).toBeVisible()
  const lancerSimulation = page.getByTestId('calx48-lancer-bouton')
  await expect(lancerSimulation).toBeVisible()
  if (await lancerSimulation.isEnabled()) {
    await lancerSimulation.click()
    // Le résultat SERVI : soit la simulation aboutit (le panneau total
    // s'affiche), soit le serveur la refuse en NOMMANT le motif — les deux
    // sont un résultat SERVI, aucun des deux n'est un écran muet. Un total
    // déjà servi peut rester affiché à côté d'un refus : `.first()` évite la
    // violation de mode strict quand les deux sont visibles (merge queue #1034).
    await expect(
      page.getByTestId('cal236-total').or(page.getByTestId('calx48-refus')).first(),
    ).toBeVisible({ timeout: 15_000 })
  } else {
    // Bouton désactivé : « non simulé » (aucun poste de perte saisi, CALX48), ou la simulation partie seule à l'enregistrement et DITE en cours.
    await expect(page.getByTestId('cal236-non-simule').or(page.getByTestId('calx48-simulation-en-cours')).first()).toBeVisible()
  }

  // ── 3. ÉLECTRIQUE (« Équipements électriques », CALX222) ───────────────
  // ACAL395 — en mode guidé, « Équipements électriques » n'est plus un onglet :
  // c'est une section de l'ÉCRAN de l'étape Électrique, porté par l'onglet
  // `verdict-electrique` (« Électrique — synthèse ») ; le lien
  // `?onglet=equipements-electriques` ouvre cet écran, section dépliée.
  await page.goto(`/calepinage/${calepinageId}?onglet=equipements-electriques`)
  await expect(page.getByTestId('cal-onglet-verdict-electrique'))
    .toHaveAttribute('aria-selected', 'true')
  await expect(page).toHaveURL(/onglet=equipements-electriques(&|$)/)
  await expect(page.getByTestId('cal-etape-electrique-ecran')).toBeVisible()
  await expect(
    page.getByTestId('cal-electrique-section-equipements-electriques'),
  ).toHaveAttribute('data-state', 'open')
  await expect(
    page.getByTestId('calx222-panneau').or(page.getByTestId('calx222-erreur')),
  ).toBeVisible()

  // ── 4. DOCUMENTS (onglet « Documents », CALX19/CALX320) ────────────────
  await ouvrirOngletRail(page, 'documents')
  await expect(page.getByTestId('cal-onglet-documents')).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByTestId('cal-doc-panneau')).toBeVisible()
  // ACAL1834 — en Expert, les mêmes cartes que l'écran guidé, au-dessus du panneau ; ACAL1307 — le DXF a son image et « Aperçu ».
  await expect(page.getByTestId('cal-documents-expert').getByTestId('cal-docs-carte')).toHaveCount(5)
  await page.getByRole('button', { name: 'Plan au format DXF', exact: true }).click()
  const apercuDxf = page.getByTestId('cal-docs-colonne-apercu')
  await expect(apercuDxf.getByRole('img', { name: 'Aperçu : Plan au format DXF' })).toBeVisible({ timeout: 30_000 })
  await expect(apercuDxf.getByRole('button', { name: 'Aperçu' })).toBeEnabled()

  // ── 5. GÉNÉRER LE DEVIS (CAL24/CAL38) — aucune variante sur ce
  // calepinage : le serveur chiffre la conception elle-même (voir l'en-tête
  // de `BoutonDevis.jsx`), donc le bouton n'est jamais bloqué par une
  // variante manquante ici. ───────────────────────────────────────────────
  // Coque : hors de l'étape Documents guidée, le bouton vit dans le bloc de l'atelier (déplié en expert).
  await page.goto(`/calepinage/${calepinageId}?mode=expert`)
  const boutonDevis = page.getByTestId('cal-bouton-devis')
  await expect(boutonDevis).toBeVisible()
  const generer = page.getByTestId('cal-generer-devis')
  const resynchroniser = page.getByTestId('cal-resynchroniser-devis')
  await expect(generer.or(resynchroniser)).toBeVisible()

  let devisId = null
  if (await generer.count() > 0) {
    await generer.click()
    // Succès → l'écran NAVIGUE vers la conception du devis créé (`BoutonDevis.jsx
    // ::generer`) : l'URL porte son identifiant. Refus → le serveur NOMME le
    // champ fautif — les deux sont un résultat servi, jamais un bouton muet.
    await expect.poll(async () => /\/ventes\/devis\/\d+\/design/.test(page.url()) || await page.getByTestId(/^cal-devis-(refus|conflit-plus)$/).first().isVisible(), { timeout: ATTENTE_DEVIS_MS }).toBe(true)
    if (/\/ventes\/devis\/(\d+)\/design/.test(page.url())) {
      devisId = /\/ventes\/devis\/(\d+)\/design/.exec(page.url())[1]
    } else {
      await expect(page.getByTestId(/^cal-devis-(refus|conflit-plus)$/)).toBeVisible()
    }
  } else {
    // Déjà lié (course avec un run précédent sur le même calepinage — ne se
    // produit pas sur un calepinage frais, mais la spec ne le suppose pas).
    await expect(resynchroniser).toBeEnabled()
  }

  // ── 6. RETOUR CRM — le lead reste joignable (même geste que
  // `openLead`/`calepinage-parite-crm.spec.js`), PUIS le devis généré
  // affiche le bloc calepinage qui le pilote (CAL40). ────────────────────
  await gotoLeads(page)
  await openLead(page, nomLead)
  await closeLeadModal(page)

  if (devisId) {
    await page.goto('/ventes/devis')
    const ligne = page.locator(`#devis-row-${devisId}`)
    await expect(ligne).toBeVisible({ timeout: 15_000 })
    await ligne.getByRole('button', { name: /Plus d.actions/ }).click()
    await page.getByRole('menuitem', { name: 'Éditer' }).click()
    // QJR540 — « Éditer » ouvre l'Édition complète (`?edit=`), qui monte le bloc.
    await expect(page).toHaveURL(new RegExp(`edit=${devisId}`), { timeout: 15_000 })
    // Silencieux quand le devis n'a pas (encore) de calepinage résolu côté
    // serveur (`BlocCalepinageDevis.jsx` : « jamais un bloc vide ») — mais
    // CE devis vient JUSTEMENT d'être généré PAR ce calepinage : le bloc doit
    // apparaître, avec le lien retour vers l'atelier.
    await expect(page.getByTestId('cal-bloc-calepinage-devis')).toBeVisible({ timeout: 15_000 })
  }
})

// ACAL987 (garde K-RETOUR-FAUX, oracles qa-explorer 1 et 2) — un calepinage ENREGISTRÉ, jamais
// simulé : ouvrir chaque onglet du rail SANS geste d'action ne fait répondre aucune requête de
// l'API en 4xx/5xx et n'écrit aucun `console.error` ni `pageerror` ; l'inventaire des documents dit
// « il manque le calcul », jamais « Aucune conception enregistrée ». Les clés sont LUES à la
// source d'`atelier/onglets.js` (jamais recopiées) ; chaque échec nomme l'onglet et la requête.
const ICI = dirname(fileURLToPath(import.meta.url))
const lireSource = (...chemin) => readFileSync(join(ICI, ...chemin), 'utf8')
const CLES_ONGLETS = [...lireSource('..', 'src', 'features', 'calepinage', 'atelier', 'onglets.js')
  .replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/\{\s*cle:\s*'([^']+)'/g)].map((m) => m[1])

test('ACAL987: calepinage enregistré non simulé — aucun onglet ne produit d’erreur sans geste', async ({ page }) => {
  test.setTimeout(90_000 + CLES_ONGLETS.length * 4_000)
  expect(CLES_ONGLETS.length, 'aucune clé lue dans atelier/onglets.js').toBeGreaterThan(0)
  // Lot 96 — le lead se crée par l'API : après la fenêtre « Nouveau lead », la page des leads réécrit encore son adresse
  // (`?vue=…&tri=…`) et cette navigation interrompait le `goto` qui suit (net::ERR_ABORTED, 1 rejeu sur 3, sonde : 1 sur 6).
  const nomLead = uniq('ACAL987 Lead')
  await lireJson(await page.request.post(`${API_DJANGO}/crm/leads/`, {
    timeout: 120_000,
    data: { nom: nomLead, ville: 'Casablanca', telephone: telephoneMobileUnique(), type_installation: 'residentiel', facture_hiver: '900' },
  }), 'lead')
  await page.goto('/calepinage/nouveau')
  await page.getByRole('tab', { name: 'Lead' }).click()
  await page.locator('#cal-nouveau-lead').getByRole('combobox').click()
  await page.getByRole('searchbox').fill(nomLead)
  await page.getByRole('option', { name: new RegExp(nomLead) }).first().click()
  await page.locator('#cal-nouveau-nom').fill(uniq('ACAL987 Toiture'))
  await page.getByRole('button', { name: 'Créer le calepinage' }).click()
  await expect(page).toHaveURL(/\/calepinage\/\d+/)
  const calepinageId = idDansUrl(page.url())

  // La conception est ENREGISTRÉE (document du contrat roof_layout_v2), aucune simulation lancée.
  const document = JSON.parse(lireSource('..', '..', 'backend', 'django_core', 'apps', 'calepinage',
    'contract_samples', 'roof_layout_v2.schema.json')).exemple
  // ACAL2167 — le serveur refuse un tracé de plus de 10 hectares : les sommets de l'exemple du contrat sont en MÈTRES
  // ([0, 0] … [10, 6]), lus comme des degrés ils font un « toit » de la taille d'un pays. Ils sont posés ici en lon/lat
  // sur un vrai toit de Casablanca : 10 m x 6 m = 60 m² par pan (m -> degrés : 1 m = 9e-6 deg de latitude, 1,08e-5 de longitude).
  delete document.underlay // l'exemple désigne une pièce jointe que ce calepinage n'a pas : `plan-importe/` la refuse (409), à raison
  document.zones = document.zones.map((zone) => ({
    ...zone, vertices: zone.vertices.map(([x, y]) => [-7.5899 + x * 1.08e-5, 33.5732 + y * 9e-6]),
  }))
  const lu = await (await page.request.get(`${API}/calepinages/${calepinageId}/layout/`)).json()
  const ecrit = await page.request.post(`${API}/calepinages/${calepinageId}/layout/`, {
    headers: { 'If-Match': `"${lu.empreinte_document || ''}"` }, data: { roof_layout: document },
  })
  expect(ecrit.status(), `écriture du layout : ${await ecrit.text()}`).toBeLessThan(300)
  const inventaire = await (await page.request.get(`${API}/calepinages/${calepinageId}/documents/`)).json()
  for (const doc of inventaire.documents.filter((d) => !d.disponible)) {
    expect(doc.motif_indisponible, `document « ${doc.code} »`).not.toContain('Aucune conception enregistrée')
  }

  let ongletCourant = 'atelier'
  const erreurs = []
  page.on('response', (rep) => {
    if (rep.url().includes('/api/') && rep.status() >= 400) {
      erreurs.push(`onglet « ${ongletCourant} » : ${rep.request().method()} ${rep.url()} → ${rep.status()}`)
    }
  })
  // H7 — une pile dont le serveur publie une clé de carte FACTICE (pile de revue) fait booter la carte, et
  // api.maptiler.com répond 403 à chaque tuile : ce « Failed to load resource » vient du fournisseur de fond, pas de
  // l'ERP (en CI, sans clé, la carte ne boote pas et rien n'est demandé). Seule cette origine est écartée.
  const duFondDeCarte = (msg) => /^https:\/\/api\.maptiler\.com\//.test(msg.location()?.url ?? '')
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !duFondDeCarte(msg)) erreurs.push(`onglet « ${ongletCourant} » : console.error ${msg.text()}`)
  })
  page.on('pageerror', (err) => erreurs.push(`onglet « ${ongletCourant} » : pageerror ${err.message}`))

  // Coque : chaque panneau d'onglet s'ouvre dans le rail d'onglets du mode expert. H7 — l'atelier est ouvert UNE fois ;
  // chaque onglet s'ouvre ensuite par son bouton du rail (ouvrir n'est pas un geste d'action), ou par son lien
  // `?onglet=` s'il n'est pas au rail : 43 rechargements complets de l'atelier dépassaient le délai du test.
  await page.goto(`/calepinage/${calepinageId}?mode=expert`)
  await expect(page.getByTestId('cal-rail-etapes')).toBeVisible()
  for (const cle of CLES_ONGLETS) {
    ongletCourant = cle
    const bouton = page.getByTestId(`cal-onglet-${cle}`)
    // Course relevée sur `main` le 25/11 (trace du run 45649887715) : au chargement, le rail montre d'abord les
    // onglets de l'étape « Toit », puis l'atelier bascule sur l'étape en cours et les remplace. Un onglet vu puis
    // retiré pendant cette bascule ne se clique pas : on retombe alors sur son lien `?onglet=`, comme pour un
    // onglet absent du rail.
    const clique = (await bouton.isVisible())
      && await bouton.click({ timeout: 3_000 }).then(() => true, () => false)
    if (!clique) {
      const url = new URL(page.url())
      url.searchParams.set('onglet', cle)
      url.searchParams.set('mode', 'expert')
      await page.goto(url.toString())
    }
    await expect(page.getByTestId(`cal-onglet-${cle}`)).toHaveAttribute('aria-selected', 'true')
    await expect(page.getByTestId('cal-onglet-panneau'), `panneau de l’onglet « ${cle} »`).toBeVisible()
    await expect(page.getByTestId('cal-onglet-erreur'), `erreur nommée sur l’onglet « ${cle} »`).toHaveCount(0)
  }
  expect(erreurs, 'erreur(s) sans geste de l’utilisateur à l’ouverture des onglets').toEqual([])
})

// Rejeu 19 (ACAL1725) — « Prêt à envoyer ? » à 1440 × 900 : la coque (`.cal-coque-plein`) est le seul cadre qui défile ;
// l'écran Documents (quinze contrôles, plis des groupes sans point) doit y tenir SANS défilement interne, avec ≥ 16 px de
// marge sous la colonne des contrôles, et la ligne « Ombrage proche chiffré » doit se lire en entier (titre non tronqué).
// Le cas du constat ACAL1725 (« 9 contrôles sur 15 sont bons », « 6 points à régler ») est servi par lecture fixée, les mêmes
// quinze contrôles que le Rejeu 20 (`CONTROLES_R20`, défini plus bas) : le serveur du runner, sans simulation, rend un nombre de
// points à régler qui n'est pas celui du constat, chaque point de plus déplie une ligne (≈ 46 px) et fait défiler le cadre de
// 796 px (CI 50553316939 : 36 px, sans bandeau de carte). Seuils inchangés : 0 px de défilement, ≥ 16 px de marge.
test('Rejeu 19: Prêt à envoyer ? — 0 px de défilement interne à 1440 × 900, « Ombrage proche chiffré » entier', async ({ page, context }) => {
  await context.route(/\/calepinage\/calepinages\/\d+\/pret-a-envoyer\//, (route) => route.fulfill({
    json: { calepinage: 0, etape: null, pret: false, nombre_bloquants: 0, nombre_a_regler: 6, controles: CONTROLES_R20 },
  }))
  await page.setViewportSize({ width: 1440, height: 900 })
  await gotoLeads(page)
  const nomLead = await createLead(page, { nom: uniq('R19 Lead'), facture: 900, ville: 'Casablanca' })
  await page.goto('/calepinage/nouveau')
  await page.getByRole('tab', { name: 'Lead' }).click()
  await page.locator('#cal-nouveau-lead').getByRole('combobox').click()
  await page.getByRole('searchbox').fill(nomLead)
  await page.getByRole('option', { name: new RegExp(nomLead) }).first().click()
  await page.locator('#cal-nouveau-nom').fill(uniq('R19 Toiture'))
  await page.getByRole('button', { name: 'Créer le calepinage' }).click()
  await expect(page).toHaveURL(/\/calepinage\/\d+/)
  await poserToitParApi(page.request, idDansUrl(page.url())) // Lot 73 (toit-vide) : sans toit tracé, l'étape Documents reste fermée (ACAL2168)
  await page.reload()

  await expect(page.getByTestId('cal-rail-etapes')).toBeVisible()
  await page.getByTestId('cal-etape-documents').click()
  const ecran = page.getByTestId('cal-etape-documents-ecran')
  await expect(ecran).toBeVisible()
  await expect(page.getByTestId('cal-docs-controles').locator('[data-testid^="cal-pret-ligne-"]').first()).toBeVisible()

  // Un bandeau d'alerte (« Site non localisé », « Carte indisponible » sans clé MapTiler) prend 52 + 16 px au cadre et la page
  // défile alors, c'est voulu : l'exigence porte sur le cadre SANS bandeau, 900 - 88 (en-tête) - 16 (marge) = 796 px.
  const CADRE = 796
  const mesure = () => ecran.evaluate((el, hauteurCadre) => {
    const cadre = el.closest('.cal-coque-plein')
    const carte = el.querySelector('[data-testid="cal-docs-controles"] .cdoc-pret') // sa colonne, étirée par la grille, ne dit rien
    const titres = [...el.querySelectorAll('.cdoc-ligne-titre')]
    return {
      cadre: Boolean(cadre),
      scrollHeight: cadre?.scrollHeight ?? -1,
      clientHeight: cadre?.clientHeight ?? -1,
      margeSousColonne: cadre ? hauteurCadre - carte.offsetHeight : -1,
      titresTronques: titres.filter((t) => t.scrollWidth > t.clientWidth + 1).map((t) => t.textContent),
    }
  }, CADRE)
  await expect.poll(async () => (await mesure()).cadre, { message: 'cadre .cal-coque-plein introuvable' }).toBe(true)
  await expect.poll(async () => {
    const m = await mesure()
    return m.scrollHeight - Math.max(CADRE, m.clientHeight)
  }, { message: 'défilement interne de « Prêt à envoyer ? » (scrollHeight − cadre sans bandeau, px)' }).toBeLessThanOrEqual(0)
  const m = await mesure()
  expect(m.margeSousColonne, `marge sous la colonne des contrôles (scrollHeight ${m.scrollHeight} / clientHeight ${m.clientHeight})`)
    .toBeGreaterThanOrEqual(16)
  expect(m.titresTronques, 'titre(s) de contrôle tronqué(s)').toEqual([])
  const ombrage = page.getByTestId('cal-pret-ligne-ombrage_chiffre')
  await expect(ombrage.locator('.cdoc-ligne-titre')).toContainText('Ombrage proche chiffré')
})

// Rejeu 20 (ACAL1725) — « Prêt à envoyer ? » avec SIX points à régler et un devis lié, à 1440 × 900 : 0 px de défilement interne, au
// cadre normal (796 px) comme sous le bandeau « Carte indisponible » (cadre de 728 px), la dernière ligne de la liste ENTIÈREMENT
// au-dessus du pied collé, aucun titre ni note tronqués. Les lectures servies sont fixées (quinze contrôles dont six à régler aux
// détails longs, devis brouillon lié) : la mesure ne dépend ni du jeu de données ni de la simulation du runner.
const c20 = (code, libelle, etat, valeur, etape, onglet) => ({
  code, libelle, etat, valeur_texte: valeur, cause: '', geste: '', cible: { etape, onglet, champ: '' }, seuil_source: null, points: [],
})
const CONTROLES_R20 = [
  c20('pentes_confirmees', 'Pentes et faces confirmées', 'ok', 'Confirmées', 'toit', 'pente'),
  c20('obstacle_hors_pan', 'Obstacles dans leur pan', 'ok', 'Tous dans leur pan', 'toit', 'pente'),
  c20('taille_sans_facture', 'Facture ou taille souhaitée renseignée', 'ok', 'Facture lue', 'toit', 'pente'),
  c20('visite_validee', 'Visite technique validée', 'ok', 'Validée', 'toit', 'releve'),
  c20('kwc_coherent', 'Puissance annoncée cohérente avec les modules', 'ok', 'Cohérente', 'panneaux', 'panneaux'),
  c20('pans_vides', 'Pans garnis de panneaux', 'ok', 'Tous garnis', 'panneaux', 'panneaux'),
  c20('verdict_electrique', 'Dossier électrique', 'a_regler', 'À compléter : 3 points', 'electrique', 'verdict'),
  c20('materiel_designe', 'Matériel électrique désigné', 'a_regler',
    'Fiche incomplète : tension au point de puissance maximale (Vmp) du module, tension maximale de l’onduleur (Vdc max)', 'electrique', 'materiel-electrique'),
  c20('chutes_tension', 'Chutes de tension des câbles', 'a_regler',
    'Non évaluées : aucun cheminement de câble posé entre le champ, le coffret DC et l’onduleur, donc aucune chute chiffrée', 'electrique', 'schema'),
  c20('terre_protections', 'Terre et protections', 'a_regler',
    'À compléter : ni prise de terre, ni parafoudre, ni sectionneur DC posés sur le schéma unifilaire du dossier', 'electrique', 'schema'),
  c20('tension_froid', 'Tension des chaînes par grand froid', 'ok', 'Sous la tension maximale de l’onduleur', 'electrique', 'schema'),
  c20('simulation_fraiche', 'Simulation à jour', 'a_regler',
    'Périmée : le document ou un réglage de la société a changé depuis le calcul précédent de la simulation', 'resultats', 'production'),
  c20('ombrage_chiffre', 'Ombrage proche chiffré', 'a_regler',
    'Omis : aucun obstacle ni horizon renseigné, la perte par ombrage proche n’est pas chiffrée dans la production', 'resultats', 'production'),
  c20('ecart_pvgis', 'Écart avec PVGIS', 'ok', 'Écart de 3,1 %', 'resultats', 'production'),
  c20('dossier_pieces', 'Pièces du dossier réglementaire', 'ok', 'Complet', 'resultats', 'production'),
]

test('Rejeu 20: Prêt à envoyer ? — 0 px de défilement avec six points et un devis lié, bandeau compris, dernière ligne au-dessus du pied (1440 × 900)', async ({ page, context }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await gotoLeads(page)
  const nomLead = await createLead(page, { nom: uniq('R20 Lead'), facture: 900, ville: 'Casablanca' })
  await page.goto('/calepinage/nouveau')
  await page.getByRole('tab', { name: 'Lead' }).click()
  await page.locator('#cal-nouveau-lead').getByRole('combobox').click()
  await page.getByRole('searchbox').fill(nomLead)
  await page.getByRole('option', { name: new RegExp(nomLead) }).first().click()
  await page.locator('#cal-nouveau-nom').fill(uniq('R20 Toiture'))
  await page.getByRole('button', { name: 'Créer le calepinage' }).click()
  await expect(page).toHaveURL(/\/calepinage\/\d+/)
  await expect(page.getByTestId('cal-rail-etapes')).toBeVisible()
  const id = page.url().match(/\/calepinage\/(\d+)/)[1]
  // Lot 69 (toit-vide) — un toit tracé, posé par l'API avant d'ouvrir l'atelier : sur le fond de repli l'outil démarre et la
  // garde « aucun toit tracé » fermerait l'étape Documents d'un calepinage neuf.
  await poserToitParApi(page.request, id)

  // Lectures fixées pour tout le contexte : six points à régler, un devis brouillon lié.
  await context.route(/\/calepinage\/calepinages\/\d+\/pret-a-envoyer\//, (route) => route.fulfill({
    json: { calepinage: Number(id), etape: null, pret: false, nombre_bloquants: 0, nombre_a_regler: 6, controles: CONTROLES_R20 },
  }))
  await context.route(new RegExp(`/calepinage/calepinages/${id}/$`), async (route) => {
    if (route.request().method() !== 'GET') return route.fallback()
    return repondreEnModifiant(route, (corps) => {
      corps.devis = { id: 987654, reference: 'DEV-2026-0412', statut: 'brouillon', signe: false }
    })
  })

  const mesure = (p) => p.getByTestId('cal-etape-documents-ecran').evaluate(async (el) => {
    // L93 — l'écran PEINT : une lecture prise entre un rendu et son image voyait une rangée que la mesure de place retire avant de peindre.
    await new Promise((f) => requestAnimationFrame(() => requestAnimationFrame(f)))
    const cadre = el.closest('.cal-coque-plein')
    const pied = el.querySelector('.cdoc-pret > .cdoc-pied')
    const lignes = [...el.querySelectorAll('.cdoc-pret [data-testid^="cal-pret-ligne-"]')].filter((l) => l.offsetParent)
    const derniere = lignes[lignes.length - 1]
    // Écran en cours de remplacement (détaché de son cadre entre la résolution et la lecture) : « pas prêt », le poll relit.
    if (!cadre || !pied || !derniere) return { pret: false, scroll: Number.POSITIVE_INFINITY, devisLie: false }
    const plis = [...el.querySelectorAll('.cdoc-groupe-replie > summary')]
    const dernierPli = plis[plis.length - 1]
    const bas = Math.max(derniere?.getBoundingClientRect().bottom ?? 0, dernierPli?.getBoundingClientRect().bottom ?? 0)
    return {
      pret: true,
      scroll: cadre.scrollHeight - cadre.clientHeight,
      cadre: cadre.clientHeight,
      jeuAuPied: pied.getBoundingClientRect().top - bas,
      tronques: [...el.querySelectorAll('.cdoc-ligne-titre, .cdoc-groupe-titre, .cdoc-note')]
        .filter((t) => t.scrollWidth > t.clientWidth + 1).map((t) => t.textContent),
      detailsTronques: [...el.querySelectorAll('.cdoc-ligne-detail')]
        .filter((t) => t.scrollWidth > t.clientWidth + 1 || t.scrollHeight > t.clientHeight + 1 || getComputedStyle(t).textOverflow === 'ellipsis')
        .map((t) => t.textContent),
      devisLie: Boolean(el.querySelector('[data-testid="cal-devis-lie-lien"], [data-testid="cal-ouvrir-devis"]')),
    }
  })
  const ouvrir = async (p, { fondDeRepli }) => {
    if (fondDeRepli) {
      // Même fond de repli que calepinage-mesures-ecran.spec.js::carteRefusee : sans clé de carte, pas de bandeau.
      await p.route(/\/calepinage\/calepinages\/\d+\/design-context\//, async (route) => {
        await repondreEnModifiant(route, (corps) => {
          corps.carte = { ...(corps.carte || {}), available: true, maptilerKey: 'cle-factice-acal1725', mapboxToken: null }
        })
      })
      await p.route(/https:\/\/api\.maptiler\.com\//, (route) => route.fulfill({
        status: 403, contentType: 'application/json', body: '{"message":"Invalid key"}',
      }))
    }
    await p.setViewportSize({ width: 1440, height: 900 })
    await p.goto(`/calepinage/${id}`)
    await expect(p.getByTestId('cal-rail-etapes')).toBeVisible()
    await p.getByTestId('cal-etape-documents').click()
    await expect(p.getByTestId('cal-docs-controles').locator('[data-testid="cal-pret-ligne-ombrage_chiffre"]')).toBeVisible()
    await expect.poll(async () => (await mesure(p)).devisLie, { message: 'devis lié du pied' }).toBe(true)
  }

  for (const [nom, p, fondDeRepli] of [
    ['cadre normal (796 px)', page, true],
    ['bandeau « Carte indisponible » compris (cadre de 728 px)', await context.newPage(), false],
  ]) {
    await ouvrir(p, { fondDeRepli })
    let m // la lecture qui satisfait le poll est celle qu'on vérifie : une relecture pourrait tomber sur un écran « pas prêt »
    await expect.poll(async () => (m = await mesure(p)).scroll, { message: `défilement interne, ${nom} (px)` }).toBeLessThanOrEqual(0)
    expect(m.pret, `${nom} : écran mesuré dans son cadre`).toBe(true)
    expect(m.jeuAuPied, `${nom} : la dernière ligne est entièrement au-dessus du pied (px entre les deux)`).toBeGreaterThanOrEqual(0)
    expect(m.tronques, `${nom} : titre(s) ou note tronqués`).toEqual([])
    expect(m.detailsTronques, `${nom} : aucun détail tronqué`).toEqual([])
  }
  // L94 (T1, T4) — sept points dont deux bloquants, devis lié, bandeau et fenêtre courte (cadre de 680 px) : la carte se resserre, aucun point ni bouton ne sort de vue.
  const sept = new Map([...CONTROLES_R20.filter((x) => x.etat === 'a_regler').map((x) => x.code), 'ecart_pvgis']
    .map((code) => [code, ['ombrage_chiffre', 'materiel_designe'].includes(code) ? 'bloquant' : 'a_regler']))
  await context.route(/\/calepinage\/calepinages\/\d+\/pret-a-envoyer\//, (route) => route.fulfill({
    json: { calepinage: Number(id), etape: null, pret: false, nombre_bloquants: 2, nombre_a_regler: 7, controles: CONTROLES_R20.map((x) => ({ ...x, etat: sept.get(x.code) ?? 'ok' })) },
  }))
  await ouvrir(page, { fondDeRepli: true })
  await page.setViewportSize({ width: 1440, height: 844 })
  let serree
  await expect.poll(async () => {
    serree = await page.getByTestId('cal-etape-documents-ecran').evaluate((el) => {
      const colonne = el.querySelector('.cdoc-colonne')
      const pied = el.querySelector('.cdoc-pret > .cdoc-pied').getBoundingClientRect().top
      const boites = [...el.querySelectorAll('.cdoc-ligne:not([data-etat="ok"])')].map((l) => l.getBoundingClientRect())
      const boutons = [...el.querySelectorAll('.cdoc-ligne .cdoc-regler')].map((l) => l.getBoundingClientRect())
      return { points: boites.length, defilement: Math.max(0, colonne.scrollHeight - colonne.clientHeight), caches: boites.filter((b) => b.bottom > pied + 1).length,
        colles: boutons.slice(1).filter((b, i) => b.top - boutons[i].bottom < 6).length }
    })
    return serree
  }, { message: 'sept points, cadre de 680 px' }).toEqual({ points: 7, defilement: 0, caches: 0, colles: 0 })
  // Une lecture relayée (`route.fetch`) encore en vol à la fermeture ne doit pas rougir le test.
  for (const p of context.pages()) await p.unrouteAll({ behavior: 'ignoreErrors' })
  await context.unrouteAll({ behavior: 'ignoreErrors' })
})

// Lot 90 (ACAL1307, ACAL1726) — devis lié ET « Quel matériel garder ? » : le pied entier restait collé (540 × 631 px) et couvrait la
// liste (« 4 points à régler » annoncés, aucun lisible) ; à droite, quatre cartes entières sur cinq. Le dossier du runner n'a pas de
// simulation : ses cartes portent leurs mentions les plus longues (« Il manque… », motif, avis du DXF), le cas le plus haut.
test('Lot 90: Documents, devis lié et question de la batterie — aucun point sous le pied collé, cinq cartes entières (1440 × 900)', async ({ page, context }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const lead = await lireJson(await page.request.post(`${API_DJANGO}/crm/leads/`, { data: { nom: uniq('L90 Lead'), ville: 'Casablanca' } }), 'lead')
  const { id } = await lireJson(await page.request.post(`${API_DJANGO}/calepinage/calepinages/`, { data: { lead: lead.id, nom: uniq('L90 Documents') } }), 'calepinage')
  await poserToitParApi(page.request, id, { pose: 'portrait' }) // sans pose, le plan n'a que des points et la pièce n'est plus « Prête » (ACAL1834)
  const devis = { id: 987654, reference: 'DEV-2026-0412', statut: 'brouillon', signe: false }
  const quatre = new Set(['verdict_electrique', 'materiel_designe', 'chutes_tension', 'ombrage_chiffre'])
  const controles = CONTROLES_R20.map((x) => (quatre.has(x.code) || x.etat === 'ok' ? x : { ...x, etat: 'ok', valeur_texte: 'Réglé' }))
  let servis = controles
  await context.route(/\/calepinage\/calepinages\/\d+\/pret-a-envoyer\//, (route) => route.fulfill({ json: {
    calepinage: id, etape: null, pret: false, nombre_bloquants: 0, nombre_a_regler: servis.filter((x) => x.etat === 'a_regler').length, controles: servis,
  } }))
  await context.route(new RegExp(`/calepinage/calepinages/${id}/$`), async (route) => {
    if (route.request().method() !== 'GET') return route.fallback()
    return repondreEnModifiant(route, (corps) => { corps.devis = devis })
  })
  const ecart = (element, libelle, duDevis, duCalepinage) => ({
    element, libelle, devis: duDevis, calepinage: duCalepinage, reprise_possible: true, choisi: null,
    geste: 'Le devis prendra ce matériel à la prochaine mise à jour, avec son prix du catalogue.',
  })
  await context.route(/\/calepinages\/\d+\/ecarts-devis\//, (route) => route.fulfill({ json: {
    jeton: 'l90', phrase: 'Le devis porte une batterie que le calepinage ne porte pas.', devis, onduleur_du_devis: null,
    ecarts: [
      ecart('onduleur', 'Onduleur', { designation: 'Onduleur hybride', quantite: 1, puissance_kw: 10 }, { designation: 'Onduleur réseau', quantite: 1, puissance_kw: 8 }),
      ecart('batterie', 'Batterie', { designation: 'Batterie lithium', quantite: 2, capacite_kwh: 10 }, null),
    ],
  } }))
  // D-ACAL-374 — une société sans facteur CO₂ (la base de la CI) ajoute un avis à la carte « Rapport d'étude » : servi ici partout,
  // avec la phrase du contrat, pour que la mesure soit la même sur toute base.
  const { motif } = JSON.parse(lireSource('..', '..', 'backend', 'django_core', 'apps', 'calepinage', 'contract_samples', 'calepinage_documents.json')).co2_omis.facteur_incomplet
  await context.route(/\/calepinages\/\d+\/documents\/(\?.*)?$/, (route) => repondreEnModifiant(route, (corps) => { corps.co2_omis = { motif } }))
  await page.goto(`/calepinage/${id}`)
  await page.getByTestId('cal-etape-documents').click()
  await expect(page.getByTestId('cal-ecarts-devis')).toBeVisible()
  await expect(page.getByTestId('cal-docs-carte')).toHaveCount(5)
  await expect(page.getByTestId('cal-docs-avis-rapport_etude')).toBeVisible()

  const mesure = () => page.getByTestId('cal-etape-documents-ecran').evaluate((el) => {
    const boite = (n) => n.getBoundingClientRect()
    const cadre = boite(el.closest('.cal-coque-plein'))
    const colles = [...el.querySelectorAll('.cdoc-pret *')].filter((n) => getComputedStyle(n).position === 'sticky' && boite(n).height > 0)
    const points = [...el.querySelectorAll('.cdoc-ligne[data-etat="a_regler"]')]
    return {
      hauteurCollee: Math.round(Math.max(0, ...colles.map((n) => boite(n).height))),
      actionEnVue: colles.some((n) => n.querySelector('[data-testid="cal-resynchroniser-devis"]') && boite(n).bottom <= cadre.bottom + 1),
      points: points.length,
      couverts: points.filter((p) => boite(p).bottom > cadre.bottom + 1 || colles.some((n) => boite(n).top < boite(p).bottom - 1 && boite(n).bottom > boite(p).top + 1)).map((p) => p.textContent.slice(0, 40)),
      cartesCoupees: [...el.querySelectorAll('.cdoc-carte')].filter((c) => boite(c).bottom > cadre.bottom + 1).map((c) => `${c.dataset.document} : bas à ${Math.round(boite(c).bottom)} pour ${Math.round(cadre.bottom)}`),
    }
  })
  await expect.poll(async () => (await mesure()).points, { message: 'quatre points à régler' }).toBe(4)
  // B55 — les trois colonnes de la maquette v2 (`Documents.dc.html`) : contrôles 580, aperçu 320, cartes 386.
  const colonnes = await page.getByTestId('cal-etape-documents-ecran').evaluate((el) => ['.cdoc-pret', '.cdoc-apercu-col', '.cdoc-cartes']
    .map((s) => el.querySelector(s).getBoundingClientRect().width))
  ;[580, 320, 386].forEach((px, i) => expect(Math.abs(colonnes[i] - px), `colonnes ${colonnes.map(Math.round).join(' / ')}`).toBeLessThanOrEqual(4))
  await expect.poll(async () => (await mesure()).cartesCoupees, { message: 'carte(s) de document coupée(s) par le bas du cadre' }).toEqual([])
  // L93 (ACAL1834) — vignettes de 66 × 89 même avec un avis, téléchargement centré dans la hauteur de sa carte.
  const boites = await page.locator('.cdoc-carte').evaluateAll((l) => l.map((c) => {
    const [k, v, t] = [c, c.querySelector('.cdoc-vignette'), c.querySelector('.cdoc-icone')].map((n) => n.getBoundingClientRect())
    return { vignette: [Math.round(v.width), Math.round(v.height)], decentrage: Math.round(Math.abs((t.top + t.bottom) - (k.top + k.bottom)) / 2) }
  }))
  // L93 (ACAL1307, ACAL1726) — aucun point bloquant : la pièce dit « Prêt · PDF », en vert ; les titres de groupe ont la police du texte.
  await expect(page.getByTestId('cal-docs-pastille-plan_pose')).toHaveText('Prêt · PDF')
  await expect(page.getByTestId('cal-docs-pastille-plan_pose')).toHaveAttribute('data-ton', 'pret')
  await expect(page.locator('.cdoc-cartes').getByText(/À régler avant l’envoi/)).toHaveCount(0)
  expect(await page.locator('.cdoc-groupe-titre').first().evaluate((n) => getComputedStyle(n).fontFamily)).toContain('Hanken Grotesk')
  expect(await page.locator('.cdoc-groupe-titre').first().evaluate((n) => getComputedStyle(n).fontFamily)).not.toContain('Archivo')
  // … et la phrase du pied garde la hauteur de son texte (1 041 px : elle repoussait la question du matériel hors de l'écran).
  expect(await page.locator('.cdoc-pied-texte > .cdoc-note').evaluate((n) => n.getBoundingClientRect().height)).toBeLessThanOrEqual(60)
  for (const b of boites) expect(b, JSON.stringify(boites)).toEqual({ vignette: [66, 89], decentrage: 0 })
  const m = await mesure()
  expect(m.couverts, 'point(s) à régler sous le pied collé').toEqual([])
  expect(m.actionEnVue, 'le bouton du devis reste en vue').toBe(true)
  expect(m.hauteurCollee, 'le pied collé ne garde que le bouton et une ligne (px)').toBeLessThanOrEqual(90)
  // B41 — huit points : la liste dépasse le cadre, le bouton du devis reste entier à l'ouverture et les cinq cartes aussi.
  const deux = new Set(['pentes_confirmees', 'obstacle_hors_pan'])
  servis = CONTROLES_R20.map((x) => (deux.has(x.code) ? { ...x, etat: 'a_regler', valeur_texte: 'À compléter : une information manque sur la fiche' } : x))
  await page.reload()
  await page.getByTestId('cal-etape-documents').click()
  await expect(page.getByTestId('cal-ecarts-devis')).toBeVisible()
  await expect.poll(async () => (await mesure()).points, { message: 'huit points à régler' }).toBe(8)
  await expect.poll(async () => (await mesure()).actionEnVue, { message: 'le bouton du devis reste entier avec huit points' }).toBe(true)
  expect((await mesure()).cartesCoupees, 'carte(s) coupée(s) avec huit points').toEqual([])
  await page.unrouteAll({ behavior: 'ignoreErrors' })
  await context.unrouteAll({ behavior: 'ignoreErrors' })
})

// Lot 90 (B51, ACAL2035 clause 10) — « Réviser le devis » depuis l'étape Résultats, joué sur un VRAI devis envoyé : la V2 est créée, le devis
// envoyé se relit identique. Seules les deux productions sont servies ici (forme du contrat `production_devis`) : le runner n'a pas de
// simulation. Ce que le rapport d'étude en imprime est tenu par `test_acal_ecart_devis.py`.
test('Lot 90: Résultats, deux productions nommées, « Réviser le devis » crée la V2 et laisse le devis envoyé identique', async ({ page, context }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const produits = listeDe(await lireJson(await page.request.get(`${API_DJANGO}/stock/produits/?page_size=200`), 'catalogue')).filter((p) => parseFloat(p.prix_vente) > 0)
  const materiel = [/^panneau/i, /^onduleur réseau/i].map((nom) => produits.find((p) => nom.test(p.nom)))
  expect(materiel.every(Boolean), 'panneau et onduleur réseau chiffrés au catalogue').toBe(true)
  const lead = await lireJson(await page.request.post(`${API_DJANGO}/crm/leads/`, {
    data: { nom: uniq('L90 Réviser'), ville: 'Casablanca', telephone: telephoneMobileUnique(), type_installation: 'residentiel', facture_hiver: '800' } }), 'lead')
  const devis = await lireJson(await page.request.post(`${API_DJANGO}/ventes/devis/`, { data: { lead: lead.id, taux_tva: '20.00', mode_installation: 'residentiel' } }), 'devis')
  await lireJson(await page.request.post(`${API_DJANGO}/ventes/devis/${devis.id}/replace-lines/`, { data: { lignes: materiel.map((p, ordre) => ({
    produit: p.id, designation: p.nom, quantite: ordre ? '1.00' : '10.00', prix_unitaire: '5000.00', remise: '0.00', taux_tva: '20.00', type_ligne: 'produit', ordre })) } }), 'lignes')
  await lireJson(await page.request.post(`${API_DJANGO}/ventes/devis/${devis.id}/whatsapp/`, { data: {} }), 'envoi du devis')
  const lire = async () => {
    const d = await lireJson(await page.request.get(`${API_DJANGO}/ventes/devis/${devis.id}/`), 'devis envoyé relu')
    return { statut: d.statut, reference: d.reference, version: d.version, total: d.total_ttc, lignes: d.lignes.map((l) => [l.id, l.designation, l.quantite, l.prix_unitaire]) }
  }
  const avant = await lire()
  expect(avant.statut).toBe('envoye')
  const { id } = await lireJson(await page.request.post(`${API_DJANGO}/calepinage/calepinages/`, { data: { lead: lead.id, nom: uniq('L90 Réviser') } }), 'calepinage')
  await poserToitParApi(page.request, id)
  const { exemple: SIMULE } = JSON.parse(lireSource('..', '..', 'backend', 'django_core', 'apps', 'calepinage', 'contract_samples', 'calepinage_resultat.json'))
  let p50 = 13000
  await context.route(new RegExp(`/calepinages/${id}/resultat/`), (route) => repondreEnModifiant(route, (corps) => {
    Object.assign(corps, SIMULE, { simulation_perimee: false, ecart_devis: null, conception: null })
    corps.production = { ...SIMULE.production, total: { ...SIMULE.production.total, p50_kwh: p50 } }
    corps.production_devis = { devis: devis.id, reference: avant.reference, statut: 'envoye', production_annuelle_kwh: 13000, production_origine: 'production_annuelle' }
  }))
  const zone = page.locator('[data-zone="production-devis"]')
  const ouvrir = async () => { await page.goto(`/calepinage/${id}`); await page.getByTestId('cal-etape-resultats').click() }

  await ouvrir()
  await expect(zone).toHaveAttribute('data-chiffre', 'un-seul')
  await expect(page.getByTestId('cal-reviser-devis-ecart')).toHaveCount(0)

  p50 = 15000
  await ouvrir()
  await expect(zone).toContainText('Production retenue par le devis')
  await expect(zone).toContainText('Production la première année')
  const cree = page.waitForResponse((r) => r.request().method() === 'POST' && /\/devis\/\d+\/reviser\/$/.test(new URL(r.url()).pathname))
  await page.getByTestId('cal-reviser-devis-ecart').click()
  const reponse = await cree
  expect(reponse.status(), await reponse.text()).toBeLessThan(300)
  const v2 = await reponse.json()
  await expect(page).toHaveURL(new RegExp(`/ventes/devis/${v2.id}/design`))
  expect(v2.id).not.toBe(devis.id)
  expect([v2.statut, v2.version]).toEqual(['brouillon', (avant.version ?? 1) + 1])
  expect(await lire(), 'le devis envoyé n’a pas bougé').toEqual(avant)
  await page.unrouteAll({ behavior: 'ignoreErrors' })
  await context.unrouteAll({ behavior: 'ignoreErrors' })
})

// Lot 90 (B14) — ce que « Montrer au client » rend vraiment : le document d'exemple porte une « Bande technique » interdite, un arbre et
// un mur voisins. Aucun repère de travail de la carte n'est visible, et le ciel, le soleil et les arbres du décor le sont.
test('Lot 90: vue client — aucune étiquette ni repère d’atelier sur la carte, le décor visible derrière', async ({ page, context }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const lead = await lireJson(await page.request.post(`${API_DJANGO}/crm/leads/`, { data: { nom: uniq('L90 Client'), ville: 'Casablanca' } }), 'lead')
  const { id } = await lireJson(await page.request.post(`${API_DJANGO}/calepinage/calepinages/`, { data: { lead: lead.id, nom: uniq('L90 Client') } }), 'calepinage')
  await poserToitParApi(page.request, id)
  await context.route(/\/calepinage\/calepinages\/\d+\/design-context\//, (route) => repondreEnModifiant(route, (corps) => {
    corps.carte = { ...(corps.carte || {}), available: true, maptilerKey: 'cle-factice-lot90', mapboxToken: null }
  }))
  await context.route(/https:\/\/api\.maptiler\.com\//, (route) => route.fulfill({ status: 403, contentType: 'application/json', body: '{"message":"Invalid key"}' }))
  await page.addInitScript(sondeCarte)
  await page.goto(`/calepinage/${id}/client`)
  const visibles = () => page.evaluate(() => {
    const calques = window.__carte440?.()?.getStyle()?.layers ?? [] // la carte n'est pas encore montée : le poll relit
    return {
      zones: calques.some((c) => c.id === 'rp9-zones-label'),
      restes: calques.filter((c) => c.layout?.visibility !== 'none' && (c.type === 'background' || (c.id.startsWith('rp9-') && !['raster', 'custom'].includes(c.type)))).map((c) => c.id),
    }
  })
  await expect.poll(async () => (await visibles()).zones, { message: 'le calque des zones est monté', timeout: 60_000 }).toBe(true)
  await expect(page.getByTestId('client-repli-2d')).toHaveCount(0, { timeout: 60_000 }) // la 3D est montrée
  await expect.poll(async () => (await visibles()).restes, { message: 'calque(s) d’atelier visibles par le client' }).toEqual([])
  for (const piece of ['client-ciel', 'client-decor-soleil', 'client-decor-arbre-gauche']) await expect(page.getByTestId(piece)).toBeVisible()
  await page.unrouteAll({ behavior: 'ignoreErrors' })
  await context.unrouteAll({ behavior: 'ignoreErrors' })
})

// L92M (M1, M2, M4) — « Montrer au client » quand le navigateur retire puis rend la carte graphique (iPhone) : la maison revient, à toute
// étape du chargement ; jamais rendue, l'échec est DIT avec « Réessayer », lisible en entier (ni sous la barre du soleil, ni sous les chiffres).
test('L92M: vue client — contexte graphique perdu : la maison revient, sinon le message est lisible', { tag: '@webkit' }, async ({ page, context }) => {
  test.setTimeout(240_000)
  const lead = await lireJson(await page.request.post(`${API_DJANGO}/crm/leads/`, { data: { nom: uniq('L92M'), ville: 'Casablanca' } }), 'lead')
  const { id } = await lireJson(await page.request.post(`${API_DJANGO}/calepinage/calepinages/`, { data: { lead: lead.id, nom: uniq('L92M') } }), 'calepinage')
  await poserToitParApi(page.request, id)
  await context.route(/\/calepinage\/calepinages\/\d+\/design-context\//, (route) => repondreEnModifiant(route, (corps) => {
    corps.carte = { ...(corps.carte || {}), available: true, maptilerKey: 'cle-factice-l92m', mapboxToken: null }
  }))
  await context.route(/https:\/\/api\.maptiler\.com\//, (route) => route.fulfill({ status: 403, contentType: 'application/json', body: '{"message":"Invalid key"}' }))
  await page.addInitScript(sondeCarte)
  const toile = page.locator('#rp9-map canvas')
  const perdre = (rendre) => toile.evaluate(async (c, revient) => {
    const perte = c.getContext('webgl2').getExtension('WEBGL_lose_context')
    const perdu = new Promise((dit) => { c.addEventListener('webglcontextlost', () => requestAnimationFrame(() => requestAnimationFrame(dit)), { once: true }) })
    perte.loseContext()
    await perdu
    if (revient) perte.restoreContext()
  }, rendre)
  await page.setViewportSize({ width: 390, height: 844 })
  // Quatre moments du chargement, chacun attendu par ce qui le définit : la toile, le style, la couche de la maison, la vue prête.
  const couche = (id) => page.waitForFunction((c) => Boolean(window.__carte440?.()?.getLayer?.(c)), id, { timeout: 60_000 })
  const moments = {
    'toile posée': async () => {},
    'style chargé': () => page.waitForFunction(() => Boolean(window.__carte440?.()?.isStyleLoaded?.()), null, { timeout: 60_000 }),
    'couche de la maison ajoutée': () => couche('rp9-3d'),
    'vue prête': () => expect(page.getByTestId('client-aide-geste')).toBeVisible({ timeout: 60_000 }),
  }
  for (const [moment, atteint] of Object.entries(moments)) {
    await page.goto(`/calepinage/${id}/client`)
    await toile.waitFor({ state: 'attached', timeout: 60_000 })
    await atteint()
    await perdre(true)
    await expect(page.getByTestId('client-aide-geste'), `perte, ${moment}`).toBeVisible({ timeout: 60_000 })
    await expect.poll(() => toile.evaluate((c) => {
      const gl = c.getContext('webgl2')
      return [Boolean(window.__carte440().getLayer('rp9-3d')), gl.isContextLost(), gl.drawingBufferWidth >= c.clientWidth]
    }), { message: `perte, ${moment} : la maison est peinte à la taille de l’écran`, timeout: 20_000 }).toEqual([true, false, true])
  }
  for (const [width, height] of [[1440, 900], [390, 844]]) {
    await page.setViewportSize({ width, height })
    await page.goto(`/calepinage/${id}/client`)
    await expect(page.getByTestId('client-aide-geste')).toBeVisible({ timeout: 60_000 })
    await perdre(false)
    const attente = page.getByTestId('client-attente-sol')
    await expect(attente).toBeVisible()
    expect(Math.round((await attente.boundingBox()).width), 'les collines de l’attente vont d’un bord à l’autre').toBe(width)
    const avis = page.getByTestId('client-3d-retard')
    await expect(avis).toBeVisible({ timeout: 30_000 })
    const a = await avis.boundingBox()
    for (const autre of ['client-soleil', 'client-tuiles', 'client-plan']) {
      const b = await page.getByTestId(autre).boundingBox()
      const dehors = a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y
      expect(dehors, `${width} px : le message ne touche pas ${autre} ${JSON.stringify([a, b])}`).toBe(true)
    }
    await avis.getByRole('button', { name: 'Réessayer' }).click()
    await expect(page.getByTestId('client-aide-geste'), 'Réessayer rend la maison').toBeVisible({ timeout: 60_000 })
  }
  await page.unrouteAll({ behavior: 'ignoreErrors' })
  await context.unrouteAll({ behavior: 'ignoreErrors' })
})

// L94 (Q1, ACAL1839) — au téléphone, la maison manquait à 9 ouvertures sur 26, sans message. Vingt ouvertures, vingt maisons : jugées sur les
// PIXELS de l'écran (murs et toit : rouge > vert > bleu), pas sur ce que l'écran dit. Une ouverture sur deux reçoit l'erreur qui figeait la
// carte : un écouteur qui lève pendant un mouvement de caméra (un calque réglé pendant que le style est remplacé).
test('L94: vue client au téléphone — vingt ouvertures, la maison dessinée vingt fois', { tag: '@webkit' }, async ({ page, context }) => {
  test.setTimeout(600_000)
  const lead = await lireJson(await page.request.post(`${API_DJANGO}/crm/leads/`, { data: { nom: uniq('L94 Q1'), ville: 'Casablanca' } }), 'lead')
  const { id } = await lireJson(await page.request.post(`${API_DJANGO}/calepinage/calepinages/`, { data: { lead: lead.id, nom: uniq('L94 Q1') } }), 'calepinage')
  await poserToitParApi(page.request, id)
  await context.route(/\/calepinage\/calepinages\/\d+\/design-context\//, (route) => repondreEnModifiant(route, (corps) => {
    corps.carte = { ...(corps.carte || {}), available: true, maptilerKey: 'cle-factice-l94', mapboxToken: null }
  }))
  await context.route(/https:\/\/api\.maptiler\.com\//, (route) => route.fulfill({ status: 403, contentType: 'application/json', body: '{"message":"Invalid key"}' }))
  await page.addInitScript(sondeCarte)
  await page.addInitScript(() => {
    if (sessionStorage.getItem('l94-erreur') !== '1') return
    const guet = setInterval(() => {
      const carte = window.__carte440?.()
      if (!carte?.once) return
      clearInterval(guet)
      carte.once('move', () => { throw new Error('L94 : Style is not done loading.') })
    }, 5)
  })
  await page.setViewportSize({ width: 390, height: 844 })
  const partMaison = async () => {
    const image = (await page.screenshot({ clip: { x: 0, y: 112, width: 390, height: 300 }, scale: 'css' })).toString('base64')
    return page.evaluate(async (b64) => {
      const img = new Image()
      img.src = `data:image/png;base64,${b64}`
      await img.decode()
      const c = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height }).getContext('2d')
      c.drawImage(img, 0, 0)
      const d = c.getImageData(0, 0, img.width, img.height).data
      let n = 0
      for (let i = 0; i < d.length; i += 4) if (d[i] > d[i + 1] + 35 && d[i + 1] > d[i + 2] + 15 && d[i] > 120 && d[i] < 235) n += 1
      return Math.round((1000 * n) / (d.length / 4)) / 10
    }, image)
  }
  const bilan = []
  await page.goto('/calepinage')
  for (let n = 0; n < 20; n += 1) {
    await page.evaluate((v) => sessionStorage.setItem('l94-erreur', v), String(n % 2))
    await page.goto(`/calepinage/${id}/client`)
    const dite = await page.getByTestId('client-aide-geste').waitFor({ timeout: 25_000 }).then(() => true, () => false)
    bilan.push(dite ? await partMaison() : `absente ${JSON.stringify(await page.evaluate(() => window.__calSceneGl?.journal ?? null))}`)
  }
  console.log(`[L94 Q1] part de la maison à l’écran, en % : ${JSON.stringify(bilan)}`)
  test.info().annotations.push({ type: 'mesure', description: JSON.stringify(bilan) })
  expect(bilan.filter((p) => !(p > 3)), 'ouvertures sans maison').toEqual([])
  await page.unrouteAll({ behavior: 'ignoreErrors' })
  await context.unrouteAll({ behavior: 'ignoreErrors' })
})

// L93 (H8) — sous WebKit, la vue client restait vide 7 à 14 s. Mesure image par image, de l'ouverture à la maison : l'attente de la
// maquette (ciel, silhouette, « La vue 3D se prépare… ») tient tout ce temps, sans trou. Les durées sont écrites au rapport du test.
test('L93: vue client — de l’ouverture à la maison, l’attente est montrée sans trou, et sa durée est mesurée', { tag: '@webkit' }, async ({ page, context }) => {
  test.setTimeout(180_000)
  const lead = await lireJson(await page.request.post(`${API_DJANGO}/crm/leads/`, { data: { nom: uniq('L93 H8'), ville: 'Casablanca' } }), 'lead')
  const { id } = await lireJson(await page.request.post(`${API_DJANGO}/calepinage/calepinages/`, { data: { lead: lead.id, nom: uniq('L93 H8') } }), 'calepinage')
  await poserToitParApi(page.request, id)
  await context.route(/\/calepinage\/calepinages\/\d+\/design-context\//, (route) => repondreEnModifiant(route, (corps) => {
    corps.carte = { ...(corps.carte || {}), available: true, maptilerKey: 'cle-factice-l93', mapboxToken: null }
  }))
  await context.route(/https:\/\/api\.maptiler\.com\//, (route) => route.fulfill({ status: 403, contentType: 'application/json', body: '{"message":"Invalid key"}' }))
  await page.addInitScript(sondeCarte)
  await page.addInitScript(() => {
    const vu = (t) => { const e = document.querySelector(`[data-testid="${t}"]`); return Boolean(e?.getBoundingClientRect().height) }
    const m = window.__l93 = { etapes: {}, trou: 0 }
    let avant = 0
    const note = (nom, vrai) => { if (vrai && m.etapes[nom] == null) m.etapes[nom] = Math.round(performance.now()) }
    const image = () => {
      const t = performance.now(); const attente = vu('client-attente-sol'); const maison = vu('client-aide-geste')
      note('attente', attente); note('toile', document.querySelector('#rp9-map canvas')); note('style', window.__carte440?.()?.isStyleLoaded?.())
      note('couche maison', window.__carte440?.()?.getStyle?.() && window.__carte440().getLayer('rp9-3d')); note('maison', maison)
      if (m.etapes.attente != null && m.etapes.maison == null && !attente) m.trou += t - avant
      avant = t
      if (m.etapes.maison == null) requestAnimationFrame(image)
    }
    requestAnimationFrame(image)
  })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(`/calepinage/${id}/client`)
  await expect(page.getByTestId('client-aide-geste')).toBeVisible({ timeout: 90_000 })
  const { etapes, trou } = await page.evaluate(() => window.__l93)
  test.info().annotations.push({ type: 'mesure', description: `ms depuis l’ouverture : ${JSON.stringify(etapes)} ; trou ${Math.round(trou)} ms` })
  console.log(`[L93 H8] ${JSON.stringify(etapes)} trou ${Math.round(trou)} ms`)
  expect(etapes.attente, 'l’attente paraît avant la maison').toBeLessThan(etapes.maison)
  expect(Math.round(trou), 'ms sans attente ni maison').toBe(0)
  await page.unrouteAll({ behavior: 'ignoreErrors' })
  await context.unrouteAll({ behavior: 'ignoreErrors' })
})

// Lot 52 (ACAL1725, téléphone court) — « Prêt à envoyer ? » avec QUINZE contrôles dont DOUZE à régler (≥ 9) : à 1440 × 900 la carte
// ne tient plus (≈ 46 px par point déplié). Lot 67 : la liste ne rétrécit plus, c'est la COLONNE des contrôles qui défile (la page,
// `.cal-coque-plein`, ne défile pas) ; le pied (devis) ne masque jamais la
// dernière rangée ; en défilant jusqu'au bout, le dernier point est entier au-dessus du pied. Même procédé que `CONTROLES_R20`
// (lecture fixée) ; fond de repli de carte (sans clé, un bandeau « Carte indisponible » changerait le cadre).
const A_REGLER_52 = new Set(['verdict_electrique', 'materiel_designe', 'chutes_tension', 'terre_protections', 'simulation_fraiche',
  'ombrage_chiffre', 'tension_froid', 'ecart_pvgis', 'dossier_pieces', 'kwc_coherent', 'pans_vides', 'visite_validee'])
const CONTROLES_52 = CONTROLES_R20.map((x) => (A_REGLER_52.has(x.code) && x.etat === 'ok'
  ? { ...x, etat: 'a_regler', valeur_texte: 'À compléter : le point n’est pas réglé, la valeur servie reste lisible en entier sous le titre de la ligne' }
  : x))

test('Lot 52: Prêt à envoyer ? avec 15 points — la colonne défile, aucune rangée coupée en bas, dernier point atteignable au-dessus du pied (1440 × 900)', { tag: '@webkit' }, async ({ page, context }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await gotoLeads(page)
  const nomLead = await createLead(page, { nom: uniq('L52 Lead'), facture: 900, ville: 'Casablanca' })
  await page.goto('/calepinage/nouveau')
  await page.getByRole('tab', { name: 'Lead' }).click()
  await page.locator('#cal-nouveau-lead').getByRole('combobox').click()
  await page.getByRole('searchbox').fill(nomLead)
  await page.getByRole('option', { name: new RegExp(nomLead) }).first().click()
  await page.locator('#cal-nouveau-nom').fill(uniq('L52 Toiture'))
  await page.getByRole('button', { name: 'Créer le calepinage' }).click()
  await expect(page).toHaveURL(/\/calepinage\/\d+/)
  // Lot 53 — la fiche créée finit de s'ouvrir AVANT qu'on la quitte (comme calepinage-horizon-telephone.spec.js) : sous
  // WebKit le `goto` plus bas partait pendant la navigation de la création (« interrupted by another navigation »).
  await expect(page.getByTestId('cal-rail-etapes')).toBeVisible()
  const id = page.url().match(/\/calepinage\/(\d+)/)[1]
  await poserToitParApi(page.request, id) // Lot 69 (toit-vide) : sans toit tracé, l'étape Documents resterait fermée
  const nbARegler = CONTROLES_52.filter((x) => x.etat === 'a_regler').length
  expect(CONTROLES_52, 'quinze contrôles servis').toHaveLength(15)
  expect(nbARegler, 'au moins neuf points à régler').toBeGreaterThanOrEqual(9)
  await context.route(/\/calepinage\/calepinages\/\d+\/pret-a-envoyer\//, (route) => route.fulfill({
    json: { calepinage: Number(id), etape: null, pret: false, nombre_bloquants: 0, nombre_a_regler: nbARegler, controles: CONTROLES_52 },
  }))
  await context.route(new RegExp(`/calepinage/calepinages/${id}/$`), async (route) => {
    if (route.request().method() !== 'GET') return route.fallback()
    return repondreEnModifiant(route, (corps) => {
      corps.devis = { id: 987654, reference: 'DEV-2026-0412', statut: 'brouillon', signe: false }
    })
  })
  // Même fond de repli que calepinage-mesures-ecran.spec.js::carteRefusee : sans clé de carte, pas de bandeau.
  await page.route(/\/calepinage\/calepinages\/\d+\/design-context\//, async (route) => {
    await repondreEnModifiant(route, (corps) => {
      corps.carte = { ...(corps.carte || {}), available: true, maptilerKey: 'cle-factice-lot52', mapboxToken: null }
    })
  })
  await page.route(/https:\/\/api\.maptiler\.com\//, (route) => route.fulfill({
    status: 403, contentType: 'application/json', body: '{"message":"Invalid key"}',
  }))
  await page.goto(`/calepinage/${id}`)
  await expect(page.getByTestId('cal-rail-etapes')).toBeVisible()
  await page.getByTestId('cal-etape-documents').click()
  await expect(page.getByTestId('cal-docs-controles').locator('[data-testid="cal-pret-ligne-ombrage_chiffre"]')).toBeVisible()
  await expect(page.getByTestId('cal-etape-documents-devis')).toBeVisible()

  // <mesure52>
  const mesure = (fin) => page.getByTestId('cal-etape-documents-ecran').evaluate((el, aLaFin) => {
    const r = (n) => n.getBoundingClientRect()
    const cadre = el.closest('.cal-coque-plein')
    // Lot 67 — la liste ne rétrécit plus (tous ses points lisibles) : c'est la COLONNE des contrôles qui défile.
    const liste = el.querySelector(':scope > .cdoc-colonne:first-child')
    const pied = el.querySelector('.cdoc-pret > .cdoc-pied')
    if (aLaFin) liste.scrollTop = liste.scrollHeight
    const rangees = [...liste.querySelectorAll('.cdoc-ligne, .cdoc-groupe-replie > summary')].filter((n) => n.offsetParent)
    const derniere = rangees[rangees.length - 1]
    const l = r(liste)
    // « coupée à moitié » : plus d'un pixel dedans ET plus d'un pixel dehors ; en haut, seulement liste au repos (défilée, son bord haut coupe).
    const coupees = rangees.filter((n) => r(n).bottom > l.top + 1 && r(n).top < l.bottom - 1
      && (r(n).bottom > l.bottom + 1 || (!aLaFin && r(n).top < l.top - 1))).map((n) => n.textContent.slice(0, 40))
    return {
      defilePage: cadre.scrollHeight - cadre.clientHeight,
      defileListe: liste.scrollHeight - liste.clientHeight,
      overflowY: getComputedStyle(liste).overflowY,
      scrollTop: liste.scrollTop,
      coupees,
      derniereBas: r(derniere).bottom,
      derniereHaut: r(derniere).top,
      listeBas: l.bottom,
      piedHaut: r(pied).top,
      piedBas: r(pied).bottom,
      cadreBas: r(cadre).bottom,
    }
  }, fin)
  // </mesure52>

  await expect.poll(async () => (await mesure(false)).defileListe, { message: 'la colonne des points défile (px)' }).toBeGreaterThan(0)
  const haut = await mesure(false)
  expect(haut.overflowY, 'la colonne est le conteneur qui défile').toBe('auto')
  expect(haut.defilePage, 'la page (cadre de l’atelier) ne défile pas : seule la colonne défile').toBeLessThanOrEqual(0)
  expect(haut.scrollTop, 'liste en haut').toBe(0)
  // Lot 67 — liste en haut, une rangée peut passer sous le bord bas de la colonne (plus de hauteur arrondie aux rangées) : la
  // colonne défile, et la fin ci-dessous prouve que le dernier point s'atteint entier au-dessus du pied.
  expect(haut.piedBas, 'le pied (devis) tient dans le cadre').toBeLessThanOrEqual(haut.cadreBas + 1)
  await expect.poll(async () => {
    const f = await mesure(true)
    return f.derniereBas <= f.listeBas + 1 && f.derniereBas <= f.piedHaut + 1
  }, { message: 'liste défilée jusqu’au bout : la dernière rangée est entière et au-dessus du pied' }).toBe(true)
  const fin = await mesure(true)
  expect(fin.coupees, 'aucune rangée coupée à moitié au bord bas, liste au bout').toEqual([])
  expect(fin.derniereBas, 'dernier point au-dessus du pied (px)').toBeLessThanOrEqual(fin.piedHaut + 1)
  expect(fin.defilePage, 'la page ne défile toujours pas').toBeLessThanOrEqual(0)
})

// ACAL1641 — LE GESTE, de bout en bout : en « Déplacer les panneaux », la bulle d'un module SURVOLÉ À LA VRAIE SOURIS
// (`page.mouse.move`, jamais un événement synthétique) nomme sa chaîne (« Chaîne N », en tête de bulle, majuscule initiale) ; le module DÉCÂBLÉ dit « Non raccordé ».
// Banc posé PAR L'API (calepinage-maquettes.banc.js : un pan de 12 modules, module et onduleur à fiche complète désignés, l'affectation
// automatique servie) ; UN module est décâblé PAR LE GESTE ÉCRAN (onglet « Affectation des chaînes » : le module sélectionné, les trois
// numéros vides, « Affecter la sélection », « Enregistrer l'affectation manuelle »). Fond de repli de carte (clé factice, MapTiler 403).
// La carte ne publie pas la position de ses modules : la souris balaie le toit (projeté par la carte) et lit la bulle à chaque point.
const CHAINE_N = /^\s*Chaîne \d+/ // la bulle COMMENCE par la majuscule (lot 69) : « Chaîne 1 », « Non raccordé »
const NON_RACCORDE = /^\s*Non raccordé/
test('ACAL1641: au vrai survol en « Déplacer les panneaux », la bulle dit « Chaîne N » puis « Non raccordé » (module décâblé à l’écran)', async ({ page, context }) => {
  test.setTimeout(600_000)
  const CAL = `${API_DJANGO}/calepinage`
  const T = { timeout: 120_000 }
  await context.route(/\/calepinage\/calepinages\/\d+\/design-context\//, async (route) => {
    try {
      const reelle = await route.fetch()
      const corps = await reelle.json()
      corps.carte = { ...(corps.carte || {}), available: true, maptilerKey: 'cle-factice-acal1641', mapboxToken: null }
      await route.fulfill({ response: reelle, json: corps })
    } catch { /* page fermée pendant la requête : rien à servir */ }
  })
  await context.route(/https:\/\/api\.maptiler\.com\//, (route) => route.fulfill({
    status: 403, contentType: 'application/json', body: '{"message":"Invalid key"}',
  }))
  await context.addInitScript(sondeCarte)
  await page.setViewportSize({ width: 1440, height: 900 })
  await assurerSessionPage(page)

  // 1) Le banc : toit, 12 modules posés, matériel désigné ⇒ l'affectation automatique est SERVIE (une chaîne par module).
  const exemple = JSON.parse(readFileSync(join(ICI, '../../backend/django_core/apps/calepinage/contract_samples/roof_layout_v2.schema.json'), 'utf8')).exemple
  const banc = await poserBanc(page.request, { exemple, variante: 'complet', delaiSimulationMs: 120_000 })
  console.log(`[ACAL1641] banc : calepinage ${banc.calId} · matériel ${JSON.stringify(banc.materiel)} · simulation ${banc.simulation.etat}`)
  expect(banc.materiel?.ok, `matériel du banc : ${banc.materiel?.raison}`).toBe(true)
  const id = banc.calId
  // L'atelier repave le pan sur SA lattice : la pose du banc (posée par l'API, pas de 1,2 m pour un module de 1,3 m de large) n'est
  // pas celle qu'il rend, et la table servie ne nomme alors aucun module rendu (« câblage à refaire », appariement refusé exprès :
  // libellesAffectation.ts, lot 22). Comme un installateur, on retire un module, on ENREGISTRE, on le remet et on ENREGISTRE :
  // la pose stockée est celle rendue (12 modules), l'affectation servie la suit.
  const ouvrirAtelier = async () => {
    await page.goto(`/calepinage/${id}?mode=expert`)
    await expect.poll(() => page.evaluate(() => Boolean(window.__taqinorRoofBooted)), { timeout: 240_000 }).toBe(true)
    await expect(page.locator('#rp9-status')).not.toHaveText(/^Chargement/)
    const barre = page.getByTestId('cal-enregistrer-calepinage')
    const enregistrer = barre.getByRole('button', { name: /Enregistrer le calepinage/ })
    await expect(enregistrer.or(barre.locator('[data-testid="cal-etat-enregistrement"].cal-etat-ok'))).toBeEnabled({ timeout: 240_000 })
    return { barre, enregistrer }
  }
  const outilDeplacer = async () => {
    if (!(await page.getByTestId('cal-mode-expert').isChecked())) {
      await page.getByTestId('cal-barre-projet').getByRole('button', { name: 'Expert' }).click()
    }
    const bascule = page.locator('#rp9-layout-toggle')
    await bascule.click()
    await expect(bascule).toHaveAttribute('aria-pressed', 'true')
  }
  const { barre, enregistrer } = await ouvrirAtelier()
  await outilDeplacer()
  // Deux VRAIS changements, chacun enregistré : retirer puis ajouter d'un seul tenant peut rendre le même document
  // (O106-6, ACAL85 : rien à enregistrer, pas de bouton).
  for (const geste of ['Retirer un panneau', 'Ajouter un panneau']) {
    await page.getByRole('button', { name: geste }).click()
    await enregistrer.click()
    await expect(barre.locator('[data-testid="cal-etat-enregistrement"].cal-etat-ok')).toBeVisible({ timeout: 120_000 })
  }
  const stockes = (await lireJson(await page.request.get(`${CAL}/calepinages/${id}/layout/`, T), 'layout')).roof_layout.zones[0].geometry.panels
  console.log(`[ACAL1641] pose stockée ${JSON.stringify(stockes.map((q) => [q.n, q.cx, q.cy]))}`)
  const affectation = async () => (await lireJson(await page.request.get(`${CAL}/calepinages/${id}/resultat/`, T), 'résultat')).electrique?.affectation || []
  const avant = await affectation()
  console.log(`[ACAL1641] affectation servie avant : ${JSON.stringify(avant.map((l) => [l.module, l.chaine]))}`)
  expect(stockes.length, 'la pose enregistrée porte les 12 modules du banc').toBe(12)
  expect(avant.length, 'l’affectation automatique est servie pour les modules posés').toBeGreaterThan(1)
  expect(avant.every((l) => Number.isInteger(l.chaine)), 'chaque module a une chaîne avant le décâblage').toBe(true)
  const cible = avant[Math.floor(avant.length / 2)].module

  // 2) LE GESTE ÉCRAN qui décâble UN module : sélection, numéros vides, « Affecter la sélection », « Enregistrer ».
  await page.goto(`/calepinage/${id}?onglet=affectation&mode=expert`)
  await expect(page.getByTestId('cal234-ecran')).toBeVisible({ timeout: 240_000 })
  const bouton = page.getByTestId(`cal234-module-${cible}`)
  await expect(bouton).toBeVisible({ timeout: 60_000 })
  await bouton.click()
  await expect(bouton).toHaveAttribute('aria-pressed', 'true')
  for (const champ of ['chaine', 'mppt', 'onduleur']) await expect(page.getByTestId(`cal234-champ-${champ}`)).toHaveValue('')
  const verdict = page.waitForResponse((r) => r.request().method() === 'POST' && /\/evaluer-electrique\/$/.test(new URL(r.url()).pathname)
    && /affectation_manuelle/.test(r.request().postData() || ''), T)
  await page.getByTestId('cal234-affecter').click()
  await verdict
  await expect(page.getByTestId('cal234-verdict-en-vol')).toBeHidden()
  const bloquants = await page.getByTestId('cal234-bloquant').allInnerTexts()
  expect(bloquants, 'aucun bloquant ne refuse le décâblage d’un module').toEqual([])
  const ecrit = page.waitForResponse((r) => r.request().method() === 'POST' && /\/entree-electrique\/$/.test(new URL(r.url()).pathname), T)
  await page.getByTestId('cal234-enregistrer').click()
  expect((await ecrit).ok(), 'l’affectation manuelle est enregistrée par le serveur').toBe(true)
  await expect(page.getByText('Affectation manuelle enregistrée.')).toBeVisible()
  const apres = await affectation()
  console.log(`[ACAL1641] affectation servie après : ${JSON.stringify(apres.map((l) => [l.module, l.chaine]))}`)
  expect(apres.find((l) => l.module === cible)?.chaine ?? null, `${cible} est servi hors chaîne`).toBeNull()
  expect(apres.filter((l) => l.module !== cible).every((l) => Number.isInteger(l.chaine)), 'les autres modules gardent leur chaîne').toBe(true)

  // 3) L'atelier rouvert, outil « Déplacer les panneaux », carte vue de dessus cadrée sur le toit.
  await ouvrirAtelier()
  await outilDeplacer()
  await page.evaluate(() => document.getElementById('rp9-map').scrollIntoView({ block: 'center' }))
  let immobile = 0
  await expect.poll(() => page.evaluate(() => { const m = window.__carte440(); return !!m && !m.isMoving() })
    .then((ok) => { immobile = ok ? immobile + 1 : 0; return immobile }), { intervals: [500], timeout: 30_000, message: 'carte immobile' }).toBeGreaterThanOrEqual(2)
  const toit = (await lireJson(await page.request.get(`${CAL}/calepinages/${id}/layout/`, T), 'layout')).roof_layout.zones[0].vertices
  // L'atelier peut encore recadrer la carte après son ouverture : on cadre, puis on attend que la caméra
  // (centre, zoom, inclinaison, cap) soit IDENTIQUE sur plusieurs relevés avant de projeter le toit.
  const signatureCamera = () => page.evaluate(() => {
    const m = window.__carte440()
    if (!m || m.isMoving()) return 'en mouvement'
    const c = m.getCenter()
    return [c.lng.toFixed(7), c.lat.toFixed(7), m.getZoom().toFixed(3), m.getPitch().toFixed(1), m.getBearing().toFixed(1)].join('/')
  })
  const cameraStable = async () => {
    let precedente = null
    let pareilles = 0
    await expect.poll(async () => {
      const s = await signatureCamera()
      pareilles = s !== 'en mouvement' && s === precedente ? pareilles + 1 : 0
      precedente = s
      return pareilles
    }, { intervals: [1000], timeout: 45_000, message: 'caméra stable' }).toBeGreaterThanOrEqual(3)
    return precedente
  }
  await page.evaluate((sommets) => {
    const m = window.__carte440()
    const lng = sommets.map((p) => p[0])
    const lat = sommets.map((p) => p[1])
    m.jumpTo({ pitch: 0, bearing: 0 })
    m.fitBounds([[Math.min(...lng), Math.min(...lat)], [Math.max(...lng), Math.max(...lat)]], { padding: 80, duration: 0 })
  }, toit)
  const camera = await cameraStable()
  const cadre = await page.evaluate((sommets) => {
    const m = window.__carte440()
    const r = m.getContainer().getBoundingClientRect()
    const px = sommets.map((p) => m.project(p))
    return { x0: r.left + Math.min(...px.map((p) => p.x)), x1: r.left + Math.max(...px.map((p) => p.x)),
      y0: r.top + Math.min(...px.map((p) => p.y)), y1: r.top + Math.max(...px.map((p) => p.y)) }
  }, toit)

  // 4) La VRAIE souris balaie le toit ; la bulle est lue à chaque point.
  const bulle = page.locator('#rp11-ombrage-bulle')
  const lireBulle = () => page.evaluate(() => { const b = document.getElementById('rp11-ombrage-bulle'); return b && !b.hidden ? b.textContent : '' })
  // Un point trouvé est retenu en coordonnées géographiques : il désigne le même module quel que soit le cadrage.
  const versLieu = (x, y) => page.evaluate(([cx, cy]) => {
    const m = window.__carte440()
    const r = m.getContainer().getBoundingClientRect()
    return m.unproject([cx - r.left, cy - r.top]).toArray()
  }, [x, y])
  const versEcran = (lieu) => page.evaluate((l) => {
    const m = window.__carte440()
    const r = m.getContainer().getBoundingClientRect()
    const p = m.project(l)
    return { x: r.left + p.x, y: r.top + p.y }
  }, lieu)
  const vus = new Set()
  let raccorde = null
  let horsChaine = null
  for (let y = cadre.y0 + 6; y < cadre.y1 && !(raccorde && horsChaine); y += 18) {
    for (let x = cadre.x0 + 6; x < cadre.x1 && !(raccorde && horsChaine); x += 18) {
      await page.mouse.move(x, y)
      const texte = await lireBulle()
      if (texte) vus.add(texte.split(' · ')[0])
      if (!raccorde && CHAINE_N.test(texte)) raccorde = await versLieu(x, y)
      if (!horsChaine && NON_RACCORDE.test(texte)) horsChaine = await versLieu(x, y)
    }
  }
  console.log(`[ACAL1641] toit ${JSON.stringify(cadre)} · têtes de bulle lues : ${JSON.stringify([...vus])}`)
  expect(raccorde, `un module raccordé survolé dit « Chaîne N » (têtes lues : ${[...vus].join(' | ')})`).not.toBeNull()
  expect(horsChaine, `le module décâblé ${cible} survolé dit « Non raccordé » (têtes lues : ${[...vus].join(' | ')})`).not.toBeNull()

  // 5) Le geste lu : survol du module raccordé, puis du module hors chaîne, une fois la caméra posée
  //    (les lieux relevés sont reprojetés sur le cadrage du moment).
  const cameraFinale = await cameraStable()
  console.log(`[ACAL1641] caméra au balayage ${camera} · avant le geste ${cameraFinale}`)
  const pointRaccorde = await versEcran(raccorde)
  const pointHorsChaine = await versEcran(horsChaine)
  await page.mouse.move(pointRaccorde.x, pointRaccorde.y)
  await expect(bulle).toBeVisible()
  await expect(bulle).toContainText(CHAINE_N)
  await page.mouse.move(pointHorsChaine.x, pointHorsChaine.y)
  await expect(bulle).toBeVisible()
  await expect(bulle).toContainText(NON_RACCORDE)
  await expect(bulle).not.toContainText(CHAINE_N)
})

// ACAL2038 (rejeu 24) — un SECOND « Enregistrer » pendant que le premier enregistrement est en vol n'est plus perdu :
// il est retenu puis rejoué avec la DERNIÈRE pose. Le premier POST du calepinage est RETENU par `route` jusqu'à ce que
// le test le libère (aucune attente minutée) ; pendant ce temps la pose change deux fois et le bouton est recliqué deux
// fois. Attendu : deux POST en tout, le second porte la dernière pose ; l'en-tête dit « Enregistrement… » puis
// « Enregistré à » ; le serveur relu porte la nouvelle pose ; l'atelier rouvert ne propose aucun « Reprendre le brouillon ».
test('ACAL2038: un second « Enregistrer » pendant l’enregistrement en vol est rejoué avec la dernière pose', async ({ page, context }) => {
  test.setTimeout(600_000)
  const CAL = `${API_DJANGO}/calepinage`
  const T = { timeout: 120_000 }
  await context.route(/\/calepinage\/calepinages\/\d+\/design-context\//, async (route) => {
    try {
      const reelle = await route.fetch()
      const corps = await reelle.json()
      corps.carte = { ...(corps.carte || {}), available: true, maptilerKey: 'cle-factice-acal2038', mapboxToken: null }
      await route.fulfill({ response: reelle, json: corps })
    } catch { /* page fermée pendant la requête : rien à servir */ }
  })
  await context.route(/https:\/\/api\.maptiler\.com\//, (route) => route.fulfill({
    status: 403, contentType: 'application/json', body: '{"message":"Invalid key"}',
  }))
  await context.addInitScript(sondeCarte)
  await page.setViewportSize({ width: 1440, height: 900 })
  await assurerSessionPage(page)

  const exemple = JSON.parse(readFileSync(join(ICI, '../../backend/django_core/apps/calepinage/contract_samples/roof_layout_v2.schema.json'), 'utf8')).exemple
  const banc = await poserBanc(page.request, { exemple, variante: 'complet', delaiSimulationMs: 120_000 })
  const id = banc.calId
  const posesServies = async () => (await lireJson(await page.request.get(`${CAL}/calepinages/${id}/layout/`, T), 'layout')).roof_layout.zones[0].geometry.panels.length
  const barre = page.getByTestId('cal-enregistrer-calepinage')
  const enTete = barre.getByTestId('cal-etat-enregistrement')
  const enregistre = barre.locator('[data-testid="cal-etat-enregistrement"].cal-etat-ok')
  const enregistrer = barre.getByRole('button', { name: /Enregistrer le calepinage/ })
  const ouvrirAtelier = async () => {
    await page.goto(`/calepinage/${id}?mode=expert`)
    await expect.poll(() => page.evaluate(() => Boolean(window.__taqinorRoofBooted)), { timeout: 240_000 }).toBe(true)
    await expect(page.locator('#rp9-status')).not.toHaveText(/^Chargement/)
    await expect(enregistrer.or(enregistre)).toBeEnabled({ timeout: 240_000 })
  }
  const bascule = page.locator('#rp9-layout-toggle')
  const outilDeplacer = async () => {
    if (!(await page.getByTestId('cal-mode-expert').isChecked())) {
      await page.getByTestId('cal-barre-projet').getByRole('button', { name: 'Expert' }).click()
    }
    if ((await bascule.getAttribute('aria-pressed')) !== 'true') await bascule.click()
    await expect(bascule).toHaveAttribute('aria-pressed', 'true')
  }
  const retirer = () => page.getByRole('button', { name: 'Retirer un panneau' }).click()

  // 1) La pose rendue par l'atelier est enregistrée une première fois (elle sert de référence N).
  await ouvrirAtelier()
  await outilDeplacer()
  // Un VRAI changement : la pose rouverte est tenue telle quelle (O106-6), retirer puis ajouter rend le même document
  // (ACAL85 : rien à enregistrer, pas de bouton). Un retrait seul.
  await retirer()
  await enregistrer.click()
  await expect(enregistre).toBeVisible({ timeout: 120_000 })
  const n = await posesServies()
  expect(n, 'le banc pose plusieurs modules').toBeGreaterThan(3)

  // 2) Le POST suivant du calepinage est RETENU jusqu'à `liberer()` ; chaque écriture est relevée (sa pose).
  const ecritures = []
  let liberer
  const retenue = new Promise((r) => { liberer = r })
  let premiereVue
  const premiere = new Promise((r) => { premiereVue = r })
  await page.route(/\/calepinage\/calepinages\/\d+\/layout\/$/, async (route) => {
    const requete = route.request()
    if (requete.method() !== 'POST') return route.fallback()
    const corps = JSON.parse(requete.postData() || '{}')
    ecritures.push((corps.roof_layout || corps).zones[0].geometry.panels.length)
    if (ecritures.length === 1) {
      premiereVue()
      await retenue
    }
    await route.continue()
  })
  const reponses = []
  page.on('response', (r) => {
    if (r.request().method() === 'POST' && /\/calepinages\/\d+\/layout\/$/.test(new URL(r.url()).pathname)) reponses.push(r.status())
  })

  // 3) Premier clic (pose N−1) : retenu en vol. L'en-tête dit « Enregistrement… », le bouton reste cliquable.
  await retirer()
  await enregistrer.click()
  await premiere
  await expect(enTete).toHaveText('Enregistrement…')
  const enVol = barre.getByRole('button', { name: /Enregistrement en cours/ })
  await expect(enVol, 'pendant l’enregistrement, « Enregistrer » reste cliquable').toBeEnabled()
  // 4) La pose change encore deux fois (N−2 puis N−3), un clic après chaque changement.
  await retirer()
  await enVol.click()
  await retirer()
  await enVol.click()
  await expect(barre).toContainText('vos dernières modifications seront enregistrées juste après')
  await expect(enTete).toHaveText('Enregistrement…')
  expect(ecritures, 'un seul POST tant que le premier est en vol').toEqual([n - 1])

  // 5) Le premier POST est libéré : le clic retenu part ENSUITE, avec la DERNIÈRE pose, et un seul.
  liberer()
  await expect(enTete).not.toHaveText('Enregistrement…', { timeout: 120_000 })
  console.log(`[ACAL2038] pose de référence ${n} · poses écrites ${JSON.stringify(ecritures)} · réponses ${JSON.stringify(reponses)} · barre « ${await barre.innerText()} »`)
  await expect(enregistre).toContainText(/Enregistré à \d{2}:\d{2}/, { timeout: 120_000 })
  expect(ecritures, 'deux POST : le premier (N−1), puis le rejeu avec la dernière pose (N−3)').toEqual([n - 1, n - 3])
  expect(await posesServies(), 'le serveur relu porte la dernière pose').toBe(n - 3)

  // 6) L'atelier rouvert : aucun brouillon à reprendre, la scène est enregistrée.
  await page.unroute(/\/calepinage\/calepinages\/\d+\/layout\/$/)
  await ouvrirAtelier()
  await expect(enregistre).toBeVisible({ timeout: 120_000 })
  await expect(page.getByText(/Reprendre le brouillon/)).toHaveCount(0)
})

// Rejeu 25 — un onglet de l'atelier a planté une fois (« Page crashed ») avec 68 panneaux pendant une seconde simulation.
// MESURE de la mémoire de l'atelier (Chromium, CDP) : à 64 puis 200 panneaux, 5 cycles « un panneau de moins (le bouton
// du constructeur) → Enregistrer → la simulation que le serveur lance jusqu'à son état final (relu sur `resultat/`) ».
// À chaque cycle, après deux ramasse-miettes forcés : tas JS (`Runtime.getHeapUsage`), nœuds et écouteurs
// (`Memory.getDOMCounters`), et côté Three.js `renderer.info` (géométries, textures, programmes) du rendu capturé à sa
// construction (`isWebGLRenderer`, posé par le constructeur de three). Le tableau est écrit dans le journal.
// Critère : une FUITE est une croissance stricte d'un compteur à CHAQUE cycle du 2ᵉ au 5ᵉ (la pose, elle, rétrécit d'un
// panneau par cycle), au-delà de la tolérance de ce compteur (TOLERANCES_25) ; les deux premiers cycles chauffent les caches.
// Et une étiquette three ORPHELINE (sprite sorti de la scène, texture ni libérée ni ramassée) en est une, à tout cycle.
// Le même piège recense aussi chaque texture three (`isTexture`, posé par son constructeur), tenue FAIBLEMENT (WeakRef) et
// marquée à son `dispose` : le journal dit QUELLES textures restent quand le compteur monte.
function sondeRendu() {
  window.__rendus25 = []
  window.__textures25 = []
  window.__sprites25 = []
  const pieger = (cle, saisir) => Object.defineProperty(Object.prototype, cle, {
    configurable: true,
    get() { return undefined },
    set(v) {
      Object.defineProperty(this, cle, { value: v, writable: true, configurable: true, enumerable: true })
      saisir(this)
    },
  })
  pieger('isWebGLRenderer', (rendu) => window.__rendus25.push(rendu))
  pieger('isTexture', (texture) => {
    const fiche = { ref: new WeakRef(texture), liberee: false }
    texture.addEventListener?.('dispose', () => { fiche.liberee = true })
    window.__textures25.push(fiche)
  })
  pieger('isSprite', (sprite) => window.__sprites25.push(new WeakRef(sprite)))
}
// Recensement des textures vivantes (jamais libérées, envoyées au moins une fois) : genre et taille de l'image.
const texturesVivantes25 = () => {
  const genre = (t) => (t.isCanvasTexture ? 'canvas' : t.isDataTexture ? 'data' : t.isCompressedTexture ? 'compressée' : t.isFramebufferTexture ? 'tampon' : 'image')
  const parGenre = {}
  const vivantes = new Set()
  for (const fiche of window.__textures25 || []) {
    const t = !fiche.liberee && fiche.ref.deref()
    if (!t || !(t.version > 0)) continue
    vivantes.add(t)
    const cle = `${genre(t)} ${t.image?.width ?? '?'}×${t.image?.height ?? '?'}`
    parGenre[cle] = (parGenre[cle] || 0) + 1
  }
  // Les étiquettes (sprites) dont la texture est vivante : rattachées à une scène ou orphelines, et sous quel groupe.
  const etiquettes = {}
  const groupes = new Set()
  let orphelines = 0
  for (const ref of window.__sprites25 || []) {
    const sprite = ref.deref()
    if (!sprite || !vivantes.has(sprite.material?.map)) continue
    let racine = sprite
    while (racine.parent) racine = racine.parent
    if (racine.isScene) groupes.add(sprite.parent)
    else orphelines += 1
    const cle = `${racine.isScene ? 'dans la scène' : 'hors scène'} · ${sprite.parent?.userData?.role || sprite.parent?.type || 'sans parent'}`
    etiquettes[cle] = (etiquettes[cle] || 0) + 1
  }
  return { parGenre, etiquettes, groupes: groupes.size, orphelines }
}
// Instantané du tas (CDP) agrégé par constructeur : nombre d'objets et octets propres, pour dire CE qui grandit.
const tasParConstructeur25 = async (cdp) => {
  const morceaux = []
  const recevoir = (e) => morceaux.push(e.chunk)
  cdp.on('HeapProfiler.addHeapSnapshotChunk', recevoir)
  await cdp.send('HeapProfiler.takeHeapSnapshot', { reportProgress: false })
  cdp.off('HeapProfiler.addHeapSnapshotChunk', recevoir)
  const { snapshot: { meta }, nodes, strings } = JSON.parse(morceaux.join(''))
  const largeur = meta.node_fields.length
  const [iType, iNom, iTaille] = ['type', 'name', 'self_size'].map((c) => meta.node_fields.indexOf(c))
  const agregat = new Map()
  for (let k = 0; k < nodes.length; k += largeur) {
    const type = meta.node_types[0][nodes[k + iType]]
    const cle = type === 'object' || type === 'closure' || type === 'native' ? `${type} ${strings[nodes[k + iNom]].slice(0, 60)}` : type
    const e = agregat.get(cle) || { objets: 0, octets: 0 }
    e.objets += 1
    e.octets += nodes[k + iTaille]
    agregat.set(cle, e)
  }
  return agregat
}
const ecartTas25 = (avant, apres) => [...apres].map(([cle, e]) => {
  const a = avant.get(cle) || { objets: 0, octets: 0 }
  return { cle, objets: e.objets - a.objets, octets: e.octets - a.octets }
}).sort((x, y) => y.octets - x.octets).slice(0, 15)
// Tolérance relative à la valeur du cycle 2. Nœuds et écouteurs : ± 0,2 % d'un cycle à l'autre sur 4 passages CI, 5 % ne
// mord que sur une vraie dérive. Géométries et programmes de three : des entiers exacts (16 et 15 à chaque cycle) — toute
// hausse à chaque cycle est une fuite. Le TAS JS et les TEXTURES de three sont écrits au journal mais pas jugés ici :
// le tas monte de 0,3 à 0,6 Mo par cycle, et l'instantané du tas l'attribue au code compilé par V8 (+0,85 à 0,94 Mo du
// cycle 2 au 5) et aux tampons du navigateur (chronologie Performance, rejeu réseau de DevTools ouvert par la mesure),
// pas aux objets de l'atelier — sa pente frôle 5 % (+5,4 %, +4,3 %, puis non monotone) : un seuil y serait instable. Les
// textures suivent le nombre d'étiquettes « Chaîne n » montrées (une par chaîne servie : 7 → 6 → 6 → 10 → 6 à 64
// panneaux) ; ce qui y serait une fuite, l'étiquette orpheline, a sa propre assertion, exacte.
const TOLERANCES_25 = { noeuds: 0.05, ecouteurs: 0.05, geometries: 0, programmes: 0 }
const fuites25 = (lignes) => Object.entries(TOLERANCES_25).filter(([cle, tol]) => {
  const v = lignes.slice(1, 5).map((l) => l[cle])
  if (v.some((x) => typeof x !== 'number')) return false
  return v[1] > v[0] && v[2] > v[1] && v[3] > v[2] && v[3] - v[0] > tol * v[0]
}).map(([cle]) => `${cle} ${lignes.slice(1, 5).map((l) => l[cle]).join(' → ')}`)

// Sur demande seulement (E2E_MESURE_MEMOIRE=1, avec un worker Celery) : sans worker la simulation ne finit jamais et chaque
// cycle attend 15 min ; la CI des PR n'en lance pas. Dernière mesure : aucune fuite (run 50612905336).
for (const N of process.env.E2E_MESURE_MEMOIRE === '1' ? [64, 200] : []) {
  test(`Rejeu 25: mémoire de l’atelier à ${N} panneaux — 5 cycles pose → simulation, sans croissance cycle après cycle`, async ({ page, context }) => {
    test.setTimeout(2_400_000)
    const CAL = `${API_DJANGO}/calepinage`
    const T = { timeout: 120_000 }
    // Même fond de repli que calepinage-mesures-ecran.spec.js::carteRefusee : clé factice, tuiles refusées.
    await context.route(/\/calepinage\/calepinages\/\d+\/design-context\//, async (route) => {
      try {
        const reelle = await route.fetch()
        const corps = await reelle.json()
        corps.carte = { ...(corps.carte || {}), available: true, maptilerKey: 'cle-factice-rejeu25', mapboxToken: null }
        await route.fulfill({ response: reelle, json: corps })
      } catch { /* page fermée pendant la requête : rien à servir */ }
    })
    await context.route(/https:\/\/api\.maptiler\.com\//, (route) => route.fulfill({
      status: 403, contentType: 'application/json', body: '{"message":"Invalid key"}',
    }))
    await context.addInitScript(sondeCarte)
    await context.addInitScript(sondeRendu)
    await page.setViewportSize({ width: 1440, height: 900 })
    await assurerSessionPage(page)
    page.on('crash', () => console.log(`[Rejeu25] N=${N} : PAGE CRASHED`))

    // La simulation exige le mode météo et sa fenêtre, réglages de la SOCIÉTÉ (refus 409 sinon) : posés le temps du test sur
    // la série synthétique 2020 du banc, comme acceptation/acal8.spec.js::METEO_2020, puis remis comme ils étaient.
    const reglages = await lireJson(await page.request.get(`${API_DJANGO}/calepinage/parametres/`, { timeout: 120_000 }), 'réglages')
    const anciens = { mode_meteo: reglages.simulation?.mode_meteo ?? null, fenetre_annees: reglages.simulation?.fenetre_annees ?? null }
    const reference = 'banc Rejeu 25 — série synthétique 2020 (pas une mesure)'
    const pose = await page.request.put(`${API_DJANGO}/calepinage/parametres/`, { timeout: 120_000, data: { simulation: {
      mode_meteo: { valeur: 'pluriannuel', source: 'societe', reference }, fenetre_annees: { valeur: '2020-2020', source: 'societe', reference },
    } } })
    console.log(`[Rejeu25] N=${N} réglages météo de la société : HTTP ${pose.status()} (avant : ${JSON.stringify(anciens)})${pose.ok() ? '' : ` ${(await pose.text()).slice(0, 300)}`}`)
    try {
      // Banc complet (matériel désigné, série météo déposée), puis la pose portée à N modules par l'API sur un toit assez grand.
      const exemple = JSON.parse(readFileSync(join(ICI, '../../backend/django_core/apps/calepinage/contract_samples/roof_layout_v2.schema.json'), 'utf8')).exemple
      const banc = await poserBanc(page.request, { exemple, variante: 'complet', delaiSimulationMs: 180_000 })
      const id = banc.calId
      console.log(`[Rejeu25] N=${N} banc : matériel ${JSON.stringify(banc.materiel)} · simulation ${JSON.stringify(banc.simulation)}`)
      const lu = await lireJson(await page.request.get(`${CAL}/calepinages/${id}/layout/`, T), 'layout')
      const doc = lu.roof_layout
      const zone = doc.zones[0]
      const [lng0, lat0] = zone.geometry.origin
      const dLat = 1 / 111_320
      const dLng = dLat / Math.cos((lat0 * Math.PI) / 180)
      const coin = (x, y) => [lng0 + x * dLng, lat0 + y * dLat]
      const cols = N === 64 ? 8 : 20
      const rows = Math.ceil(N / cols)
      const [largeur, hauteur] = [1.3 * cols + 4, 2.8 * rows + 4]
      zone.vertices = [coin(0, 0), coin(largeur, 0), coin(largeur, hauteur), coin(0, hauteur)]
      doc.outline = zone.vertices.map(([lng, lat]) => [lat, lng])
      delete zone.geometry.solarAccess // l'accès solaire de l'exemple ne vaut que pour ses modules
      zone.geometry = { ...zone.geometry, count: N, panels: Array.from({ length: N }, (_, i) => ({
        n: i + 1, cx: 2.6 + 1.3 * (i % cols), cy: 3.2 + 2.8 * Math.floor(i / cols), rangee: String.fromCharCode(65 + Math.floor(i / cols)),
      })) }
      zone.neededPanels = N
      await lireJson(await page.request.post(`${CAL}/calepinages/${id}/layout/`, {
        ...T, headers: { 'If-Match': `"${lu.empreinte_document || ''}"` }, data: { roof_layout: doc },
      }), `écriture de la pose à ${N} modules`)

      const resultat = () => page.request.get(`${CAL}/calepinages/${id}/resultat/`, T).then((r) => lireJson(r, 'résultat'))
      const posesServies = async () => (await lireJson(await page.request.get(`${CAL}/calepinages/${id}/layout/`, T), 'layout')).roof_layout.zones[0].geometry.panels.length
      // Fin de la simulation : `simulation_automatique.en_cours` faux sur le résultat servi ; l'issue est relue (nouveau calcul,
      // pose incomplète, ou aucun calcul neuf) et écrite dans le tableau, jamais supposée.
      const finSimulation = async (avant) => {
        let issue = null
        let vu = false
        await expect.poll(async () => {
          const r = await resultat()
          const auto = r.simulation_automatique || {}
          if (auto.en_cours) { vu = true; return false }
          // Juste après l'enregistrement, le marqueur peut ne pas être encore posé : la fin, c'est un calcul neuf, un manque
          // nommé, ou (sans référence d'avant) l'absence de calcul en cours.
          if (avant !== null && !(r.calcule_le && r.calcule_le !== avant) && !(auto.manquants || []).length) return false
          issue = r.calcule_le && r.calcule_le !== avant
            ? (r.simulation_perimee === false ? 'nouveau calcul à jour' : 'nouveau calcul, périmé')
            : ((auto.manquants || []).length ? `incomplète : ${auto.manquants.map((m) => m.champ || m.libelle || JSON.stringify(m)).join(', ').slice(0, 120)}` : 'aucun calcul neuf')
          return true
        }, { intervals: [2_000], timeout: 900_000, message: 'fin de la simulation lancée par l’enregistrement' }).toBe(true)
        await expect(page.getByTestId('cal-puce-simulation-en-cours')).toHaveCount(0, { timeout: 120_000 })
        return `${issue}${vu ? '' : ' (jamais vue en cours)'}`
      }

      const barre = page.getByTestId('cal-enregistrer-calepinage')
      const enregistre = barre.locator('[data-testid="cal-etat-enregistrement"].cal-etat-ok')
      const enregistrer = barre.getByRole('button', { name: /Enregistrer le calepinage/ })
      await page.goto(`/calepinage/${id}?mode=expert`)
      await expect.poll(() => page.evaluate(() => Boolean(window.__taqinorRoofBooted)), { timeout: 240_000 }).toBe(true)
      await expect(page.locator('#rp9-status')).not.toHaveText(/^Chargement/)
      await expect(enregistrer.or(enregistre)).toBeEnabled({ timeout: 240_000 })
      await finSimulation(null)
      const bascule = page.locator('#rp9-layout-toggle')
      if (!(await page.getByTestId('cal-mode-expert').isChecked())) {
        await page.getByTestId('cal-barre-projet').getByRole('button', { name: 'Expert' }).click()
      }
      if ((await bascule.getAttribute('aria-pressed')) !== 'true') await bascule.click()
      await expect(bascule).toHaveAttribute('aria-pressed', 'true')

      const cdp = await page.context().newCDPSession(page)
      await cdp.send('Performance.enable')
      await cdp.send('HeapProfiler.enable')
      let tasCycle2 = null
      const lignes = []
      for (let cycle = 1; cycle <= 5; cycle += 1) {
        const avant = (await resultat()).calcule_le || null
        const debut = Date.now()
        await page.locator('#rp9-layout-minus').click()
        await expect(enregistrer).toBeEnabled({ timeout: 120_000 })
        await enregistrer.click()
        await expect(enregistre).toBeVisible({ timeout: 240_000 })
        const issue = await finSimulation(avant)
        const duree = Math.round((Date.now() - debut) / 1000)
        // Deux images rendues avant la mesure : la libération différée de la scène (après l'image suivante) a eu lieu.
        for (let image = 0; image < 2; image += 1) {
          await page.evaluate(() => new Promise((rendue) => {
            const carte = window.__carte440?.()
            if (!carte) { rendue(); return }
            carte.once('render', () => requestAnimationFrame(() => rendue()))
            carte.triggerRepaint()
          }))
        }
        await cdp.send('HeapProfiler.collectGarbage')
        await cdp.send('HeapProfiler.collectGarbage')
        const { usedSize } = await cdp.send('Runtime.getHeapUsage')
        const dom = await cdp.send('Memory.getDOMCounters')
        const metriques = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]))
        const rendus = await page.evaluate(() => (window.__rendus25 || []).map((r) => ({
          geometries: r.info?.memory?.geometries ?? null, textures: r.info?.memory?.textures ?? null, programmes: r.info?.programs?.length ?? null,
        })))
        const dernier = rendus.at(-1) || {}
        const textures = await page.evaluate(texturesVivantes25)
        const ligne = {
          cycle, panneaux: await posesServies(), tasMo: Math.round(usedSize / 1e4) / 100, noeuds: dom.nodes, ecouteurs: dom.jsEventListeners,
          documents: dom.documents, geometries: dernier.geometries ?? null, textures: dernier.textures ?? null, programmes: dernier.programmes ?? null,
          rendus: rendus.length, tasMetriqueMo: Math.round((metriques.JSHeapUsedSize || 0) / 1e4) / 100, issue, duree,
          orphelines: textures.orphelines, groupesEtiquettes: textures.groupes,
        }
        lignes.push(ligne)
        console.log(`[Rejeu25] N=${N} | cycle ${cycle} | panneaux ${ligne.panneaux} | tas ${ligne.tasMo} Mo (métrique ${ligne.tasMetriqueMo}) | nœuds ${ligne.noeuds} | écouteurs ${ligne.ecouteurs} | documents ${ligne.documents} | géométries ${ligne.geometries} | textures ${ligne.textures} | programmes ${ligne.programmes} | rendus three ${ligne.rendus} | simulation : ${issue} | ${duree} s`)
        console.log(`[Rejeu25] N=${N} | cycle ${cycle} | textures vivantes ${JSON.stringify(textures)}`)
        if (cycle === 2) tasCycle2 = await tasParConstructeur25(cdp)
        if (cycle === 5) {
          for (const e of ecartTas25(tasCycle2, await tasParConstructeur25(cdp))) {
            console.log(`[Rejeu25] N=${N} | tas cycle 2 → 5 | ${e.cle} | ${e.objets >= 0 ? '+' : ''}${e.objets} objets | ${e.octets >= 0 ? '+' : ''}${Math.round(e.octets / 1024)} Ko`)
          }
        }
      }
      const fuites = fuites25(lignes)
      console.log(`[Rejeu25] N=${N} verdict : ${fuites.length ? `CROISSANCE ${fuites.join(' ; ')}` : 'stable (aucune croissance stricte du cycle 2 au cycle 5 au-delà des tolérances)'}`)
      expect(fuites, `croissance cycle après cycle à ${N} panneaux (tableau [Rejeu25] dans le journal)`).toEqual([])
      expect(lignes.map((l) => l.orphelines), `étiquettes three orphelines à ${N} panneaux, par cycle`).toEqual([0, 0, 0, 0, 0])
    } finally {
      if (pose.ok()) await page.request.put(`${API_DJANGO}/calepinage/parametres/`, { timeout: 120_000, data: { simulation: anciens } })
    }
  })
}
