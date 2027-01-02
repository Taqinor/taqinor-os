import { PERMISSION_GROUPS } from './droitsParDomaine'
import { nomDuRole } from '../../lib/nomDuRole'

/* TR-34 — « qui voit les prix d'achat ? » : filtrer la liste par rôle ou par droit, en mots. */

const TOUS = { role: '', droit: '' }
const CHAMP = 'h-[var(--control-h)] w-full min-w-0 rounded-md border border-input bg-card px-2 text-base text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:w-auto sm:max-w-[20rem] sm:text-sm'

/** Un super-administrateur a tous les droits, sans qu'ils soient écrits dans son rôle. */
const aLeDroit = (compte, droit) => compte.is_superuser || (compte.permissions ?? []).includes(droit)

const retenir = (comptes, { role, droit }) => comptes.filter((c) => (!role || String(c.role) === role)
  && (!droit || aLeDroit(c, droit)))

function FiltresComptes({ roles, filtre, onChange }) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
      <select aria-label="Filtrer par rôle" className={CHAMP} value={filtre.role}
        onChange={(e) => onChange({ ...filtre, role: e.target.value })}>
        <option value="">Tous les rôles</option>
        {roles.map((r) => <option key={r.id} value={r.id}>{nomDuRole(r.nom)}</option>)}
      </select>
      <select aria-label="Filtrer par droit" className={CHAMP} value={filtre.droit}
        onChange={(e) => onChange({ ...filtre, droit: e.target.value })}>
        <option value="">Tous les droits</option>
        {PERMISSION_GROUPS.map((g) => (
          <optgroup key={g.label} label={g.label}>
            {g.codes.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}
          </optgroup>
        ))}
      </select>
      {(filtre.role || filtre.droit) && (
        <button type="button" className="min-h-11 self-start text-sm font-medium text-foreground underline underline-offset-4 sm:min-h-0 sm:self-auto"
          onClick={() => onChange(TOUS)}>
          Tout montrer
        </button>
      )}
    </div>
  )
}

FiltresComptes.TOUS = TOUS
FiltresComptes.retenir = retenir
export default FiltresComptes
