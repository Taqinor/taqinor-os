import { Link } from 'react-router-dom'
import Icone from '../../dessin/Icone'
import { nombreDe } from '../../commun/mots'

/* « Votre demande » : les `demandes[]` servies par `aujourdhui/`, tous leurs articles. */
const AVANT = { soumise: 'reçue par le bureau, ', approuvee: 'acceptée par le bureau, ' }
const SUITES = { commandee: 'commandé.', refusee: 'refusée par le bureau.' }

export default function VotreDemande({ demande }) {
  const articles = demande.articles ?? []
  const quoi = articles.map((a) => nombreDe(a.quantite, a)).join(', ')
  const avant = AVANT[demande.statut]
  const suite = avant ?? SUITES[demande.statut] ?? demande.statut_libelle ?? 'reçue par le bureau.'
  // Texte libre : affiché s'il est servi, sinon dit comme non repris.
  const dit = quoi || demande.texte
  const debut = demande.chantier ? `Pour ${demande.chantier} · ${suite}` : suite.replace(/^./, (l) => l.toUpperCase())
  const contenu = (
    <>
      <span className="st-at-demande__textes">
        <strong>{dit ? `Votre demande : ${dit}` : 'Votre demande (détail non repris ici)'}</strong>
        <span>{debut}{avant ? <span className="st-at-insecable">pas encore commandé.</span> : null}</span>
      </span>
      {articles[0]?.produit_id ? <Icone nom="droite" taille={17} trait={1.9} /> : null}
    </>
  )
  return articles[0]?.produit_id
    ? <Link className="st-at-demande" to={`/stock/produits/${articles[0].produit_id}`}>{contenu}</Link>
    : <section className="st-at-demande">{contenu}</section>
}
