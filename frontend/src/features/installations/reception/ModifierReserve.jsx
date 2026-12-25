import { useRef, useState } from 'react'
import Confirmation from '../../../pages/installations/contrats/Confirmation'

/* RC7-3 — corriger une réserve (close : le Directeur seul) : son texte, sa gravité, son responsable et sa date
   (seuls ceux qui changent partent). La trace « ancien → nouveau » est écrite par le serveur. Sans changement, rien ne part.
   `brouillon` : ce qui avait été tapé et que le serveur n'a pas enregistré ; les champs le reprennent.
   `gestes` : « Lever » et « Retirer » quand ce compte les a ; ils ferment cette fenêtre et ouvrent leur confirmation,
   sans oublier un texte que le serveur a refusé.
   `onFermer(abandon)` : vrai quand rien n'est parti (« Annuler », Échap, aucun changement). */
export default function ModifierReserve({ reserve, brouillon, gestes = {}, onFermer, onEnregistrer }) {
  const depart = { ...reserve, ...brouillon }
  const [description, setDescription] = useState(depart.description ?? '')
  const [bloquante, setBloquante] = useState(depart.bloquante === true)
  const [responsable, setResponsable] = useState(depart.responsable ?? '')
  const [echeance, setEcheance] = useState(depart.date_echeance ?? '')
  const [vide, setVide] = useState(false)
  const parti = useRef(false) // la fenêtre signale aussi sa fermeture après « Enregistrer »
  const enregistrer = (e) => {
    const texte = description.trim()
    if (!texte) { e?.preventDefault?.(); setVide(true); return }
    const precisions = {
      ...(echeance !== (reserve.date_echeance ?? '') ? { date_echeance: echeance || null } : null),
      ...(responsable.trim() !== (reserve.responsable ?? '') ? { responsable: responsable.trim() } : null),
    }
    parti.current = texte !== reserve.description || bloquante !== (reserve.bloquante === true) || Object.keys(precisions).length > 0
    onFermer(!parti.current)
    if (parti.current) onEnregistrer({ description: texte, bloquante, ...precisions })
  }
  const passerA = (geste) => { onFermer(false); geste() }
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
          {gestes.lever || gestes.retirer ? (
            <div className="ch-reception__gestes" role="group" aria-label="Autres gestes sur cette réserve">
              {gestes.lever ? <button type="button" className="contrats-acte__bouton" onClick={() => passerA(gestes.lever)}>Lever</button> : null}
              {gestes.retirer ? <button type="button" className="contrats-acte__bouton" onClick={() => passerA(gestes.retirer)}>Retirer</button> : null}
            </div>
          ) : null}
        </>
      )}
      libelleConfirmer="Enregistrer" destructif={false} onRester={() => onFermer(!parti.current)} onConfirmer={enregistrer} />
  )
}
