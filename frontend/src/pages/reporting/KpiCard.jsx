// LA carte de chiffre de Reporting (B1, S1) — ENF28 (ENF19) à l'origine : un seul
// exemplaire. Un chiffre d'argent porte toujours `base` (« HT » ou « TTC ») ;
// `periode` dit sur quoi il porte ; `definition` s'ouvre au toucher (pas au survol :
// un téléphone n'a pas de survol) ; `vers` mène à la liste des dossiers.
// L5 lot 7 : `unite` remplace « base, période » ; `variation` écrit l'écart
// ({ direction, ecart, contre, mot }) ; `actions` ([{ libelle, onClick }]) ouvrent
// le détail ; `grand` garde la valeur à 24 px au téléphone.
import { Link } from 'react-router-dom'
import { ArrowDown, ArrowUp, Info } from 'lucide-react'
import { Card, CardContent, Popover, PopoverContent, PopoverTrigger } from '../../ui'

const TON = { favorable: 'text-success-text', 'défavorable': 'text-destructive' }

function Variation({ direction, ecart, contre, mot }) {
  if (direction === 'egal') return <div className="text-xs text-muted-foreground">sans changement</div>
  const Fleche = direction === 'hausse' ? ArrowUp : ArrowDown
  const ton = TON[mot] ?? 'text-muted-foreground'
  return (
    <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs">
      <span className="num inline-flex items-center gap-1 font-semibold text-foreground">
        <Fleche className={`size-3 ${ton}`} aria-hidden="true" />{ecart}
      </span>
      {contre && <span className="num text-muted-foreground">{contre}</span>}
      {mot && <span className={ton}>{mot}</span>}
    </div>
  )
}

export default function KpiCard({
  icon, label, value, base, periode, hint, definition, vers, libelleVers = 'Voir la liste',
  className = 'min-w-0 flex-1', unite, variation, actions, grand = false,
}) {
  const precision = unite ?? [base, periode].filter(Boolean).join(', ')
  const taille = grand ? 'text-2xl' : 'text-xl sm:text-2xl'
  return (
    <Card className={actions?.length ? `relative ${className}` : className}>
      <CardContent className="flex items-start gap-3 p-4 sm:p-4">
        {icon && <div className="mt-0.5 hidden text-muted-foreground sm:block" aria-hidden="true">{icon}</div>}
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className={`text-sm text-foreground ${grand ? 'font-semibold' : 'font-medium'}`}>{label}</div>
            {definition && (
              <Popover>
                <PopoverTrigger asChild>
                  <button type="button" aria-label={`Définition : ${label}`}
                    className="-m-1 inline-flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-accent">
                    <Info className="size-4" aria-hidden="true" />
                  </button>
                </PopoverTrigger>
                <PopoverContent className="max-w-xs text-sm">{definition}</PopoverContent>
              </Popover>
            )}
          </div>
          <div className={`num whitespace-nowrap font-semibold leading-tight text-foreground ${taille}`}>{value}</div>
          {precision && <div className="text-xs text-muted-foreground">{precision}</div>}
          {hint && <div className="text-xs text-muted-foreground">{hint}</div>}
          {variation && <Variation {...variation} />}
          {actions?.length > 0 && (
            <div className="mt-1 flex flex-wrap gap-x-4 max-sm:absolute max-sm:right-4 max-sm:top-9 max-sm:flex-col max-sm:items-end">
              {actions.map((a) => (
                <button key={a.libelle} type="button" onClick={a.onClick}
                  className="min-h-6 text-xs text-foreground underline underline-offset-4">
                  {a.libelle}
                </button>
              ))}
            </div>
          )}
          {vers && (
            <Link to={vers} className="mt-1 inline-block min-h-6 text-sm text-foreground underline underline-offset-4">
              {libelleVers}
            </Link>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
