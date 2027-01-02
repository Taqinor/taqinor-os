import { useState } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { cn } from '../../lib/cn'
import { nomDuRole } from '../../lib/nomDuRole'

const actifs = (r) => (r.users ?? []).filter((u) => u.actif !== false)

function Ligne({ role, choisi, onChoisir }) {
  const noms = actifs(role).map((u) => u.nom ?? u.username)
  return (
    <li>
      <button type="button" aria-current={choisi ? 'true' : undefined} onClick={() => onChoisir(role)}
        className={cn(
          'flex min-h-14 w-full items-center gap-2 rounded-lg px-3 py-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          choisi ? 'lg:bg-muted' : 'hover:bg-muted/50')}>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium text-foreground">{nomDuRole(role.nom)}</span>
          {noms.length > 0 && <span className="block truncate text-[13px] text-muted-foreground">{noms.join(', ')}</span>}
        </span>
        <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      </button>
    </li>
  )
}

/** TR-45 — les rôles portés d'abord ; ceux que personne ne porte tiennent en une ligne. */
export default function ListeRoles({ roles, choisi, onChoisir }) {
  const [deplie, setDeplie] = useState(false)
  const portes = roles.filter((r) => r.users_count > 0)
  const vides = roles.filter((r) => !r.users_count)
  const montrer = deplie || portes.length === 0 || vides.some((r) => r.id === choisi)
  const lignes = (liste) => (
    <ul className="flex flex-col gap-1">
      {liste.map((r) => <Ligne key={r.id} role={r} choisi={r.id === choisi} onChoisir={onChoisir} />)}
    </ul>
  )
  return (
    <nav aria-label="Rôles" className="flex flex-col gap-2">
      {lignes(portes)}
      {vides.length > 0 && (
        <>
          <button type="button" aria-expanded={montrer} onClick={() => setDeplie(!montrer)}
            className="flex min-h-12 items-center justify-between gap-2 border-t border-border px-3 text-left text-sm text-muted-foreground">
            {vides.length === 1 ? '1 rôle sans personne' : `${vides.length} rôles sans personne`}
            <ChevronDown className={cn('size-4 transition', montrer && 'rotate-180')} aria-hidden="true" />
          </button>
          {montrer && lignes(vides)}
        </>
      )}
      <p className="px-3 pt-2 text-[13px] text-muted-foreground">
        Un rôle dit ce qu&apos;une personne voit, fait, et ne fera jamais. Chaque personne a un seul rôle.
      </p>
    </nav>
  )
}
