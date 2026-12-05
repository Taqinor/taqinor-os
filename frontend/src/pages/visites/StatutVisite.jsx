// AVIS50 (K7) — statut et complétude d'une visite en TEXTE avec une icône,
// jamais la couleur seule. Partagé par « Ma journée » et la liste des visites
// (une seule source : la garde des duplicata littéraux ACAL345 refuse la copie).
import {
  BadgeCheck, CheckCircle2, Circle, ListTodo, PlayCircle, RotateCcw, XCircle,
} from 'lucide-react'
import { Badge } from '../../ui'
import { STATUT_VISITE_LABEL } from './visiteHelpers'

const ICONE_STATUT = {
  brouillon: Circle,
  en_cours: PlayCircle,
  terminee: CheckCircle2,
  validee: BadgeCheck,
  a_refaire: RotateCcw,
  annulee: XCircle,
}

export function StatutVisite({ statut }) {
  const Icone = ICONE_STATUT[statut] ?? Circle
  return (
    <span className="inline-flex items-center gap-1">
      <Icone size={14} strokeWidth={1.75} aria-hidden="true" className="shrink-0" />
      {STATUT_VISITE_LABEL[statut] ?? statut}
    </span>
  )
}

// Complétude SERVEUR (`complet` / `manquants_count`), jamais recalculée.
export function CompletudeVisite({ v, className }) {
  return (
    <Badge tone="outline" className={className}>
      {v.complet
        ? <CheckCircle2 size={13} strokeWidth={2} aria-hidden="true" />
        : <ListTodo size={13} strokeWidth={2} aria-hidden="true" />}
      {v.complet ? 'Complète' : `${v.manquants_count ?? 0} manquant(s)`}
    </Badge>
  )
}
