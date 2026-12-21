import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import calepinageApi from '../../../api/calepinageApi'
import { partServie } from '../production/chiffresServis'
import { ETAT_DEVIS_A_METTRE_A_JOUR, SOURCE_SIMULATION } from '@roofpro/affichageErp'
import { memeTaille } from '@roofpro/tailleConception'

/* T4-X2-006 — LA production SIMULÉE de la pose, quand elle est fraîche, pour la vue Expert de l'atelier : la ligne de
   résumé (`ResumeAtelier`) et la case « Production » du Total (relayée au constructeur par `chiffrageAvecSimulation`).
   Une seule règle de fraîcheur — celle que `ResumeAtelier` appliquait déjà : `simule` vrai, `simulation_perimee` faux,
   un P50 servi. La simulation automatique part APRÈS l'enregistrement : tant que le serveur la dit en cours
   (`simulation_automatique.en_cours`), la lecture est refaite, SANS plafond (une simulation dure environ 2 minutes ;
   Lot 24 / O-7). Aucun calcul ici. */

export const INTERVALLE_SIMULATION_MS = 5000

/** La phrase dite par chaque écran tant que le serveur dit la simulation en file ou en cours (étape Panneaux, onglet Production). */
export const PHRASE_SIMULATION_EN_COURS = 'Simulation en cours : la production simulée de la pose enregistrée s’affichera ici à sa fin.'

/** Plafond de l'espacement des relectures après des échecs répétés (5 s, puis 10, 20, 40, 60 s). */
export const INTERVALLE_SIMULATION_MAX_MS = 60000

/** La phrase dite à la place de « Simulation en cours » quand la relecture s'est arrêtée (erreur définitive) : ni numéro ni
    nom technique (D-ACAL-228) ; le geste est celui que l'atelier dit déjà ailleurs (« Rechargez la page »). */
export const PHRASE_SIMULATION_NON_SUIVIE = 'La simulation n’est plus suivie sur cet écran : rechargez la page pour afficher la production simulée.'

/** Une réponse du serveur qui ne changera pas en réessayant : requête refusée (400), droit retiré (403), calepinage
    supprimé (404). Une coupure réseau (pas de réponse), une erreur serveur (5xx) ou une session expirée (401 : l'écran reste
    ouvert, la reconnexion se fait en place et la relecture reprend d'elle-même) : on réessaie, espacé. */
export const erreurDefinitive = (e) => [400, 403, 404].includes(e?.response?.status)

/** Lot 24 / O-7 — tant que le serveur dit la simulation en file ou en cours, `relire` est appelé toutes les
    `INTERVALLE_SIMULATION_MS`, SANS plafond de durée (une simulation dure environ 2 minutes ; elle s'arrête quand le
    serveur ne dit plus « en cours », ou au démontage). Un échec réseau ou un 5xx n'arrête rien : le tour suivant réessaie,
    de plus en plus espacé (5 s, 10, 20, 40, puis 60 s) ; ce qui est affiché reste. Une erreur DÉFINITIVE (400, 403, 404)
    arrête la relecture : réinterroger un calepinage supprimé ou un droit retiré n'a aucun sens (une nouvelle source, ou
    un nouveau montage, repart). Le tour suivant est planifié quand la relecture est finie (jamais deux en vol).
    Rend VRAI quand la relecture s'est arrêtée ainsi : l'écran le dit (`PHRASE_SIMULATION_NON_SUIVIE`) au lieu de rester
    sur « Simulation en cours ». */
export function useRelectureTantQueSimulation(enCours, relire, source) {
  const [arretee, setArretee] = useState(null) // la source pour laquelle la relecture s'est arrêtée
  const relireRef = useRef(relire)
  useEffect(() => { relireRef.current = relire })
  useEffect(() => {
    if (!enCours) return undefined
    let vivant = true
    let minuteur = null
    let echecs = 0
    const tour = () => {
      const attente = Math.min(INTERVALLE_SIMULATION_MS * 2 ** echecs, INTERVALLE_SIMULATION_MAX_MS)
      minuteur = window.setTimeout(async () => {
        minuteur = null
        try {
          await relireRef.current()
          echecs = 0
        } catch (e) {
          if (erreurDefinitive(e)) { if (vivant) setArretee(source); return } // 400 / 403 / 404 : réessayer ne servirait à rien
          echecs += 1
        }
        if (vivant) tour()
      }, attente)
    }
    tour()
    return () => { vivant = false; if (minuteur != null) window.clearTimeout(minuteur) }
  }, [enCours, source])
  return enCours && arretee === source
}

const nombre = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null)

/** Le P50 servi d'une simulation FRAÎCHE, sinon `null`. */
export function p50Frais(resultat) {
  return resultat?.simule === true && resultat?.simulation_perimee === false
    ? nombre(resultat?.production?.total?.p50_kwh) : null
}

/** Lot 25 — la puissance (kWc) de la pose que la simulation FRAÎCHE a simulée, sinon `null`. Le P50 n'est lisible qu'à côté
    de CETTE puissance (`affichageErp.ts::p50ADate`), que le Total et la bande comparent au kWc de TOUS les panneaux posés
    (`zones.ts::kwcTotal`). `total.kwc` ne compte que les raccordés depuis ACAL1602 : on lit donc `pose.kwc` d'abord, puis
    `total.kwc` (ancien résultat sans bloc `pose`), comme `panneaux/sources.js::productionPubliee`. */
export function kwcFrais(resultat) {
  return p50Frais(resultat) == null ? null : nombre(resultat?.pose?.kwc ?? resultat?.production?.total?.kwc)
}

/** ACAL1612 — ce que la simulation FRAÎCHE a servi sur la durée, tel quel : `projection` (années et P50 servis) et le motif
    d'omission du serveur (`production.duree_de_vie.motif_omission`, vide quand le tableau pluriannuel existe). `null` sans
    simulation fraîche. Aucun calcul : lu par `affichageErp.ts` pour dire si la fiche porte ou non sa dégradation.
    ACAL1634 — l'horizon SERVI (`production.duree_de_vie.horizon_annees`) l'accompagne quand il est un entier positif, pour
    que l'atelier dise « Production dans N ans » comme l'écran et le PDF ; absent, la clé l'est aussi. */
export function dureeFraiche(resultat) {
  if (p50Frais(resultat) == null) return null
  const projection = Array.isArray(resultat?.production?.projection) ? resultat.production.projection : []
  const horizon = resultat?.production?.duree_de_vie?.horizon_annees
  return {
    projection: projection.filter((l) => nombre(l?.annee) != null && nombre(l?.p50_kwh) != null)
      .map((l) => ({ annee: l.annee, p50_kwh: l.p50_kwh })),
    motif_omission: typeof resultat?.production?.duree_de_vie?.motif_omission === 'string' ? resultat.production.duree_de_vie.motif_omission : '',
    ...(Number.isInteger(horizon) && horizon > 0 ? { horizon_annees: horizon } : {}),
  }
}

/** ACAL2034 — le taux d'ombres proches SERVI par la simulation FRAÎCHE (`cascade.postes_lisibles`, poste `ombres_proches`
    compté, même en partie : le « Ombres proches : 4,7 % » de l'étape Résultats), sinon `null`. Aucun calcul : relayé à l'atelier, qui le dit
    à la place de son estimation (feuille « Avancé », alerte de l'étape Panneaux). */
export function ombresFraiches(resultat) {
  if (p50Frais(resultat) == null) return null
  const postes = resultat?.cascade?.postes_lisibles?.postes
  const ombres = Array.isArray(postes) ? postes.find((p) => p?.poste === 'ombres_proches' && p?.statut !== 'non_compte') : null
  return nombre(ombres?.perte_pct)
}

/** Lot 69 (D-ACAL-310) — la part de la consommation SERVIE par la simulation FRAÎCHE (`autoconsommation.taux_couverture`,
    0..1 : la tuile « De la consommation » de l'étape Résultats, lue par LE sélecteur `chiffresServis.js::partServie`),
    sinon `null`. Aucun calcul. */
export function partFraiche(resultat) {
  return p50Frais(resultat) == null ? null : partServie(resultat?.autoconsommation)
}

/** Lot 69 (D-ACAL-310) — la consommation annuelle SERVIE avec la simulation FRAÎCHE (`consommation.total_kwh`, celle que
    la part divise), sinon `null` (jamais la facture du lead reconvertie par le navigateur). */
export function consommationFraiche(resultat) {
  const total = p50Frais(resultat) == null ? null : nombre(resultat?.consommation?.total_kwh)
  return total != null && total > 0 ? total : null
}

/** Le bloc `chiffrage` servi, complété de la simulation fraîche de la pose (`simulation: {p50_kwh, a_jour: true}` et, quand
    elles sont connues, `duree`, `kwc`, la puissance simulée, `ombres_proches_pct`, le taux d'ombres proches servi, et — lot 69 —
    `taux_couverture`, la part de la consommation servie, et `consommation_kwh`, la consommation servie), lue par
    `affichageErp.ts` ; sans simulation fraîche : le bloc tel quel. */
// Lot 69 (D-ACAL-310) — `couverture` : la part SERVIE par la simulation, relayée seulement quand LA règle d'ordre
// (`vueClient.helpers.js::partDeLaConsommation`) la dit ; `conceptionDite` : la règle dit la part de la CONCEPTION (même
// grandeur) ; `repondu` : `resultat/` a répondu pour cette pose — sans P50 frais, l'outil reçoit alors `simulation.a_jour: false`
// (et `conception_dite`) ; sans réponse, aucune clé `simulation` : l'outil dit « — » sous « De la consommation ».
// Lot 69 (ACAL853, fondateur : un seul chiffre par valeur, celui du rapport) — `productionDuRapport` : la simulation est
// COMPLÈTE (`chiffresServis.js::etatSimulation(...).complet`). Avec elle, et seulement si la conception servie est de LA taille
// simulée (`tailleConception.ts::memeTaille` sur les kWc ; l'outil compare ensuite ce kWc à celui de la pose à l'écran,
// `affichageErp.ts::productionServie`), la production de la conception devient le P50 (`source: 'simulation'`) et l'économie
// servie — calculée sur l'AUTRE production — est retirée (« économie : à la mise à jour du devis »). Rien n'est calculé ici.
export function chiffrageAvecSimulation(chiffrage, p50, duree = null, kwc = null, ombres = null,
  { couverture = null, consommation = null, conceptionDite = false, repondu = false, productionDuRapport = false } = {}) {
  const dite = conceptionDite ? { conception_dite: true } : {}
  if (p50 == null) return chiffrage && repondu ? { ...chiffrage, simulation: { a_jour: false, ...dite } } : chiffrage ?? null
  const kwcConception = chiffrage?.kwc?.etat === 'servi' ? nombre(chiffrage.kwc.valeur) : null
  const duRapport = productionDuRapport && memeTaille(kwcConception, kwc) ? {
    production_annuelle_kwh: { ...(chiffrage.production_annuelle_kwh ?? {}), valeur: p50, etat: 'servi', source: SOURCE_SIMULATION },
    economie_annee1_mad: { valeur: null, etat: ETAT_DEVIS_A_METTRE_A_JOUR },
  } : {}
  return { ...(chiffrage ?? {}), ...duRapport, simulation: { p50_kwh: p50, a_jour: true, ...(duree ? { duree } : {}), ...(kwc != null ? { kwc } : {}),
    ...(ombres != null ? { ombres_proches_pct: ombres } : {}), ...(couverture != null ? { taux_couverture: couverture } : {}),
    ...(consommation != null ? { consommation_kwh: consommation } : {}), ...dite } }
}

/* T4-X8-013 — UN chiffre de production pour une pose : le résultat que l'étape Résultats relit (`GET resultat/`) est
   PUBLIÉ ici ; chaque `useSimulationFraiche` du même calepinage le reprend (résumé de la feuille « Avancé », Total du
   constructeur), sans seconde lecture. Avant, le résumé gardait la lecture faite AVANT la simulation. */
const ecouteursResultat = new Set()

/* Lot 66 / relance (calepinage 2366) — le DERNIER `simulation_perimee` servi par `resultat/` pour chaque calepinage : l'état
   « Devis à jour » ne se dit pas sur une simulation périmée (`BoutonDevis.jsx::EtatDevisAJour`). Vrai seulement quand le
   serveur l'a dit ; rien de lu : faux (l'état d'avant). */
const perimees = new Set()
const ecouteursPerimee = new Set()
const ecouterPerimee = (f) => { ecouteursPerimee.add(f); return () => { ecouteursPerimee.delete(f) } }

/** Vrai quand le dernier résultat servi du calepinage dit sa simulation périmée. */
export const simulationPerimee = (calepinageId) => calepinageId != null && perimees.has(String(calepinageId))

/** `simulationPerimee`, suivi : le composant se redessine quand un résultat est publié. */
export function useSimulationPerimee(calepinageId) {
  return useSyncExternalStore(ecouterPerimee, () => simulationPerimee(calepinageId))
}

/** Publie le résultat servi que l'étape Résultats vient de lire pour le calepinage `calepinageId`. */
export function publierResultat(calepinageId, resultat) {
  const cle = String(calepinageId)
  const perimee = resultat?.simulation_perimee === true
  if (perimees.has(cle) !== perimee) {
    if (perimee) perimees.add(cle); else perimees.delete(cle)
    ecouteursPerimee.forEach((f) => f())
  }
  ecouteursResultat.forEach((f) => f(calepinageId, resultat))
}

const lecturesEnVol = new Map()
const sourcesCourantes = new Map()

/** LA version de la pose d'un calepinage, partagée par tous les écrans montés (Total du constructeur, résumé « Avancé »,
    étape Panneaux) ; '' tant qu'aucun écran n'en a donné. */
export const sourceCourante = (calepinageId) => sourcesCourantes.get(String(calepinageId)) ?? ''

/** Un écran dit la version de la pose qu'il affiche (`calepinage|enregistrement`) : À CHAQUE CHANGEMENT de cette version,
    pas à chaque relecture. Les écrans ne donnent pas la même chaîne pour la même pose (le Total la tient de l'heure du
    navigateur, l'étape Panneaux de l'heure du serveur) : si chaque relecture l'imposait, ils se l'arracheraient et ne
    partageraient plus rien. Une version qui change dépasse toute lecture déjà en vol (`relireResultatPartage`). */
export function declarerSource(calepinageId, source) {
  if (calepinageId == null || calepinageId === '') return
  sourcesCourantes.set(String(calepinageId), String(source ?? ''))
}

/** Lot 24 / O-7 — LA relecture de `resultat/` d'un calepinage, commune à tous les écrans (étape Panneaux, onglet Production,
    Total du constructeur, résumé « Avancé ») : une lecture déjà en vol est reprise (jamais deux requêtes en même temps pour
    le même calepinage ET la même version de la pose, `declarerSource`) et le résultat relu est PUBLIÉ (`publierResultat`) :
    chaque écran affiche le même chiffre. Une lecture partie AVANT un enregistrement porte la simulation de l'ancienne pose :
    sa réponse n'est JAMAIS publiée ni rendue, la lecture repart sur la version courante. Un échec réseau est rendu à
    l'appelant (la boucle `useRelectureTantQueSimulation` réessaie). */
export function relireResultatPartage(calepinageId) {
  const version = sourceCourante(calepinageId)
  const cle = `${calepinageId}|${version}`
  if (lecturesEnVol.has(cle)) return lecturesEnVol.get(cle)
  const lecture = Promise.resolve()
    .then(() => calepinageApi.calepinages.resultat(calepinageId))
    .then((rep) => {
      if (sourceCourante(calepinageId) !== version) return relireResultatPartage(calepinageId) // pose dépassée : on relit
      if (rep?.data) publierResultat(calepinageId, rep.data)
      return rep
    })
    .finally(() => { if (lecturesEnVol.get(cle) === lecture) lecturesEnVol.delete(cle) })
  lecturesEnVol.set(cle, lecture)
  return lecture
}

/** Écoute les résultats publiés pour `calepinageId` (`f(resultat)`) ; rend la fonction qui arrête l'écoute. */
export function ecouterResultat(calepinageId, f) {
  if (!calepinageId) return () => {}
  const ecouter = (id, resultat) => { if (String(id) === String(calepinageId)) f(resultat) }
  ecouteursResultat.add(ecouter)
  return () => { ecouteursResultat.delete(ecouter) }
}

/* Lot 23 / O-2 (rejeu R85) — la simulation servie est celle du document ENREGISTRÉ. Tant que la scène à l'écran en
   diffère (« Modifications non enregistrées », publié par la coque), la pose affichée n'a jamais été simulée : aucun
   chiffre « simulation » ne s'y affiche (Total du constructeur, résumé « Avancé », bande de l'étape Panneaux). */
const posesModifiees = new Set()
const ecouteursPose = new Set()

/** La coque publie si la scène du calepinage `calepinageId` diffère du document enregistré. */
export function publierPoseModifiee(calepinageId, modifiee) {
  if (calepinageId == null || calepinageId === '') return
  const cle = String(calepinageId)
  if (posesModifiees.has(cle) === (modifiee === true)) return
  if (modifiee === true) posesModifiees.add(cle); else posesModifiees.delete(cle)
  ecouteursPose.forEach((f) => f())
}

const ecouterPose = (f) => { ecouteursPose.add(f); return () => { ecouteursPose.delete(f) } }

/** Vrai tant que la scène du calepinage diffère du document enregistré (donc de ce que la simulation servie a calculé). */
export const poseModifiee = (calepinageId) => calepinageId != null && posesModifiees.has(String(calepinageId))

/** `poseModifiee`, suivi : le composant se redessine quand la coque publie. */
export function usePoseModifiee(calepinageId) {
  return useSyncExternalStore(ecouterPose, () => poseModifiee(calepinageId))
}

/** Le P50 frais du calepinage, relu à chaque `rechargerLe` (enregistrement) et tant que la simulation tourne. */
export function useSimulationFraiche(calepinageId, rechargerLe) {
  return useSimulationEtDuree(calepinageId, rechargerLe).p50
}

/** Le P50 frais ET ce que la simulation a servi sur la durée (`dureeFraiche`) : une seule lecture, un seul état ; lot 69 —
    `resultat`, la réponse servie elle-même (la part et la consommation en sont lues par la page hôte).
    Même règle que l'étape Panneaux : relue tant que le serveur dit « en cours » (sans plafond), un échec réseau de
    relecture garde ce qui est affiché et réessaie, arrêt au démontage (`useRelectureTantQueSimulation`). */
export function useSimulationEtDuree(calepinageId, rechargerLe) {
  // La lecture appartient à UNE source (calepinage + enregistrement) : une autre source repart d'une lecture neuve.
  const source = `${calepinageId ?? ''}|${rechargerLe ?? ''}`
  const sourceRef = useRef(source)
  useEffect(() => { sourceRef.current = source })
  // La version de la pose que cet écran affiche devient celle que toutes les relectures servent (`declarerSource`).
  useEffect(() => { declarerSource(calepinageId, source) }, [calepinageId, source])
  const [etat, setEtat] = useState({ p50: null, duree: null, kwc: null, ombres: null, resultat: null, cle: null, source: null })
  // Un résultat publié par un autre écran vaut pour la version de la pose que cet écran affiche.
  useEffect(() => ecouterResultat(calepinageId, (resultat) => setEtat({
    p50: p50Frais(resultat), duree: dureeFraiche(resultat), kwc: kwcFrais(resultat), ombres: ombresFraiches(resultat), resultat: resultat ?? null, cle: calepinageId, source: sourceRef.current,
  })), [calepinageId])
  const [enCours, setEnCours] = useState({ source, vrai: false })
  const lire = useCallback(async () => {
    const rep = await relireResultatPartage(calepinageId) // publie : les autres écrans reprennent le même chiffre
    // Une réponse reçue pour une version dépassée de la pose (enregistrement survenu entre-temps) n'est jamais rangée comme fraîche.
    if (sourceRef.current !== source) return
    const d = rep?.data
    setEtat({ p50: p50Frais(d), duree: dureeFraiche(d), kwc: kwcFrais(d), ombres: ombresFraiches(d), resultat: d ?? null, cle: calepinageId, source })
    setEnCours({ source, vrai: p50Frais(d) == null && d?.simulation_automatique?.en_cours === true })
  }, [calepinageId, source])
  useEffect(() => {
    if (!calepinageId) return undefined
    let annule = false
    Promise.resolve().then(() => lire()).catch(() => {
      if (!annule && sourceRef.current === source) setEtat({ p50: null, duree: null, kwc: null, ombres: null, resultat: null, cle: calepinageId, source })
    })
    return () => { annule = true }
  }, [calepinageId, lire, source])
  // La relecture ne rend jamais d'erreur au hook (elle réessaie) ; son résultat est ignoré après un changement de source.
  useRelectureTantQueSimulation(enCours.source === source && enCours.vrai, lire, source)
  const modifiee = usePoseModifiee(calepinageId)
  // Le chiffre affiché est celui de la version de la pose affichée : après un enregistrement, l'ancien ne reste pas « à jour ».
  return etat.cle === calepinageId && etat.source === source && !modifiee ? etat : SANS_SIMULATION
}
// `resultat` : le résultat servi (`GET resultat/`) de la pose affichée, tel quel ; `null` tant qu'il n'a pas répondu.
const SANS_SIMULATION = { p50: null, duree: null, kwc: null, ombres: null, resultat: null, cle: null }
