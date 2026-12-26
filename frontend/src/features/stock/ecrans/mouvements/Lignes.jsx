/* Une ligne du journal, sa paire annulée, son bloc de pose. */
import Icone from '../../dessin/Icone'
import Vignette from '../../dessin/Vignette'
import { heure } from '../../commun/mots'
import { GENRES, motArticle, nombre, prenom, signe, titreArticles, trajet } from './journal'

const uniteDe = (a) => (a.unite && a.unite !== 'u' ? a.unite : '')

function Quantite({ ligne, article }) {
  const u = uniteDe(article)
  return (
    <>
      <b>{ligne.deplace ? nombre(article.quantite) : signe(article.quantite)}</b>{u ? <span> {u}</span> : null}
      {ligne.deplace ? <span> déplacés</span> : null}
    </>
  )
}

function EnTout({ article }) {
  return <>{nombre(article.en_tout)}{uniteDe(article) ? <small> {article.unite}</small> : null}</>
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
    <div className={`mv-grille mv-ligne ${ton}`} role="row">
      <span role="cell" className="mv-heure">{heure(ligne.date)}</span>
      <span role="cell" className="mv-genre"><Icone nom={genre.icone} taille={16} />{genre.mot}</span>
      <span role="cell"><Vignettes ligne={ligne} attenue={annulee} /></span>
      <span role="cell" className="mv-article">
        <b>{titreArticles(ligne)}</b>
        <span>{trajet(ligne, origine ? heure(origine.date) : '')}</span>
      </span>
      <span role="cell" className="mv-par">{prenom(ligne.par)}</span>
      <span role="cell" className="mv-qte">
        {multi ? ligne.articles.map((a) => (
          <span key={a.produit_id} className="mv-multi"><b>{nombre(a.quantite)}</b> {motArticle(a.nom)}</span>
        )) : <Quantite ligne={ligne} article={ligne.articles[0]} />}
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

export function Pose({ ligne, onAnnuler }) {
  const n = ligne.articles.length
  const titre = [GENRES.pose.mot, ligne.installation?.nom, `${n} article${n > 1 ? 's' : ''}`].filter(Boolean).join(' · ')
  return (
    <div role="rowgroup" aria-label={`Pose à ${ligne.installation?.nom || 'un chantier'}`} className="mv-pose">
      <div role="row" className="mv-pose__tete">
        <span role="cell" className="mv-pose__heure">{heure(ligne.date)}</span>
        <span role="cell" className="mv-pose__titre"><Icone nom="maison" taille={16} />{titre}</span>
        <span role="cell" className="mv-pose__note">{ligne.note || `Saisi par ${prenom(ligne.par)}`}</span>
        <span role="cell" className="mv-fin">{ligne.annulee_par ? null : <Annuler ligne={ligne} onAnnuler={onAnnuler} />}</span>
      </div>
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
