import { useSyncExternalStore } from 'react'
import calepinageApi from '../../../api/calepinageApi'

/* ACAL1353 — le résultat servi PARTAGÉ entre les écrans, sans le moteur du toit : `parcoursGuide.js` (tiré par la vue client via
   `PretAEnvoyer.helpers.js`) l'écoute sans évaluer `@roofpro/affichageErp` ni `@roofpro/tailleConception`, que
   `simulationFraiche.js` importe pour `chiffrageAvecSimulation`. `simulationFraiche.js` le réexporte tel quel. */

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

/* ACAL2029 — le dernier résultat LU de chaque calepinage pendant la session : une relecture sans aucune réponse du serveur
   (réseau coupé, délai) le redit au lieu de « Résultats indisponibles ». */
const derniers = new Map()

/** Le dernier résultat lu du calepinage pendant la session, ou `null`. */
export const dernierResultat = (calepinageId) => derniers.get(String(calepinageId)) ?? null

/** Oublie les résultats lus (tests : un test ne reprend pas ceux d'un autre). */
export const oublierResultatsLus = () => derniers.clear()

/** Publie le résultat servi que l'étape Résultats vient de lire pour le calepinage `calepinageId`. */
export function publierResultat(calepinageId, resultat) {
  const cle = String(calepinageId)
  const perimee = resultat?.simulation_perimee === true
  if (resultat) derniers.set(cle, resultat)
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
