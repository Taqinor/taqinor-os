import { useSelector } from 'react-redux'
import { Link, useSearchParams } from 'react-router-dom'
import Icone from '../dessin/Icone'
import Vignette from '../dessin/Vignette'
import { SousTitre, TitreBandeau } from '../coque/Bandeau'
import { heure, majuscule, quantite } from '../commun/mots'
import useReception from './reception/useReception'
import Liste from './reception/Liste'
import Effet from './reception/Effet'
import { Bloque, EnAttente, Messages, Question, RefusNumero, Resultat, Series, Stepper } from './reception/Communs'
import Abimes, { Photo, Servies } from './reception/Abimes'
import AutreChose from './reception/AutreChose'
import useToutArrive from './reception/useToutArrive'
import {
  attendus, changerAbime, enMots, libelleValider, livraisonsAttendues, motifBloquant, nombre, phraseLigne, resteApres, saisieDe, suivi, toutArrive,
} from './reception/modele'

/* Stock L5 — « Recevoir la livraison » au bureau. Styles : 82-reception-l5.css. */
function Ligne({ ligne, reception }) {
  const s = saisieDe(reception.saisie, ligne)
  const phrase = phraseLigne(ligne, s)
  const abime = nombre(s.abime)
  return (
    <div className="rec-ligne">
      <div className="rec-grille">
        <div className="rec-ligne__article">
          <Vignette produit={ligne.article} taille={52} />
          <div><strong>{ligne.produit_nom || ligne.designation}</strong><small>{ligne.produit_sku}</small></div>
        </div>
        <span className="rec-nb">{quantite(ligne.quantite)}</span>
        <span className="rec-nb">{quantite(ligne.quantite_recue)}</span>
        <Stepper ligne={ligne} champ="bon" valeur={s.bon} surChange={(bon) => reception.changer(ligne, { bon })} className="rec-pas"
          surRefus={(oui) => reception.signalerRefus(`bon:${ligne.id}`, oui)} />
        <div className="rec-pas-abime" data-abime={abime > 0 || undefined}>
          {abime > 0 && <Icone nom="alerte" taille={14} />}
          <Stepper ligne={ligne} champ="abime" valeur={s.abime} className="rec-pas"
            surChange={(n) => reception.changer(ligne, changerAbime(ligne, s, nombre(n)))}
            surRefus={(oui) => reception.signalerRefus(`abime:${ligne.id}`, oui)} />
        </div>
        <span className="rec-nb rec-nb--reste">{quantite(resteApres(ligne, s))}</span>
      </div>
      {phrase && (
        <p className="rec-phrase" data-ton={phrase.ton}><Icone nom={phrase.ton === 'ok' ? 'coche' : 'alerte'} taille={14} trait={2.4} />{phrase.texte}</p>
      )}
      <RefusNumero reception={reception} produit={ligne.produit} />
    </div>
  )
}

function Saisie({ reception }) {
  const { lignes, brouillon, bl, setBl, saisie, photosBon, setPhotosBon } = reception
  const role = useSelector((s) => s.auth?.role)
  const achats = role === 'responsable' || role === 'admin' // la page Achats n'est ouverte qu'à eux
  const tout = useToutArrive(reception, () => reception.setSaisie(toutArrive(lignes, saisie)))
  const manquants = attendus(lignes, saisie)
  const suivis = lignes.filter((l) => suivi(l) && nombre(saisieDe(saisie, l).bon) > 0)
  return (
    <>
      <div className="rec-gauche">
        <div className="st-carte rec-entete">
          <Link to={achats ? '/stock/achats' : '/stock/recevoir'} className="rec-retour"><Icone nom="gauche" taille={18} />{achats ? 'Achats' : 'Livraisons'}</Link>
          <input aria-label="Numéro du bon de livraison" placeholder="Numéro du bon de livraison (facultatif)" value={bl} onChange={(e) => setBl(e.target.value)} />
          <Photo libelle="Photo du bon" fichiers={photosBon} ajouter={setPhotosBon} className="rec-photo-bon">Photo du bon</Photo>
          <Servies photos={brouillon?.photos_bon} nom="du bon" />
          <span className="rec-espace" />
          {brouillon && <span className="rec-brouillon"><Icone nom="coche" taille={16} trait={2.4} />{`Brouillon gardé à ${heure(brouillon.modifiee_le ?? brouillon.date_creation)}`}</span>}
        </div>
        <section className="st-carte rec-carte" aria-label="Ce qui est arrivé">
          <div className="rec-titre">
            <div><h2>Ce qui est arrivé</h2><p>Comptez, puis écrivez ce que vous avez compté.</p></div>
            <button type="button" className="rec-tout" onClick={tout.lancer}><Icone nom="coche" taille={18} trait={2.2} />Tout est arrivé comme commandé</button>
          </div>
          <Question tout={tout} />
          <div className="rec-grille rec-colonnes" aria-hidden="true">
            <span>Article</span><span>Commandé</span><span>Déjà reçu</span><span>En bon état</span><span>Abîmé</span><span>Reste à<br />recevoir</span>
          </div>
          {lignes.map((l, i) => {
            const n = nombre(saisieDe(saisie, l).abime)
            return (
              <div key={l.id} className={i ? 'rec-rang rec-rang--suite' : 'rec-rang'}>
                <Ligne ligne={l} reception={reception} />
                {n > 0 && <Abimes ligne={l} reception={reception} />}
              </div>
            )
          })}
          {suivis.map((l) => <Series key={l.id} ligne={l} reception={reception} />)}
          <AutreChose reception={reception} />
        </section>
      </div>
      <div className="rec-droite">
        <Effet reception={reception} />
        <div className="st-carte rec-final">
          <div>
            <p>
              {manquants.some(([, n]) => n > 0)
                ? <>La commande restera <strong>reçue en partie</strong>{` : ${enMots(manquants, ' et ')} encore attendus.`}</>
                : <>Plus rien ne sera attendu sur cette commande.</>}
            </p>
            <Messages reception={reception} />
          </div>
          <button type="button" className="st-bouton st-bouton--or rec-valider" disabled={!reception.validable} onClick={reception.valider}>
            {!reception.rienAValider && <Icone nom="coche" taille={18} trait={2.4} />}{libelleValider(reception)}
          </button>
          <button type="button" className="st-bouton st-bouton--discret" disabled={!reception.validable} onClick={reception.garderBrouillon}>Garder en brouillon</button>
        </div>
      </div>
    </>
  )
}

function Ecran() {
  const reception = useReception()
  const { bc, brouillon, commande, livraisons, tronque, fait, attente, refus } = reception
  const attendues = livraisons && !tronque ? livraisonsAttendues(livraisons).length : null
  const qui = brouillon?.created_by_username
  const sous = bc
    ? [`Commande ${bc.reference}`, bc.fournisseur_nom, qui ? `commencée par ${majuscule(qui)} à ${heure(brouillon.date_creation)}` : null].filter(Boolean).join(' · ')
    : attendues !== null && `${attendues} ${attendues > 1 ? 'livraisons attendues' : 'livraison attendue'}`
  const bloque = commande ? motifBloquant(reception) : null
  return (
    <div className="rec">
      <TitreBandeau>Recevoir la livraison</TitreBandeau>
      {sous && <SousTitre><span className="rec-sous">{sous}</span></SousTitre>}
      {!commande && <Liste reception={reception} />}
      {commande && (fait ? <Resultat reception={reception} />
        : attente || refus ? <EnAttente reception={reception} />
          : bloque ? <section className="st-carte rec-liste"><Bloque reception={reception} /></section> : <Saisie key={reception.essai} reception={reception} />)}
    </div>
  )
}

/* Une livraison, un écran : l'état, la clé et les saisies ne passent jamais à la commande suivante. */
export default function Reception() {
  const [params] = useSearchParams()
  return <Ecran key={params.get('commande') ?? ''} />
}
