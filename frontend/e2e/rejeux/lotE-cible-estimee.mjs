// Lot E — ACAL1805 : la bande « cible estimée » est retirée de l'étape Toit, à 1440 × 900, thème clair.
// Compte de revue de la société d'essai (celui des calepinages de la revue du plan).
//
// Deux dossiers (clés de la fabrique, formes dans lotE-carte.md « Dossiers à fabriquer ») :
//   cible_estimee_facture (variable CALEPINAGE_CIBLE_ESTIMEE, défaut 2042) : un lead dont la cible est ESTIMÉE (facture
//                                            mensuelle servie, pas de kWc cible saisi) ; calepinage rattaché à un lead à facture.
//   lead_commercial_ci (variable CALEPINAGE_REFUS_INDUSTRIEL, défaut 1997) : un calepinage rattaché à un lead commercial /
//                                            industriel.
// Correction du 19/12 (constats-17) : ce n'est PAS un défaut. Depuis ACAL2012, un lead commercial reçoit la taille de SA
// conception (moteur C&I) : `backend/django_core/apps/calepinage/tests/test_design_context.py ::
// test_acal1500_lead_commercial_cible_de_sa_conception_calculee`. L'ancienne phrase de refus n'est plus servie ; les preuves
// disent donc que rien ne se lit en double (au plus une phrase, au plus un lien), le nombre lu est dans le texte lu.
// Tout est lecture ; aucun enregistrement : rien à retirer ensuite.
import { rejeu, dossierFabrique } from './_commun.mjs'
import { atelier } from './lotE-outils.mjs'

const ESTIMEE = dossierFabrique('cible_estimee_facture', { variable: 'CALEPINAGE_CIBLE_ESTIMEE', defaut: 2042 })
const REFUS = dossierFabrique('lead_commercial_ci', { variable: 'CALEPINAGE_REFUS_INDUSTRIEL', defaut: 1997 })
const PHRASE_REFUS = /Lead commercial\/industriel\s*:\s*la taille se décide par l.étude C&I de l.écran devis\./g
const LIEN_FICHE = /Ouvrir la fiche du lead/g

await rejeu('lotE-cible-estimee', { taille: 'bureau' }, async (o) => {
  const { page, preuve } = o
  const compter = (texte, motif) => (texte.match(motif) || []).length

  const absent = (cle) => async () => ({ verdict: 'NON_PROUVE', texte_lu: null, note: `dossier « ${cle} » absent : lancer fabrique-dossiers.mjs` })
  if (ESTIMEE !== null) await atelier(o, ESTIMEE, 'toit')
  await preuve('ACAL1805', `cible estimée (calepinage ${ESTIMEE}) : la bande « acal-cible-estimee » est absente`, ESTIMEE === null ? absent('cible_estimee_facture') : async () => {
    const bandes = await page.locator('[data-testid="acal-cible-estimee"]').count()
    const corps = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
    const doublon = compter(corps, /cible estimée/gi)
    return { verdict: bandes === 0 ? 'PASS' : 'FAIL', texte_lu: `${bandes} bande « acal-cible-estimee » ; ${doublon} occurrence(s) de « cible estimée » dans l'écran` }
  })
  await preuve('ACAL1805', `cible estimée (calepinage ${ESTIMEE}) : la pilule dit « Besoin d'après la facture ≈ … kWc »`, ESTIMEE === null ? absent('cible_estimee_facture') : async () => {
    const texte = await page.locator('body').innerText().catch(() => null)
    if (texte === null) return { verdict: 'NON_PROUVE', texte_lu: null }
    const m = texte.replace(/\s+/g, ' ').match(/Besoin d.après la facture[^|]{0,40}?kWc/)
    return m ? { verdict: 'PASS', texte_lu: m[0] } : { verdict: 'FAIL', texte_lu: 'pilule « Besoin d\'après la facture » absente de l\'écran' }
  })

  if (REFUS !== null) await atelier(o, REFUS, 'toit')
  await preuve('ACAL1805', `lead commercial (calepinage ${REFUS}) : l'ancienne phrase de refus n'est jamais lue deux fois`, REFUS === null ? absent('lead_commercial_ci') : async () => {
    const corps = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
    const n = compter(corps, PHRASE_REFUS)
    return { verdict: n <= 1 ? 'PASS' : 'FAIL', texte_lu: `${n} occurrence(s) de « Lead commercial/industriel : la taille se décide par l'étude C&I de l'écran devis. » (depuis ACAL2012 le lead reçoit la taille de sa conception, la phrase n'est plus attendue)` }
  })
  await preuve('ACAL1805', `lead commercial (calepinage ${REFUS}) : « Ouvrir la fiche du lead » au plus une fois`, REFUS === null ? absent('lead_commercial_ci') : async () => {
    const corps = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
    const n = compter(corps, LIEN_FICHE)
    const cible = await page.getByRole('link', { name: 'Ouvrir la fiche du lead' }).first().getAttribute('href', { timeout: 2_000 }).catch(() => null)
    return { verdict: n <= 1 ? 'PASS' : 'FAIL', texte_lu: `${n} lien(s) « Ouvrir la fiche du lead »${cible ? `, adresse ${cible}` : ''}` }
  })
})
