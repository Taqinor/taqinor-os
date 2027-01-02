/** Le mode, en tête de liste : « Tout choisir » les lignes montrées, « OK » pour sortir. */
export default function ModeSelection({ lot, items }) {
  if (!lot.selection.actif) return null
  return (
    <div className="mode-ecran" role="status">
      <span>Sélectionner</span>
      <button type="button" className="bouton lien" onClick={() => lot.selection.toutChoisir(items)}>Tout choisir</button>
      <button type="button" className="bouton lien" onClick={lot.quitter}>OK</button>
    </div>
  )
}
