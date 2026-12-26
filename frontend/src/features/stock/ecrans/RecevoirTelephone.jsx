import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import Icone from '../dessin/Icone'
import Vignette from '../dessin/Vignette'
import { EtatEnvoi, TeteTelephone } from '../commun/Pieces'
import { chiffresDe, compte, heure, pluriel, quantite } from '../commun/mots'
import useReception from './reception/useReception'
import Liste from './reception/Liste'
import { Bloque, EnAttente, Messages, Question, RefusNumero, Resultat, Series, Stepper } from './reception/Communs'
import Abimes, { Photo, Servies } from './reception/Abimes'
import AutreChose from './reception/AutreChose'
import useToutArrive from './reception/useToutArrive'
import {
  changerAbime, libelleValider, motifBloquant, nomCourt, nombre, phraseLigne, resteApres, saisieDe, suivi, toutArrive,
} from './reception/modele'
import { parseSeries } from '../../../pages/stock/numerosSerie'

/* Stock L5 — « Livraison » au téléphone, un article ouvert à la fois. Styles : 83-recevoir-telephone-l5.css. */
function Ouvert({ ligne, reception }) {
  const s = saisieDe(reception.saisie, ligne)
  const abime = nombre(s.abime)
  const phrase = phraseLigne(ligne, s)
  const deja = nombre(ligne.quantite_recue)
  const poser = (n) => reception.changer(ligne, changerAbime(ligne, s, nombre(n)))
  // Une fois signalé, le champ reste : effacer pour réécrire (ou « 1.5 », qui vaut 0) ne doit pas le retirer.
  const [signale, setSignale] = useState(false)
  const signaler = (champ) => (oui) => reception.signalerRefus(`${champ}:${ligne.id}`, oui)
  const montreAbime = abime > 0 || signale
  return (
    <section className="st-carte rect-ouvert" aria-label={nomCourt(ligne)}>
      <div className="rect-article">
        <Vignette produit={ligne.article} taille={44} />
        <div><h2>{nomCourt(ligne)}</h2><p>{`commandé ${quantite(ligne.quantite)}${deja ? ` · déjà reçu ${quantite(deja)}` : ''}`}</p></div>
      </div>
      <div className="rect-pas">
        <div><span>En bon état</span><Stepper ligne={ligne} champ="bon" valeur={s.bon} surChange={(bon) => reception.changer(ligne, { bon })} className="rec-pas" surRefus={signaler('bon')} /></div>
        {montreAbime
          ? <div data-abime="true"><span><Icone nom="alerte" taille={14} />Abîmé</span><Stepper ligne={ligne} champ="abime" valeur={s.abime} surChange={poser} className="rec-pas" surRefus={signaler('abime')} /></div>
          : <button type="button" className="rect-signaler" onClick={() => { setSignale(true); poser(1) }}><Icone nom="alerte" taille={18} />Signaler un abîmé</button>}
      </div>
      {phrase && <p className="rec-phrase" data-ton={phrase.ton}><Icone nom={phrase.ton === 'ok' ? 'coche' : 'alerte'} taille={14} trait={2.4} />{phrase.texte}</p>}
      {abime > 0 && <Abimes ligne={ligne} reception={reception} telephone />}
      {suivi(ligne) && nombre(s.bon) > 0 && <Series ligne={ligne} reception={reception} telephone />}
      <RefusNumero reception={reception} produit={ligne.produit} />
    </section>
  )
}

function Replie({ ligne, reception, ouvrir }) {
  const s = saisieDe(reception.saisie, ligne)
  const manque = resteApres(ligne, s)
  const series = parseSeries(s.series)
  return (
    <section className="st-carte rect-replie" aria-label={nomCourt(ligne)}>
      <Vignette produit={ligne.article} taille={48} />
      <div>
        <h2>{nomCourt(ligne)}</h2>
        <p>{s.bon === '' ? `commandé ${quantite(ligne.quantite)}` : `${quantite(s.bon)} ${pluriel(nombre(s.bon), 'reçu')}, ${quantite(manque)} encore ${pluriel(manque, 'attendu')}`}</p>
        {series.length > 0 && <p className="rect-serie">{series.join(', ')}</p>}
      </div>
      <button type="button" aria-label={`Ouvrir ${nomCourt(ligne)}`} onClick={ouvrir}><Icone nom="bas" taille={20} /></button>
    </section>
  )
}

function Saisie({ reception }) {
  const { lignes, saisie } = reception
  const [ouvert, setOuvert] = useState(null)
  // La ligne refusée s'ouvre.
  const [vu, setVu] = useState(null)
  if (reception.vise !== vu) {
    setVu(reception.vise)
    const l = lignes.find((x) => x.produit === reception.vise?.produit)
    if (l) setOuvert(l.id)
  }
  const courant = lignes.some((l) => l.id === ouvert) ? ouvert : lignes[0]?.id
  const tout = useToutArrive(reception, () => reception.setSaisie(toutArrive(lignes, saisie)))
  return (
    <>
      {reception.repriseA && <p className="st-etat">Vous en étiez là, à {heure(reception.repriseA)}</p>}
      <div className="rect-haut">
        <Photo libelle="Photo du bon" fichiers={reception.photosBon} ajouter={reception.setPhotosBon} className="rect-photo">
          <span>Photo du bon <br />(facultatif)</span>
        </Photo>
        <button type="button" className="rect-tout" onClick={tout.lancer}><Icone nom="coche" taille={20} trait={2.2} /><span>Tout est arrivé <br />comme commandé</span></button>
      </div>
      {reception.brouillon?.photos_bon?.length > 0 && <div className="rec-preuves"><Servies photos={reception.brouillon.photos_bon} nom="du bon" /></div>}
      <Question tout={tout} />
      {lignes.map((l) => (l.id === courant
        ? <Ouvert key={l.id} ligne={l} reception={reception} />
        : <Replie key={l.id} ligne={l} reception={reception} ouvrir={() => setOuvert(l.id)} />))}
      <AutreChose reception={reception} telephone />
      <Messages reception={reception} />
      <button type="button" className="st-bouton st-bouton--or rect-valider" disabled={!reception.validable} onClick={reception.valider}>
        {!reception.rienAValider && <Icone nom="coche" taille={20} trait={2.4} />}{libelleValider(reception)}
      </button>
      <button type="button" className="rect-garder" disabled={!reception.validable} onClick={reception.garderBrouillon}>Garder en brouillon</button>
    </>
  )
}

function Ecran() {
  const reception = useReception({ telephone: true })
  const { bc, commande, lignes, fait, lecture, attente, refus } = reception
  const bloque = commande ? motifBloquant(reception) : null
  const titre = commande ? `Livraison ${bc?.fournisseur_nom ?? ''}` : 'Recevoir une livraison'
  return (
    <div className="rect">
      <TeteTelephone titre={titre} retour={commande ? '/stock/recevoir' : null}>
        {bc && <p>{`Commande ${bc.reference} · ${compte(lignes.length, 'article')}`}</p>}
      </TeteTelephone>
      <EtatEnvoi apres={lecture.lueA ? chiffresDe(lecture.lueA) : null} />
      {!commande && <Liste reception={reception} />}
      {commande && (fait ? <Resultat reception={reception} telephone />
        : attente || refus ? <EnAttente reception={reception} telephone />
          : bloque ? <Bloque reception={reception} /> : <Saisie key={reception.essai} reception={reception} />)}
    </div>
  )
}

export default function RecevoirTelephone() {
  const [params] = useSearchParams()
  return <Ecran key={params.get('commande') ?? ''} />
}
