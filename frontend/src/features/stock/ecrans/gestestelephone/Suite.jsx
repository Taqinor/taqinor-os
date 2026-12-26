import { Link } from 'react-router-dom'
import Icone from '../../dessin/Icone'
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

export default function Suite({ geste, titre, children, onSuite }) {
  const { suite } = geste
  return (
    <div className="st-fait">
      <p className="st-fait__titre" role="status">
        <Icone nom={suite.type === 'fait' ? 'coche' : 'nuage'} taille={28} trait={2.4} />
        <strong>{suite.type === 'annule' ? 'Annulé' : titre}</strong>
      </p>
      {suite.type === 'garde' && <p>Gardé sur le téléphone : il partira au retour du réseau.</p>}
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
