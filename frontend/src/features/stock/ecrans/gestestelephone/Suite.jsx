import { Link } from 'react-router-dom'
import Icone from '../../dessin/Icone'
import { lectures } from '../../commun/api'
import { EtatLecture } from '../../commun/Pieces'
import useEnvois from '../../commun/useEnvois'
import useLecture from '../../commun/useLecture'
import { Volet } from './Volet'

/* Après l'envoi : « Enregistré · Annuler », « Gardé sur le téléphone », et le dépassement à confirmer. */
export function Depassement({ geste, verbe }) {
  const { suite } = geste
  if (suite?.type !== 'depasse') return null
  return (
    <Volet titre="Plus que le disponible" onFermer={geste.fermer}>
      {suite.phrases.map((p) => <p key={p} className="st-volet__phrase">{p}</p>)}
      <button type="button" className="st-bouton st-bouton--or" disabled={geste.occupe} onClick={geste.forcer}>{verbe} quand même</button>
    </Volet>
  )
}

/* Le serveur demande pour quel chantier revient un retour de réserve : on le choisit, le même envoi repart. */
export function ChoixChantier({ geste }) {
  return geste.suite?.type === 'chantier' ? <Chantiers geste={geste} /> : null
}
function Chantiers({ geste }) {
  const { donnees, erreur, chargement, relire } = useLecture(lectures.aRendre)
  return (
    <Volet titre="Pour quel chantier ?" onFermer={geste.fermer}>
      <p className="st-volet__phrase">{geste.suite.message}</p>
      <EtatLecture chargement={chargement} erreur={erreur} relire={relire} vide={donnees && !donnees.length ? 'Aucun chantier à rendre.' : null} />
      {(donnees ?? []).map((b) => (
        <button key={b.installation.id} type="button" className="st-bouton st-bouton--contour" disabled={geste.occupe} onClick={() => geste.choisirChantier(b.installation.id)}>{b.installation.nom}</button>
      ))}
    </Volet>
  )
}

/* Gardé n'est pas compté : ni « chargée » ni « rendu » tant que le serveur n'a pas répondu. */
function useGarde(cles, titre) {
  const { gardes, refuses } = useEnvois()
  if (refuses.some((r) => cles.includes(r.cle))) return ['Envoi refusé', 'Pas compté : voyez la raison plus haut.']
  return [titre, gardes.some((g) => cles.includes(g.cle)) ? 'Gardé sur le téléphone : il partira au retour du réseau.' : 'Plus rien en attente : la liste dit ce qui est compté.']
}

export default function Suite(props) {
  return props.geste.suite.type === 'garde' ? <Gardee {...props} /> : <Fin {...props} />
}
function Gardee(props) {
  const [titre, phrase] = useGarde(props.geste.suite.cles, props.titreGarde)
  return <Fin {...props} titre={titre} phrase={phrase} />
}

function Fin({ geste, titre, phrase = null, children, onSuite }) {
  const { suite } = geste
  return (
    <div className="st-fait">
      <p className="st-fait__titre" role="status">
        <Icone nom={suite.type === 'fait' ? 'coche' : 'nuage'} taille={28} trait={2.4} />
        <strong>{suite.type === 'annule' ? 'Annulé' : titre}</strong>
      </p>
      {phrase && <p>{phrase}</p>}
      {suite.type === 'fait' && (
        <p>Enregistré{suite.gestes.some((g) => g.annulable) && <> · <button type="button" className="st-bouton st-bouton--lien" disabled={geste.occupe} onClick={geste.annuler}>Annuler</button></>}</p>
      )}
      {suite.erreur && <p role="alert">{suite.erreur}</p>}
      {suite.type === 'fait' && children}
      <button type="button" className="st-bouton st-bouton--contour" onClick={onSuite}>Revenir à la liste</button>
      <Link className="st-bouton st-bouton--contour" to="/stock/aujourdhui">Retour à l’accueil</Link>
    </div>
  )
}
