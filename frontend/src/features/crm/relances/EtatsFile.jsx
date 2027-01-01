// L5S-173/174 — ce que la pièce de la file montre quand elle n'a pas de ligne : finie, filtrée à vide, pas
// arrivée (un signe de 56 px, un texte, un geste), ou en train d'arriver (des lignes grises de la taille des vraies).
import { Check, CloudOff, ListFilter } from 'lucide-react'
import { Button } from '../../../ui'
import { useCarteDoree } from '../../onboarding/priseEnMain/commun'

const SIGNES = { fini: Check, filtre: ListFilter, panne: CloudOff }

/** `genre` : fini, filtre ou panne. `children` : ce que l'écran sait en dire ; `geste` : le bouton, s'il y en a un. */
export function EtatFile({ genre, titre, geste = null, children, ...reste }) {
  const Signe = SIGNES[genre]
  return (
    <div className="cs-etat" role={genre === 'panne' ? 'alert' : undefined} {...reste}>
      <span className="cs-etat__signe" data-genre={genre} aria-hidden="true"><Signe size={24} strokeWidth={2.2} /></span>
      <h3 className="cs-etat__titre">{titre}</h3>
      {children}
      {geste}
    </div>
  )
}

/** La file n'a jamais pu être lue : jamais « c'est fait ». Le doré reste à la prise en main si elle le tient. */
export function FilePasArrivee({ children, onReessayer }) {
  const carteDoree = useCarteDoree()
  return (
    <EtatFile
      genre="panne" titre="La file n’est pas arrivée"
      geste={<Button type="button" variant={carteDoree ? 'outline' : 'default'} onClick={() => onReessayer()}>Réessayer</Button>}
    >
      <p>{children}</p>
      <p>Rien n’est perdu, et rien n’est marqué comme fait.</p>
    </EtatFile>
  )
}

/** Le filtre choisi ne garde rien, alors que `reste` étapes attendent ailleurs dans la liste. */
export function FiltreSansResultat({ children, reste, onEnlever, ...attributs }) {
  return (
    <EtatFile
      genre="filtre" titre="Aucun résultat pour ce filtre" {...attributs}
      geste={<Button type="button" variant="outline" onClick={onEnlever}>Enlever le filtre</Button>}
    >
      <p>
        {children}
        {reste > 0 && ` ${reste} ${reste > 1 ? 'étapes sont' : 'étape est'} dans le reste de la file.`}
      </p>
    </EtatFile>
  )
}

/** `titreDeJour` : la liste se range par jour, son premier titre garde sa place. `titreDeGroupe` : la file du
 *  cockpit s'ouvre par la phrase d'ordre et le titre de son premier groupe, qui gardent la leur. */
export function FileEnChargement({ titreDeJour = false, titreDeGroupe = false }) {
  return (
    <div aria-busy="true" data-testid="file-chargement">
      <p className="sr-only" role="status">La file se charge.</p>
      {titreDeJour && <div className="cs-attente__jour"><i /></div>}
      {titreDeGroupe && <div className="cs-attente__jour cs-attente__groupe"><i /></div>}
      <ul className="space-y-2" aria-hidden="true">
        {[1, 0.75, 0.5, 0.3].map((opacite, i) => (
          <li key={opacite} className="cs-ligne" style={{ opacity: opacite }}>
            <div className="cs-ligne__rang cs-attente">
              <span><i style={{ width: `${34 - i * 3}%` }} /><i style={{ width: `${62 - i * 9}%` }} /></span>
              <i className="cs-attente__geste" />
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}
