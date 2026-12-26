import { lazy, Suspense, useCallback, useState } from 'react'
import { Link } from 'react-router-dom'
import Vignette from '../../dessin/Vignette'
import { lectures } from '../../commun/api'
import useLecture from '../../commun/useLecture'
import { EtatLecture } from '../../commun/Pieces'
import { libre, nomCourt, quantite, uniteDe } from '../../commun/mots'
import { useCanCreateProduit } from '../../../../hooks/useHasPermission'

const ProduitForm = lazy(() => import('../../../../pages/stock/ProduitForm'))

/* « Créer cet article » : seulement avec le droit, par le formulaire d'avant. */
function Creer({ relire }) {
  const permis = useCanCreateProduit()
  const [ouvert, setOuvert] = useState(false)
  if (!permis) return null
  return (
    <>
      <div className="ch-duo"><button type="button" className="ch-second" onClick={() => setOuvert(true)}>Créer cet article</button></div>
      {ouvert ? <Suspense fallback={null}><ProduitForm onClose={() => setOuvert(false)} onSaved={relire} /></Suspense> : null}
    </>
  )
}

/** Les réponses à ce qui est écrit : une ligne par article, avec ce qui est disponible. */
export default function Resultats({ texte, onScanner, onEffacer }) {
  const q = texte.trim()
  const lire = useCallback(() => lectures.produits({ search: q }), [q])
  const { donnees, erreur, chargement, relire } = useLecture(q ? lire : null)
  if (!q) return <p className="st-etat">Écrivez le nom de l&apos;article, ou scannez son code.</p>
  if (chargement || erreur) return <EtatLecture chargement={chargement} erreur={erreur} relire={relire} />
  const articles = donnees?.results ?? donnees ?? []
  if (!articles.length) {
    return (
      <div className="st-etat">
        <p>Rien trouvé pour « {q} »</p>
        <div className="ch-duo">
          <button type="button" className="ch-second" onClick={onScanner}>Scanner</button>
          <button type="button" className="ch-second" onClick={onEffacer}>Effacer</button>
        </div>
        <Creer relire={relire} />
      </div>
    )
  }
  const autres = (donnees?.count ?? articles.length) - articles.length
  return (
    <>
      <ul className="ch-reponses">
        {articles.map((p) => (
          <li key={p.id}>
            <Link to={`/stock/produits/${p.id}?q=${encodeURIComponent(texte)}`}>
              <Vignette produit={p} taille={48} />
              <span>
                <strong>{nomCourt(p)}</strong>
                <Sous p={p} />
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {autres > 0 ? <p className="st-etat">Encore {autres} : précisez le nom.</p> : null}
    </>
  )
}

/** Ce qui est disponible (jamais sous zéro) et le rangement, chacun seulement s'il est servi. */
function Sous({ p }) {
  const { disponible, manque } = libre(p.quantite_disponible)
  const unite = uniteDe(p)
  const texte = [
    disponible === null ? null : `${quantite(disponible, unite)} disponible`,
    manque > 0 ? `il en manque ${quantite(manque, unite)}` : null,
    p.rangement,
  ].filter(Boolean).join(' · ')
  return texte ? <small>{texte}</small> : null
}
