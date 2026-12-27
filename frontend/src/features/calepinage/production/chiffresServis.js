import { formatNumber } from '../../../lib/format'
import { estIncomplet } from './BandeauProvenanceProduction.helpers'

/* ============================================================================
   Lot 23 (rejeu R89) — LES LECTURES PARTAGÉES des chiffres servis par `GET resultat/`.
   L'étape Résultats de l'atelier et « Montrer au client » lisent ici, avec la MÊME
   fonction, l'état de la simulation : la vue client ne peut plus montrer un autre
   chiffre que l'atelier pour le même calepinage. Module pur, sans moteur du toit
   (la vue client charge le moteur à part, ACAL1353) : rien n'est calculé, tout est lu.
   ========================================================================== */

/* R104-3 — UNE vérité sur la fraîcheur, celle que le serveur sert : `production_nature`, la nature que la liste sert aussi
   (serveur : `services/fraicheur.py::nature_de_la_simulation`). Un verdict périmé (servi par l'une ou l'autre clé) l'emporte ;
   « non vérifiée » servie se dit même sans production (R104-3-P50 : P50 rangé sans empreinte) ; sinon,
   sans production simulée (`simule`), aucune nature. `simule` + `simulation_perimee` ne servent que de repli, pour un serveur
   qui ne sert pas encore la clé. */
export function natureSimulation(resultat) {
  const servie = resultat?.production_nature
  if (resultat?.simulation_perimee === true || servie === 'simulation_perimee') return 'simulation_perimee'
  if (servie === 'simulation_non_verifiee') return servie
  if (resultat?.simule !== true) return null
  if (servie !== undefined) return servie
  return resultat.simulation_perimee === false ? 'simulation_a_jour' : 'simulation_non_verifiee'
}
export const simulationAJour = (resultat) => natureSimulation(resultat) === 'simulation_a_jour'

/**
 * L'état de la simulation servie : `simule` (simulée ET non périmée), `incomplet` (borne haute : des pertes non
 * comptées), `complet` (simulée, à jour, complète, P50 servi) — LA « Simulation à jour » dont l'étape Résultats
 * montre le P50 sous « Production la première année » (D-ACAL-86 : le chiffre le plus réaliste).
 */
export function etatSimulation(resultat) {
  const nature = natureSimulation(resultat)
  const simule = nature !== null && nature !== 'simulation_perimee' && resultat?.simule !== false
  const total = resultat?.production?.total
  const incomplet = simule && estIncomplet(total)
  const complet = simule && !incomplet && typeof total?.p50_kwh === 'number'
  return { simule, incomplet, complet }
}

/** Lot 69 (P95-12) — des panneaux câblés manquent à la simulation : la phrase SERVIE dans `avertissements`, celle que la note
    de calcul et le rapport impriment (serveur : `agregation_electrique.py::simulation_partielle`). Un écran qui la reçoit dit
    « Simulation partielle », jamais « Simulation à jour ». */
export const simulationPartielle = (resultat) => Array.isArray(resultat?.avertissements)
  && resultat.avertissements.some((t) => typeof t === 'string' && /câblés? mais absents? de la simulation/.test(t))

/** Ce que la barre de l'atelier dit de la simulation, `null` quand elle n'est pas à jour (R104-3 : même verdict que l'étape). */
export const mentionSimulation = (resultat) => (simulationAJour(resultat)
  ? `Simulation ${simulationPartielle(resultat) ? 'partielle' : 'à jour'}` : null)

/**
 * Rejeu 24 — la simulation sert 0 kWh pour une pose qui a des panneaux (cascade : chaque heure hors de la plage de
 * l'onduleur, `etapes/mppt.py::_examiner`). Ce 0 n'est pas un chiffre à montrer : l'écran dit la raison en clair.
 * Seule une pose SANS panneau (`pose.total_modules === 0`) garde un 0 légitime.
 */
export function productionNulleAvecPanneaux(resultat) {
  const p50 = resultat?.production?.total?.p50_kwh
  return typeof p50 === 'number' && p50 <= 0 && resultat?.pose?.total_modules !== 0
}

/** La raison dite à la place du 0 (jamais un nom de champ ni un code, D-ACAL-228). */
export const MOTIF_PRODUCTION_NULLE = 'Aucune production trouvée : le raccordement des panneaux à l’onduleur est à '
  + 'corriger à l’étape Électrique, puis la simulation à relancer.'

/* R104-3 — le motif suit le verdict (`simulationAJour`). Le motif rangé par le
   calcul quand la consommation manque finit par « …, ou relancez la simulation si elle l'est déjà » : vrai seulement tant que
   la simulation n'est PAS dite à jour (une consommation saisie depuis la périme, `simulation.py::conso_changee`). Servie à
   jour, l'écran ne redemande pas de la relancer à côté de « Simulation à jour » : la proposition conditionnelle est retirée,
   le reste du motif est gardé mot pour mot. Aucun autre motif n'est touché. */
const RELANCE_SI_DEJA_SAISIE = /,?\s*ou relancez la simulation si elle l[’']est déjà/i
export function motifSelonLeVerdict(motif, resultat) {
  if (typeof motif !== 'string' || !motif) return ''
  return simulationAJour(resultat) ? motif.replace(RELANCE_SI_DEJA_SAISIE, '') : motif
}

/* R104-4 / R104-6 — la part couverte, l'autoconsommation et le surplus ne sont pas servis : POURQUOI, et QUEL CHAMP les
   débloque. Le serveur les dit (`consommation_a_renseigner` {raison, champ, cible}, `suppositions.py`) : ils sont LUS tels quels.
   REPLI, pour un serveur qui ne sert pas encore la clé, et pour lui seul — déduit ici : le bloc `autoconsommation` absent ⇒ la simulation ne les sert pas ; son motif servi sinon (suivant
   le verdict, R104-3) ; `consommation` nul ⇒ la simulation n'a eu aucun profil de consommation, et le champ qui le donne est
   la facture (ou les kWh) de la fiche du lead (`consommation.py::champ_facture_du_lead`) — lien seulement si le lead est connu. */
export const MOTIF_AUTOCONSOMMATION_NON_SERVIE = 'Part couverte, autoconsommation et surplus non servis par cette simulation.'
export function raisonPartAbsente(resultat) {
  if (resultat?.consommation_a_renseigner?.raison) return resultat.consommation_a_renseigner.raison
  // Relecture R104-6 — la vraie cause d'abord : périmée, ou jamais lancée ; « non servis par cette simulation » sinon.
  if (!resultat?.autoconsommation && resultat?.simulation_perimee === true) return 'La simulation n’est plus à jour pour cette pose : relancez-la.'
  if (!resultat?.autoconsommation && resultat?.simule === false) return 'La simulation n’a pas encore été lancée.'
  if (!resultat?.autoconsommation) return MOTIF_AUTOCONSOMMATION_NON_SERVIE
  return motifSelonLeVerdict(resultat.autoconsommation.motif_absence, resultat) || 'Aucune consommation connue.'
}
/** `{ texte, libelle, cible }` lus de la clé servie (l'appelant fait le lien : `lienManque`), `{ texte, libelle, lien }` du repli. */
export function champDeLaConsommation(resultat, leadId = null) {
  const servie = resultat?.consommation_a_renseigner
  if (servie) {
    return servie.champ ? { texte: `À renseigner pour la part couverte, l’autoconsommation et le surplus — ${servie.champ}.`,
      cible: servie.cible ?? null, lien: null, libelle: servie.cible ? 'Ouvrir la fiche du lead' : null } : null
  }
  if (!resultat?.autoconsommation || partServie(resultat.autoconsommation) != null || resultat.consommation) return null
  const pour = 'Pour la part couverte, l’autoconsommation et le surplus, renseignez'
  return leadId != null && leadId !== ''
    ? { texte: `${pour} la facture mensuelle (ou la consommation en kWh) sur la fiche du lead.`,
      lien: `/crm/leads/${encodeURIComponent(leadId)}?champ=facture_hiver`, libelle: 'Ouvrir la fiche du lead' }
    : { texte: `${pour} la consommation du site : facture ou kWh par mois sur la fiche du lead, ou « Affiner ma consommation » à l’étape Panneaux, en mode Expert.`, lien: null, libelle: null }
}

/** R104-11 — la batterie que le devis du dossier vend et que la simulation ne compte pas : UNE phrase et son geste, ou `null`.
    `batterie_du_devis` (devis lié ou reçu du lead, consommation connue ou non) l'emporte ; `batterie_du_devis_non_simulee`
    (servie avec la seule part couverte) n'est que le repli d'un serveur d'avant : jamais les deux à l'écran. */
export function batterieDuDevis(resultat) {
  const servie = resultat?.batterie_du_devis ?? resultat?.batterie_du_devis_non_simulee
  return servie?.phrase ? [servie.phrase, servie.geste].filter(Boolean).join(' ') : null
}

/* ---------------------------------------------------------------------------
   LA PART DE LA CONSOMMATION — les trois lectures de l'atelier, une seule fois.
   --------------------------------------------------------------------------- */

/** La part servie par la simulation (0..1), celle de la tuile « De la consommation » de l'étape Résultats ; `null` quand elle
    n'est pas servie (l'atelier y dit « — » et le motif). Lot 90 — kWh autoconsommés ÷ kWh consommés de la pose simulée
    (`autoconsommation.part_consommation`, servie quand `taux_couverture` est le taux de la CONCEPTION, un autre calcul que les
    énergies affichées à côté) ; sans elle, `taux_couverture` est déjà cette part. */
export function partServie(autoconsommation) {
  const part = autoconsommation?.part_consommation
  const taux = typeof part === 'number' ? part : autoconsommation?.taux_couverture
  return typeof taux === 'number' && Number.isFinite(taux) ? taux : null
}

/** R77 — la simulation sert la part de la consommation « non calculée » : `taux_couverture` absent ET un motif servi. */
export const partNonCalculee = (autoconsommation) => !!autoconsommation && !Number.isFinite(autoconsommation.taux_couverture)
  && typeof autoconsommation.motif_absence === 'string' && autoconsommation.motif_absence.trim() !== ''

/** T4-X7-002 + R77 — la part de la CONCEPTION se dit-elle à côté de cette pose ? Non quand la simulation a trouvé un écart
    réel (`taux_source: 'autre_installation'`) ou sert la part « non calculée » (l'étape Panneaux la tait alors). Lue par
    `PuceResume` seulement : la part des cartes est servie à leur taille, `omis` dans ces deux cas (relecture p2, B5). */
export const partDeLaConceptionDite = (resultat) => resultat?.autoconsommation?.taux_source !== 'autre_installation'
  && !partNonCalculee(resultat?.autoconsommation)

/** T4-X7-013 — la taille de la conception : celle servie AVEC la production (`conception.puissance_kwc` de
    `GET resultat/`), sinon `chiffrage.kwc` servi du design-context ; `null` inconnue. */
export function kwcDeLaConception(chiffrage, bloc = null) {
  if (typeof bloc?.puissance_kwc === 'number') return bloc.puissance_kwc
  const kwc = chiffrage?.kwc
  return kwc?.etat === 'servi' && typeof kwc.valeur === 'number' ? kwc.valeur : null
}

/** T4-X9-008 — la part servie est celle d'une AUTRE taille que la pose : la conception servie avec le résultat a une
    taille connue différente de `pose.kwc` (l'étape Résultats dit alors la phrase des deux tailles, aucun chiffre). Jamais
    quand la simulation a publié les taux de la pose elle-même (`autre_installation`). `tailleDifferente` : LE prédicat de
    l'atelier (`@roofpro/tailleConception`), passé par l'appelant (la vue client le charge à part, ACAL1353). */
export function partDAutreTaille(resultat, chiffrage, tailleDifferente) {
  if (resultat?.autoconsommation?.taux_source === 'autre_installation' || !resultat?.conception) return false
  const kwc = kwcDeLaConception(chiffrage, resultat.conception)
  return kwc != null && tailleDifferente(kwc, resultat?.pose?.kwc)
}

/** ACAL1602 / ACAL1912 (revue lot 6, ACAL1623) — des panneaux posés mais raccordés à aucun onduleur : la phrase SERVIE sur
    sa clé `panneaux_non_raccordes` et la phrase « Production comptée sur N des M panneaux posés » (celle de la synthèse du
    rapport, `libelles_document.py::syn_production_comptee`) — jamais « 15 panneaux » à côté d'un P50 calculé sur 14.
    `null` sans la clé servie ou quand `production.hors_chaine.modules` n'est pas un nombre > 0 ; `comptee` est `null` sans
    `pose.total_modules` lisible. Rien n'est calculé : `posés − hors chaîne`. Lue par l'étape Résultats et « Montrer au client ». */
export function productionComptee(resultat, { locale } = {}) {
  const horsChaine = resultat?.production?.hors_chaine?.modules
  const phrase = resultat?.panneaux_non_raccordes?.phrase
  if (!(typeof horsChaine === 'number' && horsChaine > 0) || typeof phrase !== 'string' || !phrase) return null
  const poses = resultat?.pose?.total_modules
  const kwcPose = resultat?.pose?.kwc
  const kwcCompte = resultat?.production?.total?.kwc
  const comptes = typeof poses === 'number' ? poses - horsChaine : null
  const nombre = (n, decimals) => formatNumber(n, { decimals, locale })
  const kwc = typeof kwcPose === 'number' && typeof kwcCompte === 'number'
    ? ` (${nombre(kwcCompte, 2)} kWc sur ${nombre(kwcPose, 2)} kWc)` : ''
  const comptee = comptes !== null && comptes >= 0
    ? `Production comptée sur ${nombre(comptes, 0)} des ${nombre(poses, 0)} ${poses === 1 ? 'panneau posé' : 'panneaux posés'}${kwc}.` : null
  return { phrase, comptee }
}
