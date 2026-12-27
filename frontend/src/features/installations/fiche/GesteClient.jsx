import CorrigerClient from './CorrigerClient'
import { useEstDirecteur, useHasPermission } from '../../../hooks/useHasPermission'

/* D-CHL5-94 — qui corrige le client, dit UNE fois pour la carte de la fiche et pour « Tout le détail » :
   le bureau avant la clôture, le Directeur (passe-outre) après. Le bureau d'un chantier clôturé lit pourquoi
   le geste manque ; un compte qui ne corrige jamais la fiche ne lit rien. */
export default function GesteClient({ installation, onFait }) {
  const directeur = useEstDirecteur()
  const gerer = useHasPermission('installation_gerer')
  if (!gerer || installation.peut_modifier === false) return null
  if (installation.cloture_verrouillee && !directeur) {
    return (
      <p style={{ flexBasis: '100%', margin: '4px 0 0', fontSize: 13, lineHeight: 1.4 }}>
        Chantier clôturé : seul le Directeur corrige le client ou rouvre le chantier.
      </p>
    )
  }
  return <CorrigerClient installation={installation} onFait={onFait} />
}
