// Dossiers de la fabrique (`dossiers-fabriques.json`, clé -> { calepinage, lead }) :
//   sans_onduleur (CALEPINAGE_SCHEMA) = un calepinage dont la fiche technique est INCOMPLÈTE (onduleur à désigner : le schéma unifilaire est grisé) ;
//   CALEPINAGE_GABARIT = un calepinage enregistré dont le pan est déjà tracé, dans une société dont le réglage `zones_types`
//                        porte un gabarit d'obstacle (souche 0,9 x 0,6 m) ET un gabarit de zone (bande nord 1,2 m).
//                        Ce réglage de société est NON FABRICABLE (la fabrique n'en écrit aucun) : sans lui, ACAL1432 et ACAL1433
//                        s'écrivent NON_PROUVE (jamais FAIL) et le dossier se donne à la main par la variable d'environnement.
// Un dossier absent n'arrête jamais le script : « dossier « clé » absent : lancer fabrique-dossiers.mjs ».
// Le script n'écrit AUCUN réglage : l'état du réglage est lu à l'écran (liste des gabarits) et écrit dans texte_lu. La
// pose du gabarit reste locale (rien n'est enregistré). Tâches : ACAL1427, ACAL1432, ACAL1433.
import { rejeu, dossierFabrique } from './_commun.mjs'
import { policeMini, mesurer, toutesVraies, aJuger, poserTheme, dossierFacultatif } from './lotA-outils.mjs'

const SCHEMA = dossierFabrique('sans_onduleur', { variable: 'CALEPINAGE_SCHEMA' })
const GABARIT = dossierFacultatif('CALEPINAGE_GABARIT')
const absent = (cle) => ({ verdict: 'NON_PROUVE', texte_lu: null, note: `dossier « ${cle} » absent : lancer fabrique-dossiers.mjs` })
const SANS_REGLAGE = 'réglage de société `zones_types` non posé (gabarit souche 0,9 x 0,6 et bande nord 1,2 m) : non fabricable, à poser par le relecteur'

await rejeu('lotA-schema-gabarits-bureau', { taille: 'bureau' }, async ({ page, preuve, juger, lire, cliquer, ouvrir }) => {
  // ---------- lecture : gabarits (ACAL1433) ----------
  if (GABARIT) await ouvrir(`/calepinage/${GABARIT}?mode=expert`)
  await preuve('ACAL1433', 'Expert : « Gabarit de votre société » ne parle que de la souche (0,9 x 0,6) ; la bande 1,2 m n\'apparaît que sous « Gabarit réglementaire »', async () => {
    if (!GABARIT) return { verdict: 'NON_PROUVE', texte_lu: null, note: `CALEPINAGE_GABARIT non fourni : ${SANS_REGLAGE}` }
    await page.locator('#rp9-obs-gabarit').waitFor({ state: 'attached', timeout: 10_000 }).catch(() => {})
    const etiquette = await lire('label[for="rp9-obs-gabarit"]')
    const options = await page.locator('#rp9-obs-gabarit option').allInnerTexts().catch(() => [])
    if (etiquette === null) return { verdict: 'NON_PROUVE', texte_lu: null, note: `sélecteur « Gabarit de votre société » absent : ${SANS_REGLAGE}` }
    const lu = `étiquette : ${etiquette} ; options : ${options.join(' | ')}`
    // Aucun gabarit de société dans la liste : le réglage manque, ce n'est pas un défaut du produit.
    if (!options.some((o) => /\d/.test(o))) return { verdict: 'NON_PROUVE', texte_lu: lu, note: SANS_REGLAGE }
    return toutesVraies([/0[,.]9/.test(options.join(' ')), !/1[,.]2|bande/i.test(options.join(' '))], lu)
  })

  // ---------- gestes locaux : poser la zone depuis le gabarit (ACAL1432) ----------
  await preuve('ACAL1432', 'pan actif tracé : « Poser une zone depuis ce gabarit » pose la bande de 1,2 m le long de l\'arête nord, avec libellé et source', async () => {
    if (!GABARIT) return { verdict: 'NON_PROUVE', texte_lu: null, note: `CALEPINAGE_GABARIT non fourni : ${SANS_REGLAGE}` }
    const bouton = page.locator('#rp9-zone-gabarit-poser')
    if (!(await bouton.isVisible().catch(() => false))) return { verdict: 'NON_PROUVE', texte_lu: null, note: `bouton #rp9-zone-gabarit-poser non visible : ${SANS_REGLAGE}` }
    if (await bouton.isDisabled()) return { verdict: 'NON_PROUVE', texte_lu: 'bouton grisé', note: `bouton grisé : ${SANS_REGLAGE}, ou pan non tracé` }
    const avant = (await lire('#rp9-status', { delai: 1_000 })) || ''
    await cliquer(bouton)
    // Attente d'ÉTAT : le message de statut change dès que la zone est posée (ou que le geste dit ce qui manque).
    await page.waitForFunction((v) => { const e = document.querySelector('#rp9-status'); return !!e && (e.textContent || '').trim() !== v }, avant.trim(), { timeout: 5_000 }).catch(() => {})
    const statut = await lire('#rp9-status', { delai: 3_000 })
    const r = juger(statut, /1[,.]2\s*m|bande|nord/i)
    return { ...r, note: 'sommets de la bande, libellé et source : à relever sur la capture ; rien n\'est enregistré' }
  })

  // ---------- schéma (ACAL1427) ----------
  // Panneau latéral d'Avancé : `mode=expert` est requis (sans lui, l'étape Guidé « Schéma » s'ouvre à la place).
  if (SCHEMA) await ouvrir(`/calepinage/${SCHEMA}?mode=expert&onglet=schema`)
  await preuve('ACAL1427', 'fiche incomplète, onglet Schéma dans le panneau latéral d\'Avancé : cinq étages lisibles à 12 px au moins, légende « Croquis de principe, sans valeur »', async () => {
    if (!SCHEMA) return absent('sans_onduleur')
    // Le croquis n'apparaît qu'après la lecture du schéma servi et seulement si la fiche a des champs manquants.
    await page.getByTestId('acal1028-croquis').waitFor({ timeout: 10_000 }).catch(() => {})
    const croquis = await lire(page.getByTestId('acal1028-croquis'))
    const legende = await lire(page.getByTestId('acal1028-legende'))
    const police = await policeMini(page, '[data-testid="acal1028-croquis"]')
    const boite = await mesurer(page, '[data-testid="acal1028-croquis"]')
    if (croquis === null) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'croquis acal1028-croquis non affiché : le dossier « sans_onduleur » n\'a pas de champ manquant servi, ou le panneau Schéma n\'est pas ouvert' }
    const lu = `${boite ? boite.texte : 'taille ?'} ; police mini ${police} px ; légende : ${legende}`
    return { ...toutesVraies([police !== null && police >= 12, /Croquis de principe, sans valeur/.test(legende || '')], lu), note: 'disposition en colonne et fidélité à Schema.dc.html : à juger sur la capture' }
  })
  await poserTheme(page, 'dark')
  await preuve('ACAL1427', 'même écran en thème sombre, à côté de Schema.dc.html', async () => {
    if (!SCHEMA) return absent('sans_onduleur')
    return aJuger(await lire(page.getByTestId('acal1028-croquis')))
  })
  await poserTheme(page, 'light')
})
