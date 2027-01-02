// NT-23 — la cloche sans ligne à montrer : première lecture, panne, ou vraiment rien.
// Une panne se dit et se relance ; elle ne se confond jamais avec « rien ».
import { AlertTriangle, Check, RotateCcw } from 'lucide-react'

export default function EtatCloche({ lecture, panne, vide, vue, onReessayer, onVoirInfos }) {
  if (panne) {
    return (
      <div className="nb-empty nb-etat nb-panne" role="alert">
        <AlertTriangle size={20} aria-hidden="true" />
        <strong>{vide ? 'La liste n’a pas pu être chargée.' : 'La liste n’a pas pu être mise à jour.'}</strong>
        <span>Vos notifications ne sont pas perdues.</span>
        <button type="button" className="nb-geste nb-reessayer" onClick={onReessayer}>
          <RotateCcw size={16} aria-hidden="true" /> Réessayer
        </button>
      </div>
    )
  }
  if (!vide) return null
  if (lecture) return <div className="nb-empty" role="status">Chargement…</div>
  if (vue === 'terminees') return <div className="nb-empty">Rien de terminé parmi les notifications des 60 derniers jours.</div>
  if (vue === 'reportees') return <div className="nb-empty">Aucune ligne reportée.</div>
  if (vue === 'info') return <div className="nb-empty">Aucune information récente.</div>
  return (
    <div className="nb-empty nb-etat">
      <span className="nb-a-jour" aria-hidden="true"><Check size={24} /></span>
      <strong>Vous êtes à jour</strong>
      <span>Rien n’attend un geste de vous.</span>
      <button type="button" className="nb-ligne-geste" onClick={onVoirInfos}>Voir les informations</button>
    </div>
  )
}
