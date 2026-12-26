import Icone from '../../dessin/Icone'
import Vignette from '../../dessin/Vignette'
import { genreArticle } from '../../dessin/genreArticle'
import { quantite } from '../../commun/mots'
import { nomDe, nombre } from './phrases'

/* Les articles du chantier de la carte (`gestes/a-charger/`) : prêt, pas encore, chargé ou manquant. */
const libelle = (l) => {
  const q = quantite(nombre(l.quantite) || l.besoin, l.unite)
  return String(l.unite) === 'm' ? `${q} · ${nomDe(l)}` : `${q} × ${nomDe(l)}`
}

function etatDe(l) {
  if (nombre(l.manque) > 0) return { cle: 'manque', icone: 'alerte', mot: `Manque ${quantite(l.manque, l.unite)}` }
  if (!nombre(l.quantite) && nombre(l.deja_charge)) return { cle: 'pret', icone: 'camion', mot: 'Chargé' }
  if (l.pret) return { cle: 'pret', icone: 'coche', mot: 'Prêt' }
  return { cle: 'attente', icone: null, mot: 'Pas encore' }
}

export default function ListeCharger({ lignes }) {
  return (
    <ul>
      {lignes.map((l) => {
        const etat = etatDe(l)
        return (
          <li key={l.produit_id} data-etat={etat.cle}>
            <Vignette genre={genreArticle(l) ?? 'boite'} taille={28} />
            <span className="st-at-carte__nom">{libelle(l)}</span>
            <span className="st-at-carte__etat">
              {etat.icone ? <Icone nom={etat.icone} taille={16} trait={2.4} /> : <span className="st-at-rond" aria-hidden="true" />}
              {etat.mot}
            </span>
          </li>
        )
      })}
    </ul>
  )
}
