import { Button, Card, CardContent } from '../../../ui'

const COMBIEN = 3

/* NT-55 — une proposition, jamais une coupure : sans réponse, rien ne change. */
export default function JamaisOuvertes({ types, regler }) {
  const ignorees = types.filter((t) => t.jamais_ouverte).slice(0, COMBIEN)
  if (ignorees.length === 0) return null
  const choisir = (t, canaux, texte) => regler(
    [{ event_type: t.event_type, ...canaux }], `${t.event_label} ${texte}`)
  return (
    <Card role="region" aria-label="Jamais ouvertes depuis 30 jours">
      <CardContent className="pt-4 sm:pt-6">
        <h3 className="text-lg font-semibold">Jamais ouvertes depuis 30 jours</h3>
        <p className="py-2 text-sm text-muted-foreground">
          Voulez-vous ne plus être dérangé pour celles-ci ? Elles resteraient dans
          la cloche. Sans réponse, rien ne change.
        </p>
        <ul>
          {ignorees.map((t) => (
            <li key={t.event_type} className="flex flex-wrap items-center gap-2 border-t border-border py-2">
              <span className="min-w-0 flex-1 basis-40 text-sm font-medium">{t.event_label}</span>
              <Button className="min-h-11 max-sm:flex-1" aria-label={`Cloche seulement : ${t.event_label}`}
                      onClick={() => choisir(t, { push: false, email: false }, 'dans la cloche seulement')}>
                Cloche seulement
              </Button>
              <Button variant="outline" className="min-h-11 max-sm:flex-1" aria-label={`Garder : ${t.event_label}`}
                      onClick={() => choisir(t, { push: t.push, email: t.email }, 'gardé')}>
                Garder
              </Button>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  )
}
