/* Bloc replié de Paramètres : fermé, une ligne grise dit les valeurs en cours.
   Il s'ouvre seul sur un champ refusé (`ouvre`), à chaque nouveau refus
   (`signal`). Un bloc que la recherche vise reçoit `ancrage={ancre('…')}`. */
import { useEffect, useRef } from 'react'
import { ChevronRight } from 'lucide-react'
import { ancre } from './ancres'

export default function Pli({
  titre, niveau: Titre = 'h3', valeurs, ouvre = false, signal, aEnregistrer = false,
  ancrage = Titre === 'h3' ? ancre(titre) : {}, className, children,
}) {
  const ref = useRef(null)
  useEffect(() => { if (ouvre) ref.current.open = true }, [ouvre, signal])
  return (
    <details ref={ref} className={['group/pli', className].filter(Boolean).join(' ')}>
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 py-2 [&::-webkit-details-marker]:hidden">
        <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-open/pli:rotate-90" aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <Titre {...ancrage}
                 className="rounded-sm text-sm font-semibold tracking-tight text-foreground focus:outline-2 focus:outline-offset-4 focus:outline-ring">
            {titre}
          </Titre>
          <span data-testid="pli-valeurs" className="block break-words text-[11.5px] text-muted-foreground group-open/pli:hidden">
            {valeurs || 'Rien de réglé'}
          </span>
        </span>
        {aEnregistrer && (
          <span className="shrink-0 text-xs font-medium text-foreground">À enregistrer</span>
        )}
      </summary>
      <div className="pb-2 pt-1">{children}</div>
    </details>
  )
}
