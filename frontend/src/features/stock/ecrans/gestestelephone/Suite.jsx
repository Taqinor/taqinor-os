import { Link, useSearchParams } from 'react-router-dom'
import Icone from '../../dessin/Icone'
import { choisirChantierRefuse } from '../../commun/fileEnvois'
import useEnvois from '../../commun/useEnvois'
import { Volet } from './Volet'

/* Après l'envoi : « Enregistré · Annuler », « Gardé sur le téléphone », et le dépassement à confirmer. */
const titreDepassement = (verbe, besoin) => {
  if (verbe === 'Rendre') return 'Plus que ce qui reste à rendre'
  return besoin ? 'Plus que le besoin du chantier' : 'Plus que le disponible'
}

export function Depassement({ geste, verbe }) {
  const { suite } = geste
  if (suite?.type !== 'depasse') return null
  return (
    <Volet titre={titreDepassement(verbe, suite.besoin)} onFermer={geste.fermer}>
      {suite.phrases.map((p) => <p key={p} className="st-volet__phrase">{p}</p>)}
      <button type="button" className="st-bouton st-bouton--or" disabled={geste.occupe} onClick={geste.forcer}>{verbe} quand même</button>
    </Volet>
  )
}

/* Le serveur demande pour quel chantier revient un retour de réserve : on choisit dans SA liste, le même envoi
   repart. Au rejeu de la file, on arrive ici par `?choisir=` depuis l'envoi refusé. */
export function ChoixChantier({ geste }) {
  const [params, poser] = useSearchParams()
  const { refuses = [] } = useEnvois()
  const enFile = refuses.find((r) => r.cle === params.get('choisir') && r.chantiers)
  const direct = geste.suite?.type === 'chantier' ? geste.suite : null
  const demande = direct ? { phrase: direct.message, chantiers: direct.chantiers } : enFile && { phrase: enFile.raison, chantiers: enFile.chantiers }
  if (!demande) return null
  const oublier = () => poser((p) => { p.delete('choisir'); return p }, { replace: true })
  const choisir = (id) => {
    if (direct) return geste.choisirChantier(id)
    oublier()
    return choisirChantierRefuse(enFile.cle, id)
  }
  return (
    <Volet titre="Pour quel chantier ?" onFermer={direct ? geste.fermer : oublier}>
      <p className="st-volet__phrase">{demande.phrase}</p>
      {demande.chantiers.map((c) => (
        <button key={c.id} type="button" className="st-bouton st-bouton--contour" disabled={geste.occupe} onClick={() => choisir(c.id)}>{c.nom}</button>
      ))}
    </Volet>
  )
}

/* Gardé n'est pas compté : ni « chargée » ni « rendu » tant que le serveur n'a pas répondu. */
function useGarde({ cles, type }, titre) {
  const { gardes, refuses } = useEnvois()
  const annule = type === 'annulation'
  if (refuses.some((r) => cles.includes(r.cle))) return [annule ? 'Annulation refusée' : 'Envoi refusé', annule ? 'Rien n’est annulé : voyez la raison plus haut.' : 'Pas compté : voyez la raison plus haut.', 'alerte']
  if (gardes.some((g) => cles.includes(g.cle))) return [annule ? 'Annulation gardée' : titre, annule ? 'Pas encore annulé : l’annulation partira au retour du réseau.' : 'Gardé sur le téléphone : il partira au retour du réseau.']
  if (annule) return ['Annulé', null, 'coche']
  return ['Plus rien en attente', 'La liste dit ce qui est compté.']
}

export default function Suite(props) {
  return props.geste.suite.cles?.length ? <Gardee {...props} /> : <Fin {...props} />
}
function Gardee(props) {
  const [titre, phrase, icone] = useGarde(props.geste.suite, props.titreGarde)
  return <Fin {...props} titre={titre} phrase={phrase} icone={icone} />
}

function Fin({ geste, titre, phrase = null, icone, children, onSuite }) {
  const { suite } = geste
  return (
    <div className="st-fait">
      <p className="st-fait__titre" role="status">
        <Icone nom={icone ?? (['fait', 'annule'].includes(suite.type) ? 'coche' : 'nuage')} taille={28} trait={2.4} />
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
