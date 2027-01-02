import { useCallback, useState } from 'react'
import { Combobox } from '../ui/Combobox'
import { rechercherClients } from '../features/crm/rechercheEntreprises'

/* Sélecteur de client des créations rapides SAV (ticket) : mêmes libellés
   partout, `invalid` posé par l'appelant. */
export default function ComboboxClient({ id, value, onChange, invalid }) {
  // Rien n'est cherché tant que rien n'est tapé : on ne dit donc pas « aucun client ».
  const [cherche, setCherche] = useState(false)
  const chercher = useCallback((texte) => {
    setCherche(!!texte.trim())
    return rechercherClients(texte)
  }, [])
  return (
    <Combobox
      id={id}
      autoFocus
      value={value}
      onChange={onChange}
      onSearch={chercher}
      placeholder="— Sélectionner un client —"
      searchPlaceholder="Nom ou ICE…"
      emptyText={cherche ? 'Aucun client dans vos données' : 'Tapez le nom ou l’ICE du client.'}
      invalid={invalid}
    />
  )
}
