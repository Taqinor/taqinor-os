import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Icone from '../../dessin/Icone'
import { Compteur, EtatEnvoi, EtatLecture } from '../../commun/Pieces'
import { parseSeries } from '../../../../pages/stock/numerosSerie'
import { enMots, motAbime, motifBloquant, nomAutre, nombre, nomCourt, nomGenre, resteDe, saisieDe } from './modele'
import { pluriel, quantite } from '../../commun/mots'
import { TropSansCommande } from './AutreChose'
import { VoletScanSerie } from '../gestestelephone/Volet'

export function Stepper({ ligne, champ, valeur, surChange, surRefus, libelle: impose, className = '' }) {
  const libelle = impose ?? `${champ === 'abime' ? 'Abîmés' : 'En bon état'}, ${ligne.produit_nom || ligne.designation}`
  // La case « Abîmé » est plus étroite (l'alerte y tient sa place) : elle se resserre dès 3 chiffres.
  const long = String(valeur ?? '').length > (champ === 'abime' ? 2 : 4) ? ' rec-pas--long' : ''
  // Un champ neuf n'affiche aucun refus. Le compteur garde pour lui ce qu'il refuse : on l'entend à la frappe.
  useEffect(() => { surRefus?.(false) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <span style={{ display: 'contents' }} onChange={(e) => surRefus?.(!/^\d*$/.test(e.target.value.trim()))}
      onClickCapture={(e) => { if (e.target.closest('button')) surRefus?.(false) }}>
      <Compteur libelle={libelle} valeur={champ === 'abime' && !valeur ? 0 : valeur} onChange={surChange} className={`${className}${long}`} />
    </span>
  )
}

/** Le refus d'un numéro, sur la ligne de son article : la phrase du serveur et le numéro fautif. */
export function RefusNumero({ reception, produit }) {
  const { vise } = reception
  if (!vise || vise.produit !== produit) return null
  return <p className="rec-alerte" role="alert">{vise.phrase} <strong className="rec-fautif">{vise.numero}</strong></p>
}

/** Numéros de série d'un article suivi : écrits ou scannés, jamais obligatoires. */
export function Series({ ligne, reception, telephone = false }) {
  const s = saisieDe(reception.saisie, ligne)
  const [ouvert, setOuvert] = useState(false)
  const [scan, setScan] = useState(false)
  const lu = (numero) => {
    setScan(false)
    reception.changer(ligne, { series: parseSeries(`${s.series ?? ''}\n${numero}`).join(', ') })
  }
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
      <span className="rec-serie__gestes">
        {telephone && manque > 0 && <button type="button" onClick={() => setScan(true)}><Icone nom="scan" taille={18} />Scanner</button>}
        <button type="button" onClick={() => setOuvert(!ouvert)}>{ouvert ? 'Fermer' : series.length ? 'Changer' : 'Écrire'}</button>
      </span>
      {scan && <VoletScanSerie onValider={lu} onTaper={() => { setScan(false); setOuvert(true) }} onFermer={() => setScan(false)} />}
    </div>
  )
}

const TropRecu = ({ trop, annule = false }) => trop.map((t, i) => (t.attendu === 0
  ? <TropSansCommande key={t.point_id ?? i} trop={t} annule={annule} />
  : <p key={i}>{`${t.nom} : ${t.en_trop} en trop, non ajouté au stock.`}</p>))

/** La réception gardée hors ligne est partie : ce que le serveur en dit, quand on l'a retrouvée. */
function Partie({ reception }) {
  const { partie, orphelin, encours, jeter } = reception
  if (!partie) return null
  return (
    <div className="rec-alerte" role="status">
      <p>{`La réception gardée est partie${partie.recus ? ` : ${partie.recus} en stock` : ''}. Voici ce qui reste.`}</p>
      {partie.trop && <TropRecu trop={partie.trop} />}
      {orphelin && (
        <p>{`Votre brouillon ${orphelin.reference} est resté ouvert. Ne le validez pas. `}
          <button type="button" className="st-bouton st-bouton--lien" disabled={encours} onClick={() => jeter(orphelin)}>Annuler le brouillon</button>
        </p>
      )}
    </div>
  )
}

/** Après validation : ce qui est entré, et le retour en arrière. */
export function Resultat({ reception, telephone = false }) {
  const { fait, annule, annuler, erreur, encours, lignes, reprendrePhotos } = reception
  const abimes = fait.abimes.filter(([, n]) => n > 0)
  const n = abimes.reduce((t, [, x]) => t + x, 0)
  const recus = enMots(fait.paires)
  const titre = () => {
    if (annule) return "Annulé : la réception n'est plus en stock."
    if (recus) return `Reçu : ${recus}.`
    return n ? `Enregistré : ${enMots(abimes)} ${motAbime(abimes, n)}, rien en stock.` : "Enregistré : rien n'est entré en stock."
  }
  const rangements = [...new Set(lignes.map((l) => l.article?.rangement).filter(Boolean))]
  return (
    <section className="st-carte rec-fait" role="status">
      <span className="rec-fait__coche" data-annule={annule || undefined}><Icone nom={annule ? 'retour' : 'coche'} taille={34} trait={2.6} /></span>
      <h2>{titre()}</h2>
      {!annule && telephone && rangements.length > 0 && <p>{`À ranger : ${rangements.join(' · ')}`}</p>}
      <TropRecu trop={fait.trop} annule={annule} />
      {!annule && fait.brouillonOuvert && (
        <p role="alert" className="rec-alerte">{`L'ancien brouillon ${fait.brouillonOuvert} n'a pas été annulé. Ne le validez pas : sa marchandise vient d'entrer.`}</p>
      )}
      {!annule && fait.abimesPerdus && <p role="alert" className="rec-alerte">{"Les abîmés n'ont pas été enregistrés. Gardez leurs numéros et leurs photos."}</p>}
      {!annule && fait.ratees.length > 0 && (
        <p role="alert" className="rec-alerte">
          {`${fait.ratees.length} ${pluriel(fait.ratees.length, 'photo')} non ${pluriel(fait.ratees.length, 'envoyée')}. La réception est enregistrée. `}
          {fait.id && <button type="button" className="st-bouton st-bouton--lien" onClick={reprendrePhotos}>Réessayer les photos</button>}
        </p>
      )}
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
  return (
    <>
      <Partie reception={reception} />
      <p className="st-etat">{motifBloquant(reception)} <Link className="st-bouton st-bouton--contour" to="/stock/recevoir">Livraisons attendues</Link></p>
    </>
  )
}

/** La réception de cette commande attend (ou a été refusée) : rien ne se ressaisit. */
export function EnAttente({ reception, telephone = false }) {
  const { attente, refus, lignes, bc, avis, enPlus, ici } = reception
  const corps = (attente ?? refus)?.corps
  const horsCommande = (corps?.autres ?? []).map((a) => [`autre-${a.produit}`,
    `${nomAutre(enPlus.find((x) => x.produit === a.produit))} : ${quantite(a.quantite)}, pas sur la commande`])
  const comptes = (corps?.receptions ?? []).map((r) => {
    const l = lignes.find((x) => x.id === r.ligne)
    const nom = l ? nomCourt(l) : 'article'
    return [r.ligne, `${nom} : ${quantite(r.quantite)} en bon état${r.abimes ? `, ${quantite(r.abimes.quantite)} ${pluriel(r.abimes.quantite, 'abîmé')}` : ''}`]
  })
  return (
    <section className="st-carte rec-fait" role="status">
      <span className="rec-fait__coche" data-annule="oui"><Icone nom={attente ? 'nuage' : 'alerte'} taille={34} /></span>
      <h2>{attente ? `Réception gardée ${ici}.` : 'Réception refusée par le serveur.'}</h2>
      <p>{attente ? `Elle partira au retour du réseau. Ne la ressaisissez pas${bc ? ` : commande ${bc.reference}` : ''}.` : "Réessayez-la, ou abandonnez-la avant de recompter."}</p>
      {[...comptes, ...horsCommande].map(([cle, texte]) => <p key={cle}>{texte}</p>)}
      {avis && <p className="rec-alerte">{avis}</p>}
      {!telephone && <EtatEnvoi />}
      <Link className="st-bouton st-bouton--or" to="/stock/recevoir">Voir les livraisons attendues</Link>
    </section>
  )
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

/** Un brouillon qu'on ne reprend pas compte quand même pour le serveur : il s'annule ici. */
function ABrouillon({ reception, brouillons, texte }) {
  if (!brouillons.length) return null
  return (
    <div className="rec-alerte" role="status">
      <p>{texte}</p>
      {brouillons.map((b) => (
        <button key={b.id} type="button" className="st-bouton st-bouton--lien" disabled={reception.encours}
          onClick={() => reception.jeter(b)}>{`Annuler le brouillon ${b.reference}`}</button>
      ))}
    </div>
  )
}

export function Messages({ reception }) {
  const { erreur, erreurSaisie, garde, perimes, autres, avis, photosOubliees, conflit, relireTout } = reception
  const noms = (liste) => liste.map((p) => p.reference).join(', ')
  return (
    <>
      <Partie reception={reception} />
      <ABrouillon reception={reception} brouillons={perimes}
        texte={`${noms(perimes)} : brouillon antérieur à la dernière réception, non repris. Ne le validez pas.`} />
      <ABrouillon reception={reception} brouillons={autres} texte={`Autre brouillon sur cette commande : ${noms(autres)}.`} />
      {photosOubliees.length > 0 && (
        <p className="rec-alerte" role="status">{`Les photos de ${photosOubliees.join(', ')} ne partiront pas : 0 abîmé. Remettez l'abîmé pour les joindre.`}</p>
      )}
      {avis && <p className="rec-alerte" role="status">{avis}</p>}
      {(erreurSaisie || erreur) && <p className="rec-alerte" role="alert">{erreurSaisie || erreur}</p>}
      {conflit && <button type="button" className="st-bouton st-bouton--lien" onClick={relireTout}>Relire (vos nombres seront remplacés)</button>}
      {garde && <p className="rec-alerte" role="status">{garde}</p>}
    </>
  )
}
