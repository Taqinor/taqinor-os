import { Link } from 'react-router-dom'
import { EtatLecture } from '../../commun/Pieces'
import { pourquoiParc } from './donnees'

function titre(n, exacts, choix, coupe, auMoins) {
  if (exacts.length > 1) return 'Ce numéro existe sur plusieurs articles.'
  if (coupe) return `Au moins ${auMoins} numéros contiennent « ${n} ».`
  return `${choix.length > 1 ? `${choix.length} numéros contiennent` : 'Un numéro contient'} « ${n} ».`
}

/* Aucune fiche à montrer : rien de saisi, en cours, en panne, inconnu, ou plusieurs numéros possibles. */
export default function Resultats({ n, recherche, chercher }) {
  const { donnees, chargement, erreur, relire } = recherche
  if (!n) return <p className="st-num__vide">Saisissez ou scannez un numéro de série.</p>
  if (chargement || erreur) return <EtatLecture chargement={chargement} erreur={erreur} relire={relire} />
  if (!donnees) return null
  const { exacts, trouves, coupe, auMoins, parc } = donnees
  const partiel = parc !== 'lu'
  const choix = exacts.length > 1 ? exacts : trouves
  if (!choix.length) {
    return (
      <div className="st-num__vide" role="status">
        <p><strong>{partiel ? "Ce numéro n'est pas au registre du dépôt." : "Ce numéro n'est pas chez nous."}</strong></p>
        <p>{partiel ? pourquoiParc(parc) : "Vérifiez la saisie, ou cherchez avec une partie du numéro."}</p>
        <div className="st-num__gestes">
          <Link className="st-num__bouton" to="/stock/chercher?scan=1">Scanner encore</Link>
          {partiel ? <button type="button" className="st-num__bouton" onClick={relire}>Réessayer</button> : null}
        </div>
      </div>
    )
  }
  return (
    <div className="st-num__vide">
      <p><strong>{titre(n, exacts, choix, coupe, auMoins)}</strong></p>
      {coupe && exacts.length < 2 ? <p>Liste coupée : {choix.length} numéros montrés. Précisez la saisie.</p> : null}
      {partiel ? <p>{pourquoiParc(parc)}</p> : null}
      <ul className="st-num__choix">
        {choix.map((u) => (
          <li key={`${u.produit}-${u.serie}`}>
            <button type="button" className="st-num__bouton" onClick={() => chercher(u.serie, u.produit)}>
              <strong>{u.serie}</strong><span>{u.nom}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
