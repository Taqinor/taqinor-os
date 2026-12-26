import { Navigate } from 'react-router-dom'
import { SousTitre } from '../coque/Bandeau'
import { lectures } from '../commun/api'
import useLecture from '../commun/useLecture'
import { EtatLecture } from '../commun/Pieces'
import { chiffresDe, majuscule } from '../commun/mots'
import Urgences from './aujourdhui/Urgences'
import { A_DROITE, A_GAUCHE, interdits } from './aujourdhui/textes'
import Pannes from './aujourdhui/Pannes'
import Commander from './aujourdhui/Commander'
import AVerifier from './aujourdhui/AVerifier'
import { jourComplet } from './aujourdhui/textes'

/* « Aujourd'hui » au bureau (planche Main) : une seule lecture, trois cartes. */
export default function Aujourdhui() {
  const { donnees, erreur, chargement, relire } = useLecture(lectures.aujourdhui)
  if (!donnees) return <div className="st-carte aj-attente"><EtatLecture chargement={chargement} erreur={erreur} relire={relire} /></div>
  const instant = donnees.genere_le
  const auj = new Date(instant).toLocaleDateString('en-CA', { timeZone: 'Africa/Casablanca' })
  const pannes = donnees.sections_en_erreur ?? []
  const enPanne = (noms) => noms.some((n) => pannes.includes(n))
  // Une section interdite ou en panne se dit dans sa carte : la carte reste tant qu'il y a quelque chose à dire.
  const gauche = A_GAUCHE.some((k) => donnees[k]) || interdits(donnees).length > 0 || enPanne(A_GAUCHE)
  const commanderEnPanne = !donnees.a_commander && pannes.includes('a_commander')
  // Le bandeau ne reste que pour une panne qu'aucune carte ne dit.
  const nonDites = pannes.some((s) => ![...A_GAUCHE, ...A_DROITE, 'a_commander'].includes(s))
  const droite = Boolean(commanderEnPanne || enPanne(A_DROITE) || donnees.a_commander || donnees.a_verifier || donnees.comptages || donnees.demandes?.length || donnees.comptage_initial?.fini === false)
  // Tout est interdit : cet écran n'a rien à montrer, on ouvre Produits.
  const rien = ['en_retard', 'livraisons', 'a_charger', 'a_rendre', 'a_commander', 'a_verifier', 'comptages'].every((k) => !donnees[k])
  if (rien && !droite && !pannes.length) return <Navigate replace to="/stock" />
  return (
    <div className="aj" data-colonnes={gauche ? 2 : 1}>
      <SousTitre>{majuscule(jourComplet(instant))} · {chiffresDe(instant)}</SousTitre>
      {erreur || nonDites ? (
        <div className="aj-alerte" role="alert">
          <span>{erreur ? `La lecture a échoué. Ce sont les ${chiffresDe(instant)}.` : "Une partie n'a pas pu être lue."}</span>
          <button type="button" className="st-bouton st-bouton--contour aj-bouton" onClick={relire}>Réessayer</button>
        </div>
      ) : null}
      {gauche ? <Urgences donnees={donnees} auj={auj} relire={relire} /> : null}
      {droite || gauche ? (
        <div className="aj-droite">
          {commanderEnPanne ? (
            <section className="st-carte aj-commander" aria-labelledby="aj-commander">
              <header><h2 id="aj-commander">À commander</h2></header>
              <Pannes donnees={donnees} parmi={['a_commander']} relire={relire} />
            </section>
          ) : null}
          {!commanderEnPanne || donnees.comptage_initial?.fini === false ? <Commander donnees={donnees} /> : null}
          <AVerifier donnees={donnees} auj={auj} relire={relire} />
        </div>
      ) : null}
    </div>
  )
}
