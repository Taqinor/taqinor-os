// Lot E — ACAL1805 : la bande « cible estimée » est retirée de l'étape Toit, à 1440 × 900, thème clair.
// Compte de revue de la société d'essai (celui des calepinages de la revue du plan).
//
// Deux dossiers de la copie de revue (enregistrement 2026-11-23-f7d5f1a7e) :
//   CALEPINAGE_CIBLE_ESTIMEE (défaut 2042) : un lead dont la cible est ESTIMÉE (facture mensuelle servie, pas de kWc
//                                            cible saisi) ; forme attendue : calepinage rattaché à un lead à facture.
//   CALEPINAGE_REFUS_INDUSTRIEL (défaut 1997) : un lead industriel, que l'estimation refuse (étude C&I).
// Tout est lecture ; aucun enregistrement : rien à retirer ensuite.
import { rejeu, dossier } from './_commun.mjs'
import { atelier } from './lotE-outils.mjs'

const ESTIMEE = dossier('CALEPINAGE_CIBLE_ESTIMEE', 2042)
const REFUS = dossier('CALEPINAGE_REFUS_INDUSTRIEL', 1997)
const PHRASE_REFUS = /Lead commercial\/industriel\s*:\s*la taille se décide par l.étude C&I de l.écran devis\./g
const LIEN_FICHE = /Ouvrir la fiche du lead/g

await rejeu('lotE-cible-estimee', { taille: 'bureau' }, async (o) => {
  const { page, preuve } = o
  const compter = (texte, motif) => (texte.match(motif) || []).length

  await atelier(o, ESTIMEE, 'toit')
  await preuve('ACAL1805', `cible estimée (calepinage ${ESTIMEE}) : la bande « acal-cible-estimee » est absente`, async () => {
    const bandes = await page.locator('[data-testid="acal-cible-estimee"]').count()
    const corps = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
    const doublon = compter(corps, /cible estimée/gi)
    return { verdict: bandes === 0 ? 'PASS' : 'FAIL', texte_lu: `${bandes} bande « acal-cible-estimee » ; ${doublon} occurrence(s) de « cible estimée » dans l'écran` }
  })
  await preuve('ACAL1805', `cible estimée (calepinage ${ESTIMEE}) : la pilule dit « Besoin d'après la facture ≈ … kWc »`, async () => {
    const texte = await page.locator('body').innerText().catch(() => null)
    if (texte === null) return { verdict: 'NON_PROUVE', texte_lu: null }
    const m = texte.replace(/\s+/g, ' ').match(/Besoin d.après la facture[^|]{0,40}?kWc/)
    return m ? { verdict: 'PASS', texte_lu: m[0] } : { verdict: 'FAIL', texte_lu: 'pilule « Besoin d\'après la facture » absente de l\'écran' }
  })

  await atelier(o, REFUS, 'toit')
  await preuve('ACAL1805', `refus industriel (calepinage ${REFUS}) : la phrase du refus ne se lit qu'une fois`, async () => {
    const corps = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
    const n = compter(corps, PHRASE_REFUS)
    return { verdict: n === 1 ? 'PASS' : 'FAIL', texte_lu: `${n} occurrence(s) de « Lead commercial/industriel : la taille se décide par l'étude C&I de l'écran devis. »` }
  })
  await preuve('ACAL1805', `refus industriel (calepinage ${REFUS}) : « Ouvrir la fiche du lead » une seule fois`, async () => {
    const corps = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
    const n = compter(corps, LIEN_FICHE)
    const cible = await page.getByRole('link', { name: 'Ouvrir la fiche du lead' }).first().getAttribute('href').catch(() => null)
    return { verdict: n === 1 ? 'PASS' : 'FAIL', texte_lu: `${n} lien(s) « Ouvrir la fiche du lead »${cible ? `, adresse ${cible}` : ''}` }
  })
})
