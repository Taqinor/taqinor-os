// ENF22 — helpers extraits de BandeauProvenanceProduction.jsx (react-refresh/only-export-components) : le fichier composant n'exporte plus que des composants.
import { formatNumber } from '../../../lib/format'
import { LIBELLES_REGLAGES, LIBELLES_SANS_SOURCE, libelleReglage, nombreAvecUnite, valeurLisible } from '../reglages/profilDepart'
import { SPECS_TABLES } from '../reglages/tablesReglages'

/* ============================================================================
   ACAL52 — LA BORNE HAUTE ET LES RÉGLAGES UTILISÉS, DITS SUR L'ÉCRAN.
   ----------------------------------------------------------------------------
   `production.total.complete === false` (ACAL49) veut dire que des postes de
   perte du socle n'ont pas été renseignés : le P50 servi est une BORNE HAUTE.
   Le bandeau reprend la mention SERVIE, la liste `socle_manquant` et le lien
   vers les réglages ; PR / P75 / P90 / P95 s'affichent « — non publié » (motif
   en infobulle), jamais un nombre. Rien n'est recalculé ici : la complétude est
   celle du serveur. `complete === true` : ni bandeau ni masquage.
   ========================================================================== */

/** T4-X2-002 — LA phrase d'une simulation périmée (le document enregistré a changé depuis le calcul : le serveur ne
    publie plus sa production, `simulation_perimee`). Le chiffre simulé n'est plus montré : c'est DIT, jamais remplacé
    en silence par l'estimation de l'atelier. */
export const SIMULATION_A_REFAIRE = 'Simulation à refaire : le toit ou un réglage de votre société a changé depuis le dernier calcul.'

/** Une simulation existe mais elle est périmée. R74-O5 — `simulation_perimee` seul le dit : le serveur sert alors
    `simule: false` (contrat `calepinage_resultat.json`, `exemple_perime` : `simule` n'est vrai que si un P50 est publié),
    et exiger `simule === true` taisait la phrase dans le cas même qu'elle décrit. */
export const simulationARefaire = (resultat) => resultat?.simulation_perimee === true

/* Lot 52 (point 6) — la phrase DATÉE de péremption (`PanneauProduction::BandeauPerime`, « … depuis le calcul du … », avec le
   bouton de relance) et la ligne NON datée du bandeau de provenance (Expert, en tête de l'inspecteur) disaient la même chose
   sur le même écran. Tant que la phrase datée est montée pour un calepinage, la ligne non datée se tait ; sur les autres
   onglets (rien de daté à l'écran), elle reste. Compteur par calepinage, comme `AnnonceDuDevis` (ACAL995). */
const peremptionsDatees = new Map()
const abonnesPeremption = new Set()
const cleCalepinage = (id) => String(id)
export const abonnerPeremptionDatee = (rappel) => { abonnesPeremption.add(rappel); return () => abonnesPeremption.delete(rappel) }
export const peremptionDateeMontee = (id) => (peremptionsDatees.get(cleCalepinage(id)) || 0) > 0
export function inscrirePeremptionDatee(id) {
  if (id === null || id === undefined) return undefined
  const cle = cleCalepinage(id)
  peremptionsDatees.set(cle, (peremptionsDatees.get(cle) || 0) + 1)
  abonnesPeremption.forEach((rappel) => rappel())
  return () => {
    peremptionsDatees.set(cle, (peremptionsDatees.get(cle) || 1) - 1)
    abonnesPeremption.forEach((rappel) => rappel())
  }
}

/** Reprise lot 22 — la période d'un fichier météo DÉPOSÉ de moins de douze mois, servie par `GET resultat/`
    (`periode_meteo`, absente sur douze mois) : `message` est LA phrase du serveur (mois manquants, geste), la même que
    le refus du devis. `perimee` : le résultat rangé comme une année se recalcule à la relance. */
export const periodeMeteo = (resultat) => (resultat?.periode_meteo?.message ? resultat.periode_meteo : null)

/** La phrase d'une simulation à refaire : la VRAIE cause servie quand c'est la période du fichier météo (ni le toit ni
    un réglage n'a changé), sinon {@link SIMULATION_A_REFAIRE}. */
export const phraseSimulationARefaire = (resultat) => {
  const periode = periodeMeteo(resultat)
  return periode?.perimee ? periode.message : SIMULATION_A_REFAIRE
}

/** Résultat simulé mais incomplet : le P50 existe, le socle de pertes non. */
export function estIncomplet(total) {
  return Boolean(total) && total.complete === false
    && total.p50_kwh !== null && total.p50_kwh !== undefined
}

/* ============================================================================
   ACAL1654 (R44) — « RÉGLAGES UTILISÉS » ET TABLEAU σ, EN MOTS DE L'ÉCRAN DES RÉGLAGES.
   ----------------------------------------------------------------------------
   Le serveur sert `simulation.reglages_utilises` = `{clé: {valeur, source, reference}}` et le code de source TEL QUEL
   (« texte », « societe ») : l'écran le nomme. Le NOM d'un réglage est celui de l'écran des réglages (les mots du
   Démarrage rapide, puis le libellé du registre servi `GET parametres/` → `registre`, puis la table des réglages sans
   source) ; la source passe par `libelleSource` (LA table de l'écran) ; une valeur se lit avec son unité, un objet
   champ par champ. Aucune clé technique, aucun JSON brut.
   ========================================================================== */
const PREFIXE_ELECTRIQUE = 'electrique_societe.'
const sansPrefixe = (cle) => (String(cle).startsWith(PREFIXE_ELECTRIQUE) ? String(cle).slice(PREFIXE_ELECTRIQUE.length) : String(cle))

/** La ligne du registre servi qui décrit la clé figée (`electrique_societe.x` → section `electrique_societe`) ; `null` sinon. */
export function ligneDuRegistre(cle, registre) {
  const section = String(cle).startsWith(PREFIXE_ELECTRIQUE) ? 'electrique_societe' : 'simulation'
  const liste = registre?.[section]
  return Array.isArray(liste) ? liste.find((r) => r?.cle === sansPrefixe(cle)) || null : null
}

/** Le nom du réglage : jamais sa clé. « Autre réglage » quand aucune table ne le nomme. */
export function nomDuReglage(cle, registre) {
  const nue = sansPrefixe(cle)
  if (LIBELLES_REGLAGES[nue]) return libelleReglage(nue).nom
  const ligne = ligneDuRegistre(cle, registre)
  if (typeof ligne?.libelle === 'string' && ligne.libelle) return ligne.libelle
  return LIBELLES_SANS_SOURCE[nue] || 'Autre réglage'
}

const NOMBRE = (n) => formatNumber(n, { maxDecimals: 3 })
const estNombre = (v) => typeof v === 'number' && Number.isFinite(v)

/** Une famille d'une table (« hjt » → « Cellules HJT ») ; une famille inconnue se dit « Autre ». */
const nomFamille = (cle, famille) => SPECS_TABLES[cle]?.familles?.[famille] || 'Autre'

/** Une ligne d'une table par famille : `{pct}` (perte), `{uc_w_m2k, uv_w_m3sk}` (échange thermique) ; sinon `null`. */
function champsDeFamille(entree) {
  if (!entree || typeof entree !== 'object') return null
  if (estNombre(entree.pct)) return `${NOMBRE(entree.pct)} %`
  const morceaux = []
  if (estNombre(entree.uc_w_m2k)) morceaux.push(`Uc ${NOMBRE(entree.uc_w_m2k)} W/m²K`)
  if (estNombre(entree.uv_w_m3sk)) morceaux.push(`Uv ${NOMBRE(entree.uv_w_m3sk)} W·s/m³K`)
  return morceaux.length ? morceaux.join(', ') : null
}

/** La valeur figée d'un réglage, lisible : un nombre avec son unité, un mot de liste dit en français, une fenêtre
    « de 2005 à 2023 », une table famille par famille. Jamais du JSON. `ligne` = la ligne du registre servi (unité, mots
    de la liste), absente tant qu'il n'est pas lu : la valeur se lit alors sans unité, jamais fausse. */
export function valeurDuReglage(cle, valeur, ligne) {
  const unite = typeof ligne?.unite === 'string' ? ligne.unite : ''
  if (valeur === null || valeur === undefined || valeur === '') return '—'
  if (typeof valeur === 'boolean') return valeur ? 'Oui' : 'Non'
  if (estNombre(valeur)) return nombreAvecUnite(valeur, unite)
  if (typeof valeur === 'string') return ligne?.libelles?.[valeur] || valeurLisible(valeur, unite)
  if (Array.isArray(valeur)) {
    const nombres = valeur.filter(estNombre)
    if (nombres.length !== valeur.length) return 'Plusieurs valeurs'
    if (cle === 'fenetre_annees' && nombres.length === 2) return `de ${nombres[0]} à ${nombres[1]}`
    const suite = nombres.map(NOMBRE).join(' · ')
    return unite ? `${suite} ${unite}` : suite
  }
  if (typeof valeur === 'object') {
    const lignes = Object.entries(valeur)
      .map(([famille, entree]) => [famille, champsDeFamille(entree)])
      .filter(([, texte]) => texte)
      .map(([famille, texte]) => `${nomFamille(cle, famille)} : ${texte}`)
    return lignes.length ? lignes.join(' · ') : 'Plusieurs valeurs'
  }
  return '—'
}

/* Les composantes de l'incertitude (σ) servies par leur nom technique (`incertitude.composantes[].nom`), dites en
   mots. Même vocabulaire que `LigneSurLaDuree.helpers.js::LIBELLE_COMPOSANTE` (fichier d'une autre lane, non exporté :
   à fusionner en un seul export). Une composante inconnue s'écrit « Autre composante », jamais son nom technique. */
const NOMS_COMPOSANTES = {
  variabilite_interannuelle: 'Variabilité météo d’une année à l’autre',
  modele_simulation: 'Modèle de simulation',
  biais_long_terme: 'Biais à long terme de la source météo',
  incertitude_fiche: 'Incertitude de la fiche du module',
}
export const nomDeComposante = (nom) => NOMS_COMPOSANTES[nom] || 'Autre composante'

/** R104-13 — LE devis que le client a reçu, tel que `GET resultat/` le sert (`conception.devis_envoye`, à défaut
    `production_devis` : le devis lié reçu, sinon le dernier devis envoyé ou accepté du lead). UNE lecture pour la ligne de
    l'annonce : quand l'étape cite ce devis, la ligne ne dit jamais « aucun devis lié », elle le nomme. `null` sans devis reçu. */
export function devisRecuServi(data, conception = data?.conception) {
  const recu = conception?.devis_envoye ?? data?.production_devis ?? null
  return recu && typeof recu.reference === 'string' && recu.reference ? recu : null
}

/** ACAL2015 / D-ACAL-275 — ce que lit « Le devis annonce » : le devis ENVOYÉ, jamais un brouillon. Quand le devis LIÉ n'est
    pas envoyé (une révision plus récente s'est rattachée au calepinage), la ligne lit le devis envoyé servi (`devis_envoye`
    de la conception, sinon `production_devis`) : son chiffre, sa référence, aucun écart (aucun n'est servi pour lui). Sinon
    le devis lié tel que servi (`ecart_devis`). Rien à dire : `null`.
    ACAL2015b — UNE seule lecture pour l'étape Résultats et pour la ligne « Devis » de la colonne « Avancé ». */
export function devisQuiAnnonce(data) {
  const ecart = data?.ecart_devis
  const envoye = data?.conception?.devis_envoye ?? data?.production_devis
  if (ecart?.recu === false || data?.conception?.devis_lie?.statut === 'brouillon') {
    return typeof envoye?.production_annuelle_kwh === 'number' && envoye.devis !== ecart?.devis
      ? { reference: envoye.reference, kwh: envoye.production_annuelle_kwh, pct: null, autreQueLie: true } : null
  }
  return typeof ecart?.production_devis_kwh === 'number'
    ? { reference: ecart.reference, kwh: ecart.production_devis_kwh, pct: ecart.ecart_pct, autreQueLie: false } : null
}
