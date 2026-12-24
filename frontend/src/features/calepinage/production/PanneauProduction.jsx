import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { AlertTriangle } from 'lucide-react'
import calepinageApi from '../../../api/calepinageApi'
import { useHasPermission } from '../../../hooks/useHasPermission'
import { dateHeureMaroc, formatDate, formatNumber, formatPercent } from '../../../lib/format'
import { Button, Card } from '../../../ui'
import ListeManques from './ListeManques'
import RetourAtelier from '../atelier/RetourAtelier'
import {
  libelleBouton, cibleDuManque, etatCalcul, lienReglage, refusDepuisErreur, refusDepuisJob, refusRenvoieAuxReglages,
} from './suiviSimulation'
import { premierOngletEtape } from '../atelier/parcoursGuide' // ACAL1639 — l'onglet qui ouvre une étape
import { lienManque } from './lienManque'
import { EcartPvgis, IncertitudeSigma, ReglagesUtilises, SourceMeteo, Suppose } from './BandeauProvenanceProduction'
import { estIncomplet, inscrirePeremptionDatee } from './BandeauProvenanceProduction.helpers'
import TapisHoraire from './TapisHoraire'
import GraphiqueMensuel from './GraphiqueMensuel'
import ResultatHeros from './ResultatHeros'
import PartiesProduction from './PartiesProduction'
import PourquoiProduction from './PourquoiProduction'
import LigneSurLaDuree from './LigneSurLaDuree'
import CartePostesPertes from './CartePostesPertes'
import LigneValeursPubliees from './LigneValeursPubliees'
import ResultatIncomplet from './ResultatIncomplet'
import { raisonPartAbsente } from './chiffresServis'
import {
  kwh, nonPublie, pourcentagePerf,
} from './ResultatHeros.helpers'
import useSuiviJob from './useSuiviJob'
import {
  champOuRegler, conceptionRefuseeDeLEchec, conceptionRefuseeDuJob, conceptionRefuseeServie, publierConceptionRefusee, publierRefus,
  useConceptionRefusee,
} from './refusPublie'
import { reprendreSimulationAuto } from './simulationAuto'
import { PHRASE_SIMULATION_EN_COURS, PHRASE_SIMULATION_NON_SUIVIE, p50Frais, relireResultatPartage, useRelectureTantQueSimulation } from '../atelier/simulationFraiche'
import useResultatDeLaPose from './resultatDeLaPose'
import EtatEcranAtelier from '../atelier/EtatEcranAtelier'
import { HAUTEUR_RESERVEE } from '../atelier/onglets'
import { ecrireOuRetrouver, estDelaiDepasse, messageLectureSimulation } from '../delaiReseau'
import { memeReglage, phraseSansReponse } from '../electrique/ecritureElectrique'
import { useModeExpert } from '../atelier/modeExpert'
import useExpertParUrl from './useExpertParUrl'
import CarteFluxEnergie from './CarteFluxEnergie'
import ChargesAjoutees from './ChargesAjoutees'
import Pourquoi from '../commun/Pourquoi'
import PrixARenseigner from '../commun/PrixARenseigner'
import CorrectionFiche from '../commun/CorrectionFiche'
import { phrasePrixARenseigner, postesDuMotif } from '../commun/prixARenseigner.helpers'
import { useLectureServie } from '../atelier/coque/etapes/panneaux/lectures'
import ZoneEcriture from '../commun/ZoneEcriture'

/* ============================================================================
   CAL236 — LE PANNEAU « PRODUCTION » DU MODULE.
   ----------------------------------------------------------------------------
   Constat (PACT11) : toute la chaîne de simulation est déjà backend (CAL138
   par pan, CAL139 pertes, CAL142 P50/P90) mais aucun écran ne montre le
   RÉSULTAT — ce panneau comble ce trou, alimenté PAR le contrat partagé
   `apps/calepinage/contract_samples/calepinage_resultat.json` (CAL244,
   `resultat_calepinage`) via `calepinageApi.calepinages.resultat(id)`.

   AUCUN CALCUL CÔTÉ ÉCRAN. Chaque grandeur affichée est EXACTEMENT celle que
   le serveur renvoie sous `production` ; ce panneau ne fait que la mettre en
   forme (`formatNumber`/`formatPercent`, jamais `toLocaleString`).

   LA DISCIPLINE DU NULL (même que `VariantesCompare.jsx`, CAL42) : le contrat
   distingue un calepinage POSÉ-mais-NON-SIMULÉ (`simule: false`, toutes les
   grandeurs de `production` valent `null`) d'un calepinage simulé. `null`
   s'affiche « non calculée », JAMAIS `0` — un `0 kWh` se lirait « cette
   toiture ne produit rien » là où personne n'a lancé de simulation. Un pan
   SANS module affiche en revanche un vrai `0` (`modules: 0`, une mesure), pas
   « non calculée » : `formatNumber` ne confond jamais les deux, il ne rend
   « — » QUE sur `null`/`undefined`.
   ========================================================================== */

const MOIS = [
  'Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin',
  'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre',
]

function BandeauNonSimule({ avertissements }) {
  const raison = avertissements?.[0]
    || 'Calepinage non simulé : aucune valeur de production n\'a encore été calculée.'
  return (
    <div
      className="flex items-start gap-2 rounded-md border border-warning/40 bg-warning/10 p-3 text-sm"
      data-testid="cal236-non-simule"
    >
      <AlertTriangle size={16} className="mt-0.5 shrink-0 text-warning" aria-hidden="true" />
      <span>{raison}</span>
    </div>
  )
}

/* ============================================================================
   CALX48 — LE BANDEAU DE PÉREMPTION (CALX70), JAMAIS UN CHIFFRE TROMPEUR.
   ----------------------------------------------------------------------------
   `simulation_perimee: true` veut dire que le document a changé DEPUIS le
   dernier calcul : les blocs sont déjà tous à `null` côté serveur (CALX70,
   D-CALX 14), donc l'état vide existant affiche déjà « non calculée » partout
   — ce bandeau ajoute seulement le MOT JUSTE (« périmé », pas « jamais
   lancé ») et la date du calcul devenu obsolète, EXACTEMENT le `motif` publié.
   ========================================================================== */
export function BandeauPerime({ motif, calepinageId = null }) {
  // Lot 52 (point 6) — monté pour un calepinage, il fait taire la ligne non datée du bandeau de provenance.
  useEffect(() => inscrirePeremptionDatee(calepinageId), [calepinageId])
  const texte = motif
    || 'Simulation périmée : le document ou un réglage de la société a changé depuis le dernier calcul.'
  return (
    <div
      className="flex items-start gap-2 rounded-md border border-warning/40 bg-warning/10 p-3 text-sm"
      data-testid="calx48-perime"
      role="status"
    >
      <AlertTriangle size={16} className="mt-0.5 shrink-0 text-warning" aria-hidden="true" />
      <span>{texte}</span>
    </div>
  )
}

/* ============================================================================
   ACAL125 — LE BOUTON DE CALCUL UNIQUE, PARTAGÉ PAR LES QUATRE ÉCRANS.
   ----------------------------------------------------------------------------
   Un seul bouton, toujours visible pour qui peut gérer (`calepinage_gerer`),
   dont le libellé dit l'état RÉEL du résultat servi : « Lancer » (jamais
   simulé), « Relancer la simulation » (périmé ; « Relancer (réglages modifiés) » quand le serveur prouve la cause), « Recalculer »
   (frais ; R27-4 : sans `forcer`, le serveur dit « déjà calculé » sur-le-champ). Il suit le travail de fond par
   `moteur/resultat/<job_id>/` avec les statuts réels du serveur
   (`suiviSimulation.js` : queued/running = attente, done = succès, failed =
   refus structuré nommant le champ) et la liste NOMMÉE de ce qui manque,
   publiée par le serveur (`avertissements`) — jamais devinée ici. Il n'est
   PAS désactivé quand aucun poste de perte n'est saisi : le service
   n'en exige aucun.
   ========================================================================== */
// ACAL774 — le lien d'un refus qui ne se corrige pas dans les réglages (`plans`, `site.pin`).
// ACAL1639 — la cible SERVIE qui nomme une étape (Toit, Panneaux) ouvre CETTE étape (son écran, jamais la feuille
// « Avancé » : `state.etapeChoisie`, comme le clic sur l'étape) ; cible nulle ou absente : la table par champ.
export function LienHorsReglages({ calepinageId, champ, cible = null, motif = '' }) {
  const ou = cibleDuManque(champ, cible, motif) // R26-9 — `motif` : le pan nommé d'un refus d'angle
  if (!ou) return null
  const vers = ou.etape ? lienManque(calepinageId, { onglet: premierOngletEtape(ou.etape), pan: ou.pan, angle: ou.angle })
    : lienManque(calepinageId, ou.cible)
  return (
    <>
      {' '}
      <Link to={vers} state={ou.etape ? { etapeChoisie: true } : undefined}
        className="inline-flex min-h-11 items-center underline" data-testid="acal774-lien">{ou.libelle}</Link>
    </>
  )
}

/* Lot 41 — la simulation a RÉUSSI mais le moteur refuse la conception (`resultat.conception_refusee` du job, publié par
   le bouton de calcul) : une ALERTE près du résultat (pas une panne), la phrase servie telle quelle et, quand l'écran sait
   où se règle le champ, le lien qui y mène. Jamais la clé du champ ni un numéro. Rien sans refus. */
// R42-1 (préparation) — `donnees` : le résultat déjà lu par l'écran ; sa clé servie `conception_refusee` (présente, même
// `null`) gagne sur l'état publié en mémoire après un job ; absente, la mémoire seule (comportement d'avant).
/* Lot 73 (P87-1) — un motif qui nomme des postes sans prix est dit court, la liste repliée ; tout autre, tel quel. */
function CorrectionDuLead({ calepinageId, champ, objet }) {
  const { donnees } = useLectureServie('contexte', calepinageId)
  return <CorrectionFiche leadId={donnees?.calepinage?.lead} champ={champ} objet={objet} />
}

function MotifRefus({ calepinageId, motif }) {
  const { donnees } = useLectureServie('cible', calepinageId)
  const postes = postesDuMotif(motif, donnees?.prix_manquants)
  if (!postes.length) {
    const nommeLeChamp = donnees?.refus_objet && String(motif ?? '').includes(donnees.refus)
    return nommeLeChamp ? <>{motif}<CorrectionDuLead calepinageId={calepinageId} champ={donnees.refus_champ} objet={donnees.refus_objet} /></> : motif
  }
  return (
    <>
      {`Conception non recalculée : ${phrasePrixARenseigner(postes.length)}.`}
      <PrixARenseigner postes={postes} titre={false} testId="cal-conception-prix-manquant" />
    </>
  )
}

export function AlerteConceptionRefusee({ calepinageId, variante = 'defaut', donnees = null }) {
  const enMemoire = useConceptionRefusee(calepinageId)
  const servie = conceptionRefuseeServie(donnees)
  const refus = servie === undefined ? enMemoire : servie
  if (!refus) return null
  // F28-4 — `nature` servie `information` (calepinage sans lead) : une information neutre, ni icône ni ton d'alerte, ni lien.
  if (refus.nature === 'information') {
    return (
      <p role="status" data-testid="cal-conception-refusee" data-nature="information"
        className={`rounded-md border border-border p-3 text-sm ${variante === 'carte' ? 'bg-card text-card-foreground' : 'bg-muted/40'}`}>
        {refus.motif}
      </p>
    )
  }
  const champLien = champOuRegler(refus.champ)
  return (
    <div role="status" data-testid="cal-conception-refusee" data-nature="alerte"
      className={`flex items-start gap-2 rounded-md border border-warning/40 p-3 text-sm ${variante === 'carte' ? 'bg-card text-card-foreground' : 'bg-warning/10'}`}>
      <AlertTriangle size={16} className="mt-0.5 shrink-0 text-warning" aria-hidden="true" />
      <div className="min-w-0">
        <MotifRefus calepinageId={calepinageId} motif={refus.motif} />
        {champLien && <LienHorsReglages calepinageId={calepinageId} champ={champLien} />}
      </div>
    </div>
  )
}

/* Lot 51 (point 2) — ces deux lignes de `parcours.manque` disent « lancez/relancez le calcul » (N6 de
   `parcours_guide.py` les réduit déjà à une) : ce bouton porte CE geste et le bandeau dit la péremption datée. Sa liste
   « Ce qui manque encore » ne les redit pas — la règle du Guidé (`ResultatAvantSimulation.jsx`, « Calcul à refaire »). */
const DOUBLON_DU_BOUTON = ['production_non_simulee', 'simulation_perimee']

export const MOTIF_POSE_NON_ENREGISTREE = (
  'Les modifications du calepinage ne sont pas enregistrées : la simulation lit la version enregistrée. '
  + 'Cliquez sur « Enregistrer le calepinage », puis relancez la simulation.')

/* Lot 66 / relance (calepinage 2366) — le refus du matériel divergent (`tasks.py::CHAMP_POSE_NON_SIMULEE`) : le moteur
   simule avec un autre matériel que celui que lit le calepinage, relancer tel quel referait la même simulation périmée. */
export const CHAMP_MATERIEL_DIVERGENT = 'simulation.materiel'
export const MOTIF_SIMULATION_NON_CONFIRMEE = ('Le serveur n’a pas répondu à temps : le lancement de la simulation '
  + 'n’est pas confirmé. Rechargez la page pour voir où elle en est avant de relancer.')

/** Écriture restée sans réponse : sa phrase ; réponse du serveur : son refus nommé. */
const refusDeLEcriture = (e, sansDelai = phraseSansReponse(e)) => (
  sansDelai ? { champ: '', motif: sansDelai } : refusDepuisErreur(e))

/* Simulation « retrouvée » : le serveur la dit en file, ou faite (à jour ; relance forcée : calcul d'une AUTRE date). */
const simulationRetrouvee = (lu, forcee, calculeAvant) => lu?.simulation_automatique?.en_cours === true
  || (lu?.simule === true && lu?.simulation_perimee !== true
    && (!forcee || (!!lu?.calcule_le && lu.calcule_le !== calculeAvant)))

export const MOTIF_MATERIEL_ILLISIBLE = (
  'Le module et l’onduleur du devis n’ont pas pu être lus. Désignez-les à l’étape Électrique, puis relancez la simulation.')

/** Lot 69 — `simulation_automatique.dernier_echec` (`{champ, motif}`) lu comme l'échec d'un job suivi. */
function refusDuDernierEchec(echec) {
  return echec && echec.motif ? refusDepuisJob({ elements: [echec] }) : null
}

export function BoutonCalculer({
  calepinageId, data = null, avertissements = [], manque: manqueServi = [], intervalleMs = 2000, onTermine,
  declenchement = 0, variante = 'defaut', enregistrerAvant = null, aDesRetouches = null, serveurEnCours = false, relectureArretee = false,
}) {
  const manque = manqueServi.filter((m) => !DOUBLON_DU_BOUTON.includes(m?.code))
  const peutGerer = useHasPermission('calepinage_gerer')
  // Lot 69 — la cause du dernier calcul refusé, servie par `GET resultat/` (`simulation_automatique.dernier_echec`) :
  // après un rechargement, le motif et le bon bouton reviennent (jamais « Calcul en cours »). Elle part dès que le
  // serveur ne la sert plus (calcul réussi, entrée changée).
  const echecServi = data?.simulation_automatique?.dernier_echec || null
  const cleEchecServi = echecServi ? `${echecServi.champ || ''}|${echecServi.motif || ''}|${echecServi.le || ''}` : ''
  const [refus, setRefus] = useState(() => refusDuDernierEchec(echecServi))
  const [cleEchecVue, setCleEchecVue] = useState(cleEchecServi)
  if (cleEchecVue !== cleEchecServi) {
    setCleEchecVue(cleEchecServi)
    setRefus(refusDuDernierEchec(echecServi))
  }
  const [rangement, setRangement] = useState(false) // la pose à l'écran est en cours d'enregistrement
  const [dejaAJour, setDejaAJour] = useState(null) // R27-4 — le 200 « déjà calculé » servi, dit tel quel
  const [reprise, setReprise] = useState(false) // lot 66 — le matériel du devis est en cours de désignation
  // ACAL345 — le suivi du job de fond est l'UNIQUE copie partagée avec le
  // remplissage automatique (`useSuiviJob`).
  const suiviJob = useSuiviJob({
    intervalleMs,
    surIssue: (issue, suivi) => {
      if (issue.etat === 'succes') {
        // Lot 41 — terminé ne veut pas dire « conception acceptée » : le refus servi est publié avant la relecture.
        publierConceptionRefusee(calepinageId, conceptionRefuseeDuJob(suivi))
        // Le résultat est RELU du serveur (aucun calcul ni recopie ici).
        onTermine?.()
      } else {
        // R42 D2 — un échec qui refuse la conception (simulation périmée) : la même alerte que le refus d'un job réussi.
        const conception = conceptionRefuseeDeLEchec(issue.refus)
        if (conception) publierConceptionRefusee(calepinageId, conception)
        else setRefus(issue.refus)
      }
    },
    // Lot 60 (point 3) — avant de dire l'interruption, le résultat est RELU une fois (lecture partagée, publiée) : la
    // simulation a pu finir. Servi simulé et à jour pour cette pose (`p50Frais`, le signal de fraîcheur de l'atelier), il
    // s'affiche comme à la fin normale d'un job ; sinon, ou si la relecture échoue, la phrase d'avant.
    surInterruption: () => {
      const phrase = () => setRefus({ champ: '', motif: 'Le suivi du calcul de fond a été interrompu.' })
      relireResultatPartage(calepinageId)
        .then((rep) => { if (p50Frais(rep?.data) != null) onTermine?.(); else phrase() })
        .catch(phrase)
    },
  })
  // Lot 24 / O-7 — la simulation partie seule par le chemin du moteur n'a pas de job : le SERVEUR la dit en cours
  // (`serveurEnCours`) ; le bouton le dit aussi et ne relance rien (un second calcul).
  const { job } = suiviJob
  // Un calcul dont l'avancement ne bouge plus depuis 3 minutes n'est plus présenté comme en cours : le bouton se rend.
  const stagne = suiviJob.enCours && suiviJob.stagne
  const enCours = !stagne && (suiviJob.enCours || serveurEnCours)

  // ACAL1650 — les lignes du refus sont publiées : la liste et le rail disent le MÊME compte que lui.
  const lignesRefus = refus?.manquants
  useEffect(() => {
    publierRefus(calepinageId, lignesRefus)
    return () => publierRefus(calepinageId, [])
  }, [calepinageId, lignesRefus])

  const etat = etatCalcul(data)

  // Le serveur ne simule que la pose ENREGISTRÉE : des panneaux posés à l'écran mais pas encore enregistrés lui sont
  // invisibles (« aucun pan … ne porte des modules », DEV-202612-0012 le 04/12). La pose est donc rangée d'abord par
  // l'UNIQUE enregistrement de l'atelier (`enregistrerAvant`, comme « Raccorder automatiquement »), sans toucher au
  // devis lié ; `false` = rien n'est simulé et la cause est dite.
  const aRanger = () => {
    try { return typeof aDesRetouches === 'function' && !!aDesRetouches() } catch { return false }
  }
  const rangerLaPose = async () => {
    if (typeof enregistrerAvant !== 'function') return false
    setRangement(true)
    try { return (await enregistrerAvant({ silencieux: true, sansDevis: true })) !== false } catch { return false } finally {
      setRangement(false)
    }
  }

  const lancer = (forcerDemande = false) => {
    if (!calepinageId) return
    setRefus(null)
    setDejaAJour(null)
    publierConceptionRefusee(calepinageId, null) // la simulation suivante dira le sien, ou aucun
    // Rien à ranger : la simulation part au clic même (aucune attente ajoutée).
    if (!aRanger()) { simuler(forcerDemande); return }
    rangerLaPose().then((range) => {
      if (range) simuler(forcerDemande)
      else setRefus({ champ: '', motif: MOTIF_POSE_NON_ENREGISTREE })
    })
  }

  // Lot 66 / relance — geste EXPLICITE (un clic) : le module et l'onduleur que sert l'étape Électrique (`GET
  // entree-electrique/` › `materiel`, ceux du devis) sont DÉSIGNÉS (même écriture que l'étape), PUIS la simulation est
  // relancée. Rien de lisible : rien n'est écrit, la raison est dite. Un devis figé refuse (409) : son motif est dit.
  const reprendreMateriel = async () => {
    setReprise(true)
    try {
      const { data: entree } = await calepinageApi.calepinages.entreeElectrique(calepinageId)
      const moduleId = entree?.materiel?.module?.produit_id
      const onduleurId = entree?.materiel?.onduleur?.produit_id
      if (!moduleId || !onduleurId) { setRefus({ champ: '', motif: MOTIF_MATERIEL_ILLISIBLE }); return }
      // Sans réponse dans le délai, l'entrée est relue : les deux désignations présentes = l'écriture a abouti.
      await ecrireOuRetrouver(
        () => calepinageApi.calepinages.enregistrerEntreeElectrique(
          calepinageId, { module_produit: moduleId, onduleur_produit: onduleurId }, { suppressErrorToast: true }),
        async () => calepinageApi.calepinages.entreeElectrique(calepinageId, { suppressErrorToast: true }),
        (d) => memeReglage(d.entree?.module_produit, moduleId) && memeReglage(d.entree?.onduleur_produit, onduleurId))
      lancer(true)
    } catch (e) {
      setRefus(refusDeLEcriture(e))
    } finally {
      setReprise(false)
    }
  }

  const simuler = (forcerDemande) => {
    // R27-4 — « Recalculer » (frais) ne force plus : forcé, le moteur passait 12 à 16 s en file pour conclure « déjà
    // calculé » en silence ; sans `forcer`, la vue rend ce 200 avant toute file. Seules les relances explicites forcent.
    // Sans réponse dans le délai, le résultat est relu : un job servi se suit, sinon l'écran se rafraîchit.
    const appel = ecrireOuRetrouver(
      () => (forcerDemande
        ? calepinageApi.calepinages.simuler(calepinageId, { forcer: true })
        : calepinageApi.calepinages.simuler(calepinageId)),
      async () => calepinageApi.calepinages.resultat(calepinageId),
      (lu) => simulationRetrouvee(lu, forcerDemande, data?.calcule_le))
      .then((rep) => (rep?.data?.simulation_automatique?.job_id
        ? { data: { job_id: rep.data.simulation_automatique.job_id } } : rep))
    suiviJob.lancer(appel, {
      // 200 « déjà calculé » (contrat `exemple_deja_calcule`) : rien n'a bougé, il est DIT, sans relecture (elle
      // démonterait le bouton et sa phrase) ; un autre 200 : l'écran se rafraîchit.
      surSynchrone: (donnees) => (donnees?.deja_calcule === true ? setDejaAJour(donnees) : onTermine?.()),
      surErreur: (e) => setRefus(refusDeLEcriture(e, estDelaiDepasse(e) ? MOTIF_SIMULATION_NON_CONFIRMEE : phraseSansReponse(e))),
    })
  }

  // ACAL1987 — la simulation partie toute seule, lancée par le SERVEUR à l'enregistrement : on reprend son job
  // (« Simulation en cours… » puis le résultat). Pose incomplète : aucun job, rien à reprendre.
  const reprisAuto = useRef(false)
  useEffect(() => {
    if (reprisAuto.current || !calepinageId) return
    reprisAuto.current = true
    const auto = reprendreSimulationAuto(calepinageId)
    if (auto?.jobId) suiviJob.reprendre(auto.jobId)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [calepinageId])

  // ACAL167 — « Enregistrer et relancer » : le parent incrémente `declenchement`,
  // le bouton lance alors LA MÊME relance forcée (une seule logique de suivi).
  const dernierDeclenchement = useRef(declenchement)
  const relancerForce = useEffectEvent(() => lancer(true))
  useEffect(() => {
    if (declenchement !== dernierDeclenchement.current) {
      dernierDeclenchement.current = declenchement
      relancerForce()
    }
  }, [declenchement])

  if (!peutGerer) return null

  return (
    <ZoneEcriture>
    <div className="flex flex-col gap-2" data-testid="calx48-lancer">
      {variante === 'carte' ? (
        <button type="button" onClick={() => lancer()} disabled={enCours || rangement || !calepinageId}
          data-testid="calx48-lancer-bouton" data-etat={etat} className="cal-res-cta w-fit disabled:opacity-60">
          {rangement ? 'Enregistrement du calepinage…' : enCours ? 'Simulation en cours…' : libelleBouton(etat, data?.motif)}
        </button>
      ) : (
        <Button
          type="button"
          size="sm"
          onClick={() => lancer()}
          disabled={enCours || rangement || !calepinageId}
          data-testid="calx48-lancer-bouton"
          data-etat={etat}
          className="w-fit"
        >
          {rangement ? 'Enregistrement du calepinage…' : enCours ? 'Simulation en cours…' : libelleBouton(etat, data?.motif)}
        </Button>
      )}

      {/* L'AVANCEMENT PUBLIÉ par la tâche de fond — jamais une barre qui
          avance toute seule pour faire patienter (CAL79). */}
      {serveurEnCours && !suiviJob.enCours && (
        <p className="text-xs text-muted-foreground" role="status" data-testid="calx48-simulation-en-cours">
          {relectureArretee ? PHRASE_SIMULATION_NON_SUIVIE : PHRASE_SIMULATION_EN_COURS}
        </p>
      )}
      {stagne && (
        <p className="text-sm text-destructive" role="alert" data-testid="cal-calcul-stagne">
          Le calcul n’avance plus depuis 3 minutes.{' '}
          <button type="button" onClick={() => lancer(true)} disabled={rangement || !calepinageId}
            className="inline-flex min-h-11 items-center font-semibold underline" data-testid="cal-calcul-stagne-relancer">
            Relancer
          </button>
        </p>
      )}
      {enCours && job?.job_id && (
        <p className="text-xs text-muted-foreground" role="status" data-testid="calx48-avancement">
          Calcul de fond n°{job.job_id} —{' '}
          {job.progress_pct === null || job.progress_pct === undefined
            ? 'avancement non publié'
            : `${job.progress_pct} %`}
        </p>
      )}

      {dejaAJour && etat !== 'perime' && (
        <p className={variante === 'carte' ? 'rounded-md bg-card p-3 text-sm text-card-foreground' : 'text-sm text-muted-foreground'}
          role="status" data-testid="r27-deja-a-jour">
          {`Simulation déjà à jour, rien n’a changé depuis ${dejaAJour.calcule_le
            ? `le ${formatDate(dejaAJour.calcule_le)}` : 'le dernier calcul'}.`}
        </p>
      )}

      {variante !== 'carte' && (manque.length > 0 || avertissements.length > 0 || lignesRefus?.length > 0) && (
        <div data-testid="calx48-manques">
          <p className="text-xs font-medium text-muted-foreground">Ce qui manque encore :</p>
          {manque.length > 0 || lignesRefus?.length > 0
            ? <ListeManques calepinageId={calepinageId} manque={manque} refus={lignesRefus} />
            : (
              <ul className="list-disc pl-5 text-xs text-muted-foreground">
                {avertissements.map((a) => <li key={a}>{a}</li>)}
              </ul>
            )}
        </div>
      )}

      <AlerteConceptionRefusee calepinageId={calepinageId} variante={variante} donnees={data} />

      {refus && refus.manquants?.length > 1 ? (
        <div className={variante === 'carte' ? 'rounded-md bg-card p-3 text-sm text-destructive' : 'text-sm text-destructive'}
          role="alert" data-testid="calx48-refus">
          <p>La simulation ne peut pas démarrer :</p>
          <ul className="list-disc pl-5" data-testid="acal940-manquants">
            {refus.manquants.map((ligne) => (
              <li key={ligne.champ} data-testid="acal940-manquant">
                {ligne.motif}
                {ligne.cible?.onglet === 'reglages' && ligne.cible.champ && (
                  <>
                    {' '}
                    <Link to={`/calepinage/reglages#${ligne.cible.champ}`} className="inline-flex min-h-11 items-center underline"
                      data-testid="acal940-lien-reglage">Ouvrir ce réglage</Link>
                  </>
                )}
                {(!ligne.cible || ligne.cible.etape) && (
                  <LienHorsReglages calepinageId={calepinageId} champ={ligne.champ} cible={ligne.cible} motif={ligne.motif} />
                )}
              </li>
            ))}
          </ul>
        </div>
      ) : refus && (
        <p className={variante === 'carte' ? 'rounded-md bg-card p-3 text-sm text-destructive' : 'text-sm text-destructive'}
          role="alert" data-testid="calx48-refus">
          <MotifRefus calepinageId={calepinageId} motif={refus.motif} />
          {refus.le && <span data-testid="cal-echec-heure">{` Échec du ${dateHeureMaroc(refus.le)}.`}</span>}
          <LienHorsReglages calepinageId={calepinageId} champ={refus.champ} cible={refus.cible} motif={refus.motif} />
          {refusRenvoieAuxReglages(refus) && (
            <>
              {' '}
              <Link to={lienReglage(refus.champ)} className="underline" data-testid="calx48-lien-reglages">
                Ouvrir les réglages de simulation
              </Link>
            </>
          )}
          {refus.champ === CHAMP_MATERIEL_DIVERGENT && (
            <>
              {' '}
              <button type="button" onClick={reprendreMateriel} disabled={enCours || reprise}
                className="inline-flex min-h-11 items-center font-semibold underline" data-testid="cal-reprendre-materiel">
                {reprise ? 'Reprise du matériel du devis…' : 'Reprendre le matériel du devis et relancer'}
              </button>
            </>
          )}
          {/* T4-V1-012 — une erreur du serveur (temps dépassé, erreur inattendue) se relance d'ici. */}
          {refus.relancable && (
            <>
              {' '}
              <button type="button" onClick={() => lancer(true)} disabled={enCours}
                className="inline-flex min-h-11 items-center font-semibold underline" data-testid="calx48-reessayer">
                Réessayer
              </button>
            </>
          )}
        </p>
      )}
    </div>
    </ZoneEcriture>
  )
}

function BlocBase({ base }) {
  if (!base) return null
  return (
    <p className="text-xs text-muted-foreground" data-testid="cal236-base">
      Base {base.source || 'non calculée'}
      {base.fenetre_annees ? ` · fenêtre ${base.fenetre_annees}` : ''}
      {base.loss_passee_pct != null
        ? ` · pertes passées à PVGIS : ${formatPercent(base.loss_passee_pct, { decimals: 1 })}`
        : ''}
    </p>
  )
}

/* ACAL707 — niveau EXPERT : le tableau mensuel complet (irradiation horizontale,
   irradiation du plan, température, production, PR), chaque colonne lue par mois
   dans son bloc servi ; `null` = « non calculée » (jamais 0) ; ACAL1633 : un bloc
   ABSENT garde sa colonne et dit « — » UNE fois (cellule sur toutes les lignes) avec
   son motif (le motif servi, sinon « non servi par la simulation »). En guidé : « Mois / P50 » d'origine. */
const parMois = (liste, cle) => (Array.isArray(liste) && liste.length
  ? Object.fromEntries(liste.map((e) => [e.mois, e[cle]])) : null)

function TableauMensuelComplet({ mensuel, production }) {
  const pr = parMois(production?.bilan_mensuel, 'pr')
  const motifsPr = parMois(production?.bilan_mensuel, 'pr_motif')
  const colonnes = [
    ['horizontale', 'Irradiation horizontale', parMois(production?.gain_inclinaison?.ghi_mensuel, 'ghi_kwh_m2'),
      (v) => `${formatNumber(v, { decimals: 1 })} kWh/m²`],
    ['plan', 'Irradiation du plan', parMois(production?.irradiation_mensuelle, 'irradiation_plan_kwh_m2'),
      (v) => `${formatNumber(v, { decimals: 1 })} kWh/m²`],
    ['temperature', 'Température', parMois(production?.bilan_mensuel, 'temperature_ambiante_c'),
      (v) => `${formatNumber(v, { decimals: 1 })} °C`],
    ['production', 'Production', Object.fromEntries(mensuel.map((m) => [m.mois, m.p50_kwh])), kwh],
    ['pr', 'PR', pr, pourcentagePerf],
  ]
  const motifOmission = production?.gain_inclinaison?.motif_omission
  return (
    <>
      <div className="min-w-0 overflow-x-auto">
      <table className="w-full text-sm" data-testid="acal707-mensuel">
        <thead>
          <tr className="text-left text-xs text-muted-foreground">
            <th className="px-3 py-1 font-normal">Mois</th>
            {colonnes.map(([cle, titre]) => (
              <th key={cle} className="whitespace-nowrap px-3 py-1 text-right font-normal">{titre}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {mensuel.map((point) => (
            <tr key={point.mois} className="border-t border-border/60">
              <td className="px-3 py-1">{MOIS[(point.mois || 1) - 1] || point.mois}
                <Pourquoi cle="production.mensuel" valeurs={{ production }} /></td>
              {colonnes.map(([cle, , valeurs, rendu]) => {
                if (valeurs === null) {
                  if (point !== mensuel[0]) return null
                  return (
                    <td key={cle} rowSpan={mensuel.length} data-testid={`acal1633-absent-${cle}`}
                      className="px-3 py-1 text-right text-xs text-muted-foreground">
                      — {(cle === 'horizontale' && motifOmission) || 'non servi par la simulation'}
                    </td>
                  )
                }
                return (
                  <td key={cle} className="whitespace-nowrap px-3 py-1 text-right tabular-nums" data-testid={`acal707-${cle}-${point.mois}`}>
                    {valeurs[point.mois] === null || valeurs[point.mois] === undefined
                      ? <span title={(cle === 'pr' && motifsPr?.[point.mois]) || undefined}>non calculée</span>
                      : rendu(valeurs[point.mois])}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
      </div>
      {motifOmission && colonnes[0][2] !== null && (
        <p className="mt-1 text-xs text-muted-foreground" data-testid="acal707-motif-horizontale">
          {`Irradiation horizontale non publiée : ${motifOmission}`}
        </p>
      )}
    </>
  )
}

function TableauMensuel({ mensuel, production = null }) {
  const [expert] = useModeExpert()
  if (!mensuel?.length) {
    return (
      <p className="text-sm text-muted-foreground" data-testid="cal236-mensuel-vide">
        Production mensuelle non calculée.
      </p>
    )
  }
  if (expert) return <TableauMensuelComplet mensuel={mensuel} production={production} />
  return (
    <table className="w-full text-sm" data-testid="cal236-mensuel">
      <thead>
        <tr className="text-left text-xs text-muted-foreground">
          <th className="py-1 font-normal">Mois</th>
          <th className="py-1 text-right font-normal">P50</th>
        </tr>
      </thead>
      <tbody>
        {mensuel.map((point) => (
          <tr key={point.mois} className="border-t border-border/60">
            <td className="py-1">{MOIS[(point.mois || 1) - 1] || point.mois}
              <Pourquoi cle="production.mensuel" valeurs={{ production }} /></td>{/* ACAL873 */}
            <td className="py-1 text-right tabular-nums">{kwh(point.p50_kwh)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/* ACAL970 — une grandeur absente du tableau par pan s'écrit « — », « non calculée » en infobulle ;
   R58 obs. 6 — le motif servi, quand il y en a un, en infobulle à sa place. */
const tiret = (v, rendu, motif = null) => (v === null || v === undefined
  ? <span title={motif || 'non calculée'}>—</span> : rendu(v))

function TableauParPan({ parPan, total = null }) {
  const incomplet = estIncomplet(total)
  if (!parPan?.length) {
    return (
      <p className="text-sm text-muted-foreground" data-testid="cal236-par-pan-vide">
        Aucun pan.
      </p>
    )
  }
  return (
    // ACAL1617 — borné à sa colonne ; si une valeur plus large arrive, le défilement reste DANS la carte.
    <div className="min-w-0 overflow-x-auto">
      <table className="w-full text-sm" data-testid="cal236-par-pan">
        <thead>
          <tr className="text-left text-xs text-muted-foreground">
            <th className="px-3 py-1 font-normal">Pan</th>
            {['Modules', 'kWc', 'P50', 'P75', 'P90', 'PR', 'kWh/kWc'].map((t) => (
              <th key={t} className="px-3 py-1 text-right font-normal">{t}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {parPan.map((pan) => (
            <tr key={pan.pan} className="border-t border-border/60">
              <td className="whitespace-nowrap px-3 py-1">{pan.pan}</td>
              {/* Un pan sans module reste un vrai `0`, jamais « non calculée » :
                  `formatNumber(0)` rend « 0 », distinct de `null`. */}
              <td className="whitespace-nowrap px-3 py-1 text-right tabular-nums">{formatNumber(pan.modules, { decimals: 0 })}</td>
              <td className="whitespace-nowrap px-3 py-1 text-right tabular-nums">
                {tiret(pan.kwc, (x) => formatNumber(x, { decimals: 2 }))}
              </td>
              <td className="whitespace-nowrap px-3 py-1 text-right tabular-nums">{tiret(pan.p50_kwh, kwh)}</td>
              <td className="whitespace-nowrap px-3 py-1 text-right tabular-nums">
                {incomplet ? nonPublie(total?.p75_kwh_motif) : tiret(pan.p75_kwh, kwh, total?.p75_kwh_motif)}
              </td>
              <td className="whitespace-nowrap px-3 py-1 text-right tabular-nums">
                {incomplet ? nonPublie(total?.p90_kwh_motif) : tiret(pan.p90_kwh, kwh, total?.p90_kwh_motif)}
              </td>
              <td className="whitespace-nowrap px-3 py-1 text-right tabular-nums">
                {incomplet ? nonPublie(total?.performance_ratio_motif) : tiret(pan.performance_ratio, pourcentagePerf)}
              </td>
              <td className="whitespace-nowrap px-3 py-1 text-right tabular-nums">
                {/* UN-CHIFFRE-EXPERT — sans décimale, comme Résultats et la tuile « Productible ». */}
                {tiret(pan.specific_yield_kwh_kwc, (x) => `${formatNumber(x, { decimals: 0 })} kWh/kWc`)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default function PanneauProduction({ calepinageId, intervalleMs = 2000, parcours = null }) {
  const { id: idRoute } = useParams()
  const id = calepinageId ?? idRoute
  const expert = useExpertParUrl()

  // ACAL2075 — la lecture partagée ; UN-CHIFFRE-PROD — jamais la réponse d'avant l'enregistrement (`depasse`).
  const { data: lu, loading, error, refetch, depasse } = useResultatDeLaPose(
    // ACAL1905 — un délai dépassé se dit « Calcul en cours… » (avec « Réessayer ») ; ACAL2075 — sinon la phrase partagée
    // qui nomme la simulation et le geste (`messageLectureSimulation`).
    id, { errorMessage: messageLectureSimulation },
  )
  // ACAL698 — « Voir les sources » ouvre le <details> « Réglages utilisés ».
  const [sourcesOuvertes, setSourcesOuvertes] = useState(false)
  // Lot 24 / O-7 — le serveur dit la simulation partie seule en file ou en cours (sans `job_id` sur le chemin du moteur) :
  // l'onglet le dit, ne propose aucun relancement et relit `resultat/` JUSQU'À LA FIN, en silence (jamais l'état de
  // chargement de l'écran, qui le démonterait), par le même mécanisme que l'étape Panneaux (`useRelectureTantQueSimulation`).
  // N12 — la dernière lecture PUBLIÉE prime (`useResultatDeLaPose`) : l'onglet ne garde jamais l'ancien chiffre.
  const serveurEnCours = lu?.simulation_automatique?.en_cours === true && !(lu?.simule === true && lu?.simulation_perimee !== true)
  // La relecture partagée PUBLIE ce qu'elle lit (jamais une réponse d'une pose dépassée) ; un échec : le tour suivant réessaie.
  const relireEnSilence = useCallback(() => relireResultatPartage(id), [id])
  const relectureArretee = useRelectureTantQueSimulation(serveurEnCours, relireEnSilence, String(id ?? ''))

  if (loading || error || depasse) {
    return <EtatEcranAtelier id={id} loading={loading || !error} error={error} testIdErreur="cal236-erreur" onRetry={refetch} hauteurMin={HAUTEUR_RESERVEE} />
  }

  // Les valeurs lues : celles de la dernière lecture publiée (`lu`), sinon celles de l'écran.
  const data = lu
  const production = data?.production || null
  // CALX70 : un document qui a changé depuis le dernier calcul reste `simule:
  // false`, mais le motif « périmé » remplace celui de « jamais lancé ».
  const perime = data?.simulation_perimee === true
  // ERR-QAH-CALEPINAGE-EXPORT-CSV-400-PRODUCTION — `pose` est TOUJOURS
  // chiffrée (contrat CAL244 : « la pose est un fait », jamais `null`, même
  // non simulée/périmée) : `pose.total_modules === 0` dit sans détour qu'
  // AUCUN panneau n'est posé sur ce document — le MÊME fait que la porte
  // d'export refuse en 400 (`views/export_csv.py`, "Aucune géométrie
  // enregistrée"). On le lit ici, sur la réponse `resultat()` déjà en main
  // (AUCUNE requête de plus), pour que `TapisHoraire` ne l'ouvre même pas.
  // Acceptation ACAL490 — jamais simulé (ou calcul en cours) : aucune série
  // horaire n'existe, la porte d'export refuserait (400 « points ») : non ouverte.
  // ACAL990 — un avertissement ne s'écrit qu'une fois : celui du bandeau n'est pas redit dans la liste.
  const dejaDit = perime ? data?.motif : data?.avertissements?.[0]
  const autresAvertissements = [...new Set(data?.avertissements ?? [])].filter((a) => a !== dejaDit)
  const geometriePresente = (data?.pose?.total_modules ?? 0) > 0 && data?.simule === true

  return (
    <>
      <RetourAtelier calepinageId={id} />
      <Card className="flex flex-col gap-4 p-4" data-testid="cal236-panneau" style={{ minHeight: HAUTEUR_RESERVEE }}>
      {/* ACAL872 — le « ? » de la production annuelle, phrase du registre. */}
      <h2 className="flex items-center gap-1 text-base font-semibold">
        Production
        {data?.simule === true && !perime && <Pourquoi cle="production.p50_kwh" valeurs={data} />}
      </h2>
      {serveurEnCours ? null : perime
        ? <BandeauPerime motif={data?.motif} calepinageId={id} />
        : (!data?.simule && <BandeauNonSimule avertissements={data?.avertissements} />)}
      <BoutonCalculer
        calepinageId={id}
        data={data}
        avertissements={data?.simule ? [] : autresAvertissements}
        manque={parcours?.manque ?? []}
        intervalleMs={intervalleMs}
        onTermine={refetch}
        serveurEnCours={serveurEnCours} relectureArretee={relectureArretee}
      />
      {/* D-ACAL-316 — la note de l'équipe (`note_interne`) : le résultat gardé d'un devis non brouillon (ou remplacé) dont la chaleur
          n'est pas comptée ; servie seulement alors, jamais imprimée. */}
      {data?.note_interne && (
        <p role="note" className="text-sm text-muted-foreground" data-testid="cal-note-interne">{data.note_interne}</p>
      )}
      <BlocBase base={production?.base} />
      {/* Lot 50 (rejeu 19) — `perime` passé : un calcul périmé EXISTE, la bannière datée le dit seule (ni « Production
          non calculée » ni « Production mensuelle non calculée » à côté) ; « non calculée » = jamais simulé. */}
      <ResultatHeros total={production?.total} simule={data?.simule === true && !perime} perime={perime}
        plages={data?.cascade?.plages}
        autoconsommation={data?.autoconsommation} resultat={data} />
      {data?.simule === true && !perime && <PartiesProduction parties={production?.parties} />}
      {data?.simule === true && !perime && <EcartPvgis validation={data?.validation} />}
      {data?.simule === true && !perime && <PourquoiProduction cascade={data?.cascade} />}
      {data?.simule === true && !perime && <LigneSurLaDuree production={production} incertitude={data?.incertitude} />}
      {data?.simule === true && !perime && <ResultatIncomplet calepinageId={id} data={data} parcours={parcours} />}
      {data?.simule === true && !perime && <GraphiqueMensuel autoconsommation={data?.autoconsommation} production={data?.production} resultat={data} />}
      <ReglagesUtilises simulation={data?.simulation} ouvert={sourcesOuvertes} onBascule={setSourcesOuvertes} />
      {/* ENF15 — `meteo` / `incertitude` servis par `GET resultat/` (CALX143/144). */}
      {data?.simule && <SourceMeteo meteo={data?.meteo} />}
      {data?.simule && <IncertitudeSigma incertitude={data?.incertitude} />}
      {!perime && <div className="grid gap-4 grid-cols-1" data-testid="acal1617-grille-production">
        <div className="min-w-0">
          <p className="mb-1 text-xs font-medium text-muted-foreground">Production mensuelle</p>
          <TableauMensuel mensuel={production?.mensuel} production={production} />
        </div>
        <div className="min-w-0">
          <p className="mb-1 text-xs font-medium text-muted-foreground">Par pan</p>
          <TableauParPan parPan={production?.par_pan} total={production?.total} />
        </div>
      </div>}
      {/* ACAL1630 — les replis cachés du moteur (`suppose[]`), sous la production, un lien par champ ; vide ⇒ rien.
          Critique O (A2) — EXPERT seulement : en guidé, la feuille « Avancé » s'ouvre PAR-DESSUS l'écran Résultats, qui
          montre déjà le bloc unique « Ce que ce résultat suppose » (décision du 15/12 : un seul bloc à l'écran). */}
      {expert && <Suppose suppose={data?.suppose} calepinageId={id} />}
      <CartePostesPertes cascade={data?.cascade} />
      {expert && <CarteFluxEnergie calepinageId={id} data={data} />}
      <LigneValeursPubliees simulation={data?.simulation} onVoirSources={() => setSourcesOuvertes(true)} />
    </Card>
    {/* CALX64 — le tapis jour × heure de la série persistée (CALX193). La
        série n'est PAS recopiée par `GET resultat/` (D-CALX 14, volume) :
        la propriété est passée pour le jour où elle y sera, et le composant
        retombe sinon sur la porte d'export (CALX6, CAL144) — SAUF quand
        `geometriePresente` est faux (ERR-QAH-CALEPINAGE-EXPORT-CSV-400-
        PRODUCTION) : la porte d'export refuserait de toute façon, pour un
        geste que personne n'a demandé en ouvrant simplement l'onglet. */}
    {/* Lot 51 (point 2) — périmé : le bandeau daté et le bouton disent tout ; le tapis n'est pas monté (ni porte
        d'export, ni second « Simulation périmée : relancez-la »). */}
    {!perime && <TapisHoraire calepinageId={id} serie={data?.serie_horaire}
      geometriePresente={geometriePresente} cascade={data?.cascade}
      motifConsommation={raisonPartAbsente(data)} />}
    {/* ACAL781 — « Charges ajoutées » est placée SOUS la journée type (ACAL446) : après le tapis, jamais au-dessus. */}
    <ChargesAjoutees consommation={data?.consommation} />
    </>
  )
}
