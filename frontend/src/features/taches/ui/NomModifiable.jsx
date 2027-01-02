import { useState } from 'react'
import { Ellipsis } from 'lucide-react'

import { classerErreur } from '../../../api/tachesApi'
import { frenchError } from '../../../lib/frenchError'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '../../../ui/DropdownMenu'

/** TT-118 — une puce nommée (étiquette, vue) et son menu « Renommer · Supprimer ». `onRenommer(nom)` rejette avec le
 *  refus du serveur, dit sous le champ ; la saisie reste. */
export default function NomModifiable({ nom, max, onRenommer, onSupprimer, children }) {
  const [saisi, setSaisi] = useState(null) // null : la puce ; sinon le nom en cours de frappe
  const [refus, setRefus] = useState('')
  const fermer = () => { setSaisi(null); setRefus('') }

  const renommer = async () => {
    const neuf = saisi.trim()
    if (!neuf || neuf === nom) { fermer(); return }
    try {
      await onRenommer(neuf)
      fermer()
    } catch (err) {
      setRefus(classerErreur(err).champs?.nom?.[0] || frenchError(err))
    }
  }

  if (saisi != null) {
    return (
      <span className="recherche-vue">
        <input
          type="text"
          className="champ"
          aria-label={`Nouveau nom de « ${nom} »`}
          autoFocus
          maxLength={max}
          value={saisi}
          onChange={(e) => { setSaisi(e.target.value); setRefus('') }}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' && e.key !== 'Escape') return
            e.preventDefault()
            e.stopPropagation() // Échap ferme le champ, pas la fiche
            if (e.key === 'Enter') renommer()
            else fermer()
          }}
        />
        <button type="button" className="bouton second" onClick={renommer}>Renommer</button>
        <button type="button" className="puce vide" onClick={fermer}>Fermer</button>
        {refus ? <span className="erreur-champ" role="alert">{refus}</span> : null}
      </span>
    )
  }
  return (
    <span className="puces">
      {children}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button type="button" className="puce vide" aria-label={`Modifier « ${nom} »`}>
            <Ellipsis className="i i-16" aria-hidden="true" />
          </button>
        </DropdownMenuTrigger>
        {/* le focus reste au champ qui s'ouvre, il ne revient pas au bouton parti */}
        <DropdownMenuContent align="start" onCloseAutoFocus={(e) => e.preventDefault()}>
          <DropdownMenuItem onSelect={() => setSaisi(nom)}>Renommer</DropdownMenuItem>
          <DropdownMenuItem destructive onSelect={onSupprimer}>Supprimer</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </span>
  )
}
