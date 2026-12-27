/* Une ligne du journal, sa paire annulée, son bloc de pose. */
import { useState } from 'react'
import { messageErreurBlob, openPdfInGesture } from '../../../../utils/pdfBlob'
import { bonDePose } from '../../commun/api'
import Icone from '../../dessin/Icone'
import Vignette from '../../dessin/Vignette'
import { heure, libre, nombreCourtDe, pluriel, quantite, uniteAffichee, uniteDe } from '../../commun/mots'
import { GENRES, nombre, prenom, signe, titreArticles, trajet } from './journal'

function Quantite({ ligne, article }) {
  const u = uniteAffichee(uniteDe(article))
  return (
    <>
      <b>{ligne.deplace ? nombre(article.quantite) : signe(article.quantite)}</b>{u ? <span> {u}</span> : null}
      {ligne.deplace ? <span> {pluriel(Math.abs(Number(article.quantite)), 'déplacé')}</span> : null}
    </>
  )
}

/* « En tout après » garde son signe : un total servi négatif se lit « 0, il en manque 3 ». */
function EnTout({ article }) {
  const { disponible, manque } = libre(article.en_tout)
  const u = uniteAffichee(uniteDe(article))
  return (
    <>
      {quantite(disponible)}{u ? <small> {u}</small> : null}
      {manque ? <>,<small className="mv-manque"> il en manque {quantite(manque)}</small></> : null}
    </>
  )
}

/* Une ligne par article d'un geste : le nombre en gras, puis le mot de l'article. */
function DeQuoi({ article }) {
  const n = Math.abs(Number(article.quantite))
  const texte = nombreCourtDe(n, article)
  const combien = quantite(n, uniteDe(article))
  return (
    <span className="mv-multi" title={texte}>
      {texte.startsWith(combien) ? <><b>{combien}</b>{texte.slice(combien.length)}</> : texte}
    </span>
  )
}

function Vignettes({ ligne, attenue }) {
  const deux = ligne.articles.length > 1
  return (
    <span className={deux ? 'mv-vignettes mv-vignettes--deux' : 'mv-vignettes'}>
      {ligne.articles.slice(0, 2).map((a) => (
        <Vignette key={a.produit_id} produit={{ nom: a.nom }} taille={deux ? 20 : 32} attenue={attenue} />
      ))}
    </span>
  )
}

function Annuler({ ligne, onAnnuler }) {
  if (!ligne.annulable || !onAnnuler) return null
  const g = GENRES[ligne.genre] || GENRES.ajustement
  return (
    <button type="button" className="mv-lien" aria-label={`Annuler ${g.annuler} de ${heure(ligne.date)}`}
      onClick={() => onAnnuler(ligne)}>Annuler</button>
  )
}

export function Ligne({ ligne, annulation, origine, onAnnuler }) {
  const annulee = Boolean(ligne.annulee_par)
  const genre = GENRES[ligne.genre] || GENRES.ajustement
  const multi = ligne.articles.length > 1
  const ton = [annulee ? 'mv-annulee' : '', ligne.genre === 'casse' ? 'mv-casse' : '',
    ligne.genre === 'annulation' ? 'mv-annulation' : ''].filter(Boolean).join(' ')
  return (
    <div className={`mv-grille mv-ligne ${multi ? 'mv-ligne--multi ' : ''}${ton}`} role="row">
      <span role="cell" className="mv-heure">{heure(ligne.date)}</span>
      <span role="cell" className="mv-genre"><Icone nom={genre.icone} taille={16} />{genre.mot}</span>
      <span role="cell"><Vignettes ligne={ligne} attenue={annulee} /></span>
      <span role="cell" className="mv-article">
        <b>{titreArticles(ligne)}</b>
        <span>{trajet(ligne, origine ? heure(origine.date) : '')}</span>
      </span>
      <span role="cell" className="mv-par">{prenom(ligne.par)}</span>
      <span role="cell" className="mv-qte">
        {multi ? ligne.articles.map((a) => <DeQuoi key={a.produit_id} article={a} />)
          : <Quantite ligne={ligne} article={ligne.articles[0]} />}
      </span>
      <span role="cell" className="mv-tout">
        {multi ? ligne.articles.map((a) => <span key={a.produit_id} className="mv-multi"><EnTout article={a} /></span>)
          : <EnTout article={ligne.articles[0]} />}
      </span>
      <span role="cell" className="mv-fin">
        {annulee && annulation ? <span className="mv-annulee-a">Annulée à {heure(annulation.date)}</span> : null}
        {annulee ? null : <Annuler ligne={ligne} onAnnuler={onAnnuler} />}
      </span>
    </div>
  )
}

export function Paire({ paire: [annulation, origine], onAnnuler }) {
  return (
    <div role="rowgroup" aria-label="Ligne annulée et son annulation" className="mv-paire">
      <span className="mv-crochet" aria-hidden="true" />
      <Ligne ligne={annulation} origine={origine} onAnnuler={onAnnuler} />
      <Ligne ligne={origine} annulation={annulation} onAnnuler={onAnnuler} />
    </div>
  )
}

/* L'onglet s'ouvre dans le geste (Safari), le PDF y arrive ensuite ; un échec se dit sous l'en-tête de la pose. */
function useBonDePose(ligne) {
  const [message, setMessage] = useState(null)
  const ouvrir = async () => {
    const attente = openPdfInGesture()
    setMessage(null)
    const jour = ligne.date.slice(0, 10)
    try {
      const r = await bonDePose(ligne.installation.id, jour)
      if (!attente.deliver(new Blob([r.data], { type: 'application/pdf' }), `bon-de-pose-${ligne.installation.reference}-${jour}.pdf`)) {
        setMessage('Ouverture bloquée par le navigateur.')
      }
    } catch (err) {
      attente.win?.close()
      setMessage(await messageErreurBlob(err, { fallback: "Le bon de pose n'a pas été préparé. Réessayez." }))
    }
  }
  return { message, ouvrir }
}

export function Pose({ ligne, onAnnuler }) {
  const bon = useBonDePose(ligne)
  const n = ligne.articles.length
  const titre = [GENRES.pose.mot, ligne.installation?.nom, `${n} article${n > 1 ? 's' : ''}`].filter(Boolean).join(' · ')
  return (
    <div role="rowgroup" aria-label={`Pose à ${ligne.installation?.nom || 'un chantier'}`} className="mv-pose">
      <div role="row" className="mv-pose__tete">
        <span role="cell" className="mv-pose__heure">{heure(ligne.date)}</span>
        <span role="cell" className="mv-pose__titre"><Icone nom="maison" taille={16} />{titre}</span>
        <span role="cell" className="mv-pose__note">{ligne.note || `Saisi par ${prenom(ligne.par)}`}</span>
        <span role="cell">
          {ligne.installation && !ligne.annulee_par
            ? <button type="button" className="mv-lien" onClick={bon.ouvrir}>Voir le bon de pose</button> : null}
        </span>
        <span role="cell" className="mv-fin">{ligne.annulee_par ? null : <Annuler ligne={ligne} onAnnuler={onAnnuler} />}</span>
      </div>
      {bon.message ? <p className="mv-message" role="alert">{bon.message}</p> : null}
      {ligne.articles.map((a) => (
        <div key={a.produit_id} role="row" className="mv-grille mv-ligne mv-ligne--pose">
          <span role="cell" /><span role="cell" />
          <span role="cell"><span className="mv-vignettes"><Vignette produit={{ nom: a.nom }} taille={32} /></span></span>
          <span role="cell" className="mv-article"><b>{a.nom}</b></span>
          <span role="cell" />
          <span role="cell" className="mv-qte"><Quantite ligne={ligne} article={a} /></span>
          <span role="cell" className="mv-tout"><EnTout article={a} /></span>
          <span role="cell" />
        </div>
      ))}
    </div>
  )
}
