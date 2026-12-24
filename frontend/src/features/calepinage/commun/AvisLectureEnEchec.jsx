/* Lot 69 — une lecture en échec se dit, avec « Réessayer » ; ce qui était déjà lu reste affiché, dit « pas à jour »
   (`perimee`). Jamais à la place du contenu. */
export default function AvisLectureEnEchec({ message, perimee = false, onReessayer, testId }) {
  return (
    <div role="alert" data-testid={testId} className="flex flex-wrap items-center gap-x-3 text-sm text-destructive">
      <span>{perimee ? `Affichage pas à jour. ${message}` : message}</span>
      <button type="button" className="min-h-11 font-semibold underline" onClick={onReessayer}>Réessayer</button>
    </div>
  )
}
