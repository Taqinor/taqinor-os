// Lot B — champ au sol, tableau Site, alerte de serrage, carte « Plan de lestage / PDF ». Bureau 1440 × 900. Lecture seule : aucun enregistrement.
// Compte : celui que la ligne du plan ACAL1554 nomme (`rev_pose`) — passé par COMPTE / MOT_DE_PASSE, jamais écrit ici.
// Tâches : ACAL1511, 1513, 1531, 1534.
// Dossiers : 1960 (CALEPINAGE_TERRAIN, onglet Terrain) et 1970 (CALEPINAGE_PLAT, lestage saisi) gardent leur défaut de la copie de revue ;
//   clés de la fabrique, SANS défaut (voir lotB-carte.md) :
//   tableau_site_2_ensembles (CALEPINAGE_INDUSTRIEL) — deux ensembles : 124,96 kWc et 139,36 kWc dans le tableau Site (ACAL1513)
//   sans_devis_rail_300 (CALEPINAGE_SANS_DEVIS) — sans devis lié, pan portant le Jinko 710 W (serrage 345-415 mm), rail à 300 mm du bord (ACAL1531)
// La saisie du champ au sol (ACAL1511) reste dans l'état local de la page : « Calculer » ne s'enregistre pas.
import { rejeu, dossier, dossierFabrique } from './_commun.mjs'
import { urlAtelier, dossierAbsent, nu, compter, seRecouvrent, attendreTexte } from './lotB-outils.mjs'

const TERRAIN = dossier('CALEPINAGE_TERRAIN', 1960)
const INDUSTRIEL = dossierFabrique('tableau_site_2_ensembles', { variable: 'CALEPINAGE_INDUSTRIEL' })
const PLAT = dossier('CALEPINAGE_PLAT', 1970)
const SANS_DEVIS = dossierFabrique('sans_devis_rail_300', { variable: 'CALEPINAGE_SANS_DEVIS' })

await rejeu('lotB-expert-toit-documents-bureau', { taille: 'bureau' }, async ({ page, preuve, lire, cliquer, ouvrir }) => {
  // ── ACAL1513 — tableau « Site » : totaux visibles sans défilement horizontal (lecture seule) ──
  if (INDUSTRIEL) {
    await ouvrir(urlAtelier(INDUSTRIEL, null, { expert: true }))
    await page.locator('table[data-site-stats]').first().waitFor({ state: 'visible', timeout: 20_000 }).catch(() => {})
  }
  await preuve('ACAL1513', 'Tableau Site : « 124,96 kWc » et « 139,36 kWc » lisibles, sans défilement horizontal', async () => {
    if (!INDUSTRIEL) return dossierAbsent('tableau_site_2_ensembles', 'calepinage de deux ensembles (toit plat 10 × 7 m + champ au sol 30 × 22 m) : tableau Site à 124,96 kWc et 139,36 kWc')
    const table = page.locator('table[data-site-stats]').first()
    if (!(await table.isVisible())) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'tableau Site introuvable (table[data-site-stats]) : Expert → Toit ouvert ? plusieurs pans enregistrés ?' }
    const mesure = await table.evaluate((t) => {
      let parent = t.parentElement
      while (parent && parent.scrollWidth <= parent.clientWidth + 1 && parent !== document.body) parent = parent.parentElement
      const boite = t.getBoundingClientRect()
      const colonne = t.parentElement.getBoundingClientRect()
      return { table: Math.round(boite.width), colonne: Math.round(colonne.width), defileDans: parent && parent !== document.body ? (parent.id || parent.className || parent.tagName) : null }
    })
    const texte = nu(await table.innerText())
    const a = /124,96 kWc/.test(texte)
    const b = /139,36 kWc/.test(texte)
    const lu = `tableau ${mesure.table} px dans une colonne de ${mesure.colonne} px · défilement dans « ${mesure.defileDans ?? 'aucun'} » · « 124,96 kWc » ${a} · « 139,36 kWc » ${b} · texte « ${texte.slice(0, 220)} »`
    return { verdict: a && b && !mesure.defileDans && mesure.table <= mesure.colonne + 1 ? 'PASS' : 'FAIL', texte_lu: lu, note: 'fiche empilée par ligne dans une colonne étroite : à juger sur la capture' }
  })

  // ── ACAL1534 — carte « Plan de lestage / PDF » : Aperçu, Télécharger, mention de source en une phrase ──
  // Repères réels (PanneauDocuments.jsx, « Plans et exports ») : cal-doc-sorties-carte-<code>, cal-doc-sorties-apercu-<code>,
  // cal-doc-bouton-<code>, cal-doc-sorties-motif-<code> ; le code de la pièce est `plan_lestage_pdf` (views/sorties.py).
  await ouvrir(urlAtelier(PLAT, 'documents', { expert: true }))
  await page.locator('[data-testid="cal-doc-sorties-carte-plan_lestage_pdf"]').waitFor({ state: 'visible', timeout: 15_000 }).catch(() => {})
  await preuve('ACAL1534', 'Carte « Plan de lestage / PDF » : « Aperçu » et « Télécharger », mention de source en une phrase', async () => {
    const carte = page.locator('[data-testid="cal-doc-sorties-carte-plan_lestage_pdf"]')
    if (!(await carte.isVisible())) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'carte « Plan de lestage » absente de « Plans et exports » (onglet Documents ouvert ? le dossier est-il un toit plat ?)' }
    const apercu = nu(await carte.locator('[data-testid="cal-doc-sorties-apercu-plan_lestage_pdf"]').innerText().catch(() => ''))
    const telecharger = nu(await carte.locator('[data-testid="cal-doc-bouton-plan_lestage_pdf"]').innerText().catch(() => ''))
    const motif = nu(await carte.locator('[data-testid="cal-doc-sorties-motif-plan_lestage_pdf"]').innerText().catch(() => ''))
    const texte = nu(await carte.innerText())
    const lu = `carte « ${texte.slice(0, 300)} » · bouton « ${apercu} » · bouton « ${telecharger} »${motif ? ` · motif « ${motif} »` : ''}`
    if (motif) return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'pièce indisponible (lestage non saisi sur ce dossier) : donnée absente, la carte ne se juge qu\'avec un lestage saisi' }
    const bon = apercu === 'Aperçu' && telecharger === 'Télécharger' && /lestage/i.test(texte)
    return { verdict: bon ? 'PASS' : 'FAIL', texte_lu: lu, note: 'mention de source « en une phrase » (une seule phrase, sans retour inutile) : à juger sur la capture ; la zone Coin reste à rejouer (dit par la tâche)' }
  })

  // ── ACAL1531 — onglet Fixation d'un calepinage sans devis : alerte de serrage ──
  await preuve('ACAL1531', 'Calepinage sans devis, rail à 300 mm : alerte « Rail à 300 mm du bord, hors de la zone de serrage… »', async () => {
    if (!SANS_DEVIS) return dossierAbsent('sans_devis_rail_300', 'calepinage sans devis lié dont le pan porte le module Jinko 710 W (serrage 345-415 mm), fixation à 300 mm du bord')
    await ouvrir(urlAtelier(SANS_DEVIS, 'fixation', { expert: true }))
    // On attend l'état (l'alerte ou la phrase « non saisie »), pas un délai ; si ni l'une ni l'autre ne vient, on lit l'écran tel quel.
    await page.waitForFunction(() => /hors de la zone de serrage|non saisie sur sa fiche/.test(document.body.textContent || ''), null, { timeout: 15_000 }).catch(() => {})
    const texte = nu(await page.evaluate(() => document.body.textContent || ''))
    const alerte = texte.match(/Rail à [\d ,]+ mm du bord, hors de la zone de serrage[^.]*\./)?.[0] ?? null
    const vide = await compter(page, /non saisie sur sa fiche/)
    const lu = `alerte « ${alerte ?? 'introuvable'} » · « non saisie sur sa fiche » ×${vide}`
    if (!alerte) return { verdict: vide > 0 ? 'FAIL' : 'NON_PROUVE', texte_lu: lu, note: vide > 0 ? 'la fiche est lue comme vide : le module du pan n\'est pas résolu' : 'alerte absente : onglet Fixation vide ? repère incertain (texte cherché sur toute la page)' }
    return { verdict: /Rail à 300 mm du bord, hors de la zone de serrage du module \(345 à 415 mm\)/.test(alerte) && vide === 0 ? 'PASS' : 'FAIL', texte_lu: lu, note: 'le cas AVEC devis lié reste à rejouer (dit par la tâche)' }
  })

  // ── ACAL1511 — champ au sol : les cinq chiffres côte à côte, sans chevauchement (état local, rien d'enregistré) ──
  await ouvrir(urlAtelier(TERRAIN, 'terrain', { expert: true }))
  await page.locator('[data-testid="cal-terrain"]').first().waitFor({ state: 'visible', timeout: 15_000 }).catch(() => {})
  await preuve('ACAL1511', 'Champ au sol 30 × 22 m : « 93,72 kWc » et « 56,3 % » lisibles, les cinq chiffres sans chevauchement, libellés sur une ligne', async () => {
    const saisies = { largeurM: '30', profondeurM: '22', rowAzimuthDeg: '180', tiltDeg: '25', moduleLongM: '2,384', moduleCourtM: '1,303', puissanceWc: '710', modulesParTable: '2' }
    for (const [cle, valeur] of Object.entries(saisies)) {
      const champ = page.locator(`[data-testid="cal-terrain-${cle}"]`).first()
      if (!(await champ.waitFor({ state: 'visible', timeout: 4_000 }).then(() => true).catch(() => false))) return { verdict: 'NON_PROUVE', texte_lu: null, note: `champ cal-terrain-${cle} introuvable (onglet Terrain ouvert ?)` }
      await champ.fill(valeur)
    }
    await cliquer('[data-testid="cal-terrain-calculer"]')
    // Le chiffre en kWc est le dernier à venir : on attend qu'il porte du texte (état), pas un délai.
    await attendreTexte(page, '[data-testid="cal-terrain-kwc"]', /\d/)
    const figures = {}
    for (const cle of ['modules', 'tables', 'pas', 'kwc', 'taux']) figures[cle] = await lire(`[data-testid="cal-terrain-${cle}"]`)
    if (Object.values(figures).some((v) => v === null)) return { verdict: 'NON_PROUVE', texte_lu: JSON.stringify(figures), note: 'les cinq chiffres ne sont pas tous affichés après « Calculer le champ au sol »' }
    const { recouvrement } = await seRecouvrent(page, ['cal-terrain-modules', 'cal-terrain-tables', 'cal-terrain-pas', 'cal-terrain-kwc', 'cal-terrain-taux'].map((c) => `[data-testid="${c}"]`))
    const libellesSurUneLigne = await page.locator('[data-testid^="cal-terrain-"] span.uppercase, [data-testid="cal-terrain"] label > span').evaluateAll((l) => l.length === 0 ? null : l.filter((e) => { const h = parseFloat(getComputedStyle(e).lineHeight) || 16; return e.getBoundingClientRect().height > h * 1.6 }).map((e) => e.textContent.trim()))
    const lu = `chiffres ${JSON.stringify(figures)} · recouvrement ${JSON.stringify(recouvrement)} · libellés de champ sur plus d'une ligne : ${JSON.stringify(libellesSurUneLigne)}`
    const francais = /93,72/.test(nu(figures.kwc)) && /56,3/.test(nu(figures.taux))
    return { verdict: francais && recouvrement === false ? 'PASS' : 'FAIL', texte_lu: lu, note: 'les libellés sur une ligne (mesure par hauteur, repère incertain) : à juger sur la capture ; la comparaison à s08-B-terrain-calcule.png est à la main' }
  })
})
