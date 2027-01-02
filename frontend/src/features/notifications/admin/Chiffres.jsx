import { useEffect, useState } from 'react'
import { Badge, Button, Card, CardContent, Spinner } from '../../../ui'
import notificationsApi from '../../../api/notificationsApi'

const COMBIEN = 10
const part = (n) => (n === null ? 'sans objet' : `${n} %`)
/* Un « à faire » envoyé souvent mais jamais suivi d'un geste est à revoir. */
const aRevoir = (c) => c.volume >= 5 && c.suivies === 0

/* NT-44 — ce que chaque type envoie vraiment, et ce que l'équipe en fait. */
export default function Chiffres() {
  const [chiffres, setChiffres] = useState(null)
  const [panne, setPanne] = useState(false)
  const [tout, setTout] = useState(false)
  const lire = () => notificationsApi.chiffres()
    .then((r) => { setChiffres(r.data); setPanne(false) })
    .catch((err) => { console.warn('Chiffres.lire : échec', err); setPanne(true) })
  useEffect(() => { lire() }, [])

  const tries = [...(chiffres || [])].sort((a, b) => b.volume - a.volume
    || a.event_label.localeCompare(b.event_label, 'fr'))
  const lignes = tout ? tries : tries.filter((c) => c.volume > 0).slice(0, COMBIEN)
  return (
    <Card className="mb-4" role="region" aria-label="Ce qui est envoyé">
      <CardContent className="pt-4 sm:pt-6">
        <h3 className="text-lg font-semibold">Ce qui est envoyé</h3>
        <p className="py-2 text-sm text-muted-foreground">
          Les 30 derniers jours. « Suivi » : la part des « à faire » terminés. « Coupé » :
          la part des personnes qui l’ont éteint sur leurs appareils et par e-mail.
        </p>
        {panne ? (
          <p role="alert" className="flex flex-wrap items-center gap-3 text-sm">
            Ces chiffres n’ont pas pu être chargés.
            <Button variant="outline" className="min-h-11" onClick={lire}>Réessayer</Button>
          </p>
        ) : !chiffres ? <Spinner /> : (
          <>
            {lignes.length === 0 && <p className="text-sm">Rien n’a été envoyé sur cette période.</p>}
            <ul className="text-sm">
              {lignes.map((c) => (
                <li key={c.event_type} className="flex flex-wrap items-center gap-x-6 gap-y-1 border-t border-border py-3">
                  <span className="min-w-0 flex-1 basis-56">
                    <span className="flex flex-wrap items-center gap-2 font-medium">
                      {c.event_label}{aRevoir(c) && <Badge tone="warning">À revoir</Badge>}
                    </span>
                    <span className="text-muted-foreground">{c.domaine}</span>
                  </span>
                  <dl className="grid w-full grid-cols-3 gap-3 tabular-nums sm:w-80">
                    {[['Envoyées', c.volume], ['Suivi', part(c.suivies)], ['Coupé', part(c.coupees)]]
                      .map(([nom, valeur]) => (
                        <div key={nom}>
                          <dt className="text-muted-foreground">{nom}</dt>
                          <dd className="font-semibold">{valeur}</dd>
                        </div>
                      ))}
                  </dl>
                </li>
              ))}
            </ul>
            {(tout || tries.length > lignes.length) && (
              <Button variant="ghost" className="mt-2 min-h-11 px-0 text-info" onClick={() => setTout(!tout)}>
                {tout ? 'Seulement les plus envoyées' : `Voir les ${tries.length} types`}
              </Button>
            )}
          </>
        )}
      </CardContent>
    </Card>
  )
}
