// NT-35 — « 2 nouvelles » flotte au-dessus de la liste : ce qui arrive pendant la
// lecture ne déplace aucune ligne. L'annonce aux lecteurs d'écran est le message
// « Nouvelle notification » de la cloche.
export default function Arrivees({ nombre, onAfficher }) {
  if (!nombre) return null
  return (
    <div className="nb-arrivees">
      <button type="button" onClick={onAfficher}>
        {nombre} nouvelle{nombre > 1 ? 's' : ''} · Afficher
      </button>
    </div>
  )
}
