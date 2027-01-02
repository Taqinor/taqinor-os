// L5 lot 7 — chargement aux dimensions du contenu, erreur « Réessayer », vide expliqué.
import { Button, Card, Skeleton } from '../../../ui'

export function Chargement({ cartes = 7 }) {
  return (
    <div role="status" aria-label="Chargement des chiffres">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: cartes }, (_, i) => <Skeleton key={i} className="h-36 w-full rounded-lg" />)}
      </div>
      <div className="mt-3 grid gap-3 lg:grid-cols-12">
        <Skeleton className="h-72 w-full rounded-lg lg:col-span-7" />
        <Skeleton className="h-72 w-full rounded-lg lg:col-span-5" />
      </div>
    </div>
  )
}

export function Erreur({ onReessayer }) {
  return (
    <Card className="p-4" role="alert">
      <p className="text-sm text-muted-foreground">Les chiffres n&apos;ont pas pu être lus.</p>
      <Button type="button" variant="outline" size="sm" className="mt-2" onClick={onReessayer}>Réessayer</Button>
    </Card>
  )
}

export function Vide({ absents = [] }) {
  const motifs = [...new Set(absents.map((a) => a.motif).filter(Boolean))]
  return (
    <Card className="p-4">
      <p className="text-sm text-foreground">Aucun chiffre à afficher pour votre compte.</p>
      {motifs.map((m) => <p key={m} className="text-sm text-muted-foreground">{m}</p>)}
    </Card>
  )
}

export function Bloc({ titre, precision, className = '', children }) {
  return (
    <Card className={`min-w-0 p-4 ${className}`}>
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3">
        <h2 className="text-sm font-semibold text-foreground">{titre}</h2>
        {precision && <p className="text-xs text-muted-foreground">{precision}</p>}
      </div>
      {children}
    </Card>
  )
}

// 1er du mois sans rien : jamais « 0 % », un bouton vers le mois clos.
export function RienEncore({ titre, mois, onVoir }) {
  return (
    <Card className="p-4">
      <h3 className="text-sm font-semibold text-foreground">{titre}</h3>
      <p className="text-sm text-muted-foreground">Mois commencé, rien encore.</p>
      <Button type="button" variant="outline" size="sm" className="mt-2" onClick={onVoir}>
        {`Voir ${mois}`}
      </Button>
    </Card>
  )
}
