import { Check, ChevronLeft, Lock, Pencil, Search, Trash2, X } from 'lucide-react'
import { Button } from '../../ui'
import { cn } from '../../lib/cn'
import DroitsDuRole from './DroitsDuRole'
import { compteDesPorteurs } from './etatCompte'
import { roleEnClair } from './lectureRole'
import { nomDuRole } from '../../lib/nomDuRole'

function Liste({ titre, phrases, icone, teinte, fond }) {
  const Icone = icone
  return (
    <section className={cn('rounded-xl p-4', fond)}>
      <h3 className={cn('mb-2 text-sm font-semibold', teinte)}>{titre}</h3>
      <ul className="flex flex-col gap-2">
        {phrases.map((p) => (
          <li key={p} className="flex items-start gap-2 text-sm text-foreground">
            <Icone className={cn('mt-0.5 size-4 shrink-0', teinte)} aria-hidden="true" /> {p}
          </li>
        ))}
        {phrases.length === 0 && <li className="text-sm text-muted-foreground">Rien.</li>}
      </ul>
    </section>
  )
}

const TITRES = ['Voit', 'Fait', 'Ne fait jamais']
const TITRES_VOUS = ['Vous voyez', 'Vous faites', 'Vous ne faites jamais']
const enVous = (phrase) => phrase.replace(/^Ses /, 'Vos ').replace('son équipe', 'votre équipe')
  .replace('sa responsabilité', 'votre responsabilité')

/** Les trois colonnes : voit, fait, ne fait jamais. `moi` : la page parle à la personne. */
export function Resume({ permissions, moi = false }) {
  const { voit, fait, jamais } = roleEnClair({ permissions })
  const titres = moi ? TITRES_VOUS : TITRES
  return (
    <div className="grid gap-3 md:grid-cols-3">
      <Liste titre={titres[0]} phrases={moi ? voit.map(enVous) : voit} icone={Search} teinte="text-foreground" fond="bg-muted/50" />
      <Liste titre={titres[1]} phrases={fait} icone={Check} teinte="text-success" fond="bg-success/10" />
      <Liste titre={titres[2]} phrases={jamais} icone={X} teinte="text-destructive" fond="bg-destructive/10" />
    </div>
  )
}

const raisonLecture = (role) => role.refus_gestion
  || (role.est_systeme ? "Rôle livré avec l'application : il se lit et se copie, il ne se modifie pas." : null)

/** TR-42, TR-44 — un rôle en une page : ce qu'il voit, fait, ne fait jamais, puis le détail. */
export default function RoleEnClair({ role, groupes, onRetour, onPorteurs, onCopier, onComparer, onModifier, onSupprimer }) {
  const lecture = raisonLecture(role)
  return (
    <div className="flex min-w-0 flex-col gap-5">
      <button type="button" onClick={onRetour}
        className="flex min-h-11 items-center gap-1 self-start text-sm font-medium text-foreground lg:hidden">
        <ChevronLeft className="size-4" aria-hidden="true" /> Tous les rôles
      </button>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-xl font-semibold tracking-tight">{nomDuRole(role.nom)}</h2>
          <div className="mt-1 text-sm">
            {role.users_count > 0 ? (
              <button type="button" onClick={onPorteurs}
                className="min-h-11 font-medium text-foreground underline underline-offset-4 sm:min-h-0">
                {compteDesPorteurs(role)}
              </button>
            ) : <span className="text-muted-foreground">Aucune personne ne porte ce rôle.</span>}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {!lecture && <Button onClick={onModifier}><Pencil /> Modifier</Button>}
          {!role.refus_gestion && (
            <Button variant={lecture ? undefined : 'outline'} onClick={onCopier}>Créer un rôle semblable</Button>
          )}
          <Button variant="outline" onClick={onComparer}>Comparer à un autre rôle</Button>
          {!lecture && (
            <Button variant="ghost" className="text-destructive" onClick={onSupprimer}><Trash2 /> Supprimer</Button>
          )}
        </div>
      </div>
      {lecture && (
        <p className="flex items-start gap-2 text-sm text-muted-foreground">
          <Lock className="mt-0.5 size-4 shrink-0" aria-hidden="true" /> {lecture}
        </p>
      )}
      <Resume permissions={role.permissions} />
      <DroitsDuRole key={role.id} groupes={groupes} permissions={role.permissions} />
    </div>
  )
}
