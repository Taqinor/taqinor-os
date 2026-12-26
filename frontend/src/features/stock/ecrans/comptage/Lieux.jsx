import Icone from '../../dessin/Icone'
import { heure, lieu } from '../../commun/mots'
import { textesLieu } from './regles'

/* La rangée des lieux à compter : le dépôt, puis les camionnettes. */
export default function Lieux({ lieux, choisi, auj, onChoisir }) {
  const groupes = [['Dépôt', lieux.filter((l) => !l.est_camionnette)], ['Camionnettes', lieux.filter((l) => l.est_camionnette)]]
  return (
    <nav className="st-inv__lieux" aria-label="Lieux à compter">
      {groupes.filter(([, g]) => g.length).map(([nom, g]) => (
        <div key={nom} role="group" aria-label={nom} className="st-inv__groupe">
          {g.map((l) => {
            const [ligne, sous] = textesLieu(l, auj, heure)
            return (
              <button key={l.id} type="button" className="st-inv__lieu" data-camion={l.est_camionnette || undefined}
                aria-pressed={l.id === choisi} onClick={() => onChoisir(l)}>
                <span className="st-inv__lieu-nom"><Icone nom={l.est_camionnette ? 'camion' : 'depot'} taille={18} />{lieu(l.nom)}</span>
                <span className="st-inv__lieu-etat">{ligne}</span>
                {sous && <span className="st-inv__lieu-sous">{sous}</span>}
              </button>
            )
          })}
        </div>
      ))}
    </nav>
  )
}
