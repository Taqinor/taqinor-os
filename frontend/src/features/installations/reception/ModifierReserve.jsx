import { useState } from 'react'
import Confirmation from '../../../pages/installations/contrats/Confirmation'

/* RC7-3 — corriger une réserve (close : le Directeur seul) : son texte, sa gravité, son responsable et sa date
   (seuls ceux qui changent partent). La trace « ancien → nouveau » est écrite par le serveur. Sans changement, rien ne part. */
export default function ModifierReserve({ reserve, onFermer, onEnregistrer }) {
  const [description, setDescription] = useState(reserve.description ?? '')
  const [bloquante, setBloquante] = useState(reserve.bloquante === true)
  const [responsable, setResponsable] = useState(reserve.responsable ?? '')
  const [echeance, setEcheance] = useState(reserve.date_echeance ?? '')
  const [vide, setVide] = useState(false)
  const enregistrer = (e) => {
    const texte = description.trim()
    if (!texte) { e?.preventDefault?.(); setVide(true); return }
    onFermer()
    const precisions = {
      ...(echeance !== (reserve.date_echeance ?? '') ? { date_echeance: echeance || null } : null),
      ...(responsable.trim() !== (reserve.responsable ?? '') ? { responsable: responsable.trim() } : null),
    }
    if (texte !== reserve.description || bloquante !== (reserve.bloquante === true) || Object.keys(precisions).length) onEnregistrer({ description: texte, bloquante, ...precisions })
  }
  return (
    <Confirmation open titre="Modifier cette réserve"
      description="Corrigez ce qui a changé. L'ancien texte reste lisible dans l'historique du chantier."
      enfants={(
        <>
          <label className="ch-reception__motif">Texte de la réserve
            <textarea rows={2} value={description} aria-invalid={vide}
              onChange={(e) => { setDescription(e.target.value); setVide(false) }} />
            {vide ? <span role="alert">Écrivez ce qui reste à faire avant d'enregistrer.</span> : null}
          </label>
          <label className="ch-reception__motif">Responsable
            <input value={responsable} maxLength={120} placeholder="Qui la lève" onChange={(e) => setResponsable(e.target.value)} />
          </label>
          <label className="ch-reception__motif">À lever avant le
            <input type="date" value={echeance} onChange={(e) => setEcheance(e.target.value)} />
          </label>
          <label className="ch-reception__gravite">
            <input type="checkbox" checked={bloquante} onChange={(e) => setBloquante(e.target.checked)} />
            Bloquante : à lever avant la remise au client
          </label>
        </>
      )}
      libelleConfirmer="Enregistrer" destructif={false} onRester={onFermer} onConfirmer={enregistrer} />
  )
}
