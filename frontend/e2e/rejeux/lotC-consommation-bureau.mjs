/**
 * Lot C — Consommation, charges ajoutées, batterie (Production et Batterie, Expert) en 1440 × 900, lecture seule.
 * Tâches : ACAL1603 (consommation = courbe + voiture, mêmes chiffres à l'écran et au rapport d'étude),
 *          ACAL1604 (« Heures sans import réseau » ≤ 8 760, heures défaillantes, heures écrêtées).
 *
 * Compte : le compte de revue de la copie de revue (celui qui possède les calepinages cités par le plan, ligne 1912).
 * Dossiers : CALEPINAGE_BATTERIE   (défaut 1997 : batterie Dyness 10 kWh, mode Secours, simulé)
 *            CALEPINAGE_VOITURE    (facultatif, sans défaut : un calepinage simulé dont la courbe de base est 33,4 kWh/j
 *                                   et qui porte une voiture électrique 30 km/j à 16 kWh/100 km ; sans lui, la preuve est NON_PROUVE)
 *            CALEPINAGE_HORS_RESEAU (facultatif, sans défaut : un calepinage hors réseau simulé, 2 jours d'autonomie)
 * État attendu de la société : ETAT_METEO=pluriannuel (puis annee_type au second lancer). Le script LIT l'état, ne le change jamais.
 * Aucune écriture, aucun brouillon. Le rapport d'étude est lu par `pdftotext` s'il est installé (sinon NON_PROUVE).
 */
import { rejeu, dossier } from './_commun.mjs'
import { RACINE, dossierFacultatif, lireResultat, nombre, jugerEtatMeteo, lirePdf, aplatir } from './lotC-outils.mjs'

const BATTERIE = dossier('CALEPINAGE_BATTERIE', 1997)
const VOITURE = dossierFacultatif('CALEPINAGE_VOITURE')
const HORS_RESEAU = dossierFacultatif('CALEPINAGE_HORS_RESEAU')

/** Les 12 valeurs mensuelles d'une forme servie inconnue (tableau de nombres, d'objets ou dictionnaire), sinon null. */
function valeursMois(brut) {
  const liste = Array.isArray(brut) ? brut : (brut && typeof brut === 'object' ? Object.values(brut) : null)
  if (!liste || liste.length !== 12) return null
  const valeurs = liste.map((e) => (typeof e === 'number' ? e : nombre(e?.heures_defaillantes) ?? nombre(e?.heures) ?? null))
  return valeurs.every((v) => v !== null) ? valeurs : null
}

await rejeu('lotC-consommation-bureau', { taille: 'bureau' }, async ({ page, preuve, lire, ouvrir, api }) => {
  const resB = await lireResultat(api, BATTERIE)
  await preuve('ACAL1673', `état de la météo de la société lu sur ${BATTERIE} (jamais changé par le script)`,
    async () => (resB ? jugerEtatMeteo(api, resB) : { verdict: 'NON_PROUVE', texte_lu: null, note: 'resultat/ illisible' }))

  // ---- ACAL1603 : consommation + voiture
  const resV = VOITURE ? await lireResultat(api, VOITURE) : null
  await preuve('ACAL1603', 'consommation.total_kwh ≈ 12 197,68 + 1 752 ; charge[0] ≈ 1 752 ; somme du profil mensuel = total', async () => {
    if (!VOITURE) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'CALEPINAGE_VOITURE non fourni (dossier : courbe 33,4 kWh/j + voiture 30 km/j, simulé)' }
    const conso = resV?.consommation
    const total = nombre(conso?.total_kwh)
    const charge = nombre(conso?.charges?.[0]?.kwh_an)
    const profil = Array.isArray(conso?.profil_mensuel) ? conso.profil_mensuel.map((m) => nombre(m.kwh)) : []
    const somme = profil.length === 12 && profil.every((v) => v !== null) ? profil.reduce((a, b) => a + b, 0) : null
    const lu = `total ${total} kWh ; charge[0] ${charge} kWh/an (${conso?.charges?.[0]?.libelle}) ; somme des ${profil.length} mois ${somme}`
    if (total === null || charge === null || somme === null) return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'consommation ou profil mensuel non servi' }
    const bon = Math.abs(total - 13949.68) / 13949.68 <= 0.01 && Math.abs(charge - 1752) <= 1 && Math.abs(somme - total) <= 1
    return { verdict: bon ? 'PASS' : 'FAIL', texte_lu: lu, note: 'valeurs du plan (12 197,68 + 1 752) ; le dossier de revue peut différer' }
  })
  if (VOITURE) await ouvrir(`/calepinage/${VOITURE}?onglet=production&mode=expert`)
  await preuve('ACAL1603', 'onglet Production : « Charges ajoutées : 1 752 kWh/an » = la valeur servie', async () => {
    if (!VOITURE) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'CALEPINAGE_VOITURE non fourni' }
    const texte = await lire(page.getByTestId('calx-charges-ajoutees'))
    const charge = nombre(resV?.consommation?.charges?.[0]?.kwh_an)
    if (texte === null || charge === null) return { verdict: 'NON_PROUVE', texte_lu: texte, note: 'bloc Charges ajoutées ou charge servie absent' }
    return { verdict: texte.replace(/\D/g, '').includes(String(Math.round(charge))) ? 'PASS' : 'FAIL', texte_lu: `${texte.slice(0, 300)} | servi ${charge}` }
  })
  await preuve('ACAL1603', 'rapport d’étude : « Consommation et hypothèses » imprime les mêmes chiffres', async () => {
    if (!VOITURE) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'CALEPINAGE_VOITURE non fourni' }
    const pdf = await lirePdf(page, `${RACINE}/${VOITURE}/rapport-etude.pdf/`)
    if (pdf.texte === null) return { verdict: 'NON_PROUVE', texte_lu: `PDF ${pdf.statut} ${pdf.type} ${pdf.taille} octets`, note: 'texte du PDF illisible ici (pdftotext absent) : à lire à la main' }
    const plat = aplatir(pdf.texte)
    const charge = nombre(resV?.consommation?.charges?.[0]?.kwh_an)
    const section = plat.includes('Consommation et hypothèses')
    const chiffre = charge !== null && plat.replace(/\s/g, '').includes(String(Math.round(charge)))
    return { verdict: section && chiffre ? 'PASS' : 'FAIL', texte_lu: `section « Consommation et hypothèses » ${section ? 'présente' : 'absente'} ; charge ${charge} ${chiffre ? 'retrouvée' : 'non retrouvée'} dans le texte (${pdf.pages} page(s))` }
  })

  // ---- ACAL1604 : batterie
  await ouvrir(`/calepinage/${BATTERIE}?onglet=batterie&mode=expert`)
  await preuve('ACAL1604', 'Batterie : « Heures sans import réseau » ≤ 8 760 à l’écran', async () => {
    const bloc = page.getByText('Heures sans import réseau').first().locator('xpath=ancestor::div[1]')
    const texte = await lire(bloc)
    const m = texte && texte.replace(/\u00a0|\u202f/g, ' ').match(/Heures sans import réseau\D*?(\d[\d ]*)/)
    if (!m) return { verdict: 'NON_PROUVE', texte_lu: texte, note: 'valeur non lue (repère incertain : parent du libellé de la tuile)' }
    const heures = Number(m[1].replace(/\s/g, ''))
    const servi = nombre(resB?.batterie?.total?.heures_sans_import)
    return { verdict: heures <= 8760 && (servi === null || Math.abs(servi - heures) <= 1) ? 'PASS' : 'FAIL', texte_lu: `${texte.slice(0, 200)} | lu ${heures} h ; servi ${servi} ; plan ≈ 7 465 h` }
  })
  await preuve('ACAL1604', 'API : heures sans import (batterie, autoconsommation) et heures écrêtées ≤ 8 760', async () => {
    const lots = {
      batterie_total: nombre(resB?.batterie?.total?.heures_sans_import),
      autoconsommation: nombre(resB?.autoconsommation?.heures_sans_import),
      heures_ecretees: nombre(resB?.autoconsommation?.plafond?.heures_ecretees),
    }
    const lu = JSON.stringify(lots)
    const lues = Object.values(lots).filter((v) => v !== null)
    if (lots.batterie_total === null) return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'heures_sans_import de la batterie non servies' }
    return { verdict: lues.every((v) => v >= 0 && v <= 8760) ? 'PASS' : 'FAIL', texte_lu: lu }
  })
  await preuve('ACAL1604', 'hors réseau : heures_defaillantes annuelles ≤ 8 760 et heures mensuelles ≤ 744', async () => {
    if (!HORS_RESEAU) return { verdict: 'NON_PROUVE', texte_lu: null, note: 'CALEPINAGE_HORS_RESEAU non fourni (calepinage hors réseau simulé, 2 jours d’autonomie)' }
    const r = await lireResultat(api, HORS_RESEAU)
    const annuel = nombre(r?.hors_reseau?.heures_defaillantes)
    const mois = valeursMois(r?.hors_reseau?.par_mois)
    const lu = `heures_defaillantes ${annuel} ; par_mois ${mois ? JSON.stringify(mois) : 'forme non reconnue'}`
    if (annuel === null || !mois) return { verdict: 'NON_PROUVE', texte_lu: lu, note: 'forme servie de par_mois non reconnue ou bloc hors_reseau absent' }
    return { verdict: annuel <= 8760 && mois.every((h) => h <= 744) ? 'PASS' : 'FAIL', texte_lu: lu }
  })
})
