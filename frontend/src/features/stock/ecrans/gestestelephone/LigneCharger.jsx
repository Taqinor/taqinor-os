import { Link } from 'react-router-dom'
import Icone from '../../dessin/Icone'
import Vignette from '../../dessin/Vignette'
import { quantite } from '../../commun/mots'
import { aSerie } from './donnees'

/* « Prévu 0412 » : le numéro promis au chantier ; « Lu » quand il a été scanné ou tapé, « 1 sur 2 » à plusieurs. */
function etatSerie({ series, sans, promis, pret, quantite: combien }) {
  const lus = series.slice(0, combien)
  if (lus.length && (lus.length >= combien || !sans)) return ['Lu', combien > 1 ? `${lus.length} sur ${combien}` : lus[0].slice(-4)]
  if (sans) return ['Série', 'à compléter']
  if (promis?.length) return ['Prévu', promis[0].slice(-4)]
  return ['Série', pret ? 'à compléter' : 'à lire']
}

/* « 710 Wc », « 6 kW » : une mesure ne se coupe pas entre le nombre et son unité. */
const insecable = (nom) => nom.replace(/(\d) (?=[^\d\s]\S{0,2}(\s|$))/g, '$1\u00a0')

/* Une ligne du chargement ; sous un appareil à numéro, la rangée de série. */
export default function LigneCharger({ ligne, deja, dit, onQuantite, onPret, onScanner, onSans }) {
  const metre = ligne.unite === 'm'
  // Le serveur borne « reste après » à 0 et dit à part ce qui manque.
  const apres = !ligne.corrigee && ligne.manque > 0 ? -ligne.manque
    : !ligne.corrigee && ligne.resteApres != null ? ligne.resteApres
      : ligne.depot == null ? null : ligne.depot - ligne.quantite
  const [mot, numero] = etatSerie(ligne)
  return (
    <>
      <li className="st-cha__ligne">
        <Vignette produit={ligne} taille={40} />
        <Link className="st-cha__nom" to={`/stock/produits/${ligne.id}`}>
          <strong>{insecable(ligne.court)}</strong>
          {deja ? <span>{deja}</span>
            // Le serveur a répondu sur cette quantité : sa phrase, ou rien qui la contredise.
            : dit?.message ? <span className="st-cha__manque">{dit.message}</span>
            : apres === null || (dit && apres < 0) ? null : apres < 0
            ? <span className="st-cha__manque">il en manque {quantite(-apres, ligne.unite)}</span>
            : <span>{quantite(apres, ligne.unite)} au dépôt après</span>}
        </Link>
        <button type="button" className="st-cha__qte" aria-label={`Quantité de ${ligne.court} : ${quantite(ligne.quantite, ligne.unite)}`} onClick={onQuantite}>
          {quantite(ligne.quantite)}{metre && <small>m</small>}
        </button>
        <button type="button" className="st-cha__etat" aria-pressed={ligne.pret} aria-label={`${ligne.court} : ${ligne.pret ? 'Prêt' : 'Pas encore'}`} onClick={onPret}>
          {ligne.pret ? <Icone nom="coche" taille={17} trait={2.6} /> : <span className="st-cha__rond" aria-hidden="true" />}
          {ligne.pret ? 'Prêt' : 'Pas encore'}
        </button>
      </li>
      {(ligne.promis?.length > 0 || ligne.series.length > 0 || aSerie(ligne)) && (
        <li className="st-cha__serie">
          {dit?.numero && ligne.series.includes(dit.numero)
            ? <span>{mot}<strong className="st-cha__fautif">{dit.numero}</strong></span>
            : <span>{mot}<strong>{numero}</strong></span>}
          <button type="button" className="st-bouton st-bouton--contour" onClick={onScanner}><Icone nom="scan" taille={20} />Scanner le numéro</button>
          <button type="button" className="st-bouton st-bouton--contour" onClick={onSans}>Sans scanner</button>
        </li>
      )}
    </>
  )
}
