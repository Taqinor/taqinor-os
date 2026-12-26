import { useCallback, useState } from 'react'
import BarcodeScanner from '../../../pwa/BarcodeScanner'
import stockApi from '../../../../api/stockApi'
import { frenchError } from '../../../../lib/frenchError'
import { toNumber } from '../../../../lib/format'
import Icone from '../../dessin/Icone'
import { lectures } from '../../commun/api'
import { Compteur, EtatLecture } from '../../commun/Pieces'
import useLecture from '../../commun/useLecture'
import { quantite as quantiteDite } from '../../commun/mots'
import { article } from './donnees'

/* Les volets qui montent du bas : quantité, numéro de série, recherche, lecture d'un code. */
export function Volet({ titre, onFermer, children }) {
  return (
    <div className="st-volet" role="dialog" aria-modal="true" aria-label={titre}>
      <div className="st-volet__fond" aria-hidden="true" onClick={onFermer} />
      <div className="st-volet__corps">
        <div className="st-volet__tete">
          <h2>{titre}</h2>
          <button type="button" className="st-bouton st-bouton--contour" onClick={onFermer}>Fermer</button>
        </div>
        {children}
      </div>
    </div>
  )
}

/* Une pièce se compte en entiers (`Compteur`) ; seul le mètre prend des décimales. `max` : ce qui est sorti, signalé
   sans bloquer (le serveur tranche). */
export function VoletQuantite({ titre, valeur, unite, max = 0, onValider, onFermer }) {
  const [saisie, setSaisie] = useState(valeur)
  const metre = unite === 'm'
  const n = toNumber(String(saisie).replace(',', '.')) ?? 0
  return (
    <Volet titre={titre} onFermer={onFermer}>
      {metre ? (
        <div className="st-volet__pave">
          <button type="button" className="st-bouton st-bouton--contour" aria-label="Un de moins" disabled={n <= 0} onClick={() => setSaisie(Math.max(0, n - 1))}><Icone nom="moins" taille={22} /></button>
          <input type="text" inputMode="decimal" aria-label="Quantité" value={saisie} onChange={(e) => setSaisie(e.target.value)} />
          <span>m</span>
          <button type="button" className="st-bouton st-bouton--contour" aria-label="Un de plus" onClick={() => setSaisie(n + 1)}><Icone nom="plus" taille={22} /></button>
        </div>
      ) : <Compteur valeur={saisie} onChange={setSaisie} libelle="Quantité" />}
      {max > 0 && <p className="st-volet__phrase" role={n > max ? 'alert' : undefined}>{n > max ? 'Trop : ' : ''}{quantiteDite(max, unite)} au plus</p>}
      <button type="button" className="st-bouton st-bouton--or" disabled={n <= 0} onClick={() => onValider(n)}>Garder cette quantité</button>
    </Volet>
  )
}

export function VoletSerie({ valeur, onValider, onSans, onFermer }) {
  const [texte, setTexte] = useState(valeur ?? '')
  return (
    <Volet titre="Numéro de série" onFermer={onFermer}>
      <label className="st-volet__champ">Taper le numéro<input type="text" autoCapitalize="characters" value={texte} onChange={(e) => setTexte(e.target.value)} /></label>
      <button type="button" className="st-bouton st-bouton--or" disabled={!texte.trim()} onClick={() => onValider(texte.trim())}>Garder ce numéro</button>
      <button type="button" className="st-bouton st-bouton--contour" onClick={onSans}>Continuer sans numéro</button>
    </Volet>
  )
}

export function VoletCherche({ titre = 'Chercher par nom', onChoisir, onFermer }) {
  const [mot, setMot] = useState('')
  const lire = useCallback(() => lectures.produits({ search: mot.trim() }), [mot])
  const { donnees, erreur, chargement, relire } = useLecture(mot.trim().length >= 2 ? lire : null)
  return (
    <Volet titre={titre} onFermer={onFermer}>
      <label className="st-volet__champ">Nom ou référence<input type="search" value={mot} onChange={(e) => setMot(e.target.value)} /></label>
      <EtatLecture chargement={chargement} erreur={erreur} relire={relire} vide={donnees && !donnees.results.length ? 'Aucun article trouvé.' : null} />
      <ul className="st-volet__liste">
        {(donnees?.results ?? []).map((p) => (
          <li key={p.id}><button type="button" className="st-bouton st-bouton--contour" onClick={() => onChoisir(article(p))}>{p.nom_court ?? p.nom}</button></li>
        ))}
      </ul>
    </Volet>
  )
}

/** Un code d'article lu à la caméra ; `onArticle` reçoit la fiche, un code inconnu est dit. */
export function VoletScanArticle({ onArticle, onChercher, onFermer }) {
  const [probleme, setProbleme] = useState(null)
  const lu = async (code) => {
    try {
      const { data } = await stockApi.resolveCode(code)
      if (data.type !== 'produit') { setProbleme('Ce code n’est pas celui d’un article.'); return }
      onArticle(article(await lectures.produit(data.id)))
    } catch (e) {
      setProbleme(e?.response?.status === 404 ? 'Code inconnu.' : frenchError(e, "Le code n'a pas pu être lu."))
    }
  }
  return (
    <Volet titre="Scanner un article" onFermer={onFermer}>
      {probleme ? (
        <>
          <p className="st-volet__phrase" role="alert">{probleme}</p>
          <button type="button" className="st-bouton st-bouton--contour" onClick={() => setProbleme(null)}>Réessayer</button>
        </>
      ) : <BarcodeScanner onDetected={lu} />}
      <button type="button" className="st-bouton st-bouton--contour" onClick={onChercher}>Chercher par nom</button>
    </Volet>
  )
}

export function VoletScanSerie({ onValider, onTaper, onFermer }) {
  return (
    <Volet titre="Scanner le numéro" onFermer={onFermer}>
      <BarcodeScanner onDetected={onValider} />
      <button type="button" className="st-bouton st-bouton--contour" onClick={onTaper}>Taper le numéro</button>
    </Volet>
  )
}
