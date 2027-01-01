import { useCallback, useContext, useEffect, useEffectEvent, useId, useRef, useState, useSyncExternalStore } from 'react'
import { ReactReduxContext } from 'react-redux'
import { Link, useNavigate } from 'react-router-dom'
import { RefreshCw } from 'lucide-react'
import CarteDevisCree from './CarteDevisCree'
import { destinationManque, lienEtape, lienManque } from './production/lienManque'
import { domaineDuMotif } from './electrique/VerdictElectrique.helpers'
import ApercuMaterielDevis from './commun/ApercuMaterielDevis'
import EcartsDevis from './commun/EcartsDevis'
import { ID_QUESTION_MATERIEL } from './commun/ecartsDevis'
import { RefusReplie } from './commun/GroupesPretAEnvoyer'
import { BoutonMarine, Icone } from './atelier/coque/primitives'
import { PORTEE_ELECTRIQUE, PORTEE_TOUTES_ETAPES, avecPortee, libelleEtat } from './electrique/etatVerdict'
import {
  useAReglerPret, useEtatLecturePret, useLecturePretInitiale, usePhraseUnSeulChiffre, useRienAResynchroniser,
  usePointsBloquantLeDevis,
} from './commun/lecturePretAEnvoyer'
import { ETAPES, etapeDeOnglet, totalARegler } from './atelier/parcoursGuide'
import { useRefusPublie } from './production/refusPublie'
import calepinageApi from '../../api/calepinageApi'
import { direSansReponse, genererSansDoublon, relireApresEcriture } from './delaiReseau'
import {
  DELAI_CREATION_VERSION_MS, libelleBoutonVersion, libelleCreationVersion, relireCreationVersion, versionCreeeRelue,
} from './useVersion2AConfirmer'
import { formatMAD, formatNumber } from '../../lib/format'
import { toastSuccess, toastWarning } from '../../lib/toast'
import { annoncerSuccesDevis, phraseSuccesDevis } from './commun/succesDevis'
import { avecPasseOutre, estRefusFranchissable } from '../../lib/passeOutre'
import { reviserDepuisAtelier } from './atelier/gardeSortie'
import {
  libelleChamp, MESSAGE_DEROGATION_RESERVEE, MESSAGE_MOTIF_OBLIGATOIRE,
  bloquageElectrique, refusConnuDuDetail, refusServeur, texteBloquant,
} from './refusDevis'
import usePeutGenererDevis from './usePeutGenererDevis'
import { amenerDansLaVue } from './atelier/ouvrirChamp'
import { poseModifiee, usePoseModifiee, useSimulationPerimee } from './atelier/simulationFraiche'
import useEstDirecteurSansStore from './useEstDirecteurSansStore'
import {
  abonnerIssuesDevis, afficherCadreTaille, annoncerDevisGenere, cleIssueDevis, epoqueIssuesDevis, lireIssueDevis,
  cleVerrouDevis, poserIssueDevis,
} from './atelier/contexteAtelier'
import { compte } from '@roofpro/accord'

/* R52 reprise — « Régler » d'un bloquant du refus ouvre l'onglet où il se RÈGLE, lu dans la table des domaines du
   verdict (`VerdictElectrique.helpers.js::DOMAINES`) : un contrôle de chaînes (`CH_*`, affectation imposée refusée)
   se règle dans « Affectation des chaînes » (étape Panneaux). Les autres domaines nomment l'onglet où le contrôle se
   LIT, pas toujours celui où il se règle (la terre se lit au cheminement, sa justification se coche aux décisions) :
   ils gardent l'étape Électrique, dont le verdict range chaque motif et mène à son onglet. R45-8 / ACAL2132 — un
   bloquant qui SERT sa cible (la terre : la case de justification, `terre.py::CIBLES_DES_MOTIFS`) mène à son champ,
   par LA destination des manques (`destinationManque` : onglet + `?champ=`, que `useOuvrirChamp` focalise). */
const DOMAINES_REGLES_A_LEUR_ONGLET = ['chaines']

/* Lot 69 (devis-bloque) — un point BLOQUANT de l'étape Électrique vient du verdict électrique publiable : son refus est
   toujours offert à la dérogation (`services/devis.py::_garde_electrique`, `derogation_possible: True`), réservée au porteur
   de `calepinage_approuver` (« approbateur », mot de MESSAGE_DEROGATION_RESERVEE). Les autres bloquants n'en ont pas. */
const ETAPE_DEROGEABLE = 'electrique'
const etapeDuPoint = (p) => ETAPES.find((e) => e.cle === (p?.cible?.etape || etapeDeOnglet(p?.cible?.onglet)))?.libelle ?? null

/** L94 (V3) — l'écran qui modifie le devis, sur la ligne que le refus NOMME (« La quantité de « X » … ») ; non nommée : l'écran seul. */
function lienQuantite(devisId, detail) {
  const ligne = /quantité de «\s*(.+?)\s*»/i.exec(detail ?? '')?.[1]
  return `/ventes/devis/nouveau?edit=${devisId}${ligne ? `&ligne=${encodeURIComponent(ligne)}` : ''}`
}

function destinationRegler(calepinageId, b) {
  if (b?.cible?.onglet) return destinationManque(calepinageId, b)
  const domaine = domaineDuMotif(b?.code)
  return DOMAINES_REGLES_A_LEUR_ONGLET.includes(domaine.cle)
    ? { to: lienManque(calepinageId, { onglet: domaine.onglet }) }
    : { to: lienEtape(calepinageId, 'electrique'), state: { etapeChoisie: true } }
}

/* ============================================================================
   CAL38 — LA SORTIE VERS LE DEVIS d'un calepinage, et elle n'existait nulle
   part.
   ----------------------------------------------------------------------------
   DÉCISION FONDATEUR D3 : un calepinage SANS devis est de première classe. Il
   lui faut donc une sortie EXPLICITE — sans elle, une conception dessinée dans
   le module autonome n'a aucun moyen de devenir un chiffrage, et l'écran est
   une impasse.

   DEUX GESTES, JAMAIS DEUX BOUTONS EN MÊME TEMPS :
   * aucun devis lié  → « Générer le devis » (CAL24, `generer-devis`) ;
   * un devis lié     → « Resynchroniser le devis » (CAL25, `sync-devis`).
   C'est l'état SERVEUR (`calepinage.devis` de l'agrégat de détail) qui tranche,
   jamais une supposition d'écran.

   AUCUN TEXTE DE REFUS N'EST FABRIQUÉ ICI. Le pré-vol de composition (422) et
   le conflit « devis figé » (409 : accepté, refusé, expiré ou remplacé ; un
   devis envoyé : la mise à jour crée une version 2) portent déjà leur phrase FRANÇAISE,
   écrite par le serveur ventes et propagée MOT POUR MOT par
   `services/devis.py::_refus_devis`. La réécrire côté client, c'est apprendre
   deux règles différentes à l'utilisateur pour un seul comportement. Le seul
   texte que ce fichier écrit lui-même est celui des cas où le serveur n'a RIEN
   dit (panne réseau) — et il le dit.

   L'ERREUR NOMME SON CHAMP (règle fondateur 08/09) : le refus serveur est une
   paire `{champ: message}` ; le bandeau NOMME le champ en français et le
   message s'affiche dessous, tel quel. Jamais un « non enregistré » générique.
   ========================================================================== */

/* Lot 2 critique #23 / #29 — le décodeur des refus (libellés de champ,
   refus électrique 422, refus serveur) est PARTAGÉ avec la route devis
   (`refusDevis.js`) : une seule lecture des refus du pont devis. */
export { MESSAGE_DEROGATION_RESERVEE, MESSAGE_MOTIF_OBLIGATOIRE } from './refusDevis'

/* Le dossier « À compléter » d'un succès : les manquantes, sans rien bloquer.
   ACAL935 — lit `electrique.etat` (ACAL934) ; un serveur qui ne le sert pas
   encore garde la lecture `verdict: 'indetermine'`. */
function manquantesElectriques(data) {
  const electrique = data?.electrique
  const aCompleter = electrique?.etat
    ? electrique.etat === 'a_completer'
    : electrique?.verdict === 'indetermine'
  if (!aCompleter) return []
  return (Array.isArray(electrique.manquantes) ? electrique.manquantes : [])
    .filter((m) => typeof m === 'string' && m.trim()).map((m) => m.trim())
}

/* ACAL935 — le titre du cadre : les mots de `etatVerdict.js`, seule source. */
function titreEtatElectrique(data, manquantes) {
  const electrique = data?.electrique
  if (electrique?.etat) {
    // R42 — seul « À compléter » se dit au cadre d'un devis créé (« Prêt » : rien à dire ; « Bloquant » : le serveur
    // refuse avant la création). Le titre se lit AUSSI quand la liste des manquantes est vide (`points` > 0).
    return electrique.etat === 'a_completer'
      ? libelleEtat('a_completer', electrique.points)?.libelle ?? null : null
  }
  return manquantes.length > 0 ? libelleEtat('a_completer', manquantes.length)?.libelle ?? null : null
}

/* ACAL95 — CE QUE LA GÉNÉRATION ET LA RESYNCHRO N'ONT PAS PU FAIRE se lit à
   l'écran AVANT toute navigation ou rechargement (contrat
   `calepinage_publication.json`) : avertissements et marques manquantes du
   serveur, MOT POUR MOT ; lignes de kit ajoutées ; « Aucun changement ». Sans
   rien à dire, le geste reste celui d'aujourd'hui (navigation / rechargement). */
function messagesDuServeur(data, cles = ['avertissements', 'marques_manquantes']) {
  const messages = []
  for (const cle of cles) {
    for (const m of Array.isArray(data?.[cle]) ? data[cle] : []) {
      if (typeof m === 'string' && m.trim()) messages.push(m.trim())
    }
  }
  return messages
}

function libelleLignesAjoutees(n) {
  const nombre = Number(n) || 0
  if (nombre <= 0) return null
  return `${compte(nombre, 'ligne ajoutée')} au devis`
}

/* ACAL94 — l'écran est ENREGISTRÉ avant « Générer / Resynchroniser » (prop
   `enregistrerAvant`, l'UNIQUE fonction d'enregistrement de l'atelier) : le
   serveur compose sur la conception que l'on VOIT, jamais sur l'ancienne.
   Échec d'enregistrement ⇒ aucun geste serveur, aucun rechargement. « Réviser »
   prévient des retouches non enregistrées (`aDesRetouches`) sans jamais
   refuser (D-QJR5-2). */
export const MESSAGE_ENREGISTREMENT_ECHOUE = 'La conception à l’écran n’a pas pu être '
  + 'enregistrée : rien n’a été envoyé au devis. Corrigez puis réessayez.'
/* R42-10 / R42-13 — « Générer le devis » refusé par une erreur SERVEUR (5xx, réponse non JSON) : l'enregistrement a réussi
   (sinon aucun envoi, ACAL94) ; jamais le corps brut, une phrase et « Réessayer ». */
export const MESSAGE_DEVIS_ERREUR_SERVEUR = 'Le devis n’a pas pu être généré : le serveur a rencontré une erreur. '
  + 'Votre calepinage est enregistré ; réessayez dans un instant.'
export const MESSAGE_RETOUCHES_NON_ENREGISTREES = 'Retouches non enregistrées : elles ne '
  + 'seront pas reprises dans la V2.'
/** T4-X7-016 — le libellé du geste nomme la version SUIVANTE, jamais « (v2) » sur un devis déjà V2. */
export const LIBELLE_REVISER = 'Réviser (nouvelle version)'
export const MESSAGE_REVISION_ECHOUEE = 'La nouvelle version n’a pas été créée : le devis est inchangé. Réessayez, '
  + 'ou ouvrez le devis depuis la liste des devis.'

// ACAL1414 — les clés des surfaces que le devis lié ne chiffre PAS (`chiffree === false`, servi par ACAL1413) ;
// `null` (sans devis lié ou sans sélection écrite) ne décoche rien : tout est coché à l'ouverture (ACAL968).
function surfacesNonChiffrees(detail) {
  const surfaces = Array.isArray(detail?.surfaces_chiffrables) ? detail.surfaces_chiffrables : []
  return surfaces.filter((s) => s.chiffree === false).map((s) => s.cle)
}

/* ACAL2056 (D-ACAL-223) — un devis SIGNÉ électroniquement n'est pas resynchronisé : aucun geste n'est offert. La phrase
   décidée (`pret_a_envoyer.py::SIGNE_GARDE_LA_VILLE`) n'est dite que si le serveur la SERT (lecture « Prêt à envoyer ? » :
   devis signé resté aux anciennes règles) ; cette constante ne sert qu'à la reconnaître. Le fait « signé » vient du serveur
   (`detail.devis.signe`), jamais deviné ici. */
export const MESSAGE_DEVIS_SIGNE = 'Ce devis est signé : il garde la production standard de la ville, '
  + 'il ne sera pas modifié.'

/* D-ACAL-228 — un refus du serveur se lit en clair : jamais un numéro d'erreur ni un nom technique. Un « message »
   qui n'est qu'un code (`revision_possible`, `409`, `devis.statut`) est remplacé par la phrase ci-dessous ; une phrase
   du serveur passe telle quelle. */
export const MESSAGE_REFUS_SANS_PHRASE = 'Le serveur a refusé ce geste sans en donner la raison. Le devis est '
  + 'inchangé : rouvrez le devis depuis la liste des devis, puis réessayez.'
function phraseLisible(message) {
  const texte = typeof message === 'string' ? message.trim() : ''
  const codeTechnique = /^[A-Za-z0-9]+([_.:-][A-Za-z0-9]+)+$/.test(texte) || /^\d+$/.test(texte)
  return !texte || codeTechnique ? MESSAGE_REFUS_SANS_PHRASE : texte
}

/* Recette R2-23 — l'enregistrement a RÉUSSI mais la resynchronisation du devis lié est
   refusée : `enregistrerAvant` rend `{ enregistre: true, devisModifie: false, motif }`
   (au lieu de `false`), `motif` = le texte du SERVEUR mot pour mot ; l'écran dit alors la
   vérité au lieu de « non enregistrée ». */
function messageDevisNonModifie(motif, devis = null) {
  const texte = typeof motif === 'string' ? motif.trim() : ''
  const reference = devis?.reference ? ` ${devis.reference}` : ''
  const quel = `le devis lié${reference}`
  return `La conception est enregistrée, mais ${quel} n’a pas été modifié${texte ? ` : ${texte}` : '.'}`
}

/* ACAL1320 (D-ACAL-73 = corriger_dire) — « Resynchroniser le devis » DIT d'abord ce qu'il changera
   (`apercu-resync`, contrat `calepinage_apercu_resync.json` : la resynchronisation réelle jouée puis
   annulée par le serveur), puis demande de confirmer ; rien n'est écrit avant la confirmation.
   Lot 69 (fondateur 21/12/2026) — sur un devis ENVOYÉ, la mise à jour crée la version 2 et le devis envoyé ne
   change pas : la carte le dit avant d'agir, la réponse (`version_creee`) nomme la version 2 et la relie. */
export const MESSAGE_ENVOYE_VERSION_2 = 'Ce devis a déjà été envoyé : la mise à jour crée une version 2, le devis '
  + 'envoyé ne change pas.'
// ACAL2146 — la même phrase avec le numéro SERVI (3 au deuxième envoi) ; sans numéro, « une nouvelle version ».
const messageEnvoyeVersion = (version) => MESSAGE_ENVOYE_VERSION_2.replace('une version 2',
  Number.isFinite(version) ? `une version ${version}` : 'une nouvelle version')
export const MESSAGE_RIEN_A_CHANGER = 'Rien à changer : le devis porte déjà cette conception. Rien n’a été écrit.'
export const MESSAGE_BROUILLON_MIS_A_JOUR = 'Le devis brouillon sera mis à jour.'
// L94 (L93F-5) — un refus est annoncé dessous : la carte ne promet pas une mise à jour qui n'aura pas lieu.
const MESSAGE_RIEN_NE_SERA_ECRIT = 'rien ne sera écrit tant que le point ci-dessous n’est pas réglé.'
/* Passe-outre du directeur (vague 2) — l'aperçu d'un devis accepté, refusé ou expiré n'est servi qu'au Directeur
   qui a passé outre : la carte dit ce que la confirmation fera de ce devis. */
const LIBELLES_FIGES = { accepte: 'accepté', refuse: 'refusé', expire: 'expiré' }
export const MESSAGE_FIGE_MODIFIE = 'il sera modifié sur place, sans nouvelle version, et restera dans cet état. '
  + 'Le passe-outre sera noté au journal.'
/* Revue du 26/11 — la confirmation est liée à l'aperçu (jeton) et la vérification électrique se fait à ce moment-là. */
export const MESSAGE_VERIFICATION_A_LA_CONFIRMATION = 'La vérification électrique se fait à la confirmation : si elle '
  + 'bloque, rien n’est écrit et l’écran dit pourquoi.'
export const MESSAGE_APERCU_RELU = 'La conception ou le devis a changé depuis l’aperçu : voici ce que la '
  + 'resynchronisation changera maintenant.'
// ACAL1738 — la consigne du 409 `confirmation_taille` d'un lead sans facture (`detail` ET `refus` la portent).
const CONSIGNE_FACTURE = /renseignez la facture/i
export const MESSAGE_APERCU_FERME ='La conception a été retouchée : l’aperçu est fermé, rien n’a été écrit. '
  + '« Resynchroniser le devis » montre ce qui changera maintenant.'
/* Lot 69 (version2-fin) — la confirmation dont la réponse n'est pas revenue (délai dépassé, réseau) a pu aboutir :
   l'écran RELIT l'aperçu avant de dire quoi que ce soit. Relu sans trace de l'écriture : ce message, jamais
   « Réessayez » à l'aveugle (un second envoi pourrait créer une version de trop). */
export const MESSAGE_SYNC_NON_CONFIRMEE = 'Le serveur n’a pas répondu à temps et la mise à jour du devis n’apparaît '
  + 'pas encore. Patientez un instant, puis cliquez de nouveau sur « Resynchroniser le devis » : l’écran dira ce qui '
  + 'reste à changer.'
/* Lot 69 (version2-fin) — 409 `calepinage_occupe` sans phrase du serveur : la même chose, en clair. */
export const MESSAGE_CALEPINAGE_OCCUPE = 'Une simulation est en cours sur ce calepinage : le devis n’a pas été '
  + 'créé ni modifié. Réessayez dans un instant.'
const DELAI_SURVEILLANCE_RETOUCHES_MS = 500
// D-ACAL-276 (ACAL1239) — le 409 `simulation_en_cours` : la pose se simule d'abord, l'écran relance la génération seul
// (toutes les 15 s, 3 minutes au plus) ; au-delà, il rend la main, en clair.
export const DELAI_RELANCE_SIMULATION_MS = 15000
export const RELANCES_SIMULATION_MAX = 12
// ACAL2096 — la phrase d'attente (aucune durée) : visible du 409 au 201, près du bouton cliqué (bas ET haut).
export const PHRASE_ATTENTE_SIMULATION = 'La simulation de la pose est en cours… le devis sera créé à sa fin'
/* ACAL1972 (rejeu 17) — enregistrement préalable, 409 puis relance après 15 s, et la génération elle-même (6 s en test pour 48
   modules, 1 180 requêtes) dépassent 30 s sur la pile : passé ce délai, l'écran dit que cela continue (aucune durée). */
export const DELAI_GENERATION_LONGUE_MS = 20000
export const PHRASE_GENERATION_CONTINUE = 'La génération du devis continue… la carte du devis s’affichera ici dès sa création.'
/* R41-6 — la relance vit HORS de l'instance, par calepinage : l'enregistrement préalable relit le contexte et le portail de
   l'étape Documents se remonte pendant la requête (ACAL1946), surtout quand « Générer le devis » du HAUT y amène depuis une
   autre étape. La minuterie armée par l'instance démontée relançait avec SON `enregistrerAvant` (jeton If-Match périmé :
   « La conception à l'écran n'a pas pu être enregistrée… ») et l'instance remontée ne relançait jamais. La minuterie appelle
   donc la relance de l'instance MONTÉE (la dernière montée), et rien quand l'atelier est quitté. */
const relancesSimulation = new Map() // calepinageId → { minuterie, essais }
const relanceursSimulation = new Map() // calepinageId → [relance de chaque instance montée]
function etatRelanceSimulation(calepinageId) {
  if (!relancesSimulation.has(calepinageId)) relancesSimulation.set(calepinageId, { minuterie: null, essais: 0 })
  return relancesSimulation.get(calepinageId)
}
function relanceurMonte(calepinageId) {
  const pile = relanceursSimulation.get(calepinageId)
  return pile?.length ? pile[pile.length - 1] : null
}
export const SIMULATION_TOUJOURS_EN_COURS = 'La simulation de la pose n’est toujours pas finie : cliquez de nouveau '
  + 'sur « Générer le devis » dans un instant.'
/* R41-10 — l'attente se dit UNE fois, près du bouton CLIQUÉ (rejeu 41 : trois messages, dont la carte du 409 sous le
   bouton du bas). Le bouton du HAUT marque son clic (la coque clique ensuite celui du bas, en 3 s au plus) ; `generer` lit
   cette marque à chaque clic, jamais à la relance. */
const FENETRE_CLIC_HAUT_MS = 5000
let clicDevisHaut = 0
let origineAttente = 'bas'
// eslint-disable-next-line react-refresh/only-export-components -- état de module partagé avec BarreProjet (R41-10), comme PHRASE_ATTENTE_SIMULATION
export function marquerClicDevisHaut() {
  clicDevisHaut = Date.now()
  origineAttente = 'haut'
}
const lireAttenteDiteEnHaut = () => origineAttente === 'haut'
/** Vrai quand l'attente en cours vient du bouton du HAUT : c'est lui qui la dit, le bas se tait. */
// eslint-disable-next-line react-refresh/only-export-components -- état de module partagé avec BarreProjet (R41-10), comme PHRASE_ATTENTE_SIMULATION
export function useAttenteDiteEnHaut() {
  return useSyncExternalStore(abonnerIssuesDevis, lireAttenteDiteEnHaut, () => false)
}
/* R41-11 / R41-20 — la PHASE du geste de devis (`'enregistrement'` puis `'envoi'`), posée DÈS le clic, AVANT l'enregistrement
   préalable (10 à 14 s sur la pile) et retirée au 201 ou à l'échec final. Elle vit HORS de l'instance, par calepinage : le
   portail de Documents se remonte pendant la requête, et une instance neuve se croyait libre (un 2ᵈ clic relançait un 2ᵈ
   enregistrement au jeton périmé ⇒ faux « n'a pas pu être enregistrée »). Elle pose aussi `creation-en-cours`, que la coque
   lit : le bouton du haut est occupé et ne reclique pas. Les deux boutons lisent cette phase et disent le MÊME libellé. */
const phasesDevis = new Map() // calepinageId → 'enregistrement' | 'envoi'
let phaseDevisCourante = null // la dernière posée : le bandeau ne connaît pas toujours l'id (mode devis)
const lirePhaseDevis = (calepinageId) => phasesDevis.get(String(calepinageId)) ?? null
/* ACAL2137 / R47-5 — après le 201, la relecture de l'agrégat (`onRelire`) ne rend pas de promesse : la phase tombait au
   `finally` et « Générer le devis » redevenait cliquable 1 à 1,4 s avant « Devis à jour ». Le devis créé est retenu (par
   calepinage, hors de l'instance) ; la phase reste posée jusqu'à ce qu'un agrégat NEUF porte ce devis, 10 s au plus. */
const ATTENTE_RELECTURE_MAX_MS = 10_000
const devisAttendus = new Map() // calepinageId → { id, detail (l'agrégat d'avant), minuterie }
const instancesDevis = new Map() // calepinageId → instances montées (le portail se remonte pendant la relecture)
function lacherAttenteRelecture(calepinageId) {
  const attente = devisAttendus.get(String(calepinageId))
  if (!attente) return
  clearTimeout(attente.minuterie)
  devisAttendus.delete(String(calepinageId))
  poserPhaseDevis(calepinageId, null)
}
function attendreRelecture(calepinageId, id, detail) {
  clearTimeout(devisAttendus.get(String(calepinageId))?.minuterie)
  const minuterie = setTimeout(() => lacherAttenteRelecture(calepinageId), ATTENTE_RELECTURE_MAX_MS)
  devisAttendus.set(String(calepinageId), { id, detail, minuterie })
}
function poserPhaseDevis(calepinageId, phase) {
  if (phase) phasesDevis.set(String(calepinageId), phase)
  else phasesDevis.delete(String(calepinageId))
  phaseDevisCourante = phase
  poserIssueDevis(cleIssueDevis(calepinageId, 'creation-en-cours'), Boolean(phase))
}
// eslint-disable-next-line react-refresh/only-export-components -- état de module partagé avec BarreProjet (R41-11), comme useAttenteDiteEnHaut
export function usePhaseDevis() {
  return useSyncExternalStore(abonnerIssuesDevis, () => phaseDevisCourante, () => null)
}
export const LIBELLE_ENREGISTREMENT_EN_COURS = 'Enregistrement…'
export const LIBELLE_GENERATION_EN_COURS = 'Génération du devis…'
export const LIBELLE_RESYNCHRONISATION_EN_COURS = 'Resynchronisation du devis…'
// Lot 90 (B61) — le serveur écrit le devis, puis recalcule ses études avant de répondre : l'écran dit où l'on en est.
export const LIBELLE_DEVIS_ECRIT = 'Devis mis à jour, études en cours…'
const RELECTURE_DEVIS_ECRIT_MS = 10000
/** R41-13 — le libellé d'un bouton de devis OCCUPÉ, le même en haut et en bas (pendant l'attente de la simulation, la
    relance réenregistre : le libellé reste « Génération du devis… »). */
// eslint-disable-next-line react-refresh/only-export-components -- libellé partagé avec BarreProjet (R41-13)
export function libelleDevisOccupe(phase, { attente = false, resynchro = false } = {}) {
  if (phase === 'enregistrement' && !attente) return LIBELLE_ENREGISTREMENT_EN_COURS
  if (phase === 'ecrit') return LIBELLE_DEVIS_ECRIT
  return resynchro ? LIBELLE_RESYNCHRONISATION_EN_COURS : LIBELLE_GENERATION_EN_COURS
}

function phraseStatutApercu(apercu) {
  if (apercu?.statut === 'envoye' && apercu.refus_confirmation?.code === 'quantite_a_corriger') return 'Ce devis a déjà été envoyé : il ne change pas, et aucune version ne sera créée.' // L93F-7
  if (apercu?.statut === 'envoye') return messageEnvoyeVersion(apercu.version_creee?.version)
  if (LIBELLES_FIGES[apercu?.statut]) return `Ce devis est ${LIBELLES_FIGES[apercu.statut]} : ${MESSAGE_FIGE_MODIFIE}`
  return MESSAGE_BROUILLON_MIS_A_JOUR
}

const quantite = (q) => (q == null ? '?' : formatNumber(q, { maxDecimals: 2 }))
const montant = (avant, apres) => (avant == null && apres == null ? ''
  : ` · ${avant == null ? '' : `${formatMAD(avant)} → `}${apres == null ? '' : formatMAD(apres)} HT`)

function lignesApercu(apercu) {
  const lignes = []
  for (const c of apercu?.changements ?? []) {
    const nom = c.designation_avant === c.designation_apres ? c.designation_apres
      : `${c.designation_avant} → ${c.designation_apres}`
    lignes.push(`${nom} : quantité ${quantite(c.quantite_avant)} → ${quantite(c.quantite_apres)}`
      + montant(c.total_ht_avant, c.total_ht_apres))
  }
  for (const a of apercu?.ajouts ?? []) {
    lignes.push(`Ajoutée : ${a.designation} × ${quantite(a.quantite)}${a.total_ht == null ? '' : ` · ${formatMAD(a.total_ht)} HT`}`)
  }
  for (const r of apercu?.retraits ?? []) {
    lignes.push(`Retirée : ${r.designation} × ${quantite(r.quantite)}${r.total_ht == null ? '' : ` · ${formatMAD(r.total_ht)} HT`}`)
  }
  return lignes
}

/* P98-04 — l'étude rangée du devis, avant → après, telle que SERVIE : `null` se dit, jamais 0. Une option que le devis
   ne propose pas est omise ; sans droit de lire les devis (`totaux` null), l'argent est retiré : lignes omises. */
export const MESSAGE_ETUDE_A_CONFIRMER = 'à confirmer par la simulation'
const MESURES_ETUDE = [['production_kwh', 'Production', 'kWh/an'], ['economies_annuelles', 'Économies', 'MAD/an'],
  ['payback_annees', 'Retour sur investissement', 'ans']]
const OPTIONS_ETUDE = [['sans', 'Sans batterie'], ['avec', 'Avec batterie']]
function lignesEtude(apercu) {
  const etude = apercu?.etude
  const options = OPTIONS_ETUDE.filter(([cle]) => etude?.avant?.[cle] || etude?.apres?.[cle])
  const mesures = apercu?.totaux == null ? MESURES_ETUDE.slice(0, 1) : MESURES_ETUDE
  return options.flatMap(([cle, option]) => mesures.map(([champ, libelle, unite]) => {
    const lire = (moment) => {
      const v = etude?.[moment]?.[cle]?.[champ]
      return v == null ? MESSAGE_ETUDE_A_CONFIRMER : `${formatNumber(v, { maxDecimals: 1 })} ${unite}`
    }
    return `${options.length > 1 ? `${option} — ` : ''}${libelle} : ${lire('avant')} → ${lire('apres')}`
  }))
}

export function ApercuResync({ apercu, avis, enCours, onConfirmer, onAnnuler, calepinageId, devisId = null, peutDeroger = false }) {
  const lignes = lignesApercu(apercu)
  // Lot 69 — le refus que la confirmation opposerait (verdict électrique bloquant) est dit AVANT le clic : le bouton cède
  // la place à la phrase et au lien « Régler » ; l'approbateur garde le bouton (sa dérogation se saisit après).
  const annonce = apercu?.refus_confirmation
  const refusAnnonce = annonce && !(peutDeroger && annonce.derogation_possible) ? annonce : null
  // Lot 69 (version2-duree) — la création en vol se DIT sur le bouton, qui ne se reclique pas.
  const creation = enCours && apercu?.statut === 'envoye'
  // L94 (V3) — une quantité tapée à la main se corrige DANS LE DEVIS, sur sa ligne (contrat `quantite_a_corriger`), pas à une étape.
  const quantiteACorriger = refusAnnonce?.code === 'quantite_a_corriger' && devisId != null ? lienQuantite(devisId, refusAnnonce.detail) : null
  // L94 (V4) — la carte paraît sous le bouton, parfois des milliers de pixels plus bas : elle vient à l'écran dès qu'elle paraît.
  const carte = useRef(null)
  useEffect(() => { amenerDansLaVue(carte.current) }, [])
  const totaux = apercu?.totaux
  const avertissements = (apercu?.avertissements ?? []).filter((m) => typeof m === 'string' && m.trim())
  return (
    <div ref={carte} className="border border-warning/40 bg-warning/10 p-3" data-testid="cal-devis-resync-apercu">
      {avis && <p className="mb-2 text-sm text-foreground" role="status" data-testid="cal-devis-resync-avis">{avis}</p>}
      <p className="text-sm font-semibold text-foreground" role="alert" data-testid="cal-devis-resync-statut">
        {apercu?.reference ? `Devis ${apercu.reference} — ` : ''}{refusAnnonce && apercu?.refus_confirmation?.code !== 'quantite_a_corriger' ? MESSAGE_RIEN_NE_SERA_ECRIT : phraseStatutApercu(apercu)}
      </p>
      <ul className="mt-2 space-y-1 text-sm text-foreground">
        {lignes.length > 0 ? lignes.map((l) => <li key={l}>{l}</li>)
          : <li>Aucune ligne du devis ne change.</li>}
      </ul>
      {totaux?.avant && totaux?.apres && (
        <p className="mt-2 text-sm text-foreground">
          {`Total TTC : ${formatMAD(totaux.avant.ttc)} → ${formatMAD(totaux.apres.ttc)}`}
        </p>
      )}
      {lignesEtude(apercu).length > 0 && (
        <ul className="mt-2 space-y-1 text-sm text-foreground" aria-label="Étude avant et après">
          {lignesEtude(apercu).map((l) => <li key={l}>{l}</li>)}
        </ul>
      )}
      {avertissements.length > 0 && (
        <ul className="mt-2 space-y-1 text-xs text-primary-text">
          {avertissements.map((m) => <li key={m}>{m}</li>)}
        </ul>
      )}
      {!refusAnnonce && <p className="mt-2 text-xs text-muted-foreground">{MESSAGE_VERIFICATION_A_LA_CONFIRMATION}</p>}
      {refusAnnonce && (
        <div className="mt-3 text-sm text-destructive" role="alert" data-testid="cal-devis-resync-refus">
          <p>{refusAnnonce.detail}</p>
          {(refusAnnonce.bloquants ?? []).map((b, i) => <p key={i} className="text-xs">{texteBloquant(b)}</p>)}
          {calepinageId != null && <Link {...(quantiteACorriger ? { to: quantiteACorriger } : destinationRegler(calepinageId, refusAnnonce.bloquants?.[0]))} data-testid="cal-devis-resync-regler"
            className="inline-flex min-h-11 items-center text-sm font-semibold text-primary-text underline">
            {quantiteACorriger ? 'Corriger la quantité dans le devis' : etapeDuPoint(refusAnnonce.bloquants?.[0]) ? `Régler dans ${etapeDuPoint(refusAnnonce.bloquants[0])}` : 'Régler'}
          </Link>}
        </div>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        {!refusAnnonce && <button type="button" onClick={onConfirmer} disabled={enCours} data-testid="cal-devis-resync-confirmer"
          className="inline-flex min-h-[44px] items-center border border-brass-400 px-4 py-2 text-sm font-bold text-primary-text disabled:cursor-not-allowed disabled:opacity-60">
          {creation ? libelleCreationVersion(apercu?.version_creee?.version)
            : apercu?.statut === 'envoye' ? libelleBoutonVersion(apercu.version_creee?.version) : 'Confirmer et resynchroniser'}
        </button>}
        <button type="button" onClick={onAnnuler} disabled={enCours} data-testid="cal-devis-resync-annuler"
          className="inline-flex min-h-[44px] items-center border border-border px-4 py-2 text-sm text-foreground disabled:cursor-not-allowed disabled:opacity-60">
          Annuler
        </button>
      </div>
    </div>
  )
}

// ACAL1946 — l'issue du geste est retenue par calepinage hors du composant (contexteAtelier) : elle survit au remontage du portail.
// Revue ACAL1946 — la clé porte l'utilisateur connecté ; l'écriture porte l'époque du rendu (une réponse arrivée après
// la fermeture de l'atelier ne repose rien). Le setter accepte une fonction, comme celui de `useState`.
const sansAbonnement = () => () => {}
function useUtilisateurConnecteId() {
  // Lu par le CONTEXTE du store (jamais `useSelector`, qui lève hors <Provider>) : même patron que `useDroitMetier`.
  const store = useContext(ReactReduxContext)?.store
  return useSyncExternalStore(store?.subscribe ?? sansAbonnement, () => {
    try { return store?.getState()?.auth?.user?.id ?? null } catch { return null }
  })
}
function useIssueRetenue(calepinageId, nom, utilisateurId) {
  const cle = cleIssueDevis(calepinageId, nom, utilisateurId)
  // L'époque est lue au MONTAGE effectif (effet, donc après l'oubli simulé du StrictMode), pas au rendu.
  const epoque = useRef(null)
  useEffect(() => { epoque.current = epoqueIssuesDevis(calepinageId) })
  const valeur = useSyncExternalStore(abonnerIssuesDevis, () => lireIssueDevis(cle))
  const poser = (v) => poserIssueDevis(cle, typeof v === 'function' ? v(lireIssueDevis(cle)) : v,
    { calepinageId, epoque: epoque.current })
  return [valeur, poser]
}

/* L93K-2 — « Rien à changer » ne vaut que pour la pose jugée : scène retouchée, ou enregistrée autrement depuis (même si
   l'étape Documents était démontée), la phrase s'efface. `sceneAvant` : le geste enregistrait une retouche, la scène jugée
   est la première empreinte différente que la fiche sert. */
function useOublierRienAChanger(retour, setRetour, scene, retouchee) {
  const poser = useEffectEvent((v) => setRetour(v))
  const effacer = useEffectEvent(() => { if (retour?.inchange) setRetour(null) })
  useEffect(() => { if (retouchee) effacer() }, [retouchee])
  useEffect(() => {
    if (!retour?.inchange || scene == null) return
    if (retour.scene != null) { if (retour.scene !== scene) poser(null) }
    else if (retour.sceneAvant != null && retour.sceneAvant !== scene) poser({ ...retour, scene })
  }, [retour, scene])
}

/* ACAL2141 — fiche (agrégat) en lecture ou non lue : le bouton ne disparaît pas sans rien dire. Il reste, désactivé,
   avec son motif ; aucun geste n'est deviné (générer, resynchroniser ou rien se décide sur la fiche lue). */
export const MOTIF_FICHE_NON_LUE = 'Fiche du calepinage non chargée : le devis se génère une fois la fiche chargée.'
const CLASSE_BOUTON_DEVIS = 'inline-flex items-center gap-2 border border-brass-400 px-5 py-3 text-base font-bold text-primary-text disabled:cursor-not-allowed disabled:opacity-60'
function DevisFicheNonLue({ actionEtape = false, fleche = actionEtape }) {
  const idMotif = useId()
  return (
    <div className="space-y-2">
      <button type="button" disabled data-testid="cal-generer-devis" data-lecture="oui" aria-describedby={idMotif}
        className={actionEtape ? 'cal-bouton-or cal-bouton-or-grand' : CLASSE_BOUTON_DEVIS}>
        Générer le devis{fleche ? <Icone nom="suivant" taille={18} epaisseur={2.2} /> : null}
      </button>
      <p id={idMotif} className="text-sm text-muted-foreground">{MOTIF_FICHE_NON_LUE}</p>
    </div>
  )
}

/* ACAL93 — en LECTURE SEULE, le seul geste offert est « Réviser (nouvelle version) », quand le serveur le dit possible
   (jamais masqué par rôle ni refusé). Sans agrégat en lecture seule, rien. R41-6 : ce retour anticipé vit ICI, pour que le corps du bouton
   puisse déclarer après `generer` la relance de son instance (aucun crochet sous un retour anticipé). */
function BoutonDevisCalepinage(props) {
  const { detail = null, lectureSeule = false, revisionPossible = false } = props
  if (!detail && !lectureSeule && props.calepinageId) return <DevisFicheNonLue actionEtape={props.actionEtape} fleche={props.fleche} />
  if (!detail || (lectureSeule && !(revisionPossible && detail?.devis?.id))) return null
  return <BoutonDevisCalepinageRendu {...props} />
}

function BoutonDevisCalepinageRendu({
  calepinageId, detail = null, parcours = null, lectureSeule = false, onRecharger, onRelire, onRafraichir,
  enregistrerAvant = null, aDesRetouches = null,
  // ACAL311 (rejeu P5.5) — faux tant que la scène de l'atelier n'est pas hydratée :
  // `enregistrerAvant` refuserait (rien n'est écrit avant l'hydratation).
  atelierPret = true,
  // ACAL2002 — vrai quand ce bouton EST l'action de l'étape (Documents en Guidé) : il prend alors le bouton doré v2.
  // Ailleurs (panneau Expert) il reste un bouton à filet : l'or est réservé à la seule action suivante (ACAL1802).
  actionEtape = false,
  // Étape Documents (demande croisée du 24/11) : `compact` replie les surfaces chiffrées sur UNE ligne qui se déplie
  // (la liste des contrôles ne défile plus dans la carte) ; `fleche` met le pictogramme « suivant » dans le bouton.
  // Par défaut : ceux de l'action de l'étape ; le panneau Expert garde la forme dépliée, sans flèche.
  compact = actionEtape,
  fleche = actionEtape,
  // R41-8 — l'id du devis lié que le SERVEUR dit à jour (design-context, `devis_lie.a_jour === true`), sinon `null`.
  devisAJourId = null,
  // ACAL351 S-H — « Devis accepté : lecture seule » (refusé, expiré) quand le devis lié est figé (`projet.phraseDevisFige`,
  // lu sur `devis_lie.statut` par AtelierPanneaux), sinon `null`.
  devisFige = null,
  // Lot 55 (point 2) — « Passer outre : resynchroniser le devis accepté » (refusé, expiré) quand le SERVEUR dit ce compte
  // capable de franchir le gel (`projet.libellePasseOutreDevisFige`), sinon `null` : alors, sur un devis figé, la phrase seule.
  passeOutreFige = null,
}) {
  const navigate = useNavigate()
  const classeDuBouton = actionEtape ? 'cal-bouton-or cal-bouton-or-grand' : CLASSE_BOUTON_DEVIS
  // ACAL171 — le droit SERVI par l'agrégat (`permissions.peut_deroger`,
  // calepinage_approuver), jamais deviné côté écran.
  const peutDeroger = !!detail?.permissions?.peut_deroger
  const [enCours, setEnCours] = useState(false)
  // Lot 69 (version2-duree) — le numéro de la version en cours de création (devis envoyé), sinon null.
  const [versionEnCreation, setVersionEnCreation] = useState(null)
  // ACAL171 — le refus électrique : `{geste, detail, bloquants, derogationPossible}`.
  // ACAL1946 — les issues d'un geste survivent au remontage du portail pendant la requête (`useIssueRetenue`) ;
  // revue : le refus électrique (`bloquage`) et le refus du motif aussi, par calepinage ET par utilisateur.
  const utilisateurId = useUtilisateurConnecteId()
  const [bloquage, setBloquage] = useIssueRetenue(calepinageId, 'bloquage', utilisateurId)
  const [motif, setMotif] = useState('')
  // R52 (ACAL867) — le refus électrique paraît SOUS le bouton, parfois sous le pli d'une colonne qui défile : dès qu'il
  // paraît, il est amené dans la vue (l'utilisatrice ne croit plus que rien ne s'est passé).
  const cadreBloquants = useRef(null)
  const refusElectriqueAffiche = Boolean(bloquage?.bloquants)
  useEffect(() => {
    if (refusElectriqueAffiche) cadreBloquants.current?.scrollIntoView?.({ block: 'nearest' })
  }, [refusElectriqueAffiche])
  const [motifErreur, setMotifErreur] = useIssueRetenue(calepinageId, 'motifErreur', utilisateurId)
  const [refus, setRefus] = useIssueRetenue(calepinageId, 'refus', utilisateurId)
  const estDirecteur = useEstDirecteurSansStore()
  const [conflit, setConflit] = useIssueRetenue(calepinageId, 'conflit', utilisateurId)
  // Lot 69 — tout autre refus de la génération (pose incomplète d'un champ au sol, devis clos…) se montre de même :
  // annoncé et amené dans la vue, jamais muet sous le pli.
  const cadreConflit = useRef(null)
  const cadreRefus = useRef(null)
  useEffect(() => { if (conflit) cadreConflit.current?.scrollIntoView?.({ block: 'nearest' }) }, [conflit])
  useEffect(() => { if (refus) cadreRefus.current?.scrollIntoView?.({ block: 'nearest' }) }, [refus])
  // ACAL923 — la question du 409 `confirmation_taille` (ACAL922) : `{detail, refus}` du serveur.
  const [confirmation, setConfirmation] = useIssueRetenue(calepinageId, 'confirmation', utilisateurId)
  // Recette R2-22 — le 409 `devis_existant` : `{detail, devis, reference}` du serveur.
  const [devisExistant, setDevisExistant] = useIssueRetenue(calepinageId, 'devisExistant', utilisateurId)
  // Revue ACAL1738 — tant que le cadre « Confirmer et générer » est À L'ÉCRAN, son motif est connu de l'atelier :
  // le bandeau `acal-cible-estimee` se tait quand il dirait la même consigne (retiré au démontage du cadre).
  const motifCadreTaille = confirmation ? (confirmation.motif ?? null) : null
  useEffect(() => (
    calepinageId && motifCadreTaille ? afficherCadreTaille(calepinageId, motifCadreTaille) : undefined
  ), [calepinageId, motifCadreTaille])
  // Le corps du dernier « Générer » : une réponse à une question le complète, sans perdre l'autre.
  const dernierCorps = useRef({})
  // Revue du 26/11 — le corps de la dernière resynchro CONFIRMÉE (sans dérogation), rejoué par « Passer outre ».
  const dernierCorpsSync = useRef({})
  const annonceSync = useRef(null) // Lot 69 — l'annonce de version de l'aperçu confirmé (relecture après un délai)
  const apercuConfirme = useRef(null)
  // ACAL95 — le retour du serveur à LIRE avant de poursuivre :
  // `{messages, lignes, inchange, devisId, suite: 'recharger' | 'ouvrir' | null}`.
  const [retour, setRetour] = useIssueRetenue(calepinageId, 'retour', utilisateurId)
  // ACAL935 (D3) — UN seul nombre : la carte dit le total que le rail des étapes lit (même lecture, toutes les étapes), pas
  // les seuls points de l'étape Électrique. Sans lecture publiée (ou à relire), le titre posé à la création reste.
  const lectureRail = useAReglerPret(calepinageId)
  const lectureRailPerimee = useEtatLecturePret(calepinageId)
  // Le calcul du rail lui-même (`totalARegler`) : refus de simulation sur Résultats, repli sur le parcours pour une étape absente
  // d'une lecture partielle, clé `autres` hors total. Total 0 : plus de « À compléter » (le rail ne dit rien non plus).
  const refusRail = useRefusPublie(calepinageId)
  const chargementRail = useLecturePretInitiale(calepinageId)
  const totalRail = (lectureRail || refusRail.length > 0) && !lectureRailPerimee
    ? totalARegler({ pret: lectureRail, refus: refusRail, manque: parcours?.manque, chargement: chargementRail }) : null
  const phraseServie = usePhraseUnSeulChiffre(calepinageId)
  const titreCarte = !retour?.etatTitre ? null
    : totalRail == null ? avecPortee(retour.etatTitre, PORTEE_ELECTRIQUE)
      : totalRail > 0 ? avecPortee(libelleEtat('a_completer', totalRail).libelle, PORTEE_TOUTES_ETAPES) : null
  const [creations, setCreations] = useState(0) // ACAL1705 — nombre de devis créés par CE bouton : la carte s'amène à chaque création
  // ACAL1320 — l'aperçu servi de la resynchronisation, à confirmer (`null` : rien en attente).
  // ACAL2146 — retenus hors de l'écran comme les autres issues (ACAL1946) : l'enregistrement préalable relit le contexte et
  // le portail de l'étape Documents se remonte pendant la requête ; un état local perdait la carte « Créer la version 2 ».
  const [apercuResync, setApercuResync] = useIssueRetenue(calepinageId, 'apercuResync', utilisateurId)
  const [avisApercu, setAvisApercu] = useIssueRetenue(calepinageId, 'avisApercu', utilisateurId) // revue du 26/11 — pourquoi l'aperçu a été relu
  const [apercuFerme, setApercuFerme] = useIssueRetenue(calepinageId, 'apercuFerme', utilisateurId) // la carte fermée par une retouche de la scène
  // P98-03 — le 409 `choix_article` (ou son annonce) ouvre « Quel matériel garder ? », jamais une erreur.
  const [demandeChoix, setDemandeChoix] = useIssueRetenue(calepinageId, 'choixArticle', utilisateurId)
  const [devisEnEcart, setDevisEnEcart] = useState(null)
  const [choixAttendu, setChoixAttendu] = useState(false) // ACAL2178 — un matériel attend son choix
  const noterLesEcarts = useCallback((devis, attendu) => { setDevisEnEcart(devis); setChoixAttendu(attendu) }, [])
  const demanderLeChoix = (refus) => setDemandeChoix((avant) => ({
    n: (avant?.n ?? 0) + 1, detail: refus.detail, avis: refus.avis }))
  const apercuPerime = useRef(false) // le dernier sync-devis a répondu 409 `apercu_perime` (ou `version_a_confirmer` : sa phrase)
  // Passe-outre du directeur (vague 2) — le Directeur a passé outre dans CE geste (enregistrement de la scène ou
  // aperçu) : l'aperçu puis sa confirmation portent l'en-tête, sans reposer la question.
  const passeOutreGeste = useRef(false)
  const passeOutreCouple = useRef(false) // ACAL2145 (B3) — le couple passé outre dans le geste de génération en cours
  // Revue du 26/11 — la carte se ferme dès que la scène est retouchée (`aDesRetouches`) : son aperçu ne
  // décrirait plus ce qui serait écrit ; « Resynchroniser le devis » le relit (enregistré d'abord).
  // ACAL2146 — la fermeture passe par une référence : les poseurs retenus changent à chaque rendu, la minuterie non.
  const fermerApercu = useRef(() => {})
  useEffect(() => { fermerApercu.current = () => { setApercuResync(null); setApercuFerme(true) } })
  // ACAL2146 (réserve du vérificateur) — la carte retenue survit au démontage, `aDesRetouches` ne voit que la scène NON
  // enregistrée et la minuterie ne tourne qu'écran monté : quitter l'étape, retoucher, ENREGISTRER puis revenir
  // réaffichait des totaux périmés. La carte est donc liée à la scène enregistrée (`layout_hash` de la fiche, que le
  // serveur recalcule à chaque enregistrement, quel que soit l'écran qui enregistre) : un écran qui se monte avec une
  // carte retenue pour une autre scène la ferme (« carte fermée », rien n'est écrit). Écran monté, l'empreinte suit
  // (la relecture de la fiche après l'enregistrement du geste lui-même ne ferme pas la carte qu'il vient d'ouvrir).
  const [apercuScene, setApercuScene] = useIssueRetenue(calepinageId, 'apercuScene', utilisateurId)
  const sceneEnregistree = detail?.layout_hash ?? null
  const sceneRetenue = useRef({ valeur: null, poser: () => {} })
  useEffect(() => { sceneRetenue.current = { valeur: apercuScene, poser: setApercuScene } })
  const sceneControlee = useRef(false) // CET écran a déjà comparé la carte retenue à la scène enregistrée
  useEffect(() => {
    if (!apercuResync) { sceneControlee.current = false; return }
    if (sceneEnregistree == null) return
    const { valeur, poser } = sceneRetenue.current
    if (!sceneControlee.current && valeur != null && valeur !== sceneEnregistree) fermerApercu.current()
    else if (valeur !== sceneEnregistree) poser(sceneEnregistree)
    sceneControlee.current = true
  }, [apercuResync, sceneEnregistree])
  useEffect(() => {
    if (!apercuResync || typeof aDesRetouches !== 'function') return undefined
    const minuterie = setInterval(() => {
      let retouchee = false
      try { retouchee = !!aDesRetouches() } catch { retouchee = false }
      if (retouchee) fermerApercu.current()
    }, DELAI_SURVEILLANCE_RETOUCHES_MS)
    return () => clearInterval(minuterie)
  }, [apercuResync, aDesRetouches])
  // ACAL94 — avertissement (jamais un refus) avant une révision.
  const [retouches, setRetouches] = useState(false)
  const [refusRevision, setRefusRevision] = useState(null) // T4-X7-016 — `{texte, successeur}`
  const gesteEnCours = useRef(false) // ACON46 — garde ré-entrante (voir unSeulGeste)
  // D-ACAL-276 — la relance automatique de « Générer » pendant la simulation de la pose. R41-6 : son état est celui du
  // calepinage (`etatRelanceSimulation`), et elle passe par l'instance montée au moment où elle part (`relanceurMonte`).
  const enregistrerAvantCourant = useRef(enregistrerAvant) // R40-I4b — celui du dernier rendu (jeton If-Match à jour)
  useEffect(() => { enregistrerAvantCourant.current = enregistrerAvant })
  // ACAL2096 — l'attente vit dans le store des issues (lue aussi par le bouton du HAUT) : le réessai ne la remet pas à zéro.
  const attendSimulation = useSyncExternalStore(abonnerIssuesDevis,
    () => lireIssueDevis(cleIssueDevis(calepinageId, 'attente-simulation')) === true, () => false)
  const ecritureEnCours = useSyncExternalStore(abonnerIssuesDevis,
    () => lireIssueDevis(cleIssueDevis(calepinageId, 'creation-en-cours')) === true, () => false)
  const attenteDiteEnHaut = useAttenteDiteEnHaut()
  const phaseDevis = useSyncExternalStore(abonnerIssuesDevis, () => lirePhaseDevis(calepinageId), () => null)
  const poserAttente = (v) => poserIssueDevis(cleIssueDevis(calepinageId, 'attente-simulation'), v,
    { calepinageId, epoque: epoqueIssuesDevis(calepinageId) })
  // ACAL968 — clés des surfaces décochées ; ACAL1414 : à l'ouverture, celles que le devis lié ne chiffre PAS.
  const [decochees, setDecochees] = useState(() => surfacesNonChiffrees(detail))
  // À la réouverture (et quand le serveur change la sélection du devis, ex. après « Générer »), l'écran relit ce choix.
  const signatureChoix = JSON.stringify(surfacesNonChiffrees(detail))
  const [choixLu, setChoixLu] = useState(signatureChoix)
  if (choixLu !== signatureChoix) { // ajustement d'état pendant le rendu (React) : le choix du serveur a changé
    setChoixLu(signatureChoix)
    setDecochees(JSON.parse(signatureChoix))
  }

  // L'ÉTAT VIENT DU SERVEUR, et d'UNE SEULE lecture : l'agrégat de détail
  // (CAL17) est chargé par `AtelierPanneaux` et descendu ici en prop. Le
  // charger une seconde fois ferait deux appels pour la même vérité — et deux
  // vérités le jour où l'une des deux serait périmée.
  // ACAL93 — le retour anticipé (lecture seule, agrégat absent) est porté par `BoutonDevisCalepinage` (R41-6).

  const devisLie = detail.devis ?? null
  // Directeur : le bouton reste (le refus `passe_outre` du serveur ouvre « Passer outre ») ; la phrase « il ne sera pas modifié » lui serait fausse.
  const devisFigeSigne = devisLie?.signe === true && !estDirecteur
  // R41-8 — le BROUILLON lié porte déjà la pose enregistrée (serveur) et la scène n'a pas bougé : l'état se dit, la
  // resynchronisation reste en lien discret. Faux, inconnu, envoyé ou figé : le bouton d'avant, inchangé.
  const sceneRetoucheeVue = usePoseModifiee(calepinageId)
  const rienAResynchroniser = useRienAResynchroniser(calepinageId) && !devisFige // P95-09 — gelé : la liste ne demande rien, le serveur juge
  useOublierRienAChanger(retour, setRetour, sceneEnregistree, sceneRetoucheeVue)
  // L93F-13 — un devis ENVOYÉ dont la liste entière et à jour ne demande rien : l'état se dit aussi (le geste, lui, demande au serveur).
  const devisEnvoye = devisLie?.statut === 'envoye'
  const devisAJour = devisLie?.id != null && (devisEnvoye ? rienAResynchroniser
    : devisLie.statut === 'brouillon' && (devisLie.id === devisAJourId || rienAResynchroniser))
    && !sceneRetoucheeVue && !enCours && !phaseDevis && !apercuResync && devisEnEcart !== devisLie.id
  // Lot 50 (rejeu 18) — « Resynchroniser le devis » sur un devis À JOUR rejouait côté serveur toute la resynchronisation
  // (`apercu-resync` : le pipeline de la génération, joué puis annulé) pour finir, plus d'une minute après, par « Rien à
  // changer ». Quand la liste « Prêt à envoyer ? » lue EN ENTIER, à jour, ne demande de resynchroniser ni la conception ni
  // le chiffre de production (ACAL1709 : brouillon resté aux règles d'avant), la réponse est connue : dite TOUT DE SUITE,
  // sans requête. Liste pas lue, partielle, à relire, ou qui demande le geste : l'aperçu du serveur, comme avant.
  const resynchroniserAJour = () => (rienAResynchroniser && !devisEnvoye
    ? setRetour({ messages: [], manquantes: [], etatTitre: null, lignes: null, inchange: true,
      texteInchange: MESSAGE_RIEN_A_CHANGER, devisId: null, suite: null, scene: sceneEnregistree })
    : apercevoir())
  // ACAL915 (D-ACAL-5) — dès deux surfaces posées, ce que le devis additionne, DIT avant le prix ;
  // ACAL968 (D-ACAL-37) — toit ET champ au sol : une case par surface, toutes cochées à l'ouverture.
  const surfaces = Array.isArray(detail.surfaces_chiffrables) ? detail.surfaces_chiffrables : []
  const choixSurfaces = surfaces.some((s) => s.kind === 'toit') && surfaces.some((s) => s.kind !== 'toit')
  const cochees = surfaces.filter((s) => !(choixSurfaces && decochees.includes(s.cle)))
  const aucuneCochee = choixSurfaces && cochees.length === 0
  // Tout coché ⇒ aucun corps (absent = tout, côté serveur) : seule une sélection part.
  const selection = choixSurfaces && cochees.length < surfaces.length
    ? { surfaces_chiffrees: cochees.map((s) => s.cle) } : {}
  const phraseSurfaces = surfaces.length >= 2 && cochees.length > 0
    ? `Le devis chiffre : ${cochees.map((s) => `${s.libelle} (${s.modules})`).join(' + ')} = ${
      cochees.reduce((total, s) => total + Number(s.modules || 0), 0)} ${cochees.reduce((total, s) => total + Number(s.modules || 0), 0) === 1 ? 'module' : 'modules'}`
    : null
  const variantes = detail.variantes ?? {}
  const totalVariantes = Number(variantes.total) || 0
  // GARDE DES VARIANTES (CAL38) : quand ce calepinage porte PLUSIEURS options
  // et qu'AUCUNE n'est retenue, chiffrer reviendrait à choisir à la place du
  // commercial. Sans aucune variante, c'est la conception du calepinage
  // elle-même que le serveur chiffre (`services/devis.py::_exiger_layout`) —
  // il n'y a alors rien à choisir, et bloquer là ferait un bouton mort.
  const varianteManquante = totalVariantes > 0 && !variantes.retenue_id
  // R41-10 — du clic au 201 (ou à l'échec final), le bouton reste occupé : la relance automatique n'est pas un nouveau clic.
  // R41-11 — et DÈS le clic (phase posée avant l'enregistrement préalable), même dans une instance remontée entre-temps.
  // Lot 90 (B72) — l'écriture en cours est celle du CALEPINAGE (le bouton du haut la lit déjà) : l'étape remontée pendant la requête
  // perdait `enCours`, et « Quel matériel garder ? » offrait un bouton actif au-dessus d'un devis en train de s'écrire.
  const occupe = enCours || attendSimulation || phaseDevis != null || ecritureEnCours
  const [longue, setLongue] = useState(false) // ACAL1972 — occupé depuis plus de DELAI_GENERATION_LONGUE_MS
  useEffect(() => {
    if (!occupe) return undefined
    const minuterie = setTimeout(() => setLongue(true), DELAI_GENERATION_LONGUE_MS)
    return () => { clearTimeout(minuterie); setLongue(false) }
  }, [occupe])
  // ACAL2112 — refus connu du document ENREGISTRÉ (tout est déjà en place) : dit d'emblée, jamais après un envoi. Une scène
  // retouchée (« Modules déjà en place » décoché) rend le bouton : le geste enregistre d'abord.
  const refusConnu = sceneRetoucheeVue ? null : refusConnuDuDetail(detail)
  // Lot 69 (devis-bloque) — un point que « Prêt à envoyer ? » sert BLOQUANT refuserait le devis (409) : connu avant l'envoi, le
  // bouton se désactive et dit quoi, où le régler et qui peut déroger. Un approbateur garde le bouton (parcours de dérogation
  // inchangé) ; une lecture absente ou périmée ne désactive rien.
  const bloquantsConnus = usePointsBloquantLeDevis(calepinageId)
  const bloqueAvant = !peutDeroger && bloquantsConnus?.length > 0 ? bloquantsConnus : null
  const desactive = occupe || varianteManquante || !atelierPret || aucuneCochee || refusConnu != null || bloqueAvant != null
  // Lot 93 (Q1) — la raison d'un bouton désactivé pour de bon, lue par le bouton du haut : son clic l'annonce au lieu de ne rien faire.
  const motifDesactive = !desactive || occupe ? undefined
    : varianteManquante ? 'Choisissez d’abord une variante retenue.'
      : aucuneCochee ? 'Cochez au moins une surface.'
        : refusConnu ?? (bloqueAvant ? `Devis bloqué : ${bloqueAvant[0].libelle ?? 'un point à régler'}.` : undefined)

  // L93 — le bouton du bandeau se désactive avec celui-ci (un geste en cours a déjà son propre état occupé, commun aux deux).
  const verrouille = desactive && !occupe
  useEffect(() => {
    const cle = cleVerrouDevis(calepinageId)
    poserIssueDevis(cle, verrouille ? { motif: motifDesactive ?? null } : null)
    return () => poserIssueDevis(cle, null)
  }, [calepinageId, verrouille, motifDesactive])

  const executer = async (appel, { messageServeur, attente = false, geste = 'generer' } = {}) => {
    if (enCours) return
    setRefus(null)
    setConflit(null)
    setConfirmation(null)
    setDevisExistant(null)
    setRetour(null)
    setEnCours(true)
    // D4 — le bouton du HAUT de l'atelier lit ce même état (store des issues du devis, déjà partagé avec la coque).
    // R41-11 — un geste qui tient sa phase (`poserPhaseDevis`) l'a déjà posé, et le retire lui-même à sa fin.
    const tenuParLeGeste = lirePhaseDevis(calepinageId) != null
    const cleCreation = cleIssueDevis(calepinageId, 'creation-en-cours')
    const epoqueCreation = epoqueIssuesDevis(calepinageId)
    if (!tenuParLeGeste) poserIssueDevis(cleCreation, true, { calepinageId, epoque: epoqueCreation })
    try {
      return await appel()
    } catch (erreur) {
      // Passe-outre du directeur (vague 2) — « Annuler » dans le dialogue commun : aucun message. Lot 69 : le
      // couple panneau + onduleur incompatible reste dit près du bouton (quoi et quel champ), même après « Annuler ».
      if (estRefusFranchissable(erreur) && erreur?.response?.data?.code !== 'couple_incompatible') return null
      const statut = erreur?.response?.status
      const data = erreur?.response?.data
      const electrique = bloquageElectrique(erreur)
      if (electrique) {
        // ACAL2145 (B3) — refus électrique reçu APRÈS « Passer outre » (le rejeu porte l'en-tête) : le renvoi avec le
        // motif de dérogation garde ce passe-outre, un seul geste du Directeur porte les deux.
        if (erreur?.config?._passeOutre === true) passeOutreCouple.current = true
        setBloquage((avant) => ({ ...electrique, geste: avant?.geste ?? null }))
        return null
      }
      // ACAL171 — un motif refusé par le serveur se lit SOUS le champ.
      if (statut === 400 && data?.derogation_electrique) {
        setMotifErreur(refusServeur(erreur).message)
        return null
      }
      // ACAL923 — rien ne dimensionne le devis : une QUESTION, jamais « devis figé ».
      if (statut === 409 && data?.code === 'confirmation_taille') {
        // Revue ACAL1738 — le motif structuré du serveur : le bandeau de l'atelier se tait quand il dit la même chose.
        setConfirmation({ detail: data.detail, refus: data.refus, motif: data.motif ?? null })
        return null
      }
      // D-ACAL-276 (ACAL1239) — la pose se simule d'abord : `generer` relance seul. R41-10 : l'attente est posée AVANT le
      // `finally` (le bouton ne redevient jamais cliquable entre deux essais) ; le texte du 409 n'est plus une 3ᵉ phrase.
      // Lot 51 (rejeu 20) — pendant cette attente, une relance sans réponse (statut 0) ou encore en vol (409 « en cours »,
      // clé gardée) est la même attente : ni échec ni conflit, la relance suivante reprend la même demande.
      // P98-02 — de même le calepinage encore tenu par cette simulation (409 `calepinage_occupe`) pendant l'attente.
      const relanceEnVol = attente && (statut === 0
        || (statut === 409 && ['idempotency_en_cours', 'calepinage_occupe'].includes(data?.code)))
      if (relanceEnVol || (statut === 409 && data?.code === 'simulation_en_cours')) {
        poserIssueDevis(cleIssueDevis(calepinageId, 'attente-simulation'), true,
          { calepinageId, epoque: epoqueIssuesDevis(calepinageId) })
        return { simulationEnCours: true }
      }
      // Revue du 26/11 — l'aperçu confirmé ne décrit plus ce qui serait écrit : il est relu (`syncConfirmee`).
      if (statut === 409 && data?.code === 'apercu_perime') {
        apercuPerime.current = true
        return null
      }
      // Lot 69 (D-ACAL-73) — `version_a_confirmer` : le serveur n'a rien écrit et demande la confirmation de la version 2.
      // Ce n'est pas une erreur : l'aperçu est relu et DIT ce que la version 2 portera (`syncConfirmee`).
      if (statut === 409 && data?.code === 'version_a_confirmer') {
        apercuPerime.current = data?.version_annoncee?.message || messageEnvoyeVersion(data?.version_annoncee?.version)
        return null
      }
      if (statut === 409 && data?.code === 'choix_article') {
        demanderLeChoix(data)
        return null
      }
      // Recette R2-22 — le lead a déjà un brouillon libre : rattacher, ou créer un autre devis.
      if (statut === 409 && data?.code === 'devis_existant') {
        setDevisExistant({ detail: data.detail, devis: data.devis, reference: data.reference })
        return null
      }
      // Lot 69 (version2-fin) — calepinage occupé (une simulation le tient) : rien n'a été écrit ; la phrase du serveur
      // et « Réessayer », qui relance le même geste (générer ou mettre à jour), jamais une révision proposée.
      if (statut === 409 && data?.code === 'calepinage_occupe') {
        setRefus({ champ: 'devis', message: phraseLisible(data.detail || MESSAGE_CALEPINAGE_OCCUPE), reessayer: true, geste })
        return null
      }
      // Le pré-vol de composition (`errors`) et le refus par champ se lisent
      // sous le champ qu'ils nomment : seul un `detail` nu est un conflit.
      if (statut === 409 && data?.detail && !Array.isArray(data?.errors)) {
        setConflit({
          detail: phraseLisible(refusServeur(erreur).message),
          revision_possible: !!data?.revision_possible,
        })
        return null
      }
      const refusLu = refusServeur(erreur)
      setRefus(refusLu.serveur
        ? { ...refusLu, message: messageServeur ?? refusLu.message, reessayer: !!messageServeur }
        : { ...refusLu, message: phraseLisible(refusLu.message) })
      return null
    } finally {
      if (!tenuParLeGeste) poserIssueDevis(cleCreation, false, { calepinageId, epoque: epoqueCreation })
      setEnCours(false)
    }
  }

  // ACON46 — garde RÉ-ENTRANTE posée AVANT l'enregistrement préalable : un double
  // clic rapide ne lance qu'UN enregistrement et UN POST (libérée au `finally`).
  // R41-20 — la phase du calepinage aussi : une instance REMONTÉE pendant le geste ne relance rien.
  const unSeulGeste = (geste) => async (...args) => {
    if (enCours || gesteEnCours.current || lirePhaseDevis(calepinageId) != null) return
    gesteEnCours.current = true
    try { return await geste(...args) } finally { gesteEnCours.current = false }
  }

  // ACAL94 — range l'écran d'abord ; `false` = rien ne part au serveur.
  // ACAL1320 — `sansDevis` (resynchroniser) : l'enregistrement ne touche pas au devis lié (la route devis le
  // resynchronisait en même temps) ; le devis attend l'aperçu et la confirmation.
  const enregistrerDabord = async ({ sansDevis = false } = {}) => {
    passeOutreGeste.current = false
    const enregistrer = enregistrerAvantCourant.current
    if (typeof enregistrer !== 'function') return true
    setRefus(null)
    setConflit(null)
    setRetour(null)
    // Lot 69 — scène identique à l'enregistrée (le signal « modifié » de l'atelier, `aDesRetouches`) : ni POST
    // /layout/ ni DELETE /brouillon/ avant le devis. Sans ce signal (écran qui ne le fournit pas), on enregistre.
    let modifiee = true
    try { modifiee = typeof aDesRetouches !== 'function' || !!aDesRetouches() } catch { modifiee = true }
    if (!modifiee) return true
    let resultat = false
    try {
      // ACAL1275 — pas de toast « Aucun changement » avant le devis.
      resultat = await enregistrer(sansDevis ? { silencieux: true, sansDevis: true } : { silencieux: true })
    } catch {
      resultat = false
    }
    // Passe-outre du directeur (vague 2) — « Annuler » dans le dialogue commun :
    // rien ne part, et rien ne s'affiche.
    if (resultat?.passeOutreDecline) return false
    passeOutreGeste.current = resultat?.passeOutre === true
    // Recette R2-23 — enregistrée, mais devis lié refusé : le motif du serveur, jamais « non enregistrée ».
    if (resultat?.enregistre === true && resultat.devisModifie === false) {
      setRefus({ champ: 'devis', message: messageDevisNonModifie(resultat.motif, devisLie) })
      return false
    }
    const ok = resultat !== false
    if (!ok) setRefus({ champ: 'roof_layout', message: MESSAGE_ENREGISTREMENT_ECHOUE })
    return ok
  }

  const genererTenu = async (corps = {}, { relance = false } = {}) => {
    const attente = etatRelanceSimulation(calepinageId)
    clearTimeout(attente.minuterie)
    attente.minuterie = null
    if (!relance) {
      attente.essais = 0
      origineAttente = Date.now() - clicDevisHaut < FENETRE_CLIC_HAUT_MS ? 'haut' : 'bas'
      clicDevisHaut = 0
    }
    if (!(await enregistrerDabord())) { poserAttente(false); return }
    poserPhaseDevis(calepinageId, 'envoi')
    if (!corps.derogation_electrique) {
      setBloquage({ geste: 'generer' })
      passeOutreCouple.current = false // un nouveau geste repart sans passe-outre ; le dialogue le redemandera
    }
    dernierCorps.current = corps
    const passeOutre = Boolean(corps.derogation_electrique) && passeOutreCouple.current
    // T4-X5-007 — chaque refus est dit par cet écran (`executer`) ; ACAL1946 — réponse perdue : la MÊME demande, renvoyée.
    const res = await executer(() => genererSansDoublon(calepinageId, { ...selection, ...corps }, { attente: relance, passeOutre }),
      { messageServeur: MESSAGE_DEVIS_ERREUR_SERVEUR, attente: relance })
    poserAttente(res?.simulationEnCours === true && attente.essais < RELANCES_SIMULATION_MAX)
    if (res?.simulationEnCours) {
      if (attente.essais >= RELANCES_SIMULATION_MAX) {
        setConflit({ detail: SIMULATION_TOUJOURS_EN_COURS, revision_possible: false })
        return
      }
      attente.essais += 1
      // R40-I4b — la relance enregistre par l'`enregistrerAvant` du DERNIER rendu (`enregistrerAvantCourant`) :
      // celui du clic portait le jeton If-Match d'AVANT l'enregistrement du clic ; la relance répondait 409
      // `document_modifie` sur /layout/ et s'arrêtait en silence (rejeu 40 : 131 s sans devis).
      attente.minuterie = setTimeout(() => {
        attente.minuterie = null
        const relancer = relanceurMonte(calepinageId)
        if (relancer) relancer(corps)
        else poserAttente(false) // l'atelier est quitté : plus rien n'attend
      }, DELAI_RELANCE_SIMULATION_MS)
      return
    }
    const nouveau = res?.data?.devis
    if (!nouveau) return
    annoncerDevisGenere(calepinageId) // ACAL1957 — l'atelier relit son contexte : la cible lit ce devis
    // R41-13 — et l'agrégat (CAL17) que CE bouton lit : sans lui, `detail.devis` restait vide et le bas redisait
    // « Générer le devis » sous « Devis … créé » quand le haut disait déjà l'état du devis lié.
    if (onRelire) attendreRelecture(calepinageId, nouveau, detail) // ACAL2137 — sans relecture (tests) : rien n'est attendu
    onRelire?.()
    setBloquage(null)
    setMotif('')
    // Recette R2-22 — rattaché à un brouillon EXISTANT : le dire (jamais « Devis … créé »).
    if (corps.rattacher_devis != null) {
      const manquantesRattache = manquantesElectriques(res.data)
      setRetour({
        messages: [`Calepinage rattaché au devis ${res.data?.reference ?? `#${nouveau}`} : le devis suit `
          + 'maintenant cette conception.', ...messagesDuServeur(res.data)],
        manquantes: manquantesRattache,
        etatTitre: titreEtatElectrique(res.data, manquantesRattache),
        lignes: null,
        inchange: false,
        devisId: null,
        rattache: nouveau,
        suite: 'recharger',
      })
      return
    }
    // ACAL866 — AVEC ou SANS message : la carte « Devis … créé » (jamais de navigation immédiate),
    // les lignes techniques (ACAL95, ACAL171) repliées dessous ; la référence est celle du serveur.
    const manquantes = manquantesElectriques(res.data)
    setRetour({
      // T4-X7-008 — les avertissements de composition (« ce panneau ne convient pas à cet onduleur »…)
      // se lisent SUR la carte du devis créé, jamais repliés ; le technique reste sous « Détails ».
      alertes: messagesDuServeur(res.data, ['avertissements']),
      messages: messagesDuServeur(res.data, ['marques_manquantes']),
      manquantes,
      etatTitre: titreEtatElectrique(res.data, manquantes),
      lignes: null,
      inchange: false,
      devisId: nouveau,
      reference: res.data?.reference ?? null,
      suite: 'ouvrir',
    })
    setCreations((n) => n + 1)
  }
  // R41-11 — occupé DÈS le clic : la phase est posée avant l'enregistrement préalable, retirée au 201 ou à l'échec final
  // (pendant l'attente de la simulation, `attente-simulation` prend le relais sans trou : posée avant ce `finally`).
  const generer = unSeulGeste(async (corps = {}, options = {}) => {
    poserPhaseDevis(calepinageId, 'enregistrement')
    try { return await genererTenu(corps, options) } finally {
      if (!devisAttendus.has(String(calepinageId))) poserPhaseDevis(calepinageId, null)
    }
  })
  // ACAL2137 — l'agrégat relu porte le devis créé : la phase tombe, « Devis à jour » prend la place au même rendu.
  useEffect(() => {
    const attente = devisAttendus.get(String(calepinageId))
    if (attente && detail !== attente.detail && detail?.devis?.id === attente.id) lacherAttenteRelecture(calepinageId)
  }, [calepinageId, detail])
  useEffect(() => { // l'atelier quitté (aucune instance remontée au même tour) : plus rien n'attend
    const cle = String(calepinageId)
    instancesDevis.set(cle, (instancesDevis.get(cle) ?? 0) + 1)
    return () => {
      instancesDevis.set(cle, instancesDevis.get(cle) - 1)
      setTimeout(() => { if (!instancesDevis.get(cle)) lacherAttenteRelecture(calepinageId) }, 0)
    }
  }, [calepinageId])
  // R41-6 — la relance de CETTE instance montée (dernier rendu : jeton If-Match à jour), appelée par la minuterie du calepinage.
  const relancerIci = useEffectEvent((corps) => generer(corps, { relance: true }))
  useEffect(() => {
    const relance = (corps) => relancerIci(corps)
    relanceursSimulation.set(calepinageId, [...(relanceursSimulation.get(calepinageId) ?? []), relance])
    return () => relanceursSimulation.set(calepinageId, (relanceursSimulation.get(calepinageId) ?? []).filter((r) => r !== relance))
  }, [calepinageId])

  const relireEtRecharger = async () => {
    // On RELIT l'agrégat plutôt que de deviner le nouvel état du devis.
    await onRelire?.()
    await onRecharger?.()
  }

  // ACAL1320 — 1er temps : enregistrer l'écran (sans toucher au devis), lire l'aperçu, le montrer. Rien d'écrit au
  // devis. « Rien à changer » se dit et s'arrête là. Revue du 26/11 — `avis` : pourquoi l'aperçu est relu.
  const lireApercu = async (avis = null) => {
    setApercuResync(null)
    setApercuScene(null) // la scène de l'aperçu à venir est lue par l'écran monté à son arrivée
    setAvisApercu(avis)
    setApercuFerme(false)
    setDemandeChoix(null)
    // L93K-2 — la scène que ce verdict jugera : celle de la fiche, ou celle que l'enregistrement va y écrire.
    const jugee = poseModifiee(calepinageId) ? { sceneAvant: sceneEnregistree } : { scene: sceneEnregistree }
    if (!(await enregistrerDabord({ sansDevis: true }))) return
    if (lirePhaseDevis(calepinageId) != null) poserPhaseDevis(calepinageId, 'envoi')
    const params = selection.surfaces_chiffrees ? { surfaces: selection.surfaces_chiffrees.join(',') } : null
    const config = params ? { params, suppressErrorToast: true } : { suppressErrorToast: true }
    const res = await executer(() => calepinageApi.calepinages.apercuResync(calepinageId,
      passeOutreGeste.current ? avecPasseOutre(config) : config))
    if (!res) return
    if (res.config?._passeOutre === true) passeOutreGeste.current = true // « Passer outre » répondu sur l'aperçu
    const data = res.data ?? {}
    if (data.refus_confirmation?.code === 'choix_article') {
      demanderLeChoix(data.refus_confirmation)
      return
    }
    if (data.inchange) {
      setRetour({ messages: messagesDuServeur(data, ['avertissements']), manquantes: [], etatTitre: null, lignes: null,
        inchange: true, texteInchange: MESSAGE_RIEN_A_CHANGER, devisId: null, suite: null, ...jugee })
      return
    }
    setApercuResync(data)
  }
  // R41-11 — « Resynchroniser le devis » enregistre aussi d'abord : occupé dès le clic, comme « Générer ».
  // ACAL2178 (lot 90) — tant qu'un matériel attend son choix, le bouton ramène la question à l'écran au lieu de proposer
  // un remplacement que personne n'a choisi ; `choixFait` : la mise à jour lancée par ce choix.
  const apercevoir = unSeulGeste(async ({ choixFait = false } = {}) => {
    if (!choixFait && choixAttendu && devisEnEcart === devisLie?.id) {
      demanderLeChoix({ avis: MESSAGE_CHOIX_D_ABORD })
      return undefined
    }
    poserPhaseDevis(calepinageId, 'enregistrement')
    try { return await lireApercu() } finally { poserPhaseDevis(calepinageId, null) }
  })

  // 2d temps (confirmé) : la resynchronisation réelle, `sync-devis`, avec ou sans dérogation électrique.
  // Revue du 26/11 (D-ACAL-73) — `apercu_confirme` + `jeton_apercu` (le jeton de L'aperçu montré) ne partent QUE
  // de la carte : sans eux, le serveur n'applique pas les désignations à un envoyé ; jeton périmé ⇒ 409
  // `apercu_perime`, rien n'est écrit et l'aperçu est relu. « Passer outre » rejoue le même corps.
  // Lot 69 (version2-fin) — après une confirmation sans réponse : l'aperçu relu dit-il l'écriture faite ? Devis envoyé
  // (annonce de la version suivante) : le calepinage suit la version créée, relue avec sa référence et son id ;
  // brouillon : plus rien à changer. Sinon `null` (rien n'est affirmé).
  // Lot 69 (version2-duree) — une version 2 se relit 3 minutes (toutes les 10 s) avant tout message d'échec.
  // L'atelier quitté (l'époque des issues avance) arrête la relecture ; le portail remonté, non.
  const relireSyncSansReponse = (annonce, epoqueDuGeste) => (annonce?.remplace ? relireCreationVersion : relireApresEcriture)(async () => {
    const params = selection.surfaces_chiffrees ? { surfaces: selection.surfaces_chiffrees.join(',') } : null
    try {
      const res = await calepinageApi.calepinages.apercuResync(calepinageId,
        params ? { params, suppressErrorToast: true } : { suppressErrorToast: true })
      const apercu = res?.data
      if (annonce?.remplace) {
        const creee = versionCreeeRelue(apercu, annonce)
        return creee ? { version_creee: creee } : null
      }
      return apercu?.inchange === true ? {} : null
    } catch {
      return null // la relecture échoue aussi : rien n'est affirmé
    }
  }, (relu) => relu != null, { poursuivre: () => epoqueIssuesDevis(calepinageId) === epoqueDuGeste })

  const syncConfirmee = async (corps = {}) => {
    if (apercuResync) {
      annonceSync.current = apercuResync.version_creee ?? null
      apercuConfirme.current = apercuResync // P98-06 — ce qui est écrit, pour le dire au succès
    }
    setApercuResync(null)
    setDemandeChoix(null)
    const { derogation_electrique: _derogation, ...confirmation } = corps
    dernierCorpsSync.current = confirmation
    if (!corps.derogation_electrique) setBloquage({ geste: 'sync' })
    apercuPerime.current = false
    // Vague 2 — la confirmation d'un aperçu passé outre porte l'en-tête (la question a déjà été posée dans ce geste).
    const config = corps.apercu_confirme && passeOutreGeste.current
      ? avecPasseOutre({ suppressErrorToast: true }) : { suppressErrorToast: true }
    const annonce = annonceSync.current
    const epoqueDuGeste = epoqueIssuesDevis(calepinageId)
    // Lot 69 (version2-duree) — créer la version 2 a son propre délai (celui du serveur) et sa phrase d'attente ; une
    // réponse qui manque est relue avant d'être dite (pas de toast « La réponse n'est pas arrivée » pendant la relecture).
    const creationVersion = corps.apercu_confirme && annonce?.remplace ? (annonce.version ?? 'nouvelle') : null
    if (creationVersion) config.timeout = DELAI_CREATION_VERSION_MS
    setVersionEnCreation(creationVersion)
    // B61 — la réponse tarde : le contexte (lecture seule) dit si le brouillon est déjà à jour (`devis_lie.a_jour`).
    const veille = corps.apercu_confirme && !creationVersion ? setInterval(async () => {
      const contexte = await calepinageApi.calepinages.designContext(calepinageId).catch(() => null)
      if (veille != null && gesteEnCours.current && contexte?.data?.calepinage?.devis_lie?.a_jour === true) {
        poserPhaseDevis(calepinageId, 'ecrit')
      }
    }, RELECTURE_DEVIS_ECRIT_MS) : null
    const res = await executer(
      () => calepinageApi.calepinages.syncDevis(calepinageId, { ...selection, ...corps }, config)
        .catch(async (err) => {
          // ACAL1439 : une coupure du réseau garde son toast ; le délai dépassé d'une création de version est relu, pas dit.
          if (!creationVersion || err?.code !== 'ECONNABORTED') direSansReponse(err)
          if (err?.response || err?.code === 'ERR_CANCELED' || !corps.apercu_confirme) throw err
          const relu = await relireSyncSansReponse(annonce, epoqueDuGeste)
          if (relu) return { data: { inchange: false, avertissements: [], ...relu } }
          throw Object.assign(new Error(MESSAGE_SYNC_NON_CONFIRMEE),
            { response: { status: 0, data: { detail: MESSAGE_SYNC_NON_CONFIRMEE } } })
        }), { geste: 'sync' }).finally(() => {
      setVersionEnCreation(null)
      clearInterval(veille)
      if (lirePhaseDevis(calepinageId) === 'ecrit') poserPhaseDevis(calepinageId, null)
    })
    if (!res && apercuPerime.current) {
      const avis = typeof apercuPerime.current === 'string' ? apercuPerime.current : MESSAGE_APERCU_RELU
      apercuPerime.current = false
      setBloquage(null)
      await lireApercu(avis)
      return
    }
    if (!res) return
    setBloquage(null)
    setMotif('')
    const data = res?.data ?? {}
    const messages = messagesDuServeur(data)
    const manquantes = manquantesElectriques(data)
    const etatTitre = titreEtatElectrique(data, manquantes)
    const lignes = libelleLignesAjoutees(data.lignes_ajoutees)
    // ACAL95 — « Aucun changement » se DIT ; rien n'a bougé, rien à recharger.
    if (data.inchange) {
      setRetour({ messages, manquantes, etatTitre, lignes: null, inchange: true, devisId: null, suite: null, scene: sceneEnregistree })
      return
    }
    // P98-06 — le succès se dit, avant tout rechargement.
    const phraseSucces = phraseSuccesDevis(apercuConfirme.current, data.version_creee, data)
    // Lot 69 — une version 2 créée (devis envoyé) se dit toujours, avec sa référence et son lien.
    const version = data.version_creee && typeof data.version_creee === 'object' ? data.version_creee : null
    const phraseVersion = typeof version?.message === 'string' && version.message.trim() ? [version.message] : []
    // Quelque chose à lire : le rechargement attend « J'ai lu ».
    if (version || messages.length > 0 || manquantes.length > 0 || lignes) {
      setRetour({ messages: [...phraseVersion, ...messages], manquantes, etatTitre, lignes, inchange: false,
        devisId: null, suite: 'recharger', version })
      toastSuccess(phraseSucces) // la page reste jusqu'à « J'ai lu »
      // Les points à lire restent ; le devis et l'atelier sont relus tout de suite (sans recharger la page).
      onRelire?.()
      annoncerDevisGenere(calepinageId)
      return
    }
    annoncerSuccesDevis(calepinageId, phraseSucces)
    await relireEtRecharger()
  }
  const resynchroniser = unSeulGeste(syncConfirmee)

  const sceneRetouchee = () => {
    try { return typeof aDesRetouches === 'function' && !!aDesRetouches() } catch { return false }
  }
  // La carte confirmée : une scène retouchée depuis l'aperçu ⇒ l'aperçu est relu (enregistré d'abord), jamais confirmé.
  const confirmerApercu = unSeulGeste(async () => {
    if (sceneRetouchee()) {
      await lireApercu(MESSAGE_APERCU_RELU)
      return
    }
    await syncConfirmee({ apercu_confirme: true, jeton_apercu: apercuResync?.jeton })
  })

  // ACAL171 — « Passer outre et générer » : le MÊME geste, relancé avec
  // `derogation_electrique: {motif}` ; un motif vide est refusé sous le champ.
  const passerOutre = async () => {
    const saisi = motif.trim()
    if (!saisi) {
      setMotifErreur(MESSAGE_MOTIF_OBLIGATOIRE)
      return
    }
    setMotifErreur(null)
    const corps = { derogation_electrique: { motif: saisi } }
    if (bloquage?.geste === 'sync') await resynchroniser({ ...dernierCorpsSync.current, ...corps })
    else await generer(corps)
  }

  const confirmerLecture = async () => {
    setRetour(null)
    await relireEtRecharger()
  }

  const reviser = async () => {
    if (!devisLie?.id) return
    // ACAL94 — avertir des retouches non enregistrées, et réviser QUAND MÊME.
    let nonEnregistrees = false
    try { nonEnregistrees = typeof aDesRetouches === 'function' && !!aDesRetouches() } catch { nonEnregistrees = false }
    setRetouches(nonEnregistrees)
    if (nonEnregistrees) toastWarning(MESSAGE_RETOUCHES_NON_ENREGISTREES)
    // ACAL93 — UNE seule fonction de révision (`reviserEtOuvrir`) ; la V2
    // s'ouvre sur sa CONCEPTION.
    if (enCours) return
    setEnCours(true)
    setRefusRevision(null)
    let v2 = null
    try {
      const rendu = await reviserDepuisAtelier({
        devis: devisLie,
        onApres: (nouveau) => { v2 = nouveau },
        navigate: () => { if (v2?.id != null) navigate(`/ventes/devis/${v2.id}/design`) },
        // T4-X7-016 — un refus qui nomme un autre devis se lit sous le bouton (jamais un clic muet).
        onConflit: ({ conflit: texte, successeur }) => setRefusRevision({ texte, successeur }),
      })
      if (rendu?.annule) setRetouches(false)
      if (rendu == null) setRefusRevision((avant) => avant ?? { texte: MESSAGE_REVISION_ECHOUEE, successeur: null })
    } catch {
      setRefusRevision({ texte: MESSAGE_REVISION_ECHOUEE, successeur: null })
    } finally {
      setEnCours(false)
    }
  }
  // T4-X7-016 — ce que la révision a répondu, sous le bouton : le motif du serveur, ou l'échec dit.
  const refusDeRevision = refusRevision && (
    <p className="text-xs text-destructive" role="alert" data-testid="cal-devis-reviser-refus">
      {refusRevision.texte}
      {refusRevision.successeur && (
        <>
          {' '}
          <Link to={`/ventes/devis/${refusRevision.successeur.id}`} className="underline">
            {`Ouvrir ${refusRevision.successeur.reference}`}
          </Link>
        </>
      )}
    </p>
  )

  if (lectureSeule) {
    return (
      <div className="space-y-2" data-testid="cal-bouton-devis">
        <button
          type="button"
          onClick={reviser}
          disabled={enCours}
          data-testid="cal-devis-reviser-lecture-seule"
          className="inline-flex items-center gap-2 border border-brass-400 px-5 py-3 text-base font-bold text-primary-text disabled:cursor-not-allowed disabled:opacity-60"
        >
          {enCours ? 'Création de la nouvelle version…' : LIBELLE_REVISER}
        </button>
        {refusDeRevision}
        {retouches && (
          <p className="text-xs text-primary-text" role="status" data-testid="cal-devis-retouches">
            {MESSAGE_RETOUCHES_NON_ENREGISTREES}
          </p>
        )}
      </div>
    )
  }

  const casesSurfaces = (
    <fieldset>
      <legend className="text-xs font-semibold text-muted-foreground">Surfaces chiffrées par le devis</legend>
      {surfaces.map((s) => (
        <label key={s.cle} className="flex min-h-[44px] items-center gap-2 text-xs text-foreground">
          <input type="checkbox" className="h-5 w-5" checked={!decochees.includes(s.cle)}
            onChange={() => setDecochees((d) => (d.includes(s.cle)
              ? d.filter((c) => c !== s.cle) : [...d, s.cle]))} />
          {`${s.libelle} (${s.modules} ${Number(s.modules) === 1 ? 'module' : 'modules'})`}
        </label>
      ))}
    </fieldset>
  )
  // REFUS SERVEUR — le bandeau NOMME le champ, le message est celui du serveur, mot pour mot. Lot 90 (B73) — à l'étape Documents
  // il tient dans la rangée collée du bouton : il se lit entier sans que la colonne descende et cache « Prêt à envoyer ? ».
  const cadreDuRefus = refus && (
    <div ref={cadreRefus} data-testid="cal-devis-refus" style={compact ? { order: -2, flex: '1 0 100%', maxHeight: '40vh', overflowY: 'auto' } : undefined}
      className="border border-alert-300/40 p-3">
      <p className="text-xs font-semibold text-destructive">
        {libelleChamp(refus.champ)}
      </p>
      <RefusReplie texte={refus.message} classe="mt-1 text-sm text-destructive" role="alert" testId="cal-devis-refus-plus" />
      {refus.reessayer && (
        <button type="button" disabled={enCours}
          onClick={() => (refus.geste === 'sync'
            ? resynchroniser(dernierCorpsSync.current ?? {}) : generer(dernierCorps.current ?? {}))}
          className="mt-2 inline-flex min-h-11 items-center border border-brass-400 px-4 text-sm font-semibold text-primary-text disabled:cursor-not-allowed disabled:opacity-60">
          Réessayer
        </button>
      )}
    </div>
  )
  // Lot 90 (B72) — la question qui retient la mise à jour est parfois loin sous l'écran : elle s'annonce à côté du bouton, qui y mène.
  const questionEnAttente = choixAttendu && devisEnEcart === devisLie?.id && !apercuResync && !occupe
  const pictoFleche = fleche ? <Icone nom="suivant" taille={18} epaisseur={2.2} /> : null
  return (
    <div data-testid="cal-bouton-devis" className={compact
      ? 'flex flex-wrap items-center justify-end gap-x-4 gap-y-2 [&>*:not(details):not(button)]:basis-full' : 'space-y-2'}>
      {choixSurfaces && compact ? (
        <details className="group min-w-0 flex-1 text-xs open:basis-full" data-testid="cal-devis-surfaces">
          <summary className="flex min-h-[44px] cursor-pointer list-none items-center gap-2 text-foreground">
            <span role="status" className="line-clamp-2 min-w-0 group-open:line-clamp-none">{phraseSurfaces || 'Surfaces chiffrées par le devis'}</span>
            <Icone nom="chevron" taille={16} className="flex-none" />
          </summary>
          {casesSurfaces}
        </details>
      ) : null}
      {choixSurfaces && !compact ? casesSurfaces : null}
      {choixSurfaces && aucuneCochee && <p className="text-xs text-destructive" role="status">Cochez au moins une surface</p>}
      {phraseSurfaces && !(choixSurfaces && compact) && <p className="text-xs text-foreground" role="status">{phraseSurfaces}</p>}
      {/* Lot 90 (ACAL1307) — l'action et la ligne « Devis lié » : ce que le pied de Documents garde en vue quand le reste (question
          du matériel, surfaces, refus) est trop haut pour rester collé (feuille 56, `.cal-devis-action`). */}
      <div className={`cal-devis-action ${compact ? 'contents [&>*:not(button)]:basis-full' : 'space-y-2'}`}>
      {compact && cadreDuRefus}
      {devisFige && (actionEtape || !passeOutreFige) ? (
        // ACAL351 S-H (rejeu 23) — un devis figé n'est jamais l'action de l'étape : la phrase du haut, en texte. Lot 55
        // (point 2) — en Avancé aussi, sauf pour le compte qui passe outre : son bouton à filet le dit (`passeOutreFige`).
        <p className="text-sm font-semibold text-foreground" role="status">{devisFige}</p>
      ) : devisFigeSigne ? (
        // D-ACAL-223 — la phrase du devis signé resté aux anciennes règles se lit telle que le serveur la SERT (ligne « Un seul
        // chiffre de production » de « Prêt à envoyer ? ») ; un devis signé à jour, ou sans lecture en mémoire : aucune phrase.
        phraseServie === MESSAGE_DEVIS_SIGNE
          ? <p className="text-sm text-foreground" role="status" data-testid="cal-devis-signe">{phraseServie}</p> : null
      ) : devisAJour ? (
        <EtatDevisAJour devis={devisLie} onResynchroniser={resynchroniserAJour} desactive={desactive} calepinageId={calepinageId} />
      ) : devisLie ? (
        <button
          type="button"
          onClick={() => apercevoir()}
          disabled={desactive}
          data-testid="cal-resynchroniser-devis" data-motif={motifDesactive}
          aria-busy={occupe || undefined}
          className={classeDuBouton}
        >
          {occupe ? (versionEnCreation ? libelleCreationVersion(versionEnCreation)
            : libelleDevisOccupe(phaseDevis, { resynchro: true })) : passeOutreFige ?? 'Resynchroniser le devis'}
          {pictoFleche}
        </button>
      ) : (
        <>
        {/* Lane E9 (T4-X5-010) — avant le bouton : le matériel que chaque option du devis portera. */}
        {!lectureSeule && <ApercuMaterielDevis calepinageId={calepinageId} signature={detail?.layout_hash ?? ''}
          surfaces={selection.surfaces_chiffrees ?? null} />}
        <button
          type="button"
          onClick={() => generer()}
          disabled={desactive}
          data-testid="cal-generer-devis" data-motif={motifDesactive}
          aria-busy={occupe || undefined}
          className={classeDuBouton}
        >
          {occupe ? libelleDevisOccupe(phaseDevis, { attente: attendSimulation }) : 'Générer le devis'}
          {pictoFleche}
        </button>
        {occupe && longue && !attendSimulation && (
          <p className="text-sm text-muted-foreground" role="status" data-testid="cal-devis-generation-continue">
            {PHRASE_GENERATION_CONTINUE}</p>
        )}
        {attendSimulation && !attenteDiteEnHaut && (
          <p className="text-sm text-muted-foreground" role="status" data-testid="cal-devis-attente-simulation">
            {PHRASE_ATTENTE_SIMULATION}
          </p>
        )}
        </>
      )}

      {/* ACAL1705 — le devis lié se rouvre d'un clic après rechargement : le lien est lu sur
          `Calepinage.devis` (agrégat servi), jamais sur l'état de la séance. */}
      {/* L93K-3 — « Devis à jour · DEV-… » et « Ouvrir le devis » le disent déjà : jamais le numéro deux fois, sur cinq lignes. */}
      {devisLie?.reference && (!devisAJour || questionEnAttente) && (
        <p className="text-xs text-muted-foreground">
          Devis lié :{' '}
          {devisLie.id ? (
            <Link to={`/ventes/devis/${devisLie.id}`} data-testid="cal-devis-lie-lien"
              className="inline-flex min-h-11 items-center font-semibold text-primary-text underline">
              {devisLie.reference}
            </Link>
          ) : <span className="text-foreground">{devisLie.reference}</span>}
          {questionEnAttente && (
            <button type="button" data-testid="cal-devis-question-attend"
              onClick={() => amenerDansLaVue(document.getElementById(ID_QUESTION_MATERIEL), 'start')}
              className="block text-left font-semibold text-primary-text underline pointer-coarse:min-h-11">
              Avant la mise à jour : quel matériel garder ?
            </button>
          )}
        </p>
      )}
      </div>

      {/* ACAL109 (D-ACAL-2) — ce que « Générer le devis » chiffre, DIT : la
          conception courante, dont la variante retenue fait partie. */}
      {totalVariantes > 0 && variantes.retenue_id && (
        <p className="text-xs text-muted-foreground" data-testid="cal-devis-ce-qui-est-chiffre">
          Générer le devis chiffre la conception courante : la variante retenue en
          fait partie (la retenir l’y a écrite).
        </p>
      )}

      {/* La raison de la désactivation, TOUJOURS dite : un bouton grisé sans
          explication est une impasse silencieuse. */}
      {varianteManquante && (
        <p className="text-xs text-muted-foreground" role="status"
          data-testid="cal-devis-variante-manquante">
          Choisissez d’abord une variante retenue.
        </p>
      )}

      {refusConnu && !occupe && (
        <p className="text-sm text-destructive" role="status" data-testid="cal-devis-refus-connu">{refusConnu}</p>
      )}

      {bloqueAvant && !bloquage?.bloquants && !occupe && (
        <div className="cal-devis-bloque min-w-0 text-sm" role="status" data-testid="cal-devis-bloque-avant">
          <p className="font-semibold text-destructive">
            {`Devis bloqué : ${[...new Set(bloqueAvant.map((p) => p.libelle).filter(Boolean))].join(', ') || 'un point à régler'}.`}
          </p>
          {bloqueAvant[0].cause ? (
            <RefusReplie texte={bloqueAvant[0].cause} classe="text-xs text-foreground" testId="cal-devis-bloque-plus" />
          ) : null}
          <Link {...destinationRegler(calepinageId, { cible: bloqueAvant[0].cible })} data-testid="cal-devis-bloque-regler"
            className="inline-flex min-h-11 items-center text-sm font-semibold text-primary-text underline">
            {etapeDuPoint(bloqueAvant[0]) ? `Régler dans ${etapeDuPoint(bloqueAvant[0])}` : 'Régler'}
          </Link>
          {bloqueAvant.some((p) => p.etape === ETAPE_DEROGEABLE) && (
            <p className="text-xs text-muted-foreground" data-testid="cal-devis-bloque-derogation">Un approbateur peut déroger.</p>
          )}
        </div>
      )}

      {!compact && cadreDuRefus}

      {/* ACAL171 — refus ÉLECTRIQUE : les bloquants du serveur, mot pour mot ;
          la dérogation n'est offerte qu'à un approbateur. */}
      {bloquage?.bloquants && (
        <div ref={cadreBloquants} role="alert" className="min-w-0 max-w-full break-words border border-alert-300/40 p-3"
          data-testid="cal-devis-bloquants">
          {/* ACAL935 — « Bloquant : N », les mêmes mots que le résumé (`etatVerdict.js`) ; N = les points listés. */}
          <p className="text-sm font-semibold text-destructive">
            {libelleEtat('bloquant', bloquage.bloquants.length).libelle}
          </p>
          {/* Lot 69 (devis-bloque, point 2) — le texte du serveur peut être long : replié comme tout refus du pied. */}
          {bloquage.detail && (
            <RefusReplie texte={bloquage.detail} classe="text-sm text-destructive" testId="cal-devis-bloquants-plus" />
          )}
          <ul className="mt-1 space-y-1 text-sm text-destructive">
            {bloquage.bloquants.map((b, i) => (
              <li key={`${b?.code ?? 'b'}-${i}`} data-testid="cal-devis-bloquant">
                {texteBloquant(b)}
                {b?.detail && <span className="block text-xs text-muted-foreground">{texteBloquant(b.detail)}</span>}
                {/* R52 (ACAL867) — le contrôle rouge se règle d'ici : « Régler » ouvre l'endroit du réglage. */}
                <Link {...destinationRegler(calepinageId, b)} data-testid="cal-devis-regler"
                  className="inline-flex min-h-11 items-center text-sm font-semibold text-primary-text underline">
                  {etapeDuPoint(b) ? `Régler dans ${etapeDuPoint(b)}` : 'Régler'}
                </Link>
              </li>
            ))}
          </ul>
          {bloquage.derogationPossible && (peutDeroger ? (
            <div className="mt-3 space-y-2">
              <label className="block text-xs text-foreground" htmlFor="cal-devis-motif">
                Motif de la dérogation
              </label>
              <textarea
                id="cal-devis-motif"
                value={motif}
                onChange={(e) => { setMotif(e.target.value); setMotifErreur(null) }}
                data-testid="cal-devis-motif"
                className="w-full border border-border bg-transparent p-2 text-sm"
              />
              {motifErreur && (
                <p className="text-xs text-destructive" role="alert" data-testid="cal-devis-motif-erreur">
                  {motifErreur}
                </p>
              )}
              <button
                type="button"
                onClick={passerOutre}
                disabled={enCours}
                data-testid="cal-devis-passer-outre"
                className="inline-flex items-center gap-2 border border-alert-300 px-4 py-2 text-sm font-bold text-destructive disabled:cursor-not-allowed disabled:opacity-60"
              >
                {bloquage.geste === 'sync' ? 'Passer outre et resynchroniser' : 'Passer outre et générer'}
              </button>
            </div>
          ) : (
            <p className="mt-2 text-xs text-muted-foreground" data-testid="cal-devis-derogation-reservee">
              {MESSAGE_DEROGATION_RESERVEE}
            </p>
          ))}
        </div>
      )}

      {/* ACAL94 — la révision part, mais les retouches non enregistrées sont DITES. */}
      {retouches && (
        <p className="text-xs text-primary-text" role="status" data-testid="cal-devis-retouches">
          {MESSAGE_RETOUCHES_NON_ENREGISTREES}
        </p>
      )}

      {/* ACAL2178 — le devis en brouillon et le calepinage diffèrent : le vendeur choisit lequel garder. */}
      {devisLie?.statut === 'brouillon' && !lectureSeule && !apercuResync && (
        <EcartsDevis calepinageId={calepinageId} signature={detail?.layout_hash ?? ''} desactive={desactive}
          demande={demandeChoix} onDifferences={noterLesEcarts}
          // « Garder le devis » change le calepinage : fiche et dossier relus (jamais la page rechargée), puis la mise à jour.
          onChoisi={async (garde, { mettreAJour = true } = {}) => {
            if (Object.values(garde).includes('devis') || !mettreAJour) { onRelire?.(); await onRafraichir?.() }
            if (mettreAJour) await apercevoir({ choixFait: true })
            else setDemandeChoix(null)
          }} />
      )}

      {/* ACAL1320 — ce que la resynchronisation changera, DIT avant d'agir ; rien n'est écrit avant « Confirmer ». */}
      {apercuResync && (
        <ApercuResync apercu={apercuResync} avis={avisApercu} enCours={enCours}
          calepinageId={calepinageId} devisId={devisLie?.id} peutDeroger={peutDeroger} onConfirmer={() => confirmerApercu()} onAnnuler={() => setApercuResync(null)} />
      )}
      {versionEnCreation && (
        <p className="text-sm text-foreground" role="status" data-testid="cal-devis-creation-version">
          {`${libelleCreationVersion(versionEnCreation)} Cela peut prendre quelques minutes : l’écran dira la référence `
            + 'de la version créée. Le devis envoyé ne change pas.'}
        </p>
      )}
      {apercuFerme && !apercuResync && (
        <p className="text-xs text-primary-text" role="status" data-testid="cal-devis-resync-ferme">{MESSAGE_APERCU_FERME}</p>
      )}

      {/* ACAL95 — le retour du serveur, LU avant de poursuivre. */}
      {retour && retour.suite === 'ouvrir' && retour.devisId && (
        <CarteDevisCree
          devisId={retour.devisId}
          reference={retour.reference}
          amenerA={creations}
          onRevenir={() => setRetour(null)}
          alertes={retour.alertes ?? []}
          etat={titreCarte}
          aDetails={retour.messages.length > 0 || retour.manquantes?.length > 0}
        >
          <div data-testid="cal-devis-avertissements">
            {retour.manquantes?.length > 0 && (
              <div data-testid="cal-devis-indetermine">
                <p className="text-sm text-foreground" role="status">
                  {titreCarte}
                </p>
                <ul className="mt-1 space-y-1 text-sm text-primary-text">
                  {retour.manquantes.map((m) => <li key={m}>{m}</li>)}
                </ul>
              </div>
            )}
            {retour.messages.length > 0 && (
              <ul className="mt-1 space-y-1 text-sm text-primary-text">
                {retour.messages.map((m) => <li key={m}>{m}</li>)}
              </ul>
            )}
          </div>
        </CarteDevisCree>
      )}
      {retour && !(retour.suite === 'ouvrir' && retour.devisId) && (
        <div className="border border-brass-400/40 p-3" data-testid="cal-devis-avertissements">
          {retour.inchange && (
            <p className="text-sm text-foreground" role="status">{retour.texteInchange ?? 'Aucun changement'}</p>
          )}
          {retour.lignes && (
            <p className="text-sm text-foreground" role="status">{retour.lignes}</p>
          )}
          {titreCarte && !(retour.manquantes?.length > 0) && (
            <p className="text-sm font-semibold text-foreground" role="status" data-testid="cal-devis-etat">
              {titreCarte}
            </p>
          )}
          {retour.manquantes?.length > 0 && (
            <div data-testid="cal-devis-indetermine">
              <p className="text-sm text-foreground" role="status">
                {titreCarte}
              </p>
              <ul className="mt-1 space-y-1 text-sm text-primary-text">
                {retour.manquantes.map((m) => <li key={m}>{m}</li>)}
              </ul>
            </div>
          )}
          {retour.messages.length > 0 && (
            <ul className="mt-1 space-y-1 text-sm text-primary-text" role="status">
              {retour.messages.map((m) => <li key={m}>{m}</li>)}
            </ul>
          )}
          {retour.rattache && (
            <Link to={`/ventes/devis/${retour.rattache}`}
              className="mt-2 inline-flex min-h-[44px] items-center text-sm text-foreground underline">
              Voir le devis
            </Link>
          )}
          {retour.version?.id != null && (
            <Link to={`/ventes/devis/${retour.version.id}`} data-testid="cal-devis-version-creee"
              className="mt-2 inline-flex min-h-[44px] items-center text-sm text-foreground underline">
              {`Ouvrir la version ${retour.version.version}${retour.version.reference ? ` (${retour.version.reference})` : ''}`}
            </Link>
          )}
          {retour.suite === 'recharger' && (
            <button
              type="button"
              onClick={confirmerLecture}
              data-testid="cal-devis-j-ai-lu"
              className="mt-3 inline-flex items-center gap-2 border border-brass-400 px-4 py-2 text-sm font-bold text-primary-text"
            >
              J’ai lu
            </button>
          )}
        </div>
      )}

      {/* ACAL923 — la question de confirmation : le texte du serveur, mot pour mot. */}
      {confirmation && (
        <div className="border border-warning/40 bg-warning/10 p-3" data-testid="cal-devis-confirmation-taille">
          <p className="text-sm text-foreground" role="alert">{confirmation.detail}</p>
          {/* ACAL1738 — la consigne « renseignez la facture » que la phrase du cadre dit déjà n'est pas répétée
              en sous-ligne ; une autre précision du serveur (R2-17 : la cible des factures) reste lue. */}
          {confirmation.refus && !(CONSIGNE_FACTURE.test(confirmation.detail ?? '') && CONSIGNE_FACTURE.test(confirmation.refus))
            && <p className="mt-1 text-xs text-muted-foreground">{confirmation.refus}</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => generer({ ...dernierCorps.current, confirmer_taille: true })}
              disabled={enCours}
              className="inline-flex min-h-[44px] items-center border border-brass-400 px-4 py-2 text-sm font-bold text-primary-text disabled:cursor-not-allowed disabled:opacity-60"
            >
              Confirmer et générer
            </button>
            {detail.lead?.id && (
              <Link to={`/crm/leads/${detail.lead.id}`}
                className="inline-flex min-h-[44px] items-center px-4 py-2 text-sm text-foreground underline">
                Renseigner la facture du lead
              </Link>
            )}
          </div>
        </div>
      )}

      {/* Recette R2-22 (D-ACAL-1) — le lead a déjà un brouillon libre : le texte du serveur, et
          le choix explicite. Un devis envoyé ou accepté n'est jamais proposé (refus serveur). */}
      {devisExistant && (
        <div className="border border-warning/40 bg-warning/10 p-3" data-testid="cal-devis-existant">
          <p className="text-sm text-foreground" role="alert">{devisExistant.detail}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => generer({ ...dernierCorps.current, rattacher_devis: devisExistant.devis })}
              disabled={enCours}
              className="inline-flex min-h-[44px] items-center border border-brass-400 px-4 py-2 text-sm font-bold text-primary-text disabled:cursor-not-allowed disabled:opacity-60"
            >
              {`Rattacher ce calepinage au devis ${devisExistant.reference ?? `#${devisExistant.devis}`}`}
            </button>
            <button
              type="button"
              onClick={() => generer({ ...dernierCorps.current, creer_autre_devis: true })}
              disabled={enCours}
              className="inline-flex min-h-[44px] items-center border border-border px-4 py-2 text-sm text-foreground disabled:cursor-not-allowed disabled:opacity-60"
            >
              Créer un autre devis
            </button>
            <Link to={`/ventes/devis/${devisExistant.devis}`}
              className="inline-flex min-h-[44px] items-center px-4 py-2 text-sm text-foreground underline">
              Ouvrir le devis existant
            </Link>
          </div>
        </div>
      )}

      {/* 409 — le devis est figé (accepté, refusé, expiré ou remplacé). Le motif
          est celui du serveur ; l'écran choisit seulement d'offrir, ou non, la révision. */}
      {conflit && (
        <div ref={cadreConflit} role="alert" className="border border-brass-400/40 p-3" data-testid="cal-devis-conflit">
          <RefusReplie texte={conflit.detail} classe="text-sm text-foreground" role="status" testId="cal-devis-conflit-plus" />
          {conflit.revision_possible && (
            <button
              type="button"
              onClick={reviser}
              disabled={enCours}
              data-testid="cal-devis-reviser"
              className="mt-3 inline-flex items-center gap-2 border border-brass-400 px-5 py-3 text-base font-bold text-primary-text disabled:cursor-not-allowed disabled:opacity-60"
            >
              {enCours ? 'Création de la nouvelle version…' : LIBELLE_REVISER}
            </button>
          )}
          {refusDeRevision}
        </div>
      )}
    </div>
  )
}

/** R41-23 — « Devis à jour » : UN rendu pour le haut (BarreProjet, suffixe `-haut`) et le bas (ici) — coche + libellé,
    « Ouvrir le devis » toujours là, « Resynchroniser le devis » en lien discret. Les deux bandes ne peuvent plus diverger. */
/** Lot 66 / relance — le devis porte la pose enregistrée, mais la simulation servie est périmée : la phrase entière. */
export const PHRASE_DEVIS_SIMULATION_PERIMEE = ('La simulation de la pose n’est plus à jour : la production portée par le '
  + 'devis ne vient pas d’une simulation de cette pose. Relancez la simulation.')

export function EtatDevisAJour({ devis, onResynchroniser, desactive = false, suffixe = '', gabarit = null, calepinageId = null }) {
  // ACAL2099 — le libellé se tronque dans le bandeau (classe `cal-etat-texte`), le texte entier reste dans `title`.
  // R44-9 — c'est « Devis à jour · » qui cède, jamais le numéro du devis (`cal-etat-reference`, entier).
  // Lot 66 / relance (calepinage 2366) — simulation servie périmée : jamais « Devis à jour » ni la coche.
  const perimee = useSimulationPerimee(calepinageId)
  const mot = perimee ? 'Simulation à relancer' : 'Devis à jour'
  const libelle = perimee ? PHRASE_DEVIS_SIMULATION_PERIMEE : devis.reference ? `${mot} · ${devis.reference}` : mot
  const classeEtat = perimee ? 'cal-etat-modifie' : 'cal-etat-ok'
  const etat = (
    <span className={classeEtat} role="status" title={libelle}>
      {!perimee && <Icone nom="coche" taille={16} epaisseur={2.2} />}
      <span className="cal-etat-texte">{devis.reference ? `${mot} ·` : mot}</span>
      {devis.reference && <>{' '}<span className="cal-etat-reference">{devis.reference}</span></>}
    </span>
  )
  const liens = (
    <>
      <Link to={`/ventes/devis/${devis.id}`} data-testid={`cal-ouvrir-devis${suffixe}`}
        className="inline-flex min-h-11 items-center font-semibold underline">
        Ouvrir le devis
      </Link>
      <button type="button" onClick={onResynchroniser} disabled={desactive} data-testid={`cal-resynchroniser-devis${suffixe}`}
        title={gabarit ? 'Resynchroniser le devis' : undefined}
        className="inline-flex min-h-11 items-center text-muted-foreground underline disabled:cursor-not-allowed disabled:opacity-60">
        Resynchroniser le devis
      </button>
    </>
  )
  if (gabarit) {
    // ACAL2099 + R44-9 — dans le bandeau, le bloc occupe EXACTEMENT la place du bouton qu'il remplace : un gabarit caché du
    // même bouton (`cal-bouton-devis`, même libellé) fixe la largeur de la case, l'état et les liens s'y posent sur deux lignes.
    // R46-3 (rejeu 11) — la case de ~140 px coupait « Devis à jour » (« D… ») et « Resyn… » : 1re ligne « ✓ Devis à jour · »
    // entier, 2e ligne le numéro (lien qui ouvre le devis, nommé « Ouvrir le devis DEV-… ») et la resynchronisation en icône nommée.
    const ouvrir = devis.reference ? `Ouvrir le devis ${devis.reference}` : 'Ouvrir le devis'
    return (
      <div className="cal-devis-a-jour cal-devis-a-jour-borne text-sm" data-testid={`cal-devis-a-jour${suffixe}`}>
        <BoutonMarine className="cal-bouton-devis cal-devis-gabarit" aria-hidden="true" tabIndex={-1} disabled>{gabarit}</BoutonMarine>
        <div className="cal-devis-a-jour-corps">
          <span className={`${classeEtat} cal-etat-bandeau`} role="status" title={libelle}>
            <span className="cal-etat-ligne">
              {!perimee && <Icone nom="coche" taille={14} epaisseur={2.2} />}
              <span className="cal-etat-texte">{devis.reference ? `${mot} ·` : mot}</span>
            </span>
            <span className="cal-etat-ligne">
              {' '}
              <Link to={`/ventes/devis/${devis.id}`} data-testid={`cal-ouvrir-devis${suffixe}`} title={ouvrir} aria-label={ouvrir}
                className="cal-etat-reference font-semibold underline">
                {devis.reference || 'Ouvrir le devis'}
              </Link>
              <button type="button" onClick={onResynchroniser} disabled={desactive} data-testid={`cal-resynchroniser-devis${suffixe}`}
                title="Resynchroniser le devis" aria-label="Resynchroniser le devis"
                className="cal-etat-resync text-muted-foreground underline disabled:cursor-not-allowed disabled:opacity-60">
                <RefreshCw size={14} strokeWidth={2} aria-hidden="true" />
              </button>
            </span>
          </span>
        </div>
      </div>
    )
  }
  return (
    <div className="cal-devis-a-jour flex flex-wrap items-center gap-x-4 gap-y-1 text-sm" data-testid={`cal-devis-a-jour${suffixe}`}>
      {etat}
      {liens}
    </div>
  )
}

const MESSAGE_CHOIX_D_ABORD = 'Choisissez d’abord quel matériel garder : la mise à jour du devis suivra votre choix.'

/** D-ACAL-106 — sans le droit de la route `generer-devis` (`calepinage_gerer`, usePeutGenererDevis), ni génération, ni resynchronisation,
    ni révision n'est proposée (le Technicien relève, il ne chiffre pas). Le serveur reste l'autorité. */
export default function BoutonDevis(props) {
  const peut = usePeutGenererDevis()
  return peut ? <BoutonDevisCalepinage {...props} /> : null
}
