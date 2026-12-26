import { useState } from 'react'
import { Link } from 'react-router-dom'
import Icone from '../../dessin/Icone'
import { Compteur, EtatLecture } from '../../commun/Pieces'
import { parseSeries } from '../../../../pages/stock/numerosSerie'
import { enMots, motifBloquant, nombre, nomGenre, resteDe, saisieDe } from './modele'

export function Stepper({ ligne, champ, valeur, surChange, className = '' }) {
  const libelle = champ === 'abime' ? `Abîmés, ${ligne.produit_nom || ligne.designation}` : `En bon état, ${ligne.produit_nom || ligne.designation}`
  return <Compteur libelle={libelle} valeur={champ === 'abime' && !valeur ? 0 : valeur} onChange={surChange} className={className} />
}

/** Numéros de série d'un article suivi : écrits ou scannés, jamais obligatoires. */
export function Series({ ligne, reception }) {
  const s = saisieDe(reception.saisie, ligne)
  const [ouvert, setOuvert] = useState(false)
  const series = parseSeries(s.series)
  const manque = Math.min(nombre(s.bon), resteDe(ligne)) - series.length
  return (
    <div className="rec-serie">
      <Icone nom="etiquette" taille={18} />
      <span className="rec-serie__titre">{`Numéro de l'${nomGenre(ligne) === 'onduleur' ? 'onduleur reçu' : 'article reçu'} :`}</span>
      {ouvert
        ? <input autoFocus aria-label={`Numéros de série, ${ligne.produit_nom}`} value={s.series}
          onChange={(e) => reception.changer(ligne, { series: e.target.value })} />
        : <>
          <strong>{series.join(', ') || 'à écrire'}</strong>
          {series.length > 0 && manque <= 0 && <Icone nom="coche" taille={16} trait={2.4} className="rec-ok" />}
        </>}
      {series.length > 0 && manque > 0 && <span className="rec-serie__manque">{`${manque} ${manque > 1 ? 'numéros manquants' : 'numéro manquant'}, à compléter plus tard`}</span>}
      <span className="rec-espace" />
      <button type="button" onClick={() => setOuvert(!ouvert)}>{ouvert ? 'Fermer' : series.length ? 'Changer' : 'Écrire'}</button>
    </div>
  )
}

/** Abîmés : le serveur ne sait pas encore les ranger, l'écran dit ce qui reste à faire. */
export function Abimes({ n }) {
  return (
    <div className="rec-abimes">
      <h3><Icone nom="alerte" taille={18} />{`${n} ${n > 1 ? "abîmés : ils n'entrent" : "abîmé : il n'entre"} pas en stock`}</h3>
      <p>Le remplacement, l'avoir et les photos ne s'enregistrent pas encore ici. Le nombre est écrit dans la note de la réception.</p>
      <p className="rec-abimes__signer"><Icone nom="crayon" taille={14} />Avant de signer, écrivez le dégât sur le bon du livreur.</p>
    </div>
  )
}

/** Après validation : ce qui est entré, et le retour en arrière. */
export function Resultat({ reception, telephone = false }) {
  const { fait, annule, annuler, erreur, encours, lignes } = reception
  const rangements = [...new Set(lignes.map((l) => l.article?.rangement).filter(Boolean))]
  return (
    <section className="st-carte rec-fait" role="status">
      <span className="rec-fait__coche" data-annule={annule || undefined}><Icone nom={annule ? 'retour' : 'coche'} taille={34} trait={2.6} /></span>
      <h2>{annule ? "Annulé : la réception n'est plus en stock." : `Reçu : ${enMots(fait.paires)}.`}</h2>
      {!annule && telephone && rangements.length > 0 && <p>{`À ranger : ${rangements.join(' · ')}`}</p>}
      {fait.trop.map((t) => <p key={t.produit_id}>{`${t.nom} : ${t.en_trop} en trop, non ajouté au stock.`}</p>)}
      {!annule && (fait.id
        ? <p>Enregistré · <button type="button" className="st-bouton st-bouton--lien" disabled={encours} onClick={annuler}>Annuler</button></p>
        : <p>Enregistré. Pour annuler : <Link to="/stock/receptions-fournisseur">les réceptions</Link>.</p>)}
      {erreur && <p role="alert" className="rec-alerte">{erreur}</p>}
      <Link className="st-bouton st-bouton--or" to="/stock/recevoir">Voir les livraisons attendues</Link>
    </section>
  )
}

/** Tout ce qui empêche de montrer la saisie. */
export function Bloque({ reception }) {
  const { lecture, bc } = reception
  if (!bc) return <EtatLecture chargement={lecture.chargement} erreur={lecture.erreur} relire={lecture.relire} />
  return <p className="st-etat">{motifBloquant(reception)} <Link className="st-bouton st-bouton--contour" to="/stock/recevoir">Livraisons attendues</Link></p>
}

export function Question({ tout }) {
  if (!tout.demande) return null
  return (
    <p className="rec-question" role="alert">
      Remplacer vos nombres par ceux de la commande ?
      <button type="button" className="st-bouton st-bouton--contour" onClick={tout.lancer}>Remplacer</button>
      <button type="button" className="st-bouton st-bouton--discret" onClick={tout.renoncer}>Garder mes nombres</button>
    </p>
  )
}

export function Messages({ reception }) {
  const { erreur, erreurSaisie, garde, gardee } = reception
  return (
    <>
      {(erreurSaisie || erreur) && <p className="rec-alerte" role="alert">{erreurSaisie || erreur}</p>}
      {gardee && <p className="rec-alerte" role="status">Gardé sur le téléphone : la réception partira au retour du réseau.</p>}
      {garde && <p className="rec-alerte" role="status">Sans réseau : gardé sur le téléphone. La réception reste à valider.</p>}
    </>
  )
}
