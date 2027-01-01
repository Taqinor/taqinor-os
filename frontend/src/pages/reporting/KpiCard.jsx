// LA carte de chiffre de Reporting (B1, S1) — ENF28 (ENF19) à l'origine : un seul
// exemplaire. Un chiffre d'argent porte toujours `base` (« HT » ou « TTC ») ;
// `periode` dit sur quoi il porte ; `definition` s'ouvre au toucher (pas au survol :
// un téléphone n'a pas de survol) ; `vers` mène à la liste des dossiers.
import { Link } from 'react-router-dom'
import { Info } from 'lucide-react'
import { Card, CardContent, Popover, PopoverContent, PopoverTrigger } from '../../ui'

export default function KpiCard({
  icon, label, value, base, periode, hint, definition, vers, libelleVers = 'Voir la liste',
  className = 'min-w-0 flex-1',
}) {
  const precision = [base, periode].filter(Boolean).join(', ')
  return (
    <Card className={className}>
      <CardContent className="flex items-start gap-3 p-4 sm:p-4">
        {icon && <div className="mt-0.5 hidden text-muted-foreground sm:block" aria-hidden="true">{icon}</div>}
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="text-sm font-medium text-foreground">{label}</div>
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
          <div className="num whitespace-nowrap text-xl font-semibold leading-tight text-foreground sm:text-2xl">{value}</div>
          {precision && <div className="text-xs text-muted-foreground">{precision}</div>}
          {hint && <div className="text-xs text-muted-foreground">{hint}</div>}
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
