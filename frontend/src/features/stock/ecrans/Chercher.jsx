import { useCallback, useState } from 'react'
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import BarcodeScanner from '../../pwa/BarcodeScanner'
import stockApi from '../../../api/stockApi'
import { frenchError } from '../../../lib/frenchError'
import Icone from '../dessin/Icone'
import Article from './chercher/Article'
import Resultats from './chercher/Resultats'

/* Stock L5, téléphone — « est-ce qu'on l'a ? ». Sans article : le champ, « Scanner » et les réponses.
   Avec article (`/stock/produits/:id`) : où il est, à qui il est promis, ce qui arrive (planche TelProduit). */
export default function Chercher() {
  const { id } = useParams()
  const [params, setParams] = useSearchParams()
  const naviguer = useNavigate()
  const { key, pathname, state } = useLocation()
  const demande = params.get('q')
  const [nom, setNom] = useState('')
  const [scan, setScan] = useState(params.get('scan') === '1')
  const [refus, setRefus] = useState(null)
  const enRecherche = !id || params.get('cherche') === '1'
  // La frappe vit ici, pour que le curseur reste où il est ; l'adresse suit. Elle ne vaut que sur sa page.
  const [saisie, setSaisie] = useState(null)
  // Une adresse venue d'ailleurs que de la frappe (l'onglet « Chercher », Retour) reprend la main sur le champ.
  const [vue, setVue] = useState(key)
  if (vue !== key) { setVue(key); if (!state?.frappe) setSaisie(null) }
  const texte = (saisie?.chemin === pathname ? saisie.texte : null) ?? demande ?? (id ? nom : '')

  const chercher = useCallback((q) => {
    setRefus(null)
    setSaisie({ chemin: pathname, texte: q })
    // Depuis un article, on reste sur la même route : le champ garde ce qu'on y écrit.
    if (id) setParams({ q, cherche: '1' }, { replace: true, state: { frappe: true } })
    else setParams(q ? { q } : {}, { replace: true, state: { frappe: true } })
  }, [id, pathname, setParams])

  const lu = useCallback(async (code) => {
    setScan(false)
    try {
      const { data } = await stockApi.resolveCode(code)
      if (data?.type === 'produit') { setSaisie(null); naviguer(`/stock/produits/${data.id}`) }
      else if (data?.type === 'serie_entrepot') naviguer(`/stock/numero?n=${encodeURIComponent(data.numero_serie)}`)
      else chercher(code)
    } catch (erreur) {
      if (erreur?.response?.status === 404) chercher(code)
      else setRefus(frenchError(erreur, "Le code n'a pas pu être lu."))
    }
  }, [naviguer, chercher])

  return (
    <div className="ch-page">
      <div className="ch-barre">
        <button type="button" className="ch-retour" aria-label="Retour" onClick={() => (key === 'default' ? naviguer('/stock/aujourdhui') : naviguer(-1))}>
          <Icone nom="gauche" taille={24} trait={2} />
        </button>
        <label className="ch-champ">
          <input aria-label="Article cherché" placeholder="Nom de l'article" value={texte} autoFocus={!id}
            onFocus={(e) => e.target.setSelectionRange(e.target.value.length, e.target.value.length)}
            onChange={(e) => chercher(e.target.value)} />
          {texte ? (
            <button type="button" aria-label="Effacer la recherche" onClick={() => chercher('')}><Icone nom="croix" taille={20} trait={2} /></button>
          ) : null}
        </label>
        <button type="button" className="ch-scanner" onClick={() => setScan(true)}><Icone nom="scan" taille={20} trait={2} />Scanner</button>
      </div>
      {refus ? <p className="st-etat" role="alert">{refus}</p> : null}
      {scan ? (
        <div className="ch-viseur">
          <BarcodeScanner onDetected={lu} onClose={() => setScan(false)} autoStart />
          <button type="button" className="st-bouton st-bouton--contour" onClick={() => setScan(false)}>Fermer le scanner</button>
        </div>
      ) : null}
      {!enRecherche
        ? <Article key={id} id={id} onNom={setNom} />
        : <Resultats texte={texte} onScanner={() => setScan(true)} onEffacer={() => chercher('')} />}
    </div>
  )
}
