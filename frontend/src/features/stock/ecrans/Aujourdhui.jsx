import { SousTitre } from '../coque/Bandeau'
import { lectures } from '../commun/api'
import useLecture from '../commun/useLecture'
import { EtatLecture } from '../commun/Pieces'
import { chiffresDe, majuscule } from '../commun/mots'
import Urgences from './aujourdhui/Urgences'
import Commander from './aujourdhui/Commander'
import AVerifier from './aujourdhui/AVerifier'
import { jourComplet } from './aujourdhui/textes'

/* « Aujourd'hui » au bureau (planche Main) : une seule lecture, trois cartes. */
export default function Aujourdhui() {
  const { donnees, erreur, chargement, relire } = useLecture(lectures.aujourdhui)
  if (!donnees) return <div className="st-carte aj-attente"><EtatLecture chargement={chargement} erreur={erreur} relire={relire} /></div>
  const instant = donnees.genere_le
  const auj = new Date(instant).toLocaleDateString('en-CA', { timeZone: 'Africa/Casablanca' })
  const gauche = ['en_retard', 'livraisons', 'a_charger', 'a_rendre'].some((k) => donnees[k])
  const droite = Boolean(donnees.a_commander || donnees.a_verifier || donnees.comptages || donnees.comptage_initial?.fini === false)
  if (!gauche && !droite && !donnees.sections_en_erreur?.length) {
    return <div className="st-carte aj-attente"><EtatLecture vide="Ce compte n'a pas accès au stock du jour." /></div>
  }
  return (
    <div className="aj" data-colonnes={gauche ? 2 : 1}>
      <SousTitre>{majuscule(jourComplet(instant))} · {chiffresDe(instant)}</SousTitre>
      {erreur || donnees.sections_en_erreur?.length ? (
        <div className="aj-alerte" role="alert">
          <span>{erreur ? `La lecture a échoué. Ce sont les ${chiffresDe(instant)}.` : "Une partie n'a pas pu être lue."}</span>
          <button type="button" className="st-bouton st-bouton--contour aj-bouton" onClick={relire}>Réessayer</button>
        </div>
      ) : null}
      {gauche ? <Urgences donnees={donnees} auj={auj} /> : null}
      {droite || gauche ? <div className="aj-droite"><Commander donnees={donnees} /><AVerifier donnees={donnees} /></div> : null}
    </div>
  )
}
