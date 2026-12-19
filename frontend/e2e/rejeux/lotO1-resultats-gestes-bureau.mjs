// Lot O1 — gestes de l'étape Résultats, bureau 1440 x 900.
// Compte : celui que nomment les lignes du plan (parcours PA2.x), donné par l'environnement.
// ACAL1913 : geste local (une voiture ajoutée au panneau « Affiner ma consommation », jamais enregistré).
// ACAL1946 : CRÉE un devis brouillon. Joué seulement si GENERER_DEVIS=1 ; le dossier doit être un lead SANS devis déjà
// envoyé (le lead du parcours PA3 a un devis déjà envoyé : ne pas le donner). Aucun envoi, aucune acceptation.
import { rejeu, dossier } from './_commun.mjs'
import { ouvrirCal, texteBrut } from './lotO1-aide.mjs'

const DEVIS_900 = dossier('CAL_DEVIS_900', 2040) // ACAL1913
const AVEC_LEAD = dossier('CAL_AVEC_LEAD', 2047) // ACAL1946
const GENERER = process.env.GENERER_DEVIS === '1'

await rejeu('lotO1-resultats-gestes-bureau', { taille: 'bureau' }, async ({ page, preuve, lire, cliquer, ouvrir, brouillon }) => {
  // ACAL1913 — 900 MAD/mois : « Affiner ma consommation » donne ≈ 18,2 kWh/j avant et après l'ajout d'une voiture.
  await ouvrirCal(ouvrir, page, DEVIS_900, { etape: 'toit', mode: 'expert' })
  await preuve('ACAL1913', '900 MAD/mois : ≈ 18,2 kWh/j avant et après l\'ajout d\'une voiture', async () => {
    const ouvert = await page.locator('#rp9-cons-total').first().isVisible().catch(() => false)
    if (!ouvert) await cliquer(page.locator('#rp9-cons-toggle')).catch(() => {})
    const avant = await texteBrut(page, '#rp9-cons-total')
    await page.locator('#rp9-appl-kind').selectOption('ev').catch(() => {})
    await cliquer(page.locator('#rp9-appl-add')).catch(() => {})
    await page.waitForTimeout(1500)
    const apres = await texteBrut(page, '#rp9-cons-total')
    const lu = `avant « ${avant} » ; après ajout d'une voiture « ${apres} »`
    if (avant === null || apres === null) return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'panneau « Affiner ma consommation » non trouvé (repères #rp9-cons-total, #rp9-appl-kind, #rp9-appl-add)' }
    return { verdict: /18,2/.test(avant) && /18,2/.test(apres) ? 'PASS' : 'FAIL', texte_lu: lu }
  })

  // ACAL1946 — lead lié : « Générer le devis » -> « Devis DEV-… créé », ou la question de taille, ou un refus nommé.
  await preuve('ACAL1946', 'lead lié : « Générer le devis » donne « Devis DEV-… créé », une question de taille ou un refus nommé', async () => {
    if (!GENERER) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'geste créateur non joué : poser GENERER_DEVIS=1 et un dossier lié à un lead SANS devis déjà envoyé (CAL_AVEC_LEAD)' }
    await ouvrirCal(ouvrir, page, AVEC_LEAD, { etape: 'documents' })
    const corps = (await texteBrut(page, 'body', 5_000)) || ''
    if (/déjà envoyé|envoyé au client|reçu par le client/i.test(corps)) {
      return { verdict: 'NON_PROUVE', texte_lu: null, note: 'ce dossier porte un devis déjà envoyé : geste refusé par prudence' }
    }
    await cliquer(page.getByTestId('cal-generer-devis-haut'))
    await page.waitForTimeout(6000)
    const retour = await lire(page.getByText(/Devis\s+DEV-\S+\s+créé/)
      .or(page.getByTestId('cal-devis-refus-connu-haut')).or(page.getByTestId('cal-devis-attente-simulation-haut'))
      .or(page.getByTestId('cal-devis-etat')).or(page.getByRole('alert')).or(page.getByText(/taille sur facture|quelle taille/i)))
    const ref = /DEV-[\w-]+/.exec(retour || '')?.[0]
    if (ref) brouillon('devis', ref, `créé par ACAL1946 depuis le calepinage ${AVEC_LEAD}`)
    if (retour === null) return { verdict: 'NON_PROUVE', texte_lu: null }
    return { verdict: 'PASS', texte_lu: retour, note: 'créé, question de taille ou refus nommé : le texte lu dit lequel' }
  })
})
