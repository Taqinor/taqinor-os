import { createContext, useContext } from 'react'

/* PT-41, PT-42 (D-PP-28) — l'arabe des pages par lien, et d'elles seules.
   Tant que les phrases d'`arabe.js` n'ont pas été relues par une personne arabophone,
   ARABE_RELU reste faux : aucun client ne voit l'arabe ni le bouton. La personne qui relit
   ouvre n'importe quel lien en ajoutant « ?langue=ar » à la fin de l'adresse. Question N — allumé avec
   `ARABE_RELU` des messages (`apps/portail/messages_arabe.py`) ; un test refuse l'un sans l'autre. */
export const ARABE_RELU = false

const francais = (phrase) => phrase
export const LangueContexte = createContext(francais)

/** `t('phrase française')` : la phrase dans la langue de la page, le français par défaut. */
export const useT = () => useContext(LangueContexte)

/** Un lien interne garde la langue lue dans l'adresse. */
export const avecLangue = (chemin, t) => (t === francais ? chemin : `${chemin}?langue=ar`)

let phrases = null // la promesse, puis
let traduire = null // la fonction, une fois les phrases arrivées
export const arabeCharge = () => traduire
/** POI-1 — télécharge les phrases arabes une seule fois ; un échec se retente. */
export const chargerArabe = () => (phrases ??= import('./arabe').then(
  (m) => (traduire = m.traduire), (err) => { phrases = null; throw err }))
