// Lot A — schéma unifilaire (fiche incomplète) et gabarits de société, bureau 1440 x 900.
// Compte attendu : compte de revue de la société du dossier ; le plan ne nomme pas de compte `rev_*`.
// Dossiers sans numéro dans le plan, donc sans défaut :
//   CALEPINAGE_SCHEMA  = un calepinage dont la fiche technique est INCOMPLÈTE (schéma unifilaire grisé) ;
//   CALEPINAGE_GABARIT = un calepinage enregistré dont le pan est déjà tracé, dans une société dont le réglage `zones_types`
//                        porte un gabarit d'obstacle (souche 0,9 x 0,6 m) ET un gabarit de zone (bande nord 1,2 m).
// Le script n'écrit AUCUN réglage : l'état du réglage est lu à l'écran (liste des gabarits) et écrit dans texte_lu. La
// pose du gabarit reste locale (rien n'est enregistré). Tâches : ACAL1427, ACAL1432, ACAL1433.
import { rejeu, dossier } from './_commun.mjs'
import { policeMini, mesurer, toutesVraies, aJuger, poserTheme } from './lotA-outils.mjs'

const SCHEMA = dossier('CALEPINAGE_SCHEMA')
const GABARIT = dossier('CALEPINAGE_GABARIT')

await rejeu('lotA-schema-gabarits-bureau', { taille: 'bureau' }, async ({ page, preuve, juger, lire, cliquer, ouvrir }) => {
  // ---------- lecture : gabarits (ACAL1433) ----------
  await ouvrir(`/calepinage/${GABARIT}?mode=expert`)
  await preuve('ACAL1433', 'Expert : « Gabarit de votre société » ne parle que de la souche (0,9 x 0,6) ; la bande 1,2 m n\'apparaît que sous « Gabarit réglementaire »', async () => {
    const etiquette = await lire('label[for="rp9-obs-gabarit"]')
    const options = await page.locator('#rp9-obs-gabarit option').allInnerTexts().catch(() => [])
    if (etiquette === null) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'sélecteur « Gabarit de votre société » absent (réglage zones_types vide, ou repère incertain)' }
    const lu = `étiquette : ${etiquette} ; options : ${options.join(' | ')}`
    return toutesVraies([/0[,.]9/.test(options.join(' ')), !/1[,.]2|bande/i.test(options.join(' '))], lu)
  })

  // ---------- gestes locaux : poser la zone depuis le gabarit (ACAL1432) ----------
  await preuve('ACAL1432', 'pan actif tracé : « Poser une zone depuis ce gabarit » pose la bande de 1,2 m le long de l\'arête nord, avec libellé et source', async () => {
    const bouton = page.locator('#rp9-zone-gabarit-poser')
    if (!(await bouton.isVisible().catch(() => false))) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'bouton #rp9-zone-gabarit-poser non visible' }
    if (await bouton.isDisabled()) return { verdict: 'NON_PROUVE', texte_lu: 'bouton grisé', note: 'bouton grisé : pas de gabarit de zone saisi dans les réglages, ou pan non tracé' }
    await cliquer(bouton)
    await page.waitForTimeout(800)
    const statut = await lire('#rp9-status', { delai: 3_000 })
    const r = juger(statut, /1[,.]2\s*m|bande|nord/i)
    return { ...r, note: 'sommets de la bande, libellé et source : à relever sur la capture ; rien n\'est enregistré' }
  })

  // ---------- schéma (ACAL1427) ----------
  await ouvrir(`/calepinage/${SCHEMA}?onglet=schema`)
  await preuve('ACAL1427', 'fiche incomplète, onglet Schéma dans le panneau latéral d\'Avancé : cinq étages lisibles à 12 px au moins, légende « Croquis de principe, sans valeur »', async () => {
    const croquis = await lire(page.getByTestId('acal1028-croquis'))
    const legende = await lire(page.getByTestId('acal1028-legende'))
    const police = await policeMini(page, '[data-testid="acal1028-croquis"]')
    const boite = await mesurer(page, '[data-testid="acal1028-croquis"]')
    if (croquis === null) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'croquis acal1028-croquis non affiché (fiche complète ou panneau non ouvert ?)' }
    const lu = `${boite ? boite.texte : 'taille ?'} ; police mini ${police} px ; légende : ${legende}`
    return { ...toutesVraies([police !== null && police >= 12, /Croquis de principe, sans valeur/.test(legende || '')], lu), note: 'disposition en colonne et fidélité à Schema.dc.html : à juger sur la capture' }
  })
  await poserTheme(page, 'dark')
  await preuve('ACAL1427', 'même écran en thème sombre, à côté de Schema.dc.html', async () => aJuger(await lire(page.getByTestId('acal1028-croquis'))))
  await poserTheme(page, 'light')
})
