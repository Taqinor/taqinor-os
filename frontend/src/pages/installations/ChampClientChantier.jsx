import { FormField, Input } from '../../ui'
import GesteClient from '../../features/installations/fiche/GesteClient'

/* D-CHL5-94 — le client se lit ici et se corrige par le même geste que sur la carte de la
   fiche (GesteClient : le droit et le dialogue sont les mêmes).
   Le dialogue dit ce qui va changer avant d'enregistrer : rien ne part d'ici sans lui. */
export default function ChampClientChantier({ installation, onSaved }) {
  return (
    <div>
      <FormField label="Client" htmlFor="ch-cli">
        <Input id="ch-cli" value={installation.client_nom ?? '—'} readOnly />
      </FormField>
      <GesteClient installation={installation} onFait={onSaved} />
    </div>
  )
}
