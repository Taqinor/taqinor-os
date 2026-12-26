import Icone from '../../dessin/Icone'
import Vignette from '../../dessin/Vignette'
import { quantite } from '../../commun/mots'

/* Un article qui revient : combien, et dans quel état. « Bon » ou « Abîmé » n'est jamais choisi d'avance. */
export default function CarteRendre({ ligne, deja, valeur, etat, onValeur, onSaisir, onEtat }) {
  const metre = ligne.unite === 'm'
  const max = ligne.aRendre
  return (
    <section className="st-ren__carte" aria-label={ligne.court}>
      <div className="st-ren__article">
        <Vignette produit={ligne} taille={44} />
        <div>
          <h2>{ligne.court}</h2>
          {ligne.rangement && <p>Se range : {ligne.rangement}</p>}
        </div>
      </div>
      <div className="st-ren__combien">
        <span><strong>{metre ? 'Combien de mètres ?' : 'Combien reviennent ?'}</strong>{max > 0 && <span>{quantite(max, ligne.unite)} au plus</span>}</span>
        {!metre && <button type="button" className="st-ren__pas" aria-label={`Un de moins : ${ligne.court}`} disabled={valeur <= 0} onClick={() => onValeur(Math.max(0, valeur - 1))}><Icone nom="moins" taille={22} /></button>}
        <button type="button" className="st-ren__qte" data-metre={metre} aria-label={`Quantité de ${ligne.court} : ${quantite(valeur, ligne.unite)}`} onClick={onSaisir}>
          {quantite(valeur)}{metre && <small>m</small>}
        </button>
        {!metre && <button type="button" className="st-ren__pas" aria-label={`Un de plus : ${ligne.court}`} disabled={max > 0 && valeur >= max} onClick={() => onValeur(valeur + 1)}><Icone nom="plus" taille={22} /></button>}
      </div>
      <div className="st-ren__etats" role="group" aria-label={`État : ${ligne.court}`}>
        <button type="button" data-etat="bon" aria-pressed={etat === 'bon'} onClick={() => onEtat('bon')}><Icone nom="coche" taille={20} trait={2.4} />Bon</button>
        <button type="button" data-etat="abime" aria-pressed={etat === 'abime'} onClick={() => onEtat('abime')}><Icone nom="alerte" taille={20} />Abîmé</button>
      </div>
      {deja && <p className="st-ren__note">{deja}</p>}
      {etat === 'abime' && <p className="st-ren__note">Mis de côté : compté en stock, mais pas disponible.</p>}
    </section>
  )
}
