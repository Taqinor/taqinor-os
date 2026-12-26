/* Les lignes d'un geste : quantité frappée librement, retrait, ajout par liste ou par scan. */
import { useState } from 'react'
import Icone from '../../dessin/Icone'
import Vignette from '../../dessin/Vignette'
import stockApi from '../../../../api/stockApi'
import BarcodeScanner from '../../../pwa/BarcodeScanner'
import { libre, uniteAffichee } from '../../commun/mots'
import { nombre } from './journal'
import { qte } from './lignesGeste'

/** `ligne` : { nom, unite, quantite, au_depot, dispo?, pret? }. `reste={false}` : pas de « resteront au dépôt ».
    « Mettre N » propose ce que le serveur laissera partir : son chiffre s'il a refusé (`servi`), sinon le plus petit du
    lieu et du disponible (`dispo`). */
export function LigneSaisie({ ligne, onQuantite, onRetirer, reste, servi, dit, children }) {
  const q = qte(ligne.quantite)
  const stock = ligne.au_depot ?? null
  const bornes = [stock, ligne.dispo].filter((n) => n !== null && n !== undefined)
  const refuse = servi !== undefined && servi !== null
  const maximum = refuse ? libre(servi).disponible : (bornes.length ? Math.min(...bornes) : null)
  const trop = reste !== false && maximum !== null && q > maximum
  const unite = uniteAffichee(ligne.unite) || ''
  const apres = reste === false || stock === null || trop ? ''
    : `${nombre(stock - q)}${unite ? ` ${unite}` : ''} resteront au dépôt`
  return (
    <li className={q === 0 ? 'mv-saisie mv-saisie--nulle' : 'mv-saisie'}>
      <div className="mv-saisie__ligne">
        <Vignette produit={{ nom: ligne.nom }} taille={36} />
        <span className="mv-saisie__texte">
          <b>{ligne.nom}</b>
          <span>
            {q === 0 ? <strong>Ne part pas</strong> : null}
            {q > 0 && ligne.pret === true ? <><Icone nom="coche" taille={14} trait={2.4} /><strong className="mv-pret">Prêt</strong></> : null}
            {q > 0 && ligne.pret === false ? <><i className="mv-rond" aria-hidden="true" /><strong>Pas encore</strong></> : null}
            {q > 0 && apres ? <span>{ligne.pret === undefined ? apres : `· ${apres}`}</span> : null}
          </span>
        </span>
        <label className="mv-qte-champ">
          <input type="text" inputMode="decimal" aria-label={`Quantité de ${ligne.nom}`} value={ligne.quantite}
            onChange={(e) => onQuantite(e.target.value)} />
          <span>{unite}</span>
        </label>
        {onRetirer ? <button type="button" className="mv-retirer" aria-label={`Retirer ${ligne.nom}`} onClick={onRetirer}><Icone nom="croix" taille={16} /></button> : null}
      </div>
      {trop ? (
        <p className="mv-trop">
          {/* Le serveur a déjà dit son refus : une seule phrase, il ne reste que la correction à proposer. */}
          {refuse ? null : (
            <><Icone nom="alerte" taille={14} />{maximum < stock || stock === null
              ? `Il n'y en a que ${nombre(maximum)} de libres.` : `Il n'y en a que ${nombre(stock)} au dépôt.`}</>
          )}
          <button type="button" className="mv-lien" onClick={() => onQuantite(String(maximum))}>Mettre {nombre(maximum)}</button>
        </p>
      ) : null}
      {children}
      {dit ? <p className="mv-trop" role="alert">{dit}</p> : null}
    </li>
  )
}

export function Ajout({ produits, onAjouter }) {
  const [scan, setScan] = useState(false)
  const [erreur, setErreur] = useState('')
  const lu = async (code) => {
    setScan(false)
    try {
      const { data } = await stockApi.resolveCode(code)
      if (data?.type !== 'produit') { setErreur(`Code ${code} : ce n'est pas un article.`); return }
      const trouve = produits.find((p) => p.id === data.id)
      if (trouve) { setErreur(''); onAjouter(trouve) } else setErreur(`Code ${code} : aucun article trouvé.`)
    } catch { setErreur(`Code ${code} : aucun article trouvé.`) }
  }
  return (
    <div className="mv-ajout">
      <label className="mv-gris">
        <Icone nom="plus" taille={18} />Ajouter un article
        <select aria-label="Ajouter un article" value="" onChange={(e) => {
          const p = produits.find((x) => String(x.id) === e.target.value)
          if (p) onAjouter(p)
        }}>
          <option value="">Choisir un article</option>
          {produits.map((p) => <option key={p.id} value={p.id}>{p.nom}</option>)}
        </select>
      </label>
      <button type="button" className="mv-gris" onClick={() => setScan(true)}><Icone nom="scan" taille={18} />Scanner un article</button>
      {erreur ? <p role="alert" className="mv-trop">{erreur}</p> : null}
      {scan ? <BarcodeScanner onDetected={lu} onClose={() => setScan(false)} /> : null}
    </div>
  )
}
