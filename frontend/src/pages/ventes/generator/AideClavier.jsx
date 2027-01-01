// V-E-15 / V-E-12 — au rail : les touches qui parcourent les lignes, et où en est
// la saisie (gardée sur CET appareil seulement, jamais dans le devis).
import { Card, CardContent } from '../../../ui'
import { heureMaroc } from '../../../lib/dateLocale'

const TOUCHES = [
  ['Ligne suivante', 'Entrée'],
  ['Case suivante', 'Tab'],
  ['Enregistrer', 'Ctrl + S'],
]

export default function AideClavier({ enEdition = false, savedAt = null }) {
  const heure = savedAt ? heureMaroc(savedAt) : ''
  return (
    <>
      <Card>
        <CardContent className="pt-4" data-testid="gen-aide-clavier">
          <div className="text-xs uppercase tracking-wide text-muted-foreground mb-2">Au clavier</div>
          <dl className="flex flex-col gap-1.5 text-sm">
            {TOUCHES.map(([geste, touche]) => (
              <div key={touche} className="flex items-center justify-between gap-2">
                <dt>{geste}</dt>
                <dd><kbd className="rounded border border-border bg-muted px-1.5 py-0.5 text-xs">{touche}</kbd></dd>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>
      {heure && (
        <p className="text-xs text-muted-foreground" data-testid="gen-rail-saisie">
          {enEdition ? 'Pas encore enregistré.' : 'Pas encore créé.'} Saisie gardée sur cet appareil à {heure}.
        </p>
      )}
    </>
  )
}
