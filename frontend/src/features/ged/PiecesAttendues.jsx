// DT-49 — « 4 pièces sur 6 » : ce que le chantier attend et n'a pas encore,
// nommé, avec le geste pour le demander. Rien n'est bloqué (D-PP-3).
import { useEffect, useState } from 'react'
import { CircleCheck, TriangleAlert } from 'lucide-react'
import gedApi from '../../api/gedApi'
import { Button } from '../../ui'

export default function PiecesAttendues({ model, id, pieces, demandes, onDemander }) {
  const [lu, setLu] = useState({ attendues: [], panne: false })
  const [essai, setEssai] = useState(0)
  useEffect(() => {
    let vivant = true
    gedApi.getPiecesAttendues({ model, id })
      .then((r) => { if (vivant) setLu({ attendues: r.data, panne: false }) })
      .catch(() => { if (vivant) setLu((avant) => ({ ...avant, panne: true })) })
    return () => { vivant = false }
  }, [model, id, pieces, essai])

  if (lu.panne) {
    return (
      <div role="alert" className="flex items-center gap-2 text-sm text-destructive">
        Pièces attendues non chargées.
        <Button type="button" size="sm" variant="outline" onClick={() => setEssai((n) => n + 1)}>Réessayer</Button>
      </div>
    )
  }
  if (!lu.attendues.length) return null
  const manquantes = lu.attendues.filter((p) => !p.presente)
  const dejaDemandee = (libelle) => demandes.some((d) => !d.recue && d.libelle === libelle)
  const Icone = manquantes.length ? TriangleAlert : CircleCheck
  return (
    <section aria-label="Pièces attendues" className="grid gap-1.5 rounded-md border border-border p-3 text-sm">
      <p className="flex items-center gap-2 font-medium">
        <Icone className={`size-4 shrink-0 ${manquantes.length ? 'text-warning' : 'text-success'}`} aria-hidden="true" />
        {lu.attendues.length - manquantes.length} sur {lu.attendues.length} pièces attendues
      </p>
      <ul className="grid gap-1">
        {manquantes.map(({ libelle }) => (
          <li key={libelle} className="flex flex-wrap items-center gap-2">
            <span className="min-w-[8rem] flex-1 [overflow-wrap:anywhere]">Manque : {libelle}</span>
            {dejaDemandee(libelle) && <span className="text-muted-foreground">demandée</span>}
            {onDemander && !dejaDemandee(libelle) && (
              <Button type="button" size="sm" variant="outline" aria-label={`Demander : ${libelle}`}
                onClick={() => onDemander(libelle)}>Demander</Button>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
