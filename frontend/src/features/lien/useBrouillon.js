import { useCallback, useState } from 'react'

/* RES-1 — ce que le client écrit sur une page par lien survit à une page rechargée : un
   téléphone ferme souvent l'onglet quand on ouvre l'appareil photo. Gardé dans CET onglet
   seulement (sessionStorage), effacé à l'envoi ou à l'annulation. Une photo ne se garde pas. */
const PREFIXE = 'lien-brouillon:'

function lire(cle) {
  try { return JSON.parse(sessionStorage.getItem(PREFIXE + cle)) } catch { return null }
}

/** `[valeurs, changer(partiel), vider, repris]` ; `repris` : un brouillon attendait au chargement. */
export function useBrouillon(cle, depart) {
  const [repris] = useState(() => lire(cle))
  const [valeurs, setValeurs] = useState(() => ({ ...depart, ...repris }))
  const changer = (partiel) => {
    const suite = { ...valeurs, ...partiel }
    setValeurs(suite)
    try {
      sessionStorage.setItem(PREFIXE + cle, JSON.stringify(suite))
    } catch (err) {
      console.warn('useBrouillon : brouillon non gardé, la page marche sans', err)
    }
  }
  const vider = useCallback(() => {
    try {
      sessionStorage.removeItem(PREFIXE + cle)
    } catch (err) {
      console.warn('useBrouillon : brouillon non effacé', err)
    }
  }, [cle])
  return [valeurs, changer, () => { vider(); setValeurs(depart) }, repris !== null]
}

/** Un brouillon attend-il ? Le formulaire se rouvre alors tout seul. */
export const brouillonEnAttente = (cle) => lire(cle) !== null
