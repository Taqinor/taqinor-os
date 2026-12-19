// Lot B — champ au sol, tableau Site, alerte de serrage, carte « Plan de lestage / PDF ». Bureau 1440 × 900. Lecture seule : aucun enregistrement.
// Compte : celui que la ligne du plan ACAL1554 nomme (`rev_pose`) — passé par COMPTE / MOT_DE_PASSE, jamais écrit ici.
// Tâches : ACAL1511, 1513, 1531, 1534.
// Dossiers par défaut (copie de revue) : 1960 (CALEPINAGE_TERRAIN : onglet Terrain), 1962 (CALEPINAGE_INDUSTRIEL : toit plat 10 × 7 m + champ au sol 30 × 22 m),
//   1970 (CALEPINAGE_PLAT : lestage saisi).
// Dossier SANS défaut : CALEPINAGE_SANS_DEVIS (calepinage sans devis lié, pan portant le module Jinko 710 W à serrage 345-415 mm,
//   système de fixation à distance rail-bord 300 mm).
// La saisie du champ au sol (ACAL1511) reste dans l'état local de la page : « Calculer » ne s'enregistre pas.
import { rejeu, dossier } from './_commun.mjs'
import { optionnel, urlAtelier, dossierAbsent, nu, compter, seRecouvrent } from './lotB-outils.mjs'

const TERRAIN = dossier('CALEPINAGE_TERRAIN', 1960)
const INDUSTRIEL = dossier('CALEPINAGE_INDUSTRIEL', 1962)
const PLAT = dossier('CALEPINAGE_PLAT', 1970)
const SANS_DEVIS = optionnel('CALEPINAGE_SANS_DEVIS')

await rejeu('lotB-expert-toit-documents-bureau', { taille: 'bureau' }, async ({ page, preuve, lire, cliquer, ouvrir }) => {
  // ── ACAL1513 — tableau « Site » : totaux visibles sans défilement horizontal (lecture seule) ──
  await ouvrir(urlAtelier(INDUSTRIEL, null, { expert: true }))
  await page.locator('table[data-site-stats]').first().waitFor({ state: 'attached', timeout: 20_000 }).catch(() => {})
  await preuve('ACAL1513', 'Tableau Site : « 124,96 kWc » et « 139,36 kWc » lisibles, sans défilement horizontal', async () => {
    const table = page.locator('table[data-site-stats]').first()
    if (!(await table.isVisible({ timeout: 4_000 }).catch(() => false))) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'tableau Site introuvable (table[data-site-stats]) : Expert → Toit ouvert ? plusieurs pans enregistrés ?' }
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
  await ouvrir(urlAtelier(PLAT, 'documents', { expert: true }))
  await page.locator('[data-testid^="cal-doc-sortie-"]').first().waitFor({ state: 'visible', timeout: 15_000 }).catch(() => {})
  await preuve('ACAL1534', 'Carte « Plan de lestage / PDF » : « Aperçu » et « Télécharger », mention de source en une phrase', async () => {
    const carte = page.locator('[data-testid^="cal-doc-sortie-"]', { hasText: /lestage/i }).first()
    if (!(await carte.isVisible({ timeout: 4_000 }).catch(() => false))) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'carte « Plan de lestage » introuvable dans Documents (lestage saisi sur 1970 ?)' }
    const code = (await carte.getAttribute('data-testid')).replace('cal-doc-sortie-', '')
    const apercu = await carte.locator(`[data-testid="cal-doc-apercu-${code}"]`).count()
    const telecharger = nu(await carte.locator(`[data-testid="cal-doc-bouton-${code}"]`).first().innerText().catch(() => ''))
    const texte = nu(await carte.innerText())
    const lu = `carte « ${texte.slice(0, 300)} » · « Aperçu » ×${apercu} · bouton « ${telecharger} »`
    const bon = apercu === 1 && /Télécharger/.test(telecharger) && /lestage/i.test(texte)
    return { verdict: bon ? 'PASS' : 'FAIL', texte_lu: lu, note: 'mention de source « en une phrase » (une seule phrase, sans retour inutile) : à juger sur la capture ; la zone Coin reste à rejouer (dit par la tâche)' }
  })

  // ── ACAL1531 — onglet Fixation d'un calepinage sans devis : alerte de serrage ──
  await preuve('ACAL1531', 'Calepinage sans devis, rail à 300 mm : alerte « Rail à 300 mm du bord, hors de la zone de serrage… »', async () => {
    if (!SANS_DEVIS) return dossierAbsent('CALEPINAGE_SANS_DEVIS', 'calepinage sans devis lié dont le pan porte le module Jinko 710 W (serrage 345-415 mm), fixation à 300 mm du bord')
    await ouvrir(urlAtelier(SANS_DEVIS, 'fixation', { expert: true }))
    await page.waitForTimeout(1_500)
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
      if (!(await champ.isVisible({ timeout: 4_000 }).catch(() => false))) return { verdict: 'NON_PROUVE', texte_lu: null, note: `champ cal-terrain-${cle} introuvable (onglet Terrain ouvert ?)` }
      await champ.fill(valeur)
    }
    await cliquer('[data-testid="cal-terrain-calculer"]')
    await page.waitForTimeout(1_200)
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
