import { Link } from 'react-router-dom'
import { HOME_MENU_PATH } from '../../../lib/apps/ActiveAppContext'
import Icone from '../dessin/Icone'
import { ActionBandeau, SousTitre } from '../coque/Bandeau'
import { useCoqueStock, useEstPermise } from '../coque/contexteCoque'
import { VUES, groupesOuverts, peutOuvrir, vuesOuvertes } from '../vues'

/* Stock L5 — « Plus » (maquette Plus) : tout ce qui sert de temps en temps, sous un nom que tout le monde
   comprend. Aucun bouton doré : rien n'est à faire ici. Aucun montant. Un groupe que le lecteur ne peut pas
   ouvrir n'est pas montré. */
const CHERCHEZ = [
  { vue: 'achats', mot: 'Commandes et réceptions : dans Achats.' },
  { vue: 'mouvements', mot: 'Charger, rendre, sortir : dans Mouvements.' },
  { vue: 'inventaire', mot: 'Comptages : dans Inventaire.' },
  { chemin: '/stock/numero', mot: 'Un numéro de série : dans la recherche, en\u00a0haut.' },
]

function Groupe({ groupe }) {
  return (
    <section className="st-plus__groupe" aria-label={groupe.titre}>
      <header className={groupe.sous ? 'st-plus__tete st-plus__tete--sous' : 'st-plus__tete'}>
        <span className="st-pastille-nuit" aria-hidden="true"><Icone nom={groupe.icone} taille={16} /></span>
        <div><h2>{groupe.titre}</h2>{groupe.sous && <span>{groupe.sous}</span>}</div>
      </header>
      <ul>
        {groupe.lignes.map((l) => (
          <li key={l.nom}>
            <Link to={l.vers} className="st-plus__ligne">
              <span className="st-plus__texte">
                <strong>{l.nom}</strong>
                <span>{l.mot}</span>
                {l.gerant && <span className="st-plus__gerant"><Icone nom="bouclier" taille={16} />Gérant seulement</span>}
              </span>
              <Icone nom="droite" taille={16} className="st-plus__fleche" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

export default function PlusStock() {
  const { config, telephone } = useCoqueStock()
  const estPermise = useEstPermise()
  const groupes = groupesOuverts(config, estPermise)
  // On ne renvoie que vers une vue que le lecteur a dans son rail.
  const vues = vuesOuvertes(VUES, config, estPermise).map((v) => v.cle)
  const cherchez = CHERCHEZ.filter((c) => (c.vue ? vues.includes(c.vue) : peutOuvrir(config, c.chemin, estPermise)))
  const sortie = (
    <Link to={HOME_MENU_PATH} className={telephone ? 'st-bouton st-bouton--contour st-plus__sortie' : 'st-bouton st-bouton--discret'}>
      Toutes les applications
    </Link>
  )
  return (
    <>
      <SousTitre>Ce qui sert de temps en temps. Rien n&apos;a été supprimé.</SousTitre>
      <ActionBandeau>{sortie}</ActionBandeau>
      <div className="st-plus" data-testid="st-plus">
        {telephone && <h1 className="st-plus__titre">Plus</h1>}
        {[1, 2, 3, 4].map((n) => (
          <div key={n} className="st-plus__colonne">
            {groupes.filter((g) => g.colonne === n).map((g) => <Groupe key={g.titre} groupe={g} />)}
            {n === 4 && !telephone && cherchez.length > 0 && (
              <section className="st-plus__cherchez" aria-label="Vous cherchez">
                <header className="st-plus__tete"><span className="st-plus__loupe" aria-hidden="true"><Icone nom="loupe" taille={18} /></span><h2>Vous cherchez…</h2></header>
                <ul>{cherchez.map((c) => <li key={c.mot}>{c.mot}</li>)}</ul>
              </section>
            )}
          </div>
        ))}
        {telephone && sortie}
      </div>
    </>
  )
}
