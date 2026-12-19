// Lot P4 — atelier ERP au bureau. ACAL490 : ACAL434 (curseur d'heure, lecture jour), ACAL437 (squelettes de chargement),
// ACAL447 (Batterie : semaine de mars). ACAL1031 : ACAL506 (coordonnées collées), ACAL533 (Objets du site), ACAL547 (carte
// « Couvre le besoin »), ACAL549 (cause d'un pan vide), ACAL853 (une seule production à l'écran), ACAL869 (cinq boutons du guidé).
// Compte : un compte de la société de revue. Taille : bureau 1440 × 900. Durée : environ 4 minutes. LECTURE SEULE (rien d'enregistré).
// Dossiers : variables d'environnement, valeurs par défaut = la copie de revue.
import { rejeu, dossier } from './_commun.mjs'
import { aller, texte, tout, motif, presentOuNon, aJuger, surveillerRequetes } from './lotP4-outils.mjs'

const ATELIER = dossier('CALEPINAGE_ATELIER', 2004) // atelier ouvert sur un pan tracé
const PLAT = dossier('CALEPINAGE_PLAT', 1970) // toit plat à un seul pan (ACAL547, ACAL853)
const BATTERIE = dossier('CALEPINAGE_BATTERIE', 2013) // calepinage simulé AVEC batterie du stock (Deye ou Dyness) pour ACAL447
const PAN_VIDE = dossier('CALEPINAGE_PAN_VIDE', 2003) // calepinage dont un pan reste sans module (ACAL549)
const OBSTACLES = dossier('CALEPINAGE_OBSTACLES', 2003) // calepinage portant des obstacles pour la table « Objets du site » (ACAL533)

await rejeu('lotP4-atelier-erp', { taille: 'bureau' }, async (outils) => {
  const { page, preuve, capture } = outils

  // ── ACAL434 — PA2.3 : curseur d'heure et lecture jour, ombre à 12 h puis 16 h ──
  await aller(outils, ATELIER, { etape: 'toit' })
  await preuve('ACAL434', 'barre du soleil `#rp9-sun-controls` : curseur 6-18 h, Été, « Lecture jour »', async () => {
    const barre = await texte(page, '#rp9-sun-controls')
    return presentOuNon(barre, /Heure du soleil[\s\S]*Lecture jour/, 'barre du soleil non lue : le pan doit être tracé (CALEPINAGE_ATELIER)')
  })
  await preuve('ACAL434', 'curseur de 12 h à 16 h : l\'heure affichée change (captures 12 h et 16 h, l\'ombre portée se juge sur les captures)', async () => {
    const curseur = page.locator('#rp9-sun-hour').first()
    const present = await curseur.waitFor({ state: 'attached', timeout: 8_000 }).then(() => true).catch(() => false)
    if (!present) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'curseur #rp9-sun-hour absent' }
    await curseur.fill('12')
    const a = await texte(page, '#rp9-sun-hour-value')
    await capture('ACAL434-12h')
    await curseur.fill('16')
    const b = await texte(page, '#rp9-sun-hour-value')
    await capture('ACAL434-16h')
    const lu = `avant : « ${a} » ; après : « ${b} »`
    if (a === b) return { verdict: 'FAIL', texte_lu: lu, note: "l'heure affichée n'a pas changé" }
    return { ...aJuger(lu, "l'ombre portée de la 3D bouge entre ACAL434-12h et ACAL434-16h"), verdict: /12/.test(a || '') && /16/.test(b || '') ? 'PASS' : 'NON_PROUVE' }
  })

  // ── ACAL437 — PA2.5 : squelette sur l'onglet lourd (les morceaux de code arrivent lentement) ──
  await aller(outils, BATTERIE, { etape: 'resultats', expert: true })
  await preuve('ACAL437', 'onglet lourd ouvert pendant le chargement : squelette `role="status"` « Chargement… » (réseau ralenti)', async () => {
    const ralentir = async (route) => { await new Promise((fin) => setTimeout(fin, 3_500)); await route.continue().catch(() => {}) }
    await page.route('**/assets/*.js', ralentir)
    try {
      // un onglet jamais ouvert dans cette session : son code se charge à l'ouverture
      const onglet = page.locator('[data-testid="cal-onglet-economie"], [data-testid="cal-onglet-variantes"], [data-testid="cal-onglet-series"]').first()
      await onglet.waitFor({ state: 'visible', timeout: 8_000 })
      await onglet.click()
      const etat = page.locator('[data-testid="cal-onglet-panneau"] [role="status"], [data-testid="cal-rail"] [role="status"]').first()
      const vu = await etat.waitFor({ state: 'visible', timeout: 2_500 }).then(() => true).catch(() => false)
      const libelle = vu ? await etat.getAttribute('aria-label') : null
      const forme = vu ? await etat.locator('.skeleton-shimmer').count() : 0
      await capture('ACAL437-squelette')
      const lu = `role=status vu=${vu} ; aria-label=« ${libelle} » ; formes squelette=${forme}`
      if (!vu) return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'aucun squelette vu : le morceau de code était peut-être déjà en cache (relancer avec un navigateur neuf)' }
      return { verdict: forme > 0 && /Chargement/.test(libelle || '') ? 'PASS' : 'FAIL', texte_lu: lu }
    } finally {
      await page.unroute('**/assets/*.js', ralentir).catch(() => {})
    }
  })

  // ── ACAL447 — PA2.5 : onglet Batterie, semaine du 8 au 14 mars ──
  await aller(outils, BATTERIE, { onglet: 'batterie', expert: true })
  await preuve('ACAL447', 'onglet Batterie : état de charge « du 8 au 14 mars … (année météo de la série, pas une moyenne) »', async () => {
    const choix = page.getByRole('button', { name: /^Mars$/ }).or(page.getByRole('radio', { name: /Mars/ })).or(page.getByRole('option', { name: /Mars/ })).first()
    if (await choix.waitFor({ state: 'visible', timeout: 5_000 }).then(() => true).catch(() => false)) await choix.click().catch(() => {})
    const lu = await texte(page, '[data-testid="cal-onglet-panneau"]')
    return presentOuNon(lu, /du 8 au 14 mars/i, "dossier sans batterie dispatchée ou série agrégée au jour : le panneau dit alors son motif (lu ci-contre) ; viser un calepinage avec batterie du stock")
  })

  // ── ACAL506 — coordonnées collées dans la recherche d'adresse, sans appel réseau ──
  await aller(outils, ATELIER, { etape: 'toit' })
  await preuve('ACAL506', 'coller « 33.5731, -7.5898 » : une ligne « Coordonnées collées », aucune requête de géocodage', async () => {
    const guet = surveillerRequetes(page, /geocod|nominatim|photon|mapbox\.com\/search|places\.googleapis|\/geo\//i)
    const champ = page.locator('#rp9-address').first()
    if (!(await champ.waitFor({ state: 'visible', timeout: 8_000 }).then(() => true).catch(() => false))) {
      guet.arreter()
      return { verdict: 'NON_PROUVE', texte_lu: null, note: 'champ #rp9-address absent à cette étape (essayer le mode guidé du Toit)' }
    }
    await champ.fill('33.5731, -7.5898')
    await page.waitForTimeout(1_200)
    guet.arreter()
    const lu = await tout(page)
    const ligne = /Coordonnées collées\s*:\s*33[.,]5731,\s*-7[.,]5898/.exec(lu || '')
    const res = presentOuNon(ligne ? ligne[0] : lu, /Coordonnées collées/, 'ligne « Coordonnées collées » non vue')
    return { ...res, texte_lu: `${res.texte_lu} ; requêtes de géocodage : ${guet.vues.length ? guet.vues.join(' | ') : 'aucune'}`, verdict: res.verdict === 'PASS' && guet.vues.length ? 'FAIL' : res.verdict }
  })

  // ── ACAL533 — table repliée « Objets du site » ──
  await aller(outils, OBSTACLES, { etape: 'toit' })
  await preuve('ACAL533', 'table « Objets du site » avec filtres Type et Provenance', async () => {
    const lu = await tout(page)
    return presentOuNon(lu, /Objets du site/, 'table « Objets du site » non lue (obstacles requis : CALEPINAGE_OBSTACLES)')
  })

  // ── ACAL547 — carte « Couvre le besoin » (toit plat) ──
  await aller(outils, PLAT, { etape: 'panneaux' })
  await preuve('ACAL547', 'première carte de variante « Couvre le besoin » : « N panneaux suffisent (estimation : X % du besoin) »', async () => {
    const lu = await tout(page)
    return presentOuNon(lu, /panneaux suffisent \(estimation\s*:\s*\d+\s*%/, 'phrase non lue : toit plat avec besoin servi requis (CALEPINAGE_PLAT)')
  })

  // ── ACAL549 — cause d'un pan vide ──
  await aller(outils, PAN_VIDE, { etape: 'panneaux' })
  await preuve('ACAL549', 'pan sans module : « Aucun module : le retrait de rive (… m) … » avec ses chiffres', async () => {
    const lu = await tout(page)
    return presentOuNon(lu, /Aucun module\s*:\s*le retrait de rive/, 'aucun pan vide sur ce dossier (CALEPINAGE_PAN_VIDE)')
  })

  // ── ACAL853 — une seule production à l'écran ──
  await aller(outils, PLAT, { etape: 'toit' })
  await preuve('ACAL853', '`#rp9-reco-prod` et `#rp9-areas-total-prod` affichent le même nombre de kWh/an', async () => {
    const a = await texte(page, '#rp9-reco-prod')
    const b = await texte(page, '#rp9-areas-total-prod')
    const lu = `Recommandation : « ${a} » ; Total toutes les zones : « ${b} »`
    if (a === null || b === null) return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'une des deux cartes est absente (toit fermé à un seul pan requis)' }
    const chiffres = (t) => (t.match(/\d[\d\s\u00a0\u202f]*(?:[,.]\d+)?/) || [''])[0].replace(/[\s\u00a0\u202f]/g, '')
    return { verdict: chiffres(a) === chiffres(b) && chiffres(a) !== '' ? 'PASS' : 'FAIL', texte_lu: lu }
  })

  // ── ACAL869 — « Personnaliser la disposition » : cinq boutons en guidé ──
  await aller(outils, PLAT, { etape: 'panneaux' })
  await preuve('ACAL869', '« Personnaliser la disposition » ouvre `#rp9-layout-panel` : cinq boutons, « Réglages avancés » repliés', async () => {
    const ouvrir = page.getByRole('button', { name: /Personnaliser la disposition/i }).first()
    if (!(await ouvrir.waitFor({ state: 'visible', timeout: 8_000 }).then(() => true).catch(() => false))) {
      return { verdict: 'NON_PROUVE', texte_lu: null, note: 'bouton « Personnaliser la disposition » non trouvé' }
    }
    await ouvrir.click()
    const boutons = page.locator('#rp9-layout-panel button:visible')
    await boutons.first().waitFor({ state: 'visible', timeout: 6_000 }).catch(() => {})
    const n = await boutons.count()
    const noms = (await boutons.allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim()).filter(Boolean)
    const avances = await texte(page, '#rp9-layout-panel', 3_000)
    return { verdict: n === 5 ? 'PASS' : 'FAIL', texte_lu: `${n} boutons visibles : ${noms.join(' | ')} ; « Réglages avancés » dans le panneau : ${/Réglages avancés/.test(avances || '')}` }
  })
})
