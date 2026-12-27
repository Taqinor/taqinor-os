import { useEffect, useRef } from 'react'

// Le serveur cite parfois le nom de sa clé après le mot (« un motif explicite (`motif_reouverture`) ») :
// l'écran garde les mots, jamais le nom technique.
const enMots = (raison) => String(raison).replace(/\s*\(`\w+`\)/g, '')

/* Étape de chantier bloquée par un gate (CH6 / CHT22) : bandeau d'alerte et
   liste à puces des raisons — jamais un message brut. `children` : champs de
   dérogation propres à l'écran (motif d'acompte, réouverture…).
   `champAttendu` (facultatif, sélecteur) : le bloc est amené à l'écran dès qu'il apparaît (l'écran
   qui l'affiche a son bouton collé en bas, le refus peut naître hors de vue) et le premier champ
   trouvé prend le curseur, sinon le bloc lui-même ; sans la prop, rien ne bouge. */
export default function RaisonsBlocageGate({ raisons, champAttendu, children }) {
  const bloc = useRef(null)
  useEffect(() => {
    if (!champAttendu) return
    bloc.current?.scrollIntoView?.({ block: 'center' })
    const cible = bloc.current?.querySelector(champAttendu) ?? bloc.current
    cible?.focus?.({ preventScroll: true })
  }, [raisons, champAttendu])
  return (
    <div
      ref={bloc}
      tabIndex={champAttendu ? -1 : undefined}
      role="alert"
      className="flex flex-col gap-1 rounded-md border border-destructive/30 bg-destructive/10 p-2 text-xs text-destructive"
      data-testid="ch6-blocked-reasons"
    >
      <strong>Cette étape est bloquée&nbsp;:</strong>
      <ul className="flex flex-col gap-0.5">
        {raisons.map((r) => <li key={r}>• {enMots(r)}</li>)}
      </ul>
      {children}
    </div>
  )
}
