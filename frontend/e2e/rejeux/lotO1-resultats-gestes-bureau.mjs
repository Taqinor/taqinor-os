// Lot O1 — gestes de l'étape Résultats, bureau 1440 x 900.
// Compte : celui que nomment les lignes du plan (parcours PA2.x), donné par l'environnement.
// ACAL1913 : geste local (une voiture ajoutée au panneau « Affiner ma consommation », jamais enregistré).
// ACAL1946 : CRÉE un devis brouillon. Joué seulement si GENERER_DEVIS=1 ; le dossier doit être un lead SANS devis déjà
// envoyé (le lead du parcours PA3 a un devis déjà envoyé : ne pas le donner). Aucun envoi, aucune acceptation.
import { rejeu, dossierFabrique } from './_commun.mjs'
import { ouvrirCal, texteBrut } from './lotO1-aide.mjs'

// ACAL1913 : le constat 17 a trouvé 2040 SANS facture (« 0,0 kWh » avant) : il faut un dossier dont le lead porte une facture de 900 MAD/mois.
const FACTURE_900 = dossierFabrique('facture_900_mad', { variable: 'CAL_DEVIS_900', defaut: 2040 })
const AVEC_LEAD = dossierFabrique('lead_lie_sans_devis_envoye', { variable: 'CAL_AVEC_LEAD', defaut: 2047 }) // ACAL1946
const GENERER = process.env.GENERER_DEVIS === '1'

await rejeu('lotO1-resultats-gestes-bureau', { taille: 'bureau' }, async ({ page, preuve, lire, cliquer, cliquerEtAttendre, ecriture, ouvrir, brouillon }) => {
  // ACAL1913 — 900 MAD/mois : « Affiner ma consommation » donne ≈ 18,2 kWh/j avant et après l'ajout d'une voiture.
  await ouvrirCal(ouvrir, page, FACTURE_900, { etape: 'toit', mode: 'expert' })
  await preuve('ACAL1913', '900 MAD/mois : ≈ 18,2 kWh/j avant et après l\'ajout d\'une voiture', async () => {
    const ouvert = await page.locator('#rp9-cons-total').first().isVisible().catch(() => false)
    if (!ouvert) await cliquerEtAttendre(page.locator('#rp9-cons-toggle'), { apres: () => page.locator('#rp9-cons-total').first().waitFor({ state: 'visible', timeout: 15_000 }) }).catch(() => {})
    // Le total est « — » tant que le panneau n'est pas calculé : on attend un nombre (repli : facture du lead servie à l'atelier).
    await page.waitForFunction(() => /\d/.test((document.getElementById('rp9-cons-total') || {}).textContent || ''), null, { timeout: 20_000 }).catch(() => {})
    const avant = await texteBrut(page, '#rp9-cons-total')
    await page.locator('#rp9-appl-kind').selectOption('ev').catch(() => {})
    // Ajouter une voiture peut laisser le total identique (appareil « déjà compris ») : on attend un changement, borné, sans le supposer.
    await cliquerEtAttendre(page.locator('#rp9-appl-add'), { apres: () => page.waitForFunction((t) => ((document.getElementById('rp9-cons-total') || {}).textContent || '').trim() !== t, (avant || '').trim(), { timeout: 5_000 }).catch(() => null) }).catch(() => {})
    const apres = await texteBrut(page, '#rp9-cons-total')
    const lu = `avant « ${avant} » ; après ajout d'une voiture « ${apres} »`
    if (avant === null || apres === null) return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'panneau « Affiner ma consommation » non trouvé ; ou dossier sans facture (donnée absente : clé facture_900_mad)' }
    if (!/\d/.test(avant) || /^0[,.]0\b/.test(avant.trim())) return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'donnée absente : le dossier n\'a pas de facture (le total avant est nul) ; clé facture_900_mad' }
    return { verdict: /18,2/.test(avant) && /18,2/.test(apres) ? 'PASS' : 'FAIL', texte_lu: lu }
  })

  // ACAL1946 — lead lié : « Générer le devis » -> « Devis DEV-… créé », ou la question de taille, ou un refus nommé.
  await preuve('ACAL1946', 'lead lié : « Générer le devis » donne « Devis DEV-… créé », une question de taille ou un refus nommé', async () => {
    if (!GENERER) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'geste créateur non joué : poser GENERER_DEVIS=1 et un dossier lié à un lead SANS devis déjà envoyé (CAL_AVEC_LEAD)' }
    // SANS_ECRITURE=1 l'emporte sur GENERER_DEVIS : `ecriture` ne joue pas le geste et dit NON_PROUVE.
    return ecriture('Générer le devis (lead lié)', async () => {
      await ouvrirCal(ouvrir, page, AVEC_LEAD, { etape: 'documents' })
      const corps = (await texteBrut(page, 'body', 5_000)) || ''
      if (/déjà envoyé|envoyé au client|reçu par le client/i.test(corps)) {
        return { verdict: 'NON_PROUVE', texte_lu: null, note: 'ce dossier porte un devis déjà envoyé : geste refusé par prudence' }
      }
      // Le clic part vers le serveur (POST generer-devis) : on attend sa réponse, puis l'état affiché.
      const { statut } = await cliquerEtAttendre(page.getByTestId('cal-generer-devis-haut'), { methode: 'POST', motifUrl: /generer-devis/, delai: 60_000 })
      const retour = await lire(page.getByText(/Devis\s+DEV-\S+\s+créé/)
        .or(page.getByTestId('cal-devis-refus-connu-haut')).or(page.getByTestId('cal-devis-attente-simulation-haut'))
        .or(page.getByTestId('cal-devis-etat')).or(page.getByRole('alert')).or(page.getByText(/taille sur facture|quelle taille/i)), { delai: 30_000 })
      const ref = /DEV-[\w-]+/.exec(retour || '')?.[0]
      if (ref) brouillon('devis', ref, `créé par ACAL1946 depuis le calepinage ${AVEC_LEAD}`)
      if (retour === null) return { verdict: 'NON_PROUVE', texte_lu: null, note: `réponse réseau ${statut ?? 'non vue'} mais aucun état lisible à l'écran` }
      return { verdict: 'PASS', texte_lu: retour, note: `réponse ${statut ?? '?'} ; créé, question de taille ou refus nommé : le texte lu dit lequel` }
    })
  })
})
