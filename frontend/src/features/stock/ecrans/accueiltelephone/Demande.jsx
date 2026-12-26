import { Link } from 'react-router-dom'
import Icone from '../../dessin/Icone'
import { nombreDe } from '../../commun/mots'

/* « Votre demande » : les `demandes[]` servies par `aujourdhui/`, tous leurs articles. */
const SUITES = {
  soumise: 'reçue par le bureau, pas encore commandé.',
  approuvee: 'acceptée par le bureau, pas encore commandé.',
  commandee: 'commandé.',
  refusee: 'refusée par le bureau.',
}

export default function VotreDemande({ demande }) {
  const articles = demande.articles ?? []
  const quoi = articles.map((a) => nombreDe(a.quantite, a)).join(', ')
  const suite = SUITES[demande.statut] ?? demande.statut_libelle ?? 'reçue par le bureau.'
  const contenu = (
    <>
      <span className="st-at-demande__textes">
        <strong>{quoi ? `Votre demande : ${quoi}` : 'Votre demande'}</strong>
        <span>{demande.chantier ? `Pour ${demande.chantier} · ${suite}` : suite.replace(/^./, (l) => l.toUpperCase())}</span>
      </span>
      {articles[0]?.produit_id ? <Icone nom="droite" taille={17} trait={1.9} /> : null}
    </>
  )
  return articles[0]?.produit_id
    ? <Link className="st-at-demande" to={`/stock/produits/${articles[0].produit_id}`}>{contenu}</Link>
    : <section className="st-at-demande">{contenu}</section>
}
