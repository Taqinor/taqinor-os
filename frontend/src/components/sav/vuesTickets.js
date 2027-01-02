// XS-S3 — les vues de la liste des tickets. Le SERVEUR seul définit ce qu'est
// chaque vue (`?vue=`) et son nombre (`compteurs-vues`) : l'écran ne recalcule
// jamais le retard de son côté.
import { useEffect, useState } from 'react'
import { AlertTriangle, Clock, Hourglass, List, Sun, BellRing } from 'lucide-react'
import savApi from '../../api/savApi'
import { lireToutesLesPages } from '../../utils/fetchAllPages'

export const VUES_TICKETS = [
  { value: '', label: 'Tous', icon: List },
  { value: 'en_retard', label: 'En retard', icon: AlertTriangle, ton: 'text-destructive' },
  { value: 'a_risque', label: 'À risque', icon: Clock, ton: 'text-warning-text' },
  { value: 'aujourdhui', label: "Aujourd'hui", icon: Sun },
  { value: 'action_requise', label: 'Action requise', icon: BellRing },
  { value: 'en_attente', label: 'En attente', icon: Hourglass },
]

/** La vue demandée par l'adresse ; une valeur inconnue vaut « Tous ». */
export function lireVue(searchParams) {
  const demandee = searchParams.get('vue') ?? ''
  return VUES_TICKETS.some((v) => v.value === demandee) ? demandee : ''
}

// Nombres du serveur, relus à chaque changement de la liste ; `null` quand ils
// sont indisponibles (aucun nombre n'est alors affiché).
function useCompteurs(items) {
  const [compteurs, setCompteurs] = useState(null)
  useEffect(() => {
    let actif = true
    Promise.resolve()
      .then(() => savApi.getCompteursVuesTickets())
      .then((r) => { if (actif) setCompteurs(r?.data ?? null) })
      .catch(() => { if (actif) setCompteurs(null) })
    return () => { actif = false }
  }, [items])
  return compteurs
}

/** Lignes de la vue choisie (toutes les pages), ou `items` pour « Tous ». */
export function useVuesTickets(vue, items) {
  const compteurs = useCompteurs(items)
  const [lu, setLu] = useState({ vue: '', lignes: [], erreur: false })
  const [essai, setEssai] = useState(0)
  useEffect(() => {
    if (!vue) return undefined
    let actif = true
    lireToutesLesPages((p) => savApi.getTickets({ vue, ouvert: 'tous', ...p }))
      .then((lignes) => { if (actif) setLu({ vue, lignes, erreur: false }) })
      .catch(() => { if (actif) setLu({ vue, lignes: [], erreur: true }) })
    return () => { actif = false }
  }, [vue, items, essai])
  const courant = vue && lu.vue === vue ? lu : null
  return {
    compteurs,
    lignes: vue ? (courant?.lignes ?? []) : items,
    enCours: !!vue && !courant,
    enErreur: !!courant?.erreur,
    relire: () => setEssai((n) => n + 1),
  }
}
