/** ACAL1443 — le sélecteur de fichier en français, UN pour tout le calepinage : un bouton relié à l'`input` masqué (qui garde
 *  son `data-testid`), suivi du nom choisi ou de « Aucun fichier choisi » — jamais le « Choose File » natif. */
export default function SelecteurFichier({ id, testId, accept, ariaLabel, invalide, fichier, onChange }) {
  return (
    <div className="relative mt-1 flex flex-wrap items-center gap-2">
      <input
        type="file"
        id={id}
        data-testid={testId}
        accept={accept}
        aria-label={ariaLabel}
        aria-invalid={invalide ? 'true' : undefined}
        onChange={onChange}
        className="peer sr-only"
      />
      <label htmlFor={id}
        className="inline-flex min-h-11 cursor-pointer items-center rounded border border-border px-3 text-sm font-medium peer-focus-visible:ring-2">
        Choisir un fichier
      </label>
      <span className="text-sm text-muted-foreground">{fichier ? fichier.name : 'Aucun fichier choisi'}</span>
    </div>
  )
}
