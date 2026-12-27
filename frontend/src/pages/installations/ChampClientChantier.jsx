import { FormField, Input } from '../../ui'
import CorrigerClient from '../../features/installations/fiche/CorrigerClient'
import { useEstDirecteur, useHasPermission } from '../../hooks/useHasPermission'

/* D-CHL5-94 — le client se lit ici et se corrige par le même geste que sur la carte de la
   fiche (FicheChantier) : le bureau avant la clôture, le Directeur (passe-outre) après.
   Le dialogue dit ce qui va suivre avant d'enregistrer : rien ne part d'ici sans lui. */
export default function ChampClientChantier({ installation, onSaved }) {
  const directeur = useEstDirecteur()
  const gerer = useHasPermission('installation_gerer')
  const offert = gerer && installation.peut_modifier !== false && (directeur || !installation.cloture_verrouillee)
  return (
    <div>
      <FormField label="Client" htmlFor="ch-cli">
        <Input id="ch-cli" value={installation.client_nom ?? '—'} readOnly />
      </FormField>
      {offert && <CorrigerClient installation={installation} onFait={onSaved} />}
    </div>
  )
}
