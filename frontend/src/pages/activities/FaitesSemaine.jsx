import { useEffect, useState } from 'react'
import recordsApi from '../../api/recordsApi'
import { jourEcheanceSociete } from '../../lib/dateLocale'

// TT-50 (E0-08) — où revoir mes activités faites depuis lundi.
export default function FaitesSemaine({ version }) {
  const [faites, setFaites] = useState(null)
  const [panne, setPanne] = useState(false)

  useEffect(() => {
    let actif = true
    recordsApi.getDoneActivities()
      .then(r => { if (actif) { setFaites(r.data.faites); setPanne(false) } })
      .catch(() => { if (actif) setPanne(true) })
    return () => { actif = false }
  }, [version])

  if (panne) {
    return (
      <p className="mt-4 text-sm text-muted-foreground">
        La liste « Faites cette semaine » n’a pas pu être chargée.
      </p>
    )
  }
  if (!faites) return null
  return (
    <details className="mt-4 text-sm">
      <summary className="flex min-h-11 cursor-pointer items-center font-semibold">
        Faites cette semaine
        <span className="ml-2 text-muted-foreground">{faites.length}</span>
      </summary>
      {faites.length === 0 ? (
        <p className="text-muted-foreground">Rien de fait depuis lundi.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {faites.map(a => (
            <li key={a.id}>
              <span className="font-medium">{a.summary || a.activity_type_nom}</span>
              <span className="block text-muted-foreground">
                {[a.target_label, `faite le ${jourEcheanceSociete(null, a.done_at)}`]
                  .filter(Boolean).join(' · ')}
              </span>
            </li>
          ))}
        </ul>
      )}
    </details>
  )
}
