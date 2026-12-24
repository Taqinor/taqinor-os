import { useMemo, useState } from 'react'
import { champsMontantReserve } from '../../lib/champsIgnores'
import { champsDeLaFiche, champsRelus } from './ticketsLogique'

/**
 * Les champs éditables de la fiche ticket, et ceux du ticket servi (`initialFields`).
 * La fiche relue (rechargement, autre panneau) remplace les champs que l'utilisateur
 * n'a PAS touchés : seuls les siens diffèrent du ticket, donc partent au serveur.
 */
export default function useChampsFiche(current) {
  const initialFields = useMemo(() => champsDeLaFiche(current), [current])
  const [fields, setFields] = useState(initialFields)
  const [chargees, setChargees] = useState(initialFields)
  if (chargees !== initialFields) {
    setChargees(initialFields)
    setFields((f) => champsRelus(f, chargees, initialFields))
  }
  const set = (k, v) => setFields((f) => ({ ...f, [k]: v }))
  /** Les champs que le serveur a laissés intacts reprennent la valeur servie. */
  const remettreReserves = (servi) => {
    const valeurs = champsDeLaFiche(servi)
    champsMontantReserve(servi).filter((k) => k in valeurs).forEach((k) => set(k, valeurs[k]))
  }
  return { initialFields, fields, set, remettreReserves }
}
