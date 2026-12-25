import { useState } from 'react'
import Confirmation from '../../../pages/installations/contrats/Confirmation'

/* RC7-3 — corriger une réserve (close : le Directeur seul) : son texte et sa gravité, rien d'autre (ni la date ni le
   responsable). La trace « ancien → nouveau » est écrite par le serveur. Sans changement, rien ne part. */
export default function ModifierReserve({ reserve, onFermer, onEnregistrer }) {
  const [description, setDescription] = useState(reserve.description ?? '')
  const [bloquante, setBloquante] = useState(reserve.bloquante === true)
  const [vide, setVide] = useState(false)
  const enregistrer = (e) => {
    const texte = description.trim()
    if (!texte) { e?.preventDefault?.(); setVide(true); return }
    onFermer()
    if (texte !== reserve.description || bloquante !== (reserve.bloquante === true)) onEnregistrer({ description: texte, bloquante })
  }
  return (
    <Confirmation open titre="Modifier cette réserve"
      description="Corrigez le texte ou la gravité. L'ancien texte reste lisible dans l'historique du chantier."
      enfants={(
        <>
          <label className="ch-reception__motif">Texte de la réserve
            <textarea rows={2} value={description} aria-invalid={vide}
              onChange={(e) => { setDescription(e.target.value); setVide(false) }} />
            {vide ? <span role="alert">Écrivez ce qui reste à faire avant d'enregistrer.</span> : null}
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
