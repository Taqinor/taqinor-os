// NT-03 — les collègues proposés sous la zone de note après un « @ » (voir useCitations).
export default function CitationsListe({ citations }) {
  const { ouverte, echec, charge, propositions, curseur, choisir, listId, getOptionId } = citations
  if (!ouverte) return null
  if (!propositions.length) {
    const message = echec
      ? 'Les collègues n’ont pas pu être chargés.'
      : charge ? 'Aucun collègue ne correspond.' : 'Chargement des collègues…'
    return <p className="chatter-citations-vide" role="status">{message}</p>
  }
  return (
    <ul id={listId} role="listbox" aria-label="Citer un collègue" className="chatter-citations">
      {propositions.map((u, i) => (
        <li
          key={u.id}
          id={getOptionId(i)}
          role="option"
          aria-selected={i === curseur}
          className="chatter-citation"
          // Le champ garde le curseur : on agit avant qu'il le perde.
          onMouseDown={(e) => { e.preventDefault(); choisir(u) }}
        >
          <span>{u.nom}</span>
          {u.poste && <span className="chatter-citation-poste">{u.poste}</span>}
        </li>
      ))}
    </ul>
  )
}
