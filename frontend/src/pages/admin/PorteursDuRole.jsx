import { Link } from 'react-router-dom'
import { ResponsiveDialog } from '../../ui/ResponsiveDialog'
import { nomDuRole } from '../../lib/nomDuRole'

function Liste({ titre, personnes }) {
  if (personnes.length === 0) return null
  return (
    <section>
      <h3 className="mb-1 text-sm font-semibold text-foreground">{titre} ({personnes.length})</h3>
      <ul className="divide-y divide-border">
        {personnes.map((u) => (
          <li key={u.id}>
            <Link to={`/admin/users?compte=${u.id}`}
              className="flex min-h-11 items-center text-sm font-medium text-foreground underline underline-offset-4">
              {u.nom ?? u.username}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** TR-33 — qui porte ce rôle : les noms à l'endroit du clic, chacun mène à sa fiche. */
export default function PorteursDuRole({ role, onFermer }) {
  const personnes = role.users ?? []
  return (
    <ResponsiveDialog open onOpenChange={(o) => { if (!o) onFermer() }} title={`Rôle « ${nomDuRole(role.nom)} »`} className="max-w-md">
      <div className="flex max-h-[60vh] flex-col gap-4 overflow-y-auto">
        <Liste titre="Actifs" personnes={personnes.filter((u) => u.actif !== false)} />
        <Liste titre="Inactifs" personnes={personnes.filter((u) => u.actif === false)} />
      </div>
    </ResponsiveDialog>
  )
}
