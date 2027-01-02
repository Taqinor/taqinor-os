import { useEffect, useState } from 'react'
import { Combobox } from '../../../ui'
import notificationsApi from '../../../api/notificationsApi'

/* Trouver une personne de la société par son nom. */
export default function ChoixPersonne({ valeur, onChange }) {
  const [personnes, setPersonnes] = useState([])
  const [echec, setEchec] = useState(false)
  useEffect(() => {
    notificationsApi.ciblesAnnonce()
      .then((r) => setPersonnes(r.data?.personnes ?? []))
      .catch((err) => {
        console.warn('ChoixPersonne : échec', err)
        setEchec(true)
      })
  }, [])

  return (
    <div className="w-full pb-3 sm:w-72">
      <Combobox aria-label="Chercher une personne" className="min-h-11"
                options={personnes.map((p) => ({ value: p.id, label: p.nom }))}
                value={valeur} onChange={(v) => onChange(v ?? null)}
                placeholder="Toutes les personnes" searchPlaceholder="Nom de la personne"
                emptyText="Personne de ce nom" />
      {echec && (
        <p role="alert" className="mt-1 text-muted-foreground">
          La liste des personnes n’a pas pu être chargée.
        </p>
      )}
    </div>
  )
}
