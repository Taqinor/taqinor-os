import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Compteur, Nombre } from '../../commun/Pieces'
import { libre, quantite } from '../../commun/mots'
import Icone from '../../dessin/Icone'
import Vignette from '../../dessin/Vignette'
import { enRoute, garantie } from './donnees'
import Bureau from '../produits/Bureau'

/* « Combien » : le disponible, les trois nombres servis, le seuil, où, et la commande proposée. */
export default function Combien({ produit, ou, voitPrix, peutRegler, onRegler, peutCommander }) {
  const stock = produit.quantite_stock
  const promis = produit.quantite_reservee
  const dispo = produit.quantite_disponible
  const route = enRoute(produit)
  const seuil = Number(produit.seuil_alerte) || 0
  const fournisseur = produit.fournisseur?.nom
  const delai = produit.delai_appro_jours
  const duree = garantie(produit)
  // `cout_moyen` : clé absente sans le droit ; `null` = aucun coût connu.
  const voitCout = voitPrix && produit.cout_moyen !== undefined
  const cout = voitCout && Number(produit.cout_moyen) > 0 ? Number(produit.cout_moyen) : null
  const { disponible: affiche, manque } = libre(dispo)
  // L'égalité n'est écrite que si les nombres servis tombent juste (la mise de côté compte quand elle est servie).
  const cote = Number(produit.quantite_mise_de_cote) || 0
  const juste = [stock, promis, dispo].every((n) => n != null) && Math.abs(Number(stock) - Number(promis) - cote - Number(dispo)) < 1e-9
  const sansSeuil = produit.sans_seuil === true
  const egal = seuil > 0 && Number(dispo) === seuil
  const bas = !sansSeuil && (produit.is_low_stock_disponible ?? (seuil > 0 && dispo <= seuil))
  const cases = sansSeuil ? 0 : Math.min(seuil, 10)
  const pleines = seuil ? Math.max(0, Math.min(cases, Math.round((affiche / seuil) * cases))) : 0
  const prefixe = egal ? 'Au seuil : ' : bas ? 'Sous le seuil : ' : ''
  const phrase = sansSeuil ? "Pas d'alerte de seuil"
    : seuil ? `${prefixe}${quantite(affiche)} pour un seuil de ${quantite(seuil)}` : 'Seuil à définir'

  return (
    <section className="sfi-carte sfi-combien" aria-label="Combien">
      <div className="sfi-hero">
        <div className="sfi-hero__haut">
          <Vignette produit={produit} taille={140} />
          <div>
            <b className="sfi-hero__nombre"><Nombre valeur={affiche} /></b>
            <span className="sfi-hero__mot">{manque ? `disponible, il en manque ${quantite(manque)}` : 'disponible'}</span>
          </div>
        </div>
        {juste && (
          <p className="sfi-hero__calcul">
            <b>{quantite(stock)}</b> en stock − <b>{quantite(promis)}</b> promis
            {cote > 0 && <> − <b>{quantite(cote)}</b> mis de côté</>}
            {manque ? <> = il en manque <b>{quantite(manque)}</b></> : <> = <b>{quantite(dispo)}</b> disponible</>}
          </p>
        )}
      </div>
      <div className="sfi-trois">
        <div><span>En stock</span><strong>{quantite(stock) ?? '—'}</strong></div>
        <div><span>Promis</span><strong>{quantite(promis) ?? '—'}</strong></div>
        {route !== null && (
          <div className="sfi-trois__large">
            <span>En route</span><strong>{quantite(route)}</strong>
            {Number(route) === 0 && <small>aucune arrivée prévue</small>}
          </div>
        )}
      </div>
      <div className="sfi-seuil" data-bas={bas || undefined}>
        <div className="sfi-seuil__ligne">
          <span>
            {bas && <Icone nom="alerte" taille={15} trait={1.9} />}
            {phrase}
          </span>
          {peutRegler && <button type="button" onClick={onRegler}>Régler</button>}
        </div>
        {cases > 0 && (
          <div className="sfi-barre" role="img" aria-label={`${quantite(affiche)} disponible pour un seuil de ${quantite(seuil)}`}>
            {Array.from({ length: cases }, (_, i) => <i key={i} data-plein={i < pleines || undefined} />)}
          </div>
        )}
      </div>
      <dl className="sfi-fiche">
        {ou && <div><dt>Où</dt><dd>{ou}</dd></div>}
        <div>
          <dt>Fournisseur habituel</dt>
          <dd>{fournisseur ? `${fournisseur}${delai ? `, livre en ${delai} jours` : delai === null ? ', délai non renseigné' : ''}` : 'à renseigner'}</dd>
        </div>
        <div className="sfi-fiche__double">
          <dt>Garantie</dt>
          <dd>{duree ?? 'à renseigner'}{duree && <small>départ à confirmer sur le certificat</small>}</dd>
        </div>
        {voitCout && (
          <div className="sfi-fiche__double">
            <dt>Prix d&apos;achat moyen</dt>
            <dd>{cout === null ? 'à renseigner' : <b>{quantite(cout)} DH</b>}<small>visible par vous seulement</small></dd>
          </div>
        )}
      </dl>
      <Commande key={produit.id} produit={produit} route={route} peutCommander={peutCommander} />
    </section>
  )
}

function Calcul({ produit, route }) {
  const cible = Number(produit.quantite_reappro_cible) || 0
  const suggere = Number(produit.quantite_suggeree)
  const dispo = Number(produit.quantite_disponible)
  const attendu = Number(route) || 0
  if (produit.quantite_suggeree == null || !Number.isFinite(suggere)) return null
  if (suggere <= 0) return <p className="sfi-calcul">Rien à commander pour le moment.</p>
  if (!cible || dispo < 0 || cible - dispo - attendu !== suggere) {
    return <p className="sfi-calcul">Il en faudrait <strong>{quantite(suggere)}</strong> de plus.</p>
  }
  return (
    <p className="sfi-calcul">
      On vise {quantite(cible)}, il en reste {quantite(dispo)}, {attendu ? `${quantite(attendu)} en route` : "rien n'est en route"} : <strong>{quantite(cible)} − {quantite(dispo)}{attendu ? ` − ${quantite(attendu)}` : ''} = {quantite(suggere)}</strong>.
    </p>
  )
}

function Commande({ produit, route, peutCommander }) {
  const [choisi, setChoisi] = useState(null)
  const valeur = choisi ?? (Number(produit.quantite_suggeree) || 0)
  const nombre = Number(valeur) || 0
  return (
    <div className="sfi-commande">
      <Calcul produit={produit} route={route} />
      {peutCommander === false && <Bureau produit={produit} />}
      {peutCommander && (
        <>
          <div className="sfi-commande__ligne">
            <Compteur valeur={valeur} onChange={setChoisi} libelle="Quantité à commander" className="sfi-compteur" />
            <Link className="sfi-or" to={`/stock/achats?article=${produit.id}${nombre > 0 ? `&quantite=${nombre}` : ''}`}>
              {nombre > 0 ? `Commander ${quantite(nombre)}` : 'Commander'}
            </Link>
          </div>
          <p className="sfi-commande__chez">
            {produit.fournisseur?.nom ? `Chez ${produit.fournisseur.nom}. ` : ''}Rien ne part avant votre relecture.
          </p>
        </>
      )}
    </div>
  )
}
