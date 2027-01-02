// XS-B4 — section secondaire de la fiche : repliée à l'ouverture, avec au plus
// un court résumé en tête. Le contenu reste monté (balise <details> native).
import { ChevronRight } from 'lucide-react'

export function SectionRepliee({ icon: Icon, title, resume, ouverte = false, id, children }) {
  return (
    <details id={id} open={ouverte}
             className="group border-t border-border pt-3 [&[open]>summary>svg.chevron]:rotate-90">
      <summary className="flex cursor-pointer list-none items-center gap-2 font-display text-sm font-semibold text-foreground [&::-webkit-details-marker]:hidden">
        {Icon && <Icon className="size-4 text-muted-foreground" aria-hidden="true" />}
        <span className="flex-1">{title}</span>
        {resume ? <span className="text-xs font-normal text-muted-foreground">{resume}</span> : null}
        <ChevronRight className="chevron size-4 text-muted-foreground transition-transform" aria-hidden="true" />
      </summary>
      <div className="flex flex-col gap-3 pt-3">{children}</div>
    </details>
  )
}
