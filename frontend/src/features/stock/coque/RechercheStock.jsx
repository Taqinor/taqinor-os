import { useEffect, useId, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import stockApi from '../../../api/stockApi'
import Icone from '../dessin/Icone'
import Vignette from '../dessin/Vignette'
import { useCoqueStock, useEstPermise } from './contexteCoque'
import { CATALOGUE, peutOuvrir } from '../vues'

const ATTENTE_MS = 200
const MAX = 6

/* « Article, référence ou numéro de série » : UNE recherche pour tout le module (maquette, bandeau).
   Les articles viennent de la recherche du serveur ; un texte qui n'est pas un article s'ouvre dans
   « Suivre un numéro de série » quand cet écran est ouvert au lecteur. Rien n'est cherché sous 2 lettres. */
export default function RechercheStock() {
  const { config } = useCoqueStock() ?? {}
  const estPermise = useEstPermise()
  const naviguer = useNavigate()
  const { pathname, search } = useLocation()
  const [texte, setTexte] = useState('')
  const [reponse, setReponse] = useState(null) // { pour, articles } | { pour, echec: true }
  const [ouvert, setOuvert] = useState(false)
  const zone = useRef(null)
  const idListe = useId()
  const q = texte.trim()
  const fiche = (config?.routes ?? []).some((r) => r.path === '/stock/produits/:id')
  const numero = peutOuvrir(config, '/stock/numero', estPermise)
  const versArticle = (id) => (fiche ? `/stock/produits/${id}` : `${CATALOGUE}?produit=${id}`)
  const versNumero = `/stock/numero?n=${encodeURIComponent(q)}`

  // Un écran ouvert depuis la liste referme et vide la recherche.
  const [ici, setIci] = useState(pathname + search)
  if (ici !== pathname + search) { setIci(pathname + search); setTexte(''); setOuvert(false) }

  useEffect(() => {
    if (q.length < 2) return undefined
    let vivant = true
    const minuterie = setTimeout(() => {
      stockApi.getProduits({ search: q, page_size: MAX }, { suppressErrorToast: true })
        .then(({ data }) => {
          if (!vivant) return
          const articles = (data?.results ?? data ?? []).slice(0, MAX)
          // Une page suivante existe : on le dit, la liste n'est jamais donnée pour complète.
          setReponse({ pour: q, articles, encore: data?.next ? data.count - articles.length : 0 })
        })
        .catch(() => { if (vivant) setReponse({ pour: q, echec: true }) })
    }, ATTENTE_MS)
    return () => { vivant = false; clearTimeout(minuterie) }
  }, [q])

  useEffect(() => {
    if (!ouvert) return undefined
    const dehors = (e) => { if (zone.current && !zone.current.contains(e.target)) setOuvert(false) }
    document.addEventListener('mousedown', dehors)
    return () => document.removeEventListener('mousedown', dehors)
  }, [ouvert])

  const aJour = reponse?.pour === q ? reponse : null
  const articles = aJour?.articles ?? []
  const valider = (e) => {
    e.preventDefault()
    if (!aJour || aJour.echec) return
    if (articles.length > 0) naviguer(versArticle(articles[0].id))
    else if (numero) naviguer(versNumero)
  }

  return (
    <form className="st-recherche" role="search" ref={zone} onSubmit={valider}
      onKeyDown={(e) => { if (e.key === 'Escape') setOuvert(false) }}>
      <label className="st-recherche__champ">
        <Icone nom="loupe" taille={18} trait={2} />
        <input type="search" aria-label="Rechercher dans le stock" placeholder="Article, référence ou numéro de série"
          autoComplete="off" aria-controls={idListe} value={texte}
          onFocus={() => setOuvert(true)} onChange={(e) => { setTexte(e.target.value); setOuvert(true) }} />
      </label>
      {ouvert && q.length >= 2 && (
        <div className="st-recherche__liste" id={idListe} aria-live="polite">
          {!aJour && <p className="st-recherche__mot">Recherche…</p>}
          {aJour?.echec && <p className="st-recherche__mot">La recherche n&apos;a pas répondu. Réessayez.</p>}
          {articles.map((p) => (
            <Link key={p.id} to={versArticle(p.id)} className="st-recherche__ligne">
              <Vignette produit={p} taille={36} />
              <span><strong>{p.nom}</strong>{p.sku ? <small>{p.sku}</small> : null}</span>
            </Link>
          ))}
          {aJour?.encore > 0 && (
            <p className="st-recherche__mot">{aJour.encore === 1 ? 'Un autre article correspond' : `${aJour.encore} autres articles correspondent`} : précisez la recherche.</p>
          )}
          {aJour && !aJour.echec && articles.length === 0 && (
            <p className="st-recherche__mot">Aucun article ne porte « {q} ».</p>
          )}
          {aJour && numero && (
            <Link to={versNumero} className="st-recherche__ligne">
              <span className="st-recherche__picto"><Icone nom="scan" taille={18} /></span>
              <span><strong>Chercher le numéro de série « {q} »</strong></span>
            </Link>
          )}
        </div>
      )}
    </form>
  )
}
