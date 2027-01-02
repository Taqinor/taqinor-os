import DroitsDuRole from './DroitsDuRole'
import { PERMISSION_GROUPS } from './droitsParDomaine'
import { Resume } from './RoleEnClair'
import { nomDuRole } from '../../lib/nomDuRole'

/** TR-62 — ce qu'un compte peut faire, et d'où cela vient. Chercher un droit répond oui ou non. */
export default function CeQuePeutFaire({ permissions = [], roleNom, moi = false }) {
  const droits = new Set(permissions)
  const tient = (g) => g.codes.some((c) => droits.has(c.code))
  if (!roleNom && permissions.length === 0) {
    return (
      <p className="text-sm text-foreground">
        {moi ? 'Votre compte n\'a pas encore de rôle : demandez-en un à un administrateur.'
          : 'Ce compte n\'a pas encore de rôle : donnez-lui-en un dans sa fiche.'}
      </p>
    )
  }
  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-foreground">
        {roleNom ? <>Tout vient du rôle <strong>{nomDuRole(roleNom)}</strong>. Une croix marque ce qu&apos;il ne donne pas.</>
          : 'Ce compte a tous les droits de la société.'}
      </p>
      <Resume permissions={permissions} moi={moi} />
      <DroitsDuRole permissions={permissions}
        groupes={[...PERMISSION_GROUPS.filter(tient), ...PERMISSION_GROUPS.filter((g) => !tient(g))]} />
    </div>
  )
}
