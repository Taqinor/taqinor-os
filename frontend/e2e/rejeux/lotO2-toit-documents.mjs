// Lot O2 — étapes Toit, Documents et Décisions électriques : ACAL1964 (tableau par pan sans débordement, 2063), ACAL1965 (une seule
// surface « Ombrière 1 »), ACAL1966 (note d'un anneau posable vide, 2048), ACAL1970 (pan orienté au nord), ACAL1971 (« Régler » d'un
// contrôle d'obstacle), ACAL1973 (question d'arrêt rapide servie, 1969), ACAL1983 (bouton « Compléter la fiche du module »).
// Compte : un compte de revue de la société de revue (le plan dit « PA2.3 » sans nommer de compte). Taille : bureau 1440 × 900.
// Durée : 6 minutes. Lecture seule : les deux « Régler / Compléter » ne font qu'ouvrir un écran, ils sont joués en dernier.
import { rejeu, dossier } from './_commun.mjs'
import { aller } from './lotO2-outils.mjs'

const TABLEAU_PAN = dossier('CALEPINAGE_TABLEAU_PAN', 2063)
const ANNEAU_VIDE = dossier('CALEPINAGE_ANNEAU_VIDE', 2048)
const DECISIONS = dossier('CALEPINAGE_DECISIONS', 1969)
const OMBRIERE = dossier('CALEPINAGE_OMBRIERE')
const PAN_NORD = dossier('CALEPINAGE_PAN_NORD')
const OBSTACLE_FAUTIF = dossier('CALEPINAGE_OBSTACLE_FAUTIF')
const FICHE_INCOMPLETE = dossier('CALEPINAGE_FICHE_INCOMPLETE')

await rejeu('lotO2-toit-documents', { taille: 'bureau' }, async (outils) => {
  const { page, preuve, juger, lire, cliquer } = outils

  await aller(outils, TABLEAU_PAN, null, '?mode=expert&onglet=pente')
  await preuve('ACAL1964', 'le tableau par pan tient dans le panneau, sans défilement horizontal, à 1440 × 900', async () => {
    const mesure = await page.locator('#rp9-studio-inspecteur').first().evaluate((panneau) => {
      const tableaux = [...panneau.querySelectorAll('table')]
      const largeurs = tableaux.map((t) => ({ table: t.scrollWidth, boite: t.parentElement.clientWidth, defile: t.parentElement.scrollWidth > t.parentElement.clientWidth + 1 }))
      return { tableaux: tableaux.length, panneau: { scroll: panneau.scrollWidth, client: panneau.clientWidth }, largeurs }
    }, null, { timeout: 8_000 }).catch(() => null)
    if (!mesure) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'panneau non trouvé (repère incertain : #rp9-studio-inspecteur)' }
    const lu = JSON.stringify(mesure)
    if (mesure.tableaux === 0) return { verdict: 'NON_PROUVE', texte_lu: lu, note: "aucun <table> dans le panneau : ouvrir le tableau par pan à la main (repère incertain)" }
    const deborde = mesure.panneau.scroll > mesure.panneau.client + 1 || mesure.largeurs.some((l) => l.defile || l.table > l.boite + 1)
    return { verdict: deborde ? 'FAIL' : 'PASS', texte_lu: lu }
  })

  await aller(outils, ANNEAU_VIDE, 'toit')
  await preuve('ACAL1966', 'pan sans anneau posable : « aucun anneau posable » avec la largeur réelle, jamais « 0,00 m sur 0,00 m »', async () => {
    const texte = await lire('.cal-coque')
    if (texte === null) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'atelier non lu' }
    if (/0,00 m sur 0,00 m/.test(texte)) return { verdict: 'FAIL', texte_lu: texte.match(/.{0,80}0,00 m sur 0,00 m.{0,40}/)?.[0] ?? texte.slice(0, 300) }
    const extrait = texte.match(/.{0,80}(aucun anneau posable|retrait).{0,120}/i)?.[0]
    return extrait ? { verdict: 'PASS', texte_lu: extrait } : { verdict: 'NON_PROUVE', texte_lu: texte.slice(0, 300), note: 'la note de l’anneau vide ne se lit pas à cet écran (retrait à 0,8 m à poser à la main ?)' }
  })

  await aller(outils, PAN_NORD, 'toit')
  await preuve('ACAL1970', 'un pan en pente tourné au nord sans module dit « pan orienté au nord »', async () => {
    const texte = await lire('.cal-coque')
    const extrait = texte?.match(/.{0,80}orienté au nord.{0,120}/i)?.[0] ?? null
    if (extrait) return { verdict: 'PASS', texte_lu: extrait, note: 'la planche imprimée (Documents) : à juger par un relecteur sur la capture' }
    return { verdict: 'NON_PROUVE', texte_lu: texte ? texte.slice(0, 300) : null, note: "motif non lu à l'écran : le calepinage doit avoir été enregistré après ACAL1970" }
  })

  const reponse = page.waitForResponse((r) => /evaluer-electrique/.test(r.url()), { timeout: 30_000 }).catch(() => null)
  await aller(outils, DECISIONS, null, '?mode=expert&onglet=decisions-electriques')
  await preuve('ACAL1973', "la question d'arrêt rapide affichée est celle servie par l'évaluation (protections.questions)", async () => {
    const r = await reponse
    const corps = r ? await r.json().catch(() => null) : null
    const servie = corps?.protections?.questions?.find((q) => q?.champ === 'protections.exigences.arret_rapide')?.question
    if (!servie) return { verdict: 'NON_PROUVE', texte_lu: null, note: "l'évaluation n'a pas servi la question d'arrêt rapide" }
    const ecran = await lire('[data-testid="cal-onglet-panneau"], .cal-coque')
    if (ecran === null) return { verdict: 'NON_PROUVE', texte_lu: servie, note: "écran des décisions non lu" }
    return { verdict: ecran.includes(servie.replace(/\s+/g, ' ').trim()) ? 'PASS' : 'FAIL', texte_lu: `servie : « ${servie.slice(0, 200)} »` }
  })

  await aller(outils, OMBRIERE, 'documents')
  await preuve('ACAL1965', "une ombrière tracée sur un pan : une seule surface (« 1 surface »)", async () => {
    const surfaces = await lire('[data-testid="cal-devis-surfaces"] summary')
    const texte = surfaces ?? (await lire('.cal-coque'))
    if (texte === null) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'Documents non lu (repère incertain : cal-devis-surfaces)' }
    const un = texte.match(/.{0,60}\b1 surface\b.{0,60}/)?.[0]
    return un ? { verdict: 'PASS', texte_lu: un } : juger(texte, /\b1 surface\b/)
  })

  await aller(outils, FICHE_INCOMPLETE, 'documents')
  await preuve('ACAL1983', 'le contrôle « Fiche incomplète » porte le bouton « Compléter la fiche du module »', async () => {
    const bouton = await lire(page.locator('[data-testid^="cal-pret-regler-"]', { hasText: /Compléter la fiche/ }))
    if (bouton === null) {
      const tous = await lire('[data-testid="cal-pret-a-envoyer"]')
      return { verdict: tous === null ? 'NON_PROUVE' : 'FAIL', texte_lu: tous ? tous.slice(0, 400) : null, note: tous === null ? 'Prêt à envoyer ? non lu' : 'aucun bouton « Compléter la fiche du module » (le cas a-t-il une fiche incomplète ?)' }
    }
    return juger(bouton, /^Compléter la fiche du module$/)
  })

  await aller(outils, OBSTACLE_FAUTIF, 'documents')
  await preuve('ACAL1971', "« Régler » sur un contrôle d'obstacle ouvre l'étape Toit avec l'obstacle sélectionné", async () => {
    const ligne = page.locator('[data-testid^="cal-pret-ligne-"]', { hasText: /obstacle/i }).first()
    const dit = await lire(ligne)
    if (dit === null) return { verdict: 'NON_PROUVE', texte_lu: null, note: "aucun contrôle d'obstacle à régler sur ce cas" }
    await cliquer(ligne.locator('[data-testid^="cal-pret-regler-"]'))
    await page.waitForLoadState('networkidle', { timeout: 10_000 }).catch(() => {})
    const url = page.url()
    const toit = /onglet=(pente|toit)|\/pente/.test(url) || (await page.locator('[data-testid="cal-coque"][data-etape="toit"]').count()) > 0
    const lu = `ligne : « ${dit.slice(0, 200)} » ; après « Régler » : ${url.replace(/^https?:\/\/[^/]+/, '')}`
    return { verdict: toit && /Sélectionnez l'obstacle/.test(dit) ? 'PASS' : 'FAIL', texte_lu: lu, note: "l'obstacle effectivement sélectionné sur la carte : à juger par un relecteur sur la capture" }
  })
})
