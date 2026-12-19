/**
 * Lot C — outil de toit en Expert (« Production visée », « Affiner ma consommation › Mes factures ») en 1440 × 900.
 * Tâches : ACAL1618 (production visée tapée puis Tab), ACAL1610 (factures de janvier à mars, enregistrées puis relues).
 * ACAL1609 n'est PAS rejouée ici (voir lotC-carte.md).
 *
 * Compte : le compte de revue de la copie de revue (celui qui possède les calepinages cités par le plan, ligne 1912).
 * Dossiers : CALEPINAGE_TOIT_PLAT (défaut 1986 : toit plat 12 × 8 m, Expert) ; CALEPINAGE_FACTURES (défaut 1997, lead industriel 3 000 MAD/mois).
 * État de la société : sans effet sur ces deux preuves ; le script ne touche à aucun réglage de société.
 * ÉCRITURE : le geste de ACAL1610 ENREGISTRE des factures sur le dossier de revue (listé en brouillon à la fin, à remettre à l'état d'avant
 * à la main) ; il passe donc en dernier. Tous les repères viennent de l'outil de toit (ids rp9-*, attributs data-cons-mois-*) : repères à confirmer
 * si l'outil est monté dans une autre page de l'atelier que celles essayées ci-dessous.
 */
import { rejeu, dossier } from './_commun.mjs'

const TOIT_PLAT = dossier('CALEPINAGE_TOIT_PLAT', 1986)
const FACTURES = dossier('CALEPINAGE_FACTURES', 1997)

/** Ouvre la première page de l'atelier où le repère existe ; rend `true` s'il est visible. */
async function ouvrirOuTrouver(page, ouvrir, id, repere) {
  for (const suite of ['?mode=expert', '?onglet=fiches&mode=expert', '?onglet=plan&mode=expert']) {
    await ouvrir(`/calepinage/${id}${suite}`)
    const visible = await page.locator(repere).first().waitFor({ state: 'visible', timeout: 6_000 }).then(() => true, () => false)
    if (visible) return true
  }
  return false
}

await rejeu('lotC-toit-expert-bureau', { taille: 'bureau' }, async ({ page, preuve, cliquer, ouvrir, brouillon }) => {
  // ---- ACAL1618 : geste local (aucun enregistrement demandé)
  const trouve = await ouvrirOuTrouver(page, ouvrir, TOIT_PLAT, '#rp9-cible-kwh')
  await preuve('ACAL1618', '12 000 kWh/an tapés puis Tab : maximum ≥ 10 panneaux, orientation dite dans la phrase', async () => {
    if (!trouve) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'champ « Production visée » introuvable (repère incertain : #rp9-cible-kwh)' }
    await page.locator('#rp9-cible-kwh').fill('12000')
    await page.keyboard.press('Tab')
    await page.waitForTimeout(1_200)
    const nb = await page.locator('#rp9-need-input').inputValue().catch(() => '')
    const phrase = (await page.locator('#rp9-need-note').innerText().catch(() => '')).replace(/\s+/g, ' ').trim()
    const n = Number(nb.replace(/\D/g, ''))
    return { verdict: n >= 10 && /portrait|paysage|orientation/i.test(phrase) ? 'PASS' : 'FAIL', texte_lu: `panneaux ${nb} ; phrase « ${phrase} »`,
      note: 'la pose qui bascule dans l’orientation choisie se juge sur la capture' }
  })
  await preuve('ACAL1618', '5 000 kWh/an tapés puis Tab : 5 panneaux', async () => {
    if (!trouve) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'champ « Production visée » introuvable' }
    await page.locator('#rp9-cible-kwh').fill('5000')
    await page.keyboard.press('Tab')
    await page.waitForTimeout(1_200)
    const nb = await page.locator('#rp9-need-input').inputValue().catch(() => '')
    const phrase = (await page.locator('#rp9-need-note').innerText().catch(() => '')).replace(/\s+/g, ' ').trim()
    return { verdict: nb.trim() === '5' ? 'PASS' : 'FAIL', texte_lu: `panneaux ${nb} ; phrase « ${phrase} »` }
  })

  // ---- ACAL1610 : geste qui ENREGISTRE, en dernier
  const grille = '[data-cons-mois-grille]'
  /** Ouvre « Affiner ma consommation » puis « Mes factures » si besoin. */
  async function ouvrirGrille() {
    const visible = await page.locator(grille).first().waitFor({ state: 'visible', timeout: 3_000 }).then(() => true, () => false)
    if (!visible) {
      await cliquer('#rp9-cons-toggle')
      await page.locator(grille).first().waitFor({ state: 'visible', timeout: 6_000 })
    }
    const ouverte = await page.locator(grille).first().evaluate((el) => el.open).catch(() => true)
    if (!ouverte) await page.locator(`${grille} > summary`).first().click()
  }
  async function lireMois(n) {
    const ligne = page.locator(`[data-cons-mois-ligne="${n}"]`)
    return { valeur: await ligne.locator('[data-cons-mois-valeur]').inputValue(), unite: await ligne.locator('[data-cons-mois-unite]').inputValue() }
  }
  const outilFactures = await ouvrirOuTrouver(page, ouvrir, FACTURES, '#rp9-cons-toggle')
  const saisie = [['1', '520'], ['2', '480'], ['3', '450']]
  let saisi = false
  if (outilFactures) {
    try {
      await ouvrirGrille()
      for (const [n, kwh] of saisie) {
        const ligne = page.locator(`[data-cons-mois-ligne="${n}"]`)
        await ligne.locator('[data-cons-mois-unite]').selectOption('kwh')
        await ligne.locator('[data-cons-mois-valeur]').fill(kwh)
      }
      await page.waitForTimeout(2_500) // 600 ms après la dernière frappe l'atelier poste, puis l'enregistrement
      saisi = true
      brouillon('consommation', FACTURES, 'factures de janvier à avril saisies par le rejeu lotC sur la copie de revue : à remettre à l’état d’avant à la main')
    } catch (erreur) {
      console.error(`saisie des factures impossible : ${String(erreur.message || erreur).split('\n')[0]}`)
    }
  }
  await preuve('ACAL1610', 'page rechargée, grille rouverte : trois mois et unité relus, barres revenues', async () => {
    if (!saisi) return { verdict: 'NON_PROUVE', texte_lu: null, note: outilFactures ? 'saisie impossible (repère incertain : grille « Mes factures »)' : 'bouton « Affiner ma consommation » introuvable (repère incertain : #rp9-cons-toggle)' }
    await page.reload()
    await page.waitForLoadState('networkidle', { timeout: 20_000 }).catch(() => {})
    await ouvrirGrille()
    const lu = await Promise.all(saisie.map(([n]) => lireMois(n)))
    const barres = await page.locator('[data-cons-mois-barre]').count()
    const bon = lu.every((m, i) => m.valeur.replace(/\s/g, '') === saisie[i][1] && m.unite === 'kwh') && barres >= 3
    return { verdict: bon ? 'PASS' : 'FAIL', texte_lu: `${JSON.stringify(lu)} ; ${barres} barre(s)` }
  })
  await preuve('ACAL1610', 'un 4e mois s’ajoute aux trois sans les effacer (après rechargement)', async () => {
    if (!saisi) return { verdict: 'NON_PROUVE', texte_lu: null, note: outilFactures ? 'saisie impossible (repère incertain : grille « Mes factures »)' : 'bouton « Affiner ma consommation » introuvable (repère incertain : #rp9-cons-toggle)' }
    const ligne = page.locator('[data-cons-mois-ligne="4"]')
    await ligne.locator('[data-cons-mois-unite]').selectOption('kwh')
    await ligne.locator('[data-cons-mois-valeur]').fill('400')
    await page.waitForTimeout(2_500)
    await page.reload()
    await page.waitForLoadState('networkidle', { timeout: 20_000 }).catch(() => {})
    await ouvrirGrille()
    const lu = await Promise.all([1, 2, 3, 4].map((n) => lireMois(n)))
    const attendu = ['520', '480', '450', '400']
    return { verdict: lu.every((m, i) => m.valeur.replace(/\s/g, '') === attendu[i]) ? 'PASS' : 'FAIL', texte_lu: JSON.stringify(lu) }
  })
})
