// Lot A — rejeu du calepinage de revue 1943 (deux pans à 22°, visite n° 48 à 30°), fenêtre bureau 1440 x 900.
// Compte attendu : le compte de revue de la société du dossier 1943 ; le plan ne nomme pas de compte `rev_*`.
// Lecture seule : aucune saisie, aucun enregistrement. Tâches : ACAL1411 et ACAL1445 (second dossier).
import { rejeu, dossier } from './_commun.mjs'
import { aJuger, toutesVraies } from './lotA-outils.mjs'

const CALEPINAGE = dossier('CALEPINAGE_REPRISE', 1943)

await rejeu('lotA-reprise-1943-bureau', { taille: 'bureau' }, async ({ page, preuve, lire, ouvrir }) => {
  await ouvrir(`/calepinage/${CALEPINAGE}?onglet=reprise-visite`)

  await preuve('ACAL1411', 'bandeau « Comparaison à faire à la main » (pans non rapprochés), visite n° 48', async () => {
    const bandeau = await lire(page.getByTestId('cal-reprise-bandeau'))
    const entete = await lire(page.getByTestId('cal-reprise-visite-entete'))
    const lu = `bandeau : ${bandeau} ; en-tête : ${entete}`
    return toutesVraies([/Comparaison à faire à la main/i.test(bandeau || ''), /48/.test(entete || '')], bandeau === null && entete === null ? null : lu)
  })

  await preuve('ACAL1411', 'tableau : pente de visite 30° lue à côté des deux pans à 22° du calepinage, aucun écart chiffré inventé', async () => {
    const tableau = await lire(page.getByTestId('cal-reprise-ecarts'))
    const mesures = await lire(page.getByTestId('cal-reprise-mesures'))
    const lu = `écarts : ${tableau} ; mesures : ${mesures}`
    return toutesVraies([/30\s*°/.test(`${tableau} ${mesures}`), /22\s*°/.test(`${tableau} ${mesures}`)], tableau === null && mesures === null ? null : lu)
  })

  await ouvrir(`/calepinage/${CALEPINAGE}`)
  await preuve('ACAL1445', 'étape Toit 1440x900 clair, deuxième dossier (deux pans) à côté de Main.dc.html', async () =>
    aJuger(await lire(page.getByTestId('cal-toit-pente-carte')), 'à juger par un relecteur sur la capture, à côté de docs/audits/l5-calepinage/maquettes-v2/Main.dc.html'))
})
