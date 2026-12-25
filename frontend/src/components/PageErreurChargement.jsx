// Écran d'erreur pleine page d'une liste dont le chargement INITIAL a échoué
// (rien à l'écran) — partagé par les listes chantiers et interventions.
import { useEffect } from 'react'
import { Button, EmptyState } from '../ui'
import { getApiError } from '../lib/apiError'
import { estHorsLigne } from '../lib/journalProblemes'

const HORS_LIGNE = 'Hors ligne : cette liste se charge avec le réseau. Elle s’affichera dès qu’il revient.'

export default function PageErreurChargement({ title, error, onRetry }) {
  // Tour 4 (T4-J1) — sans réseau, l'écran le dit et se recharge seul au retour.
  const horsLigne = error === 'Network Error' || estHorsLigne()
  useEffect(() => {
    if (!horsLigne || !onRetry) return undefined
    const relire = () => onRetry()
    window.addEventListener('online', relire)
    return () => window.removeEventListener('online', relire)
  })
  return (
    <div className="page lp-page">
      <EmptyState
        title={title}
        description={horsLigne ? HORS_LIGNE : typeof error === 'string' ? getApiError({ message: error }, error).message : 'Une erreur est survenue. Réessayez.'}
        action={<Button size="sm" className="min-h-11 sm:min-h-0" onClick={onRetry}>Réessayer</Button>}
        className="my-8 border-destructive/40"
      />
    </div>
  )
}
