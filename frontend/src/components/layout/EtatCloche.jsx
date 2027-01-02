// NT-23 — la cloche sans ligne à montrer : première lecture, panne, ou vraiment rien.
// Une panne se dit et se relance ; elle ne se confond jamais avec « rien ».
export default function EtatCloche({ lecture, panne, vide, vue, onReessayer, onVoirInfos }) {
  if (panne) {
    return (
      <div className="nb-empty nb-etat" role="alert">
        <strong>{vide ? 'La liste n’a pas pu être chargée.' : 'La liste n’a pas pu être mise à jour.'}</strong>
        <span>Vos notifications ne sont pas perdues.</span>
        <button type="button" className="nb-geste" onClick={onReessayer}>Réessayer</button>
      </div>
    )
  }
  if (!vide) return null
  if (lecture) return <div className="nb-empty" role="status">Chargement…</div>
  if (vue === 'terminees') return <div className="nb-empty">Rien de terminé ces trois derniers mois.</div>
  if (vue === 'reportees') return <div className="nb-empty">Aucune ligne reportée.</div>
  if (vue === 'info') return <div className="nb-empty">Aucune information récente.</div>
  return (
    <div className="nb-empty nb-etat">
      <strong>Vous êtes à jour</strong>
      <span>Rien n’attend un geste de vous.</span>
      <button type="button" className="nb-geste" onClick={onVoirInfos}>Voir les informations</button>
    </div>
  )
}
