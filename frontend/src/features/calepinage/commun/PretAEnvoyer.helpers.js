/* ACAL1193 — le rangement PAR ÉTAPE de « Prêt à envoyer ? » (maquettes `Documents.dc.html` et
   `Electrique.dc.html`). Le serveur sert une liste PLATE de contrôles (contrat
   `calepinage_pret_a_envoyer.json`, `codes_produits`) ; ce fichier dit seulement dans QUELLE étape
   de l'atelier chacun se règle — jamais un état, jamais un chiffre. */

import { premierOngletEtape } from '../atelier/parcoursGuide'
import { libelleEtat } from '../electrique/etatVerdict'
import { domaineDuMotif } from '../electrique/VerdictElectrique.helpers'
import { heureMaroc } from '../../../lib/dateLocale'

export const GROUPES = [
  { cle: 'toit', libelle: 'Toit' },
  { cle: 'panneaux', libelle: 'Panneaux' },
  { cle: 'electrique', libelle: 'Électrique' },
  { cle: 'resultats', libelle: 'Résultats' },
]
export const GROUPE_AUTRES = { cle: 'autres', libelle: 'Autres contrôles' }

export const ETAPE_DU_CODE = {
  visite_validee: 'toit',
  approbation_a_jour: 'toit',
  conception_perimee: 'toit',
  pentes_confirmees: 'toit',
  obstacle_hors_pan: 'toit',
  pans_superposes: 'toit',
  pans_vides: 'toit',
  kwc_coherent: 'panneaux',
  taille_sans_facture: 'panneaux',
  un_seul_chiffre: 'panneaux',
  verdict_electrique: 'electrique',
  materiel_designe: 'electrique',
  tension_froid: 'electrique',
  tension_chaud: 'electrique', // T4-U4-012 — jumeau du froid : « Tension des chaînes par forte chaleur »
  tension_demarrage: 'electrique', // D-ACAL-422 — sixième contrôle servi : « Tension de démarrage de l’onduleur »
  courant_entree: 'electrique', // R5C-N3 — le courant des panneaux face à l'entrée de l'onduleur (jumeau de la chaleur)
  orientation_mppt: 'electrique',
  ratio_dc_ac: 'electrique',
  chutes_tension: 'electrique',
  terre_protections: 'electrique',
  compatibilite_equipements: 'electrique',
  ecart_pvgis: 'resultats',
  simulation_fraiche: 'resultats',
  dossier_pieces: 'resultats',
  // R81 — ces trois points se règlent dans Résultats : le serveur les sert avec `cible.etape = 'resultats'`
  // (`services/pret_a_envoyer.py` : `_ombrage_chiffre`, `_devis_lie`, `_hypotheses_conso`) et le bouton de la
  // ligne dit « Régler dans Résultats ». Rangés sous « Panneaux », le rail disait « Panneaux : 1 à régler »
  // devant un bouton qui menait ailleurs.
  ombrage_chiffre: 'resultats',
  kwh_declare: 'resultats',
  hypotheses_conso: 'resultats',
}

/** La clé d'étape (`toit|panneaux|electrique|resultats|autres`) d'un contrôle servi : la table
    ci-dessus, sinon l'étape que NOMME sa cible servie, sinon « autres ». */
export function groupeDuControle(controle) {
  const parCode = ETAPE_DU_CODE[controle.code]
  if (parCode) return parCode
  const parCible = controle.cible?.etape
  return GROUPES.some((g) => g.cle === parCible) ? parCible : GROUPE_AUTRES.cle
}

/** « 9 contrôles sur 10 sont bons. » — seuls les contrôles qui portent un verdict (ok, à régler,
    bloquant) comptent ; une valeur `info` (sans seuil, sans verdict) n'est ni bonne ni mauvaise. */
export function phraseDesBons(bons, total) {
  const contr = (n) => `contrôle${n > 1 ? 's' : ''}`
  return `${bons} ${contr(bons)} sur ${total} ${bons > 1 ? 'sont bons' : 'est bon'}.`
}

/* Critique O (K1) — un contrôle servi « Non calculé : … » ou « Non évalué(e) : … » (état `info` :
   `pret_a_envoyer.py::_non_calcule`, `_sans_chaine`, `ratio_dc_ac`) n'a PAS été joué : rien ne dit qu'il est bon. */
const NON_JOUE = /^Non (calculée?s?|évaluée?s?)(?![\p{L}])/u
export const estNonJoue = (c) => c?.etat === 'info' && NON_JOUE.test(String(c?.valeur_texte ?? '').trim())

/* Lot 90 (B28) — sans aucun panneau, « Une seule orientation par entrée : Aucun point relevé » était compté « bon ». Le serveur
   dit lui-même que les chaînes n'existent pas : les trois contrôles de chaîne sont servis non joués. L'orientation des
   entrées, qui se lit sur ces chaînes, n'a alors pas été jouée non plus et reprend leur raison servie. */
const SUR_LES_CHAINES = ['tension_froid', 'tension_chaud', 'courant_entree']
export function sansDonneeNonJoues(controles) {
  const chaines = controles.filter((c) => SUR_LES_CHAINES.includes(c.code))
  if (chaines.length < SUR_LES_CHAINES.length || !chaines.every(estNonJoue)) return controles
  return controles.map((c) => (c.code === 'orientation_mppt' && c.etat === 'ok'
    ? { ...c, etat: 'info', valeur_texte: chaines[0].valeur_texte, cause: chaines[0].cause } : c))
}

/** LA formule de l'état de « Prêt à envoyer ? », lue par chaque carte (courte, par étape, simple) : d'abord les points
    à régler (bloquants + à régler, `nARegler` quand le serveur le sert), sinon les contrôles non joués ; « Prêt à envoyer »
    (ton `ok`) seulement quand il n'y a ni l'un ni l'autre. `mot` : le nom du point dans la carte. */
export function etatPret(controles, nARegler = null, mot = 'point') {
  const liste = Array.isArray(controles) ? controles : []
  const n = nARegler ?? liste.filter((c) => c.etat === 'a_regler' || c.etat === 'bloquant').length
  // Lot 93 (Q2) — UNE phrase : les bloquants sont PARMI les points à régler, le compte dit combien (« 4 points à régler, dont 1 bloquant »).
  const b = liste.filter((c) => c.etat === 'bloquant').length
  const dont = b === 0 ? '' : b === n ? (n > 1 ? ', tous bloquants' : ', bloquant') : `, dont ${b} bloquant${b > 1 ? 's' : ''}`
  if (n > 0) return { ton: 'a_regler', texte: `${n} ${mot}${n > 1 ? 's' : ''} à régler${dont}`, pret: false }
  const k = liste.filter(estNonJoue).length
  if (k > 0) {
    return { ton: 'non_calcule', texte: `${k} contrôle${k > 1 ? 's' : ''} non calculé${k > 1 ? 's' : ''}`, pret: false }
  }
  return { ton: 'ok', texte: 'Prêt à envoyer', pret: true }
}

/* H3 (tour 3) — lent n'est pas échoué : le délai dépassé du client (axios `ECONNABORTED`, 20 s) se dit
   à part d'un refus du serveur. */
export const MESSAGE_ECHEC = 'Le contrôle « Prêt à envoyer ? » n’a pas pu être lu.'
export const MESSAGE_LENT = 'Le contrôle prend plus de temps que prévu.'
export const estDelaiDepasse = (err) => err?.code === 'ECONNABORTED' || /timeout/i.test(String(err?.message ?? ''))
/** L'heure d'une lecture servie, « HH:MM » (l'heure du Maroc, celle des documents — P94-08). */
export const heureDe = (date) => heureMaroc(date)

/** H3 — l'ordre d'une liste : bloquant, à régler, bon, puis info ; STABLE à état égal. */
const RANG_LISTE = { bloquant: 0, a_regler: 1, ok: 2, info: 3 }
export function rangerControles(controles) {
  return controles
    .map((c, i) => [c, i])
    .sort(([a, i], [b, j]) => ((RANG_LISTE[a.etat] ?? 4) - (RANG_LISTE[b.etat] ?? 4)) || (i - j))
    .map(([c]) => c)
}

/* T4-U4-007 (moitié serveur, pli 4cb986f8d2) — « Dossier électrique » SERT ses points (`controles[].points[]` =
   {code, phrase, geste, cible}). Une phrase servie peut finir par une clé interne entre parenthèses
   (« … (terre.justification_continuite) ») : retirée avant affichage, jamais imprimée. */
const CLE_INTERNE_FINALE = /\s*\((?:[A-Za-z_][\w-]*\.)+[\w-]+\)(?=[.\s]*$)/

export const sansCleInterne = (phrase) => (typeof phrase === 'string' ? phrase.replace(CLE_INTERNE_FINALE, '').trim() : '')

/** Les points servis d'un contrôle (phrase nettoyée), `[]` quand le serveur n'en sert pas. */
export function pointsServis(controle) {
  return (Array.isArray(controle?.points) ? controle.points : [])
    .filter((p) => p && typeof p === 'object')
    .map((p) => ({ ...p, phrase: sansCleInterne(p.phrase) }))
    .filter((p) => p.phrase)
}

/* R6-N3 — « Dossier électrique — Bloquant : 2 » compte les POINTS DU DOSSIER (les motifs de son verdict), alors que
   « 6 points à régler », « N à régler » du rail et « Contrôles · 4 bons » comptent des CONTRÔLES (une ligne chacun) : la
   même formule « N points » désignait deux choses sur le même écran. Le mot « points du dossier » vit dans
   `electrique/etatVerdict.js` (source unique du libellé, lue par tous les écrans) ; le NOMBRE est celui du champ structuré
   `controle.points` (sa longueur), à défaut le chiffre du texte servi (« Bloquant : N »). */
const CHIFFRE_DU_TEXTE = /\d+/

/** Le nombre de points du dossier électrique d'un contrôle servi (0 si rien n'est lisible). */
export function nombreDePointsDuDossier(controle) {
  if (Array.isArray(controle?.points) && controle.points.length > 0) return controle.points.length
  return Number(String(controle?.valeur_texte ?? '').match(CHIFFRE_DU_TEXTE)?.[0] ?? 0)
}

/** La valeur affichée à droite du titre d'un contrôle : celle du serveur, sauf le décompte du dossier électrique bloquant. */
export function valeurAffichee(controle) {
  const texte = controle?.valeur_texte
  if (controle?.code !== 'verdict_electrique' || controle?.etat !== 'bloquant') return texte
  const n = nombreDePointsDuDossier(controle)
  return n > 0 ? libelleEtat('bloquant', n).libelle : texte
}

/* ACAL2154 — une ligne de chaîne « Non évaluée : chaînes non calculées » SANS cause nommée (ni matériel absent, ni fiche
   incomplète : rien à régler ailleurs) attend l'affectation des chaînes : la ligne invite à les affecter, au panneau qui le fait. */
const CODES_CHAINE = ['tension_froid', 'tension_chaud', 'courant_entree']
export const CIBLE_AFFECTATION = { etape: 'panneaux', onglet: 'affectation', champ: '' }
export const inviteAAffecter = (c) => (CODES_CHAINE.includes(c?.code) && c.etat === 'info' && !c.cause
  && /chaînes non calculées/i.test(c.valeur_texte || '') ? CIBLE_AFFECTATION : null)

/* Le schéma ne règle rien : le ratio panneaux / onduleur se règle au choix de l'onduleur. */
const CIBLE_ONDULEUR = { etape: 'electrique', onglet: 'materiel-electrique', champ: 'acal149-champ-onduleur_produit' }

/* Lot 90 (B36, ACAL865 clause 3) — « Dossier électrique · À compléter » sert une cible sans champ, à l'onglet du Verdict : « Régler »
   posait le curseur sur un titre. Un motif du raccordement réseau (le domaine que le Verdict nomme en lien) mène à la case
   qui lui manque ; motif sans case propre : la première du formulaire. */
const CASE_DU_RACCORDEMENT = {
  puissance_souscrite: 'puissance_souscrite_kva', regime_phases: 'phases', tension_nominale: 'tension_nominale_v',
  elevation_tension: 'limite_elevation_pct',
}
function caseDuRaccordement(controle) {
  const cite = pointsServis(controle).find((p) => domaineDuMotif(p.code).cle === 'raccordement' || /raccordement réseau/i.test(p.phrase))
  if (!cite && !/raccordement réseau/i.test(String(controle?.cause ?? ''))) return null
  return { etape: 'electrique', onglet: 'raccordement', champ: `calx244-champ-${CASE_DU_RACCORDEMENT[cite?.code] ?? 'puissance_souscrite_kva'}` }
}

/** La cible de « Régler » : celle du premier point servi quand il en porte une, sinon celle du contrôle. */
export function cibleDuReglage(controle) {
  const lue = pointsServis(controle).find((p) => p.cible?.onglet)?.cible ?? controle?.cible
  const auVerdict = lue?.onglet === 'verdict-electrique' && !lue.champ
  const servie = controle?.code === 'ratio_dc_ac' && lue?.onglet === 'schema' ? CIBLE_ONDULEUR
    : (auVerdict && caseDuRaccordement(controle)) || lue
  // N15-BOUTON — la facture servie sans onglet ni lead (la cible ne porte aucun id : pas de lien vers la fiche) : le geste
  // s'ouvre à l'étape Panneaux, au lieu d'un point sans bouton.
  const cible = servie?.champ === 'facture' && !servie.onglet && !servie.lead ? { etape: 'panneaux', onglet: '', champ: '' } : servie
  // ACAL864 (20/12) — une cible servie sans onglet (« Poser les panneaux ») ouvre son ÉTAPE : son premier onglet,
  // marqué `etapeSeule` (la coque montre alors l'écran de l'étape, jamais la feuille « Avancé »).
  return cible && !cible.onglet && cible.etape && !cible.champ ? { ...cible, onglet: premierOngletEtape(cible.etape), etapeSeule: true } : cible
}
