import { quantite } from '../../commun/mots'
import { uniteDite } from './donnees'

/* Stock L5 — Achats : les lignes écartées « pas cette fois », dites en petit, avec de quoi revenir en arrière. */
export default function Ecartees({ lignes, commander, onReprendre }) {
  if (!lignes?.length) return null
  return (
    <ul className="st-achats__ecartees" aria-label="Pas cette fois">
      {lignes.map((l) => (
        <li key={l.produit_id}>
          <span>Pas cette fois : {l.nom}, {quantite(l.quantite, uniteDite(l.unite))}</span>
          {commander && <button type="button" className="st-bouton st-bouton--contour" aria-label={`Annuler : ${l.nom}`} onClick={() => onReprendre(l.produit_id)}>Annuler</button>}
        </li>
      ))}
    </ul>
  )
}
