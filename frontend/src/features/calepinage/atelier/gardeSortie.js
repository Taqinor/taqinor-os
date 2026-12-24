// Lot 69 — la garde de sortie INTERNE de l'atelier (pages/ventes/ToitureDesign.jsx) ; `useDirtyGuard` ne couvre que l'onglet.
import { createElement, useEffect, useRef, useState } from 'react'
import { useNavigationGuard } from '../../../hooks/useNavigationGuard'
import { confirmLeaveIfDirty } from '../../../ui/useDirtyGuard'
import { reviserEtOuvrir } from '../../ventes/reviserDevis'
import { nomDeCetAppareil } from '../commun/appareil.js'

const PERTE = 'La conception porte des modifications non enregistrées'
const DELAI_SORTIE_MS = 1000

// La garde de l'atelier à l'écran (un seul à la fois) : les « Réviser » de ses étapes la consultent avant de créer.
let gardeMontee = null

/** Ce que devient le travail si l'on part : « gardé » n'est dit que quand le brouillon à l'écran vient d'être vérifié écrit.
    Sans gestionnaire (aucun brouillon dans ce mode), il est perdu ; écriture refusée ou différée, il peut l'être. */
export function phraseDeSortie(gestionnaire, fin = '') {
  if (gestionnaire?.garder()) {
    return `${PERTE}. Elles seront gardées en brouillon sur ${nomDeCetAppareil()} et reproposées à la prochaine ouverture.`
  }
  return `${PERTE} : elles ${gestionnaire ? 'pourraient être' : 'seront'} perdues${fin}.`
}

// La question d'une navigation est préparée au rendu : la phrase se juge à l'OUVERTURE de la boîte.
function PhraseSortie({ dire }) {
  const [texte] = useState(dire)
  return texte
}

/**
 * Retour du navigateur, barre latérale, palette : une question si `aPerdre()` (mesuré à l'instant de la sortie, pas au dernier
 * sondage). Les étapes de l'atelier vivent dans `?onglet=`, sous le même chemin : elles restent libres.
 *
 * Rend `quitter(destination)`, le geste des boutons (« ‹ Calepinages », « Quitter ») : il pose SA question, et la navigation
 * qu'il lance ensuite n'en pose pas une seconde. Cette dispense expire (un Retour sans historique ne mène nulle part).
 * `gestionnaire()` rend le gestionnaire de brouillon vivant, ou rien.
 */
export function useGardeSortie(aPerdre, navigate, gestionnaire) {
  const confirmeeRef = useRef(false)
  useNavigationGuard(() => !confirmeeRef.current && aPerdre(),
    createElement(PhraseSortie, { dire: () => phraseDeSortie(gestionnaire(), ' si vous quittez') }))
  const demander = (sale, geste) => confirmLeaveIfDirty(sale, sale ? `${phraseDeSortie(gestionnaire())} ${geste} quand même ?` : '')
  const dispenser = () => {
    confirmeeRef.current = true
    globalThis.setTimeout(() => { confirmeeRef.current = false }, DELAI_SORTIE_MS)
  }
  useEffect(() => {
    const garde = { aPerdre, demander, dispenser }
    gardeMontee = garde
    return () => { if (gardeMontee === garde) gardeMontee = null }
  })
  return (destination) => {
    demander(aPerdre(), 'Fermer').then((ok) => {
      if (!ok) return
      dispenser()
      navigate(destination)
    })
  }
}

/**
 * Lot 69 — « Réviser » depuis l'atelier : `reviserEtOuvrir`, avec la question de sortie posée AVANT la création de la version
 * (« Rester » ne crée rien : `{annule: true}`). Sur « Quitter », l'ouverture de la version créée ne repose pas la question ;
 * la dispense ne vaut que pour elle, pas pour un lien du message cliqué plus tard. Hors atelier : aucune question.
 */
export async function reviserDepuisAtelier({ navigate, ...revision }) {
  const garde = gardeMontee
  const sale = garde?.aPerdre() === true
  if (sale && !(await garde.demander(true, 'Réviser'))) return { annule: true }
  let ouverture = sale
  try {
    return await reviserEtOuvrir({ ...revision, navigate: (...lieu) => { if (ouverture) garde.dispenser(); navigate(...lieu) } })
  } finally {
    ouverture = false
  }
}
