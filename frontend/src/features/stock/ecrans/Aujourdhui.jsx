import { Navigate } from 'react-router-dom'
import { SousTitre } from '../coque/Bandeau'
import { lectures } from '../commun/api'
import useLecture from '../commun/useLecture'
import { EtatLecture } from '../commun/Pieces'
import { chiffresDe, majuscule } from '../commun/mots'
import Urgences from './aujourdhui/Urgences'
import { interdits } from './aujourdhui/textes'
import Commander from './aujourdhui/Commander'
import AVerifier from './aujourdhui/AVerifier'
import { jourComplet } from './aujourdhui/textes'

/* « Aujourd'hui » au bureau (planche Main) : une seule lecture, trois cartes. */
export default function Aujourdhui() {
  const { donnees, erreur, chargement, relire } = useLecture(lectures.aujourdhui)
  if (!donnees) return <div className="st-carte aj-attente"><EtatLecture chargement={chargement} erreur={erreur} relire={relire} /></div>
  const instant = donnees.genere_le
  const auj = new Date(instant).toLocaleDateString('en-CA', { timeZone: 'Africa/Casablanca' })
  // Une section interdite se dit dans la carte de gauche : la carte reste tant qu'il y a quelque chose à dire.
  const gauche = ['en_retard', 'livraisons', 'a_charger', 'a_rendre'].some((k) => donnees[k]) || interdits(donnees).length > 0
  const pannes = donnees.sections_en_erreur ?? []
  // « À commander » en panne se dit dans sa carte ; le bandeau parle des autres pannes.
  const commanderEnPanne = !donnees.a_commander && pannes.includes('a_commander') && donnees.comptage_initial?.fini !== false
  const droite = Boolean(commanderEnPanne || donnees.a_commander || donnees.a_verifier || donnees.comptages || donnees.demandes?.length || donnees.comptage_initial?.fini === false)
  // Tout est interdit : cet écran n'a rien à montrer, on ouvre Produits.
  const rien = ['en_retard', 'livraisons', 'a_charger', 'a_rendre', 'a_commander', 'a_verifier', 'comptages'].every((k) => !donnees[k])
  if (rien && !droite && !pannes.length) return <Navigate replace to="/stock" />
  return (
    <div className="aj" data-colonnes={gauche ? 2 : 1}>
      <SousTitre>{majuscule(jourComplet(instant))} · {chiffresDe(instant)}</SousTitre>
      {erreur || pannes.some((s) => !commanderEnPanne || s !== 'a_commander') ? (
        <div className="aj-alerte" role="alert">
          <span>{erreur ? `La lecture a échoué. Ce sont les ${chiffresDe(instant)}.` : "Une partie n'a pas pu être lue."}</span>
          <button type="button" className="st-bouton st-bouton--contour aj-bouton" onClick={relire}>Réessayer</button>
        </div>
      ) : null}
      {gauche ? <Urgences donnees={donnees} auj={auj} /> : null}
      {droite || gauche ? (
        <div className="aj-droite">
          {commanderEnPanne ? (
            <section className="st-carte aj-commander" aria-labelledby="aj-commander">
              <header><h2 id="aj-commander">À commander</h2></header>
              <EtatLecture erreur="À commander n'a pas pu se charger." relire={relire} />
            </section>
          ) : <Commander donnees={donnees} />}
          <AVerifier donnees={donnees} />
        </div>
      ) : null}
    </div>
  )
}
