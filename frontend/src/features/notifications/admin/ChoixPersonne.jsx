import { Combobox } from '../../../ui'
import PasCharge from './PasCharge'
import useCibles from './useCibles'

/* Trouver une personne de la société par son nom. */
export default function ChoixPersonne({ valeur, onChange }) {
  const { choix, echec, relire } = useCibles()
  const personnes = choix?.personnes ?? []

  return (
    <div className="w-full pb-3 sm:w-72">
      <Combobox aria-label="Chercher une personne" className="min-h-11"
                options={personnes.map((p) => ({ value: p.id, label: p.nom }))}
                value={valeur} onChange={(v) => onChange(v ?? null)}
                placeholder="Toutes les personnes" searchPlaceholder="Nom de la personne"
                emptyText="Personne de ce nom" />
      {echec && (
        <PasCharge texte="La liste des personnes n’a pas pu être chargée." reessayer={relire} />
      )}
    </div>
  )
}
