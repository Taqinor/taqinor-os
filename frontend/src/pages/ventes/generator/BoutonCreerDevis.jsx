// Le bouton d'enregistrement du rail. Il porte le repère « premier devis » : jamais sur le
// devis d'un vrai lead tant que la personne s'exerce (Z28).
import { Sun } from 'lucide-react'
import { Button } from '../../../ui'
import useRepere from '../../../features/onboarding/priseEnMain/useRepere'

export default function BoutonCreerDevis({ saving, editDevis, exemple }) {
  const repere = useRepere()
  return (
    <Button type="submit" form="gen-form" loading={saving} data-aide={repere('geste-creer-devis', exemple)}>
      {saving ? 'Enregistrement...'
        : (editDevis ? <><Sun /> Enregistrer</> : <><Sun /> Créer le devis</>)}
    </Button>
  )
}
