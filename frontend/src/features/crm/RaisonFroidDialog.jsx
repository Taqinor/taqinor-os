// ERR-ACVI9-KANBAN-FROID — le dialogue de `useRaisonFroid` : une raison du contrat, ou rien.
import { useState } from 'react'
import { Button } from '../../ui'
import { ResponsiveDialog } from '../../ui/ResponsiveDialog'
import { RAISONS_PROPOSEES } from './raisonsFroid'
import { SIGNED_STAGE } from './stages'

export default function RaisonFroidDialog({ lead, refus, enCours, onChangeRaison, onFin }) {
  const [raison, setRaison] = useState('')
  // Le serveur refuse le Froid à une fiche signée : on le dit d'emblée, sans demander de raison.
  if (lead?.stage === SIGNED_STAGE) {
    return (
      <ResponsiveDialog open onOpenChange={(o) => { if (!o) onFin(null) }} className="sm:max-w-lg" showClose={false}>
        <div className="modal-header">
          <h3 className="modal-title">« {lead.nom || 'Ce lead'} » ne passe pas au Froid</h3>
        </div>
        <div className="modal-body">
          <p role="alert">
            Cette fiche est signée : elle ne passe pas au Froid. Revenez d’abord sur la signature en
            choisissant une autre étape.
          </p>
        </div>
        <div className="modal-footer">
          <Button type="button" variant="outline" onClick={() => onFin(null)}>Fermer</Button>
        </div>
      </ResponsiveDialog>
    )
  }
  return (
    <ResponsiveDialog open onOpenChange={(o) => { if (!o) onFin(null) }} className="sm:max-w-lg" showClose={false}>
      <div className="modal-header">
        <h3 className="modal-title">Mettre « {lead?.nom || 'ce lead'} » au Froid</h3>
      </div>
      <div className="modal-body">
        <label className="form-label" htmlFor="raison-froid">Raison de mise au Froid</label>
        <select id="raison-froid" className="form-select" value={raison}
                aria-invalid={refus ? true : undefined}
                aria-describedby={refus ? 'raison-froid-refus' : (raison ? undefined : 'raison-froid-manque')}
                onChange={(e) => { setRaison(e.target.value); onChangeRaison?.() }}>
          <option value="">Raison…</option>
          {RAISONS_PROPOSEES.map(([code, libelle]) => (
            <option key={code} value={code}>{libelle}</option>
          ))}
        </select>
        {/* Le bouton grisé ne dit rien seul : ce qui manque est écrit sous le champ. */}
        {!raison && !refus && (
          <p id="raison-froid-manque" className="form-hint">Choisissez une raison pour pouvoir mettre au Froid.</p>
        )}
        {/* L5F-308 — le refus du serveur, tel quel, sous le champ. */}
        {refus && <p id="raison-froid-refus" className="form-error" role="alert">{refus}</p>}
      </div>
      <div className="modal-footer">
        <Button type="button" variant="outline" onClick={() => onFin(null)}>
          {enCours ? 'Fermer' : 'Annuler'}
        </Button>
        <Button type="button" disabled={!raison || enCours} onClick={() => onFin(raison)}>
          Mettre au Froid
        </Button>
      </div>
    </ResponsiveDialog>
  )
}
