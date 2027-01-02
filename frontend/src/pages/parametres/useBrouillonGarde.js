import { useCallback, useMemo, useState } from 'react'
import useDirtyGuard from '../../ui/useDirtyGuard'

// TP-08 — avertit à la fermeture ou au rechargement quand la saisie locale
// d'une section diffère de ce qui a été lu ou enregistré. Appeler la fonction
// rendue au même moment que la mise à jour d'état qui suit une lecture ou un
// enregistrement : la nouvelle valeur devient la référence. Pour un formulaire
// dont la valeur de départ est connue au montage (dialogue), `depuisLeDepart`.
export function useBrouillon(valeur, { actif = true, depuisLeDepart = false } = {}) {
  const courant = JSON.stringify(valeur)
  const [etat, setEtat] = useState(
    () => ({ reference: depuisLeDepart ? courant : null, aRecaler: false }))
  if (etat.aRecaler) setEtat({ reference: courant, aRecaler: false })
  const modifie = !etat.aRecaler
    && etat.reference != null && etat.reference !== courant
  useDirtyGuard(actif && modifie)
  const recaler = useCallback(() => setEtat(e => ({ ...e, aRecaler: true })), [])
  // `lu` : la valeur de départ, pour « Annuler » et pour `useEcritureSure`.
  const lu = useMemo(
    () => (etat.reference == null ? null : JSON.parse(etat.reference)), [etat.reference])
  return { recaler, modifie, lu }
}

export default function useBrouillonGarde(valeur, options) {
  return useBrouillon(valeur, options).recaler
}
