/* Stock L5 — Mouvements au téléphone : le journal en cartes, par jour, et le bon de pose. Aucune planche ne le dessine :
   il reprend les pièces des écrans du téléphone. Charger, rendre et sortir gardent leurs écrans. */
import { useState } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import Icone from '../dessin/Icone'
import { EtatEnvoi, EtatLecture, TeteTelephone } from '../commun/Pieces'
import { heure, nombreCourtDe, quantite, uniteAffichee, uniteDe } from '../commun/mots'
import { CHIPS, GENRES, cleJour, enJours, parametres, prenom, signe, titreArticles, titreJour, trajet } from './mouvements/journal'
import useBonDePose from './mouvements/useBonDePose'
import useJournal from './mouvements/useJournal'

/* Un geste demandé par l'adresse a son écran au téléphone ; la sortie libre reste dans le journal détaillé. */
function ecranDuGeste(q) {
  const chantier = q.get('chantier')
  const suite = chantier ? `?chantier=${chantier}` : ''
  if (q.get('geste') === 'charger') return `/stock/charger${suite}`
  if (q.get('geste') === 'rendre') return `/stock/rendre${suite}`
  if (q.get('geste') === 'recevoir') return '/stock/recevoir'
  if (q.get('nouveau') !== '1' && q.get('geste') !== 'sortir') return null
  const article = q.get('produit') || q.get('article')
  return `/stock/mouvements/detail?nouveau=1${article ? `&produit=${article}` : ''}`
}

const combien = (ligne, a) => (ligne.deplace ? quantite(Math.abs(Number(a.quantite)), uniteDe(a))
  : [signe(a.quantite), uniteAffichee(uniteDe(a))].filter(Boolean).join(' '))

function BonDePose({ ligne }) {
  const bon = useBonDePose(ligne)
  return (
    <>
      <button type="button" className="st-mvtel__bon" onClick={bon.ouvrir}>Voir le bon de pose</button>
      {bon.message ? <p className="st-mvtel__refus" role="alert">{bon.message}</p> : null}
    </>
  )
}

function Carte({ ligne, origine }) {
  const genre = GENRES[ligne.genre] || GENRES.ajustement
  const annulee = Boolean(ligne.annulee_par)
  const [seul, ...autres] = ligne.articles
  const detail = trajet(ligne, origine ? heure(origine.date) : '')
  return (
    <li className="st-mvtel__carte" data-annulee={annulee || undefined}>
      <div className="st-mvtel__tete">
        <span className="st-mvtel__genre"><Icone nom={genre.icone} taille={18} />{genre.mot}</span>
        <span>{[heure(ligne.date), prenom(ligne.par)].filter(Boolean).join(' · ')}</span>
      </div>
      <p className="st-mvtel__titre">
        <strong>{titreArticles(ligne)}</strong>
        {autres.length ? null : <b>{combien(ligne, seul)}</b>}
      </p>
      {detail ? <p>{detail}</p> : null}
      {autres.length ? (
        <ul className="st-mvtel__articles">
          {ligne.articles.map((a) => <li key={a.produit_id}>{nombreCourtDe(Math.abs(Number(a.quantite)), a)}</li>)}
        </ul>
      ) : null}
      {annulee ? <p className="st-mvtel__mention">Annulée</p> : null}
      {ligne.genre === 'pose' && ligne.installation && !annulee ? <BonDePose ligne={ligne} /> : null}
    </li>
  )
}

export default function MouvementsTelephone() {
  const [q] = useSearchParams()
  const [genre, setGenre] = useState('')
  const j = useJournal(parametres({ genre, periode: 'tout', chantier: q.get('chantier'), article: q.get('produit') || q.get('article') }), 0)
  const ailleurs = ecranDuGeste(q)
  if (ailleurs) return <Navigate to={ailleurs} replace />
  const auj = cleJour()
  return (
    <div className="st-mvtel">
      <TeteTelephone titre="Mouvements"><EtatEnvoi /></TeteTelephone>
      <div className="st-mvtel__filtres" role="group" aria-label="Genre de geste">
        {CHIPS.map((c) => <button key={c.mot} type="button" aria-pressed={genre === c.cle} onClick={() => setGenre(c.cle)}>{c.mot}</button>)}
      </div>
      <EtatLecture chargement={j.chargement} erreur={j.erreur} relire={j.relire} vide={j.lignes.length ? null : "Rien n'a bougé."} />
      {enJours(j.lignes).map((jour) => (
        <section key={jour.cle} aria-label={titreJour(jour.cle, auj)}>
          <h2>{titreJour(jour.cle, auj)}</h2>
          <ul className="st-mvtel__liste">
            {jour.blocs.flatMap((b) => (b.paire ? [<Carte key={b.paire[0].cle} ligne={b.paire[0]} origine={b.paire[1]} />, <Carte key={b.paire[1].cle} ligne={b.paire[1]} />]
              : [<Carte key={b.cle} ligne={b.ligne} />]))}
          </ul>
        </section>
      ))}
      {j.suite ? <button type="button" className="st-bouton st-bouton--contour st-mvtel__suite" onClick={j.continuer}>Voir la suite</button> : null}
      <Link to="/stock/mouvements/detail" className="st-mvtel__detail">Voir par article ou par mois</Link>
    </div>
  )
}
