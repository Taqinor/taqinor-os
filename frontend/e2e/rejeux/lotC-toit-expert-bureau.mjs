/**
 * Lot C — outil de toit en Expert (« Production visée », « Affiner ma consommation › Mes factures ») en 1440 × 900.
 * Tâches : ACAL1618 (production visée tapée puis Tab), ACAL1610 (factures de janvier à mars, enregistrées puis relues).
 * ACAL1609 n'est PAS rejouée ici (voir lotC-carte.md).
 *
 * Compte : le compte de revue de la copie de revue (celui qui possède les calepinages cités par le plan, ligne 1912).
 * Dossiers : CALEPINAGE_TOIT_PLAT (défaut 1986 : toit plat 12 × 8 m, Expert) ; CALEPINAGE_FACTURES (défaut 1997, lead industriel 3 000 MAD/mois).
 * État de la société : sans effet sur ces deux preuves ; le script ne touche à aucun réglage de société.
 * ÉCRITURE : le geste de ACAL1610 ENREGISTRE des factures sur le dossier de revue (clic sur « Enregistrer le calepinage », réponse du POST
 * attendue, heure « Enregistré à HH:MM » lue ; listé en brouillon à la fin, à remettre à l'état d'avant à la main ; non joué sous SANS_ECRITURE=1) ;
 * il passe donc en dernier. Tous les repères viennent de l'outil de toit (ids rp9-*, attributs data-cons-mois-*) : repères à confirmer
 * si l'outil est monté dans une autre page de l'atelier que celles essayées ci-dessous.
 */
import { rejeu, dossier, autoriserPostDeLecture } from './_commun.mjs'

// La grille « Mes factures » poste, 600 ms après la frappe, `calepinages/<id>/consommation/proposer/` : un CALCUL PUR
// (backend/django_core/apps/calepinage/views/consommation.py : « LECTURE PURE : rien n'est écrit »). L'écriture réelle est le
// seul « Enregistrer le calepinage » (POST layout/), joué sous `ecriture()`.
autoriserPostDeLecture(/\/consommation\/proposer\/?$/)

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

/** Attend que « nombre de panneaux » ait pris une autre valeur que `avant` (état réel de l'écran, jamais un délai aveugle). */
async function attendreBesoin(page, avant) {
  await page.waitForFunction((v) => {
    const champ = document.querySelector('#rp9-need-input')
    return !!champ && champ.value !== '' && champ.value !== v
  }, avant, { timeout: 8_000 }).catch(() => {})
}

await rejeu('lotC-toit-expert-bureau', { taille: 'bureau' }, async ({ page, preuve, lire, cliquer, cliquerEtAttendre, ecriture, ouvrir, brouillon }) => {
  // ---- ACAL1618 : geste local (aucun enregistrement demandé)
  const trouve = await ouvrirOuTrouver(page, ouvrir, TOIT_PLAT, '#rp9-cible-kwh')
  let nbCourant = trouve ? await page.locator('#rp9-need-input').inputValue().catch(() => '') : ''
  await preuve('ACAL1618', '12 000 kWh/an tapés puis Tab : maximum ≥ 10 panneaux, orientation dite dans la phrase', async () => {
    if (!trouve) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'champ « Production visée » introuvable (repère incertain : #rp9-cible-kwh)' }
    await page.locator('#rp9-cible-kwh').fill('12000')
    await page.keyboard.press('Tab')
    await attendreBesoin(page, nbCourant)
    const nb = await page.locator('#rp9-need-input').inputValue().catch(() => '')
    nbCourant = nb
    const phrase = (await page.locator('#rp9-need-note').innerText().catch(() => '')).replace(/\s+/g, ' ').trim()
    const n = Number(nb.replace(/\D/g, ''))
    return { verdict: n >= 10 && /portrait|paysage|orientation/i.test(phrase) ? 'PASS' : 'FAIL', texte_lu: `panneaux ${nb} ; phrase « ${phrase} »`,
      note: 'la pose qui bascule dans l’orientation choisie se juge sur la capture' }
  })
  await preuve('ACAL1618', '5 000 kWh/an tapés puis Tab : 5 panneaux', async () => {
    if (!trouve) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'champ « Production visée » introuvable' }
    await page.locator('#rp9-cible-kwh').fill('5000')
    await page.keyboard.press('Tab')
    await attendreBesoin(page, nbCourant)
    const nb = await page.locator('#rp9-need-input').inputValue().catch(() => '')
    const phrase = (await page.locator('#rp9-need-note').innerText().catch(() => '')).replace(/\s+/g, ' ').trim()
    return { verdict: nb.trim() === '5' ? 'PASS' : 'FAIL', texte_lu: `panneaux ${nb} ; phrase « ${phrase} »` }
  })

  // ---- ACAL1610 : geste qui ENREGISTRE, en dernier
  const grille = '[data-cons-mois-grille]'
  /** Ouvre « Affiner ma consommation » puis « Mes factures » si besoin. */
  async function ouvrirGrille() {
    await page.locator('#rp9-cons-toggle').first().waitFor({ state: 'visible', timeout: 20_000 })
    const visible = await page.locator(grille).first().waitFor({ state: 'visible', timeout: 3_000 }).then(() => true, () => false)
    if (!visible) {
      await cliquer('#rp9-cons-toggle')
      await page.locator(grille).first().waitFor({ state: 'visible', timeout: 6_000 })
    }
    const ouverte = await page.locator(grille).first().evaluate((el) => el.open).catch(() => true)
    if (!ouverte) await page.locator(`${grille} > summary`).first().click()
  }
  /** Lit un mois ; attend d'abord (au plus 10 s) que le champ porte la valeur attendue, sans délai aveugle. */
  async function lireMois(n, attendu) {
    const ligne = page.locator(`[data-cons-mois-ligne="${n}"]`)
    if (attendu) {
      await page.waitForFunction(([mois, voulu]) => {
        const champ = document.querySelector(`[data-cons-mois-ligne="${mois}"] [data-cons-mois-valeur]`)
        return !!champ && champ.value.replace(/\s/g, '') === voulu
      }, [n, attendu], { timeout: 10_000 }).catch(() => {})
    }
    return { valeur: await ligne.locator('[data-cons-mois-valeur]').inputValue(), unite: await ligne.locator('[data-cons-mois-unite]').inputValue() }
  }
  /** Minutes écoulées depuis minuit, à l'heure du navigateur (celle qu'affiche « Enregistré à HH:MM »). */
  const minutesDuNavigateur = () => page.evaluate(() => { const d = new Date(); return d.getHours() * 60 + d.getMinutes() })
  /**
   * Clique « Enregistrer le calepinage », attend la réponse du POST layout/ (ou layout/section/), puis lit la ligne d'état
   * « Enregistré à HH:MM ». Rend `{ parti, statut, etat, recent }` ; `recent` = l'heure lue est celle d'il y a moins de 3 minutes.
   */
  async function enregistrer() {
    const bouton = page.getByTestId('cal-enregistrer-calepinage').getByRole('button', { name: /Enregistrer le calepinage/ })
    const visible = await bouton.first().waitFor({ state: 'visible', timeout: 10_000 }).then(() => true, () => false)
    if (!visible) return { parti: false, statut: null, etat: await lire(page.getByTestId('cal-etat-enregistrement'), { delai: 1_500 }), recent: false, raison: 'bouton « Enregistrer le calepinage » absent après la saisie' }
    const envoi = await cliquerEtAttendre(bouton, { motifUrl: /\/layout\/(section\/)?$/, methode: 'POST' })
    const etat = page.getByTestId('cal-etat-enregistrement').filter({ hasText: /Enregistré/ })
    await etat.first().waitFor({ state: 'visible', timeout: 10_000 }).catch(() => {})
    const texte = await lire(etat.first(), { delai: 1_500 })
    const lu = /Enregistré à\s*(\d{1,2})\s*[:h]\s*(\d{2})/.exec(texte || '')
    let recent = false
    if (lu) {
      const maintenant = await minutesDuNavigateur()
      const ecart = Math.abs(Number(lu[1]) * 60 + Number(lu[2]) - maintenant)
      recent = Math.min(ecart, 1440 - ecart) <= 3
    }
    return { parti: envoi.parti, statut: envoi.statut, etat: texte, recent }
  }
  const verdictEnregistrement = (r) => ({
    verdict: r.parti && r.statut >= 200 && r.statut < 300 && r.recent ? 'PASS' : 'FAIL',
    texte_lu: `POST layout/ ${r.parti ? `statut ${r.statut}` : 'non parti'} ; état « ${r.etat ?? 'aucun'} »${r.raison ? ` ; ${r.raison}` : ''}`,
  })

  const outilFactures = await ouvrirOuTrouver(page, ouvrir, FACTURES, '#rp9-cons-toggle')
  const saisie = [['1', '520'], ['2', '480'], ['3', '450']]
  let enregistre = false
  await preuve('ACAL1610', 'trois mois saisis, « Enregistrer le calepinage » cliqué : le POST part (2xx) et « Enregistré à HH:MM » (heure du moment) s’affiche', async () => {
    if (!outilFactures) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'bouton « Affiner ma consommation » introuvable (repère incertain : #rp9-cons-toggle)' }
    return ecriture('saisie de trois factures puis Enregistrer', async () => {
      brouillon('consommation', FACTURES, 'factures de janvier à avril saisies par le rejeu lotC sur la copie de revue : à remettre à l’état d’avant à la main')
      try {
        await ouvrirGrille()
        for (const [n, kwh] of saisie) {
          const ligne = page.locator(`[data-cons-mois-ligne="${n}"]`)
          await ligne.locator('[data-cons-mois-unite]').selectOption('kwh')
          await ligne.locator('[data-cons-mois-valeur]').fill(kwh)
        }
      } catch (erreur) {
        return { verdict: 'NON_PROUVE', texte_lu: null, note: `saisie impossible (repère incertain : grille « Mes factures ») : ${String(erreur.message || erreur).split('\n')[0]}` }
      }
      const r = await enregistrer()
      const verdict = verdictEnregistrement(r)
      enregistre = verdict.verdict === 'PASS'
      return verdict
    })
  })
  await preuve('ACAL1610', 'page rechargée, grille rouverte : trois mois et unité relus, barres revenues', async () => {
    if (!enregistre) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'rien d’enregistré (SANS_ECRITURE=1, saisie ou enregistrement non prouvé ci-dessus) : rien à relire' }
    await page.reload()
    await ouvrirGrille()
    const lu = []
    for (const [n, kwh] of saisie) lu.push(await lireMois(n, kwh))
    await page.locator('[data-cons-mois-barre]').nth(2).waitFor({ state: 'attached', timeout: 10_000 }).catch(() => {})
    const barres = await page.locator('[data-cons-mois-barre]').count()
    const bon = lu.every((m, i) => m.valeur.replace(/\s/g, '') === saisie[i][1] && m.unite === 'kwh') && barres >= 3
    return { verdict: bon ? 'PASS' : 'FAIL', texte_lu: `${JSON.stringify(lu)} ; ${barres} barre(s)` }
  })
  await preuve('ACAL1610', 'un 4e mois s’ajoute aux trois sans les effacer (enregistré, puis relu après rechargement)', async () => {
    if (!enregistre) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'rien d’enregistré (SANS_ECRITURE=1, saisie ou enregistrement non prouvé ci-dessus) : rien à compléter' }
    return ecriture('4e facture puis Enregistrer', async () => {
      const ligne = page.locator('[data-cons-mois-ligne="4"]')
      await ligne.locator('[data-cons-mois-unite]').selectOption('kwh')
      await ligne.locator('[data-cons-mois-valeur]').fill('400')
      const r = await enregistrer()
      if (!r.parti || r.recent === false) return { ...verdictEnregistrement(r), note: 'le 4e mois n’a pas pu être enregistré : relecture non faite' }
      await page.reload()
      await ouvrirGrille()
      const attendu = ['520', '480', '450', '400']
      const lu = []
      for (const [i, n] of [1, 2, 3, 4].entries()) lu.push(await lireMois(n, attendu[i]))
      return { verdict: lu.every((m, i) => m.valeur.replace(/\s/g, '') === attendu[i]) ? 'PASS' : 'FAIL', texte_lu: JSON.stringify(lu) }
    })
  })
})
