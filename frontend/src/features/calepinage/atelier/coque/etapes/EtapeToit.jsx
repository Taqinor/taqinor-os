import { useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { PARAM_CHAMP } from '../../ouvrirChamp'
import { PARAM_ONGLET } from '../../onglets'
import { separerRaison } from '../raisonValeur' // T109-1
import SaisiePente from '../../../SaisiePente'
import { destinationDuPanNomme, panParDefaut, sourceDePente, zonesDuDocument } from '../../../SaisiePente.helpers'
import useDocumentCalepinage from '../../../useDocumentCalepinage'
import { PiedEtape, SurCarte } from '../emplacements'
import { BoutonMarine, BoutonOr, CarteFlottante, Icone, Indicateur, SectionEtape, Segmente } from '../primitives'
import {
  GESTES, aUnChampAuSol, estCalepinageAuSol, ajoutTermine, annulerAjoutPan, appliquerCotes, commencerAjoutPan, refusAile, refusCote, confirmerPenteVivante, degres, enregistrerPentePan, estObjet, nomFace,
  selectionnerObstacle, texteBesoin, useEtatToit,
} from './EtapeToit.helpers'
import { jourMois } from './panneaux/formats'
import { useCibleFactures } from './panneaux/lectures'
import { estAtelierPompage } from '../../contexteAtelier'
import { raisonLectureSeule } from '../../../conflitEcriture'
import ValeurUnite from './panneaux/ValeurUnite'
import AvisLectureEnEchec from '../../../commun/AvisLectureEnEchec'

/* ============================================================================
   COQUE — L'ÉTAPE « TOIT » (maquette Main du 22/11 ; ToitSombre = même écran,
   thème sombre par les jetons seuls).
   ----------------------------------------------------------------------------
   Panneau de droite, dans l'ordre de la maquette : Forme (les tuiles SONT les
   puces du script `#rp9-formes-toit`, placées sous ce titre par la feuille
   51-etape-toit.css — jamais déplacées ni re-rendues), Dimensions, Pente et
   orientation, Obstacles. Sur la carte (`SurCarte`) : la puce « Surface du
   toit | Pans | Besoin d'après la facture », la bulle « Contour tracé » et la
   barre d'outils flottante. Chaque chiffre est LU dans le DOM du constructeur
   (EtapeToit.helpers.js) ; chaque geste CLIQUE le vrai contrôle du script.
   Les anciens contrôles restent montés : masqués en guidé, visibles en Avancé.
   ========================================================================== */

// T4-X7-018 — au doigt (`pointer: coarse`), le geste se dit « Touchez deux fois », jamais « Double-cliquez ».
const auDoigt = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function'
  && !!window.matchMedia('(pointer: coarse)')?.matches
const astuceContour = () => `Glissez un coin pour le déplacer. ${auDoigt() ? 'Touchez deux fois' : 'Double-cliquez'} un bord pour ajouter un point.`
const MOTIF_ECHELLE = 'Retracez d’abord le toit à la bonne échelle : le tracé actuel n’est pas utilisable.'
/** Lot 70 — une forme choisie (« Plat ») sans « Créer le toit » ne pose aucun pan : l'étape Panneaux n'aurait rien où poser. */
export const MOTIF_SANS_TOIT = 'Créez d’abord le toit'
const ALERTE_REFUS = 'Tracé trop grand (plus de 10 hectares) : zoomez sur le toit, effacez-le et retracez-le.'
const ALERTE_ECHELLE = 'Le tracé semble à la mauvaise échelle : une surface si grande ne tient aucune rangée. Effacez-le et retracez le toit de près.'
// ACAL1808 — le geste réel au doigt : un toucher pose un coin, toucher le premier coin ferme (le moteur de tracé, `apps/web`),
// et l'ajout s'annule en retouchant « Ajouter un pan » (pas de touche Échap). Le frontend ne partage aucun module avec `apps/web` : une seule fonction ici.
const astuceAjout = () => (auDoigt()
  ? 'Touchez la carte pour poser chaque coin du pan, puis touchez le premier coin pour le fermer. Pour annuler, touchez de nouveau « Ajouter un pan ».'
  : 'Cliquez sur la carte pour poser chaque coin du pan, double-cliquez pour le fermer. Échap annule l’ajout.')
const DUREE_BULLE_MS = 8000

/* ACAL1293 — `lecture` : la cote du TOIT ENTIER (plusieurs pans, réponse n° 8) se LIT, elle ne se saisit pas : un <output>
   nommé par son libellé, pas un champ désactivé (deux contrôles de plus à l'écran, sans nom quand la cote est inconnue). Le
   champ saisissable porte son nom en `aria-label` : la mesure de l'écran (`mesurerPremierEcran`) ne lit pas les <label>. */
function Champ({ id, libelle, valeur, onChange, onBlur, desactive, lecture = false, erreur = '' }) {
  return (
    <div className="cal-toit-champ">
      <label htmlFor={id}>{libelle}</label>
      <div className="cal-toit-saisie">
        {lecture ? <output id={id} className="cal-toit-lecture">{valeur || '—'}</output> : (
          <input id={id} type="text" inputMode="decimal" autoComplete="off" value={valeur} aria-label={libelle}
            onChange={onChange} onBlur={onBlur} disabled={desactive}
            aria-invalid={erreur ? 'true' : undefined} aria-describedby={erreur ? `${id}-erreur` : undefined} />)}
        {(!lecture || valeur) && <span aria-hidden="true">m</span>}
      </div>
      {erreur && <p id={`${id}-erreur`} className="cal-toit-erreur" role="alert" data-testid="cal-toit-erreur-cote">{erreur}</p>}
    </div>
  )
}

/** Longueur / largeur : les champs de « Créer le toit » avant tout contour, les cotes du pan actif ensuite.
    La saisie en cours n'est jamais réécrite sous le curseur ; Entrée (ou la sortie du champ, contour fermé)
    la pose dans le vrai contrôle du script, qui la valide. Plusieurs pans (réponses n° 8 puis n° 2, 06/12) : les champs du
    haut sont ceux du TOIT ENTIER (lecture seule, vides faute de cotes connues) et la ligne « Pan sélectionné » porte deux
    champs, nommés « du pan », qui se modifient comme avant : même geste (`appliquerCotes`). */
function Dimensions({ cotes, relire, pans = null, raison }) {
  const [brouillon, setBrouillon] = useState(null)
  const [tente, setTente] = useState(false) // Y2 — un champ vide ne se dit qu'après avoir demandé à poser la cote
  const toitEntier = cotes.mode === 'pan' && pans > 1
  const valeurs = brouillon ?? cotes
  const desactive = cotes.mode === 'aucun' || cotes.desactive
  // E110-1 — les cotes d'aile d'un L ou d'un T à créer : la première entame la longueur, la seconde la largeur.
  const ailes = (cotes.mode === 'creer' && cotes.ailes) || []
  const lireAiles = (v) => Object.fromEntries(ailes.map(({ cle, valeur }) => [cle, v?.[cle] ?? valeur]))
  const tout = () => ({ longueur: valeurs.longueur, largeur: valeurs.largeur, ...lireAiles(brouillon) })
  const changer = (cle) => (e) => setBrouillon({ ...tout(), [cle]: e.target.value })
  const fauteAile = (i, v, requis = tente) => refusAile(ailes[i].libelle, v[ailes[i].cle], ...(i ? ['largeur', valeurs.largeur] : ['longueur', valeurs.longueur]), requis)
  const appliquer = (e) => {
    e?.preventDefault?.()
    const saisie = tout()
    if (!desactive && Object.values(saisie).some((v) => !String(v ?? '').trim()) && (brouillon || cotes.mode === 'creer')) {
      setTente(true)
      return
    }
    if (!brouillon) return
    // M1 — une cote refusée reste dans son champ, sa phrase dessous : rien ne part au script.
    if (refusCote('longueur', brouillon.longueur) || refusCote('largeur', brouillon.largeur) || ailes.some((_, i) => fauteAile(i, saisie, false))) return
    appliquerCotes(document, brouillon.longueur, brouillon.largeur, lireAiles(brouillon))
    setBrouillon(null)
    setTente(false)
    relire()
  }
  const surSortie = cotes.mode === 'pan' ? appliquer : undefined
  // Y3 — le bandeau nomme les champs refusés ; chacun porte sa phrase dessous.
  const fautifs = [['longueur', 'Longueur'], ['largeur', 'Largeur']]
    .filter(([cle]) => !desactive && refusCote(cle, valeurs[cle], tente)).map(([, nom]) => nom)
    .concat(ailes.filter((_, i) => !desactive && fauteAile(i, tout())).map((a) => a.libelle))
  const paire = (id, v, suffixe, off, lecture = false) => ['longueur', 'largeur'].map((cle) => (
    <Champ key={cle} id={`${id}-${cle}`} libelle={`${cle === 'longueur' ? 'Longueur' : 'Largeur'}${suffixe}`} valeur={v[cle]}
      onChange={changer(cle)} onBlur={surSortie} desactive={off} lecture={lecture}
      erreur={lecture || off ? '' : refusCote(cle, v[cle], tente)} />))
  return (
    <div className="cal-toit-bloc cal-toit-bloc-dimensions" title={raison}>
      <SectionEtape titre="Dimensions">
        {fautifs.length > 0 && <p className="cal-toit-erreur" role="status">{`À corriger dans Dimensions : ${fautifs.join(' et ')}.`}</p>}
        <form noValidate onSubmit={appliquer} className="cal-toit-dimensions" data-testid="cal-toit-dimensions">
          {paire('cal-toit', toitEntier ? (cotes.toit ?? { longueur: '', largeur: '' }) : valeurs, '', desactive, toitEntier)}
          {ailes.map((a, i) => (
            <Champ key={a.cle} id={`cal-toit-${a.cle}`} libelle={a.libelle} valeur={tout()[a.cle]} onChange={changer(a.cle)}
              desactive={desactive} erreur={desactive ? '' : fauteAile(i, tout())} />))}
          {cotes.mode === 'creer' && <button type="submit" className="cal-bouton-contour cal-toit-creer" disabled={cotes.desactive}>Créer le toit</button>}
        </form>
        {/* R5B-N7 (rejeu 26/11) — toit 10 × 8 créé en 2 pans : « Largeur » relisait 4 (la largeur du PAN sélectionné) sans
            le dire. Réponses n° 8 et n° 2 (06/12) : les champs du haut portent le toit entier ; la ligne secondaire porte la
            cote du pan, dans deux champs nommés « du pan » (on ne lit jamais la cote d'un pan en croyant lire celle du toit). */}
        {toitEntier && (
          <>
            <p className="cal-pan-note" data-zone="cotes-du-pan">
              {`Pan sélectionné — le toit en compte ${pans}.${cotes.toit ? '' : ' Les cotes du toit entier ne sont pas connues.'}`}
            </p>
            <form noValidate onSubmit={appliquer} className="cal-toit-dimensions" data-testid="cal-pan-dimensions">
              {paire('cal-pan', valeurs, ' du pan', desactive)}
            </form>
          </>
        )}
      </SectionEtape>
    </div>
  )
}

/** La pente du pan ACTIF : celle du document servi quand le pan y est, sinon celle que le script affiche. */
function penteAffichee(zone, pente, ferme, vivant = null) {
  // Lot 69 (toit-vide) — un pan du document servi sans contour fermé dans l'outil (calepinage neuf, pan par défaut) n'est pas
  // un toit tracé : ni sa pente ni « Toit plat à confirmer » ne s'affichent, rien ne se confirme sur un toit absent.
  if (zone && ferme) {
    // M2 (lot 69) — la carte et le compte de panneaux lisent la MÊME pente : une pente changée dans l'outil et pas encore
    // enregistrée s'affiche à la place de celle du document servi, et c'est elle que « Confirmer » confirme.
    const deg = Number(vivant?.pitchDeg)
    if (vivant && vivant.roofType !== 'flat' && Number.isFinite(deg) && deg !== Number(zone.pitchDeg)) {
      return {
        plat: false, deg, face: nomFace(vivant.facingAzimuthDeg), aConfirmer: !estObjet(vivant.pitchSource), vive: true,
        azimut: Number.isFinite(Number(vivant.facingAzimuthDeg)) ? Number(vivant.facingAzimuthDeg) : null,
      }
    }
    return {
      plat: zone.roofType ? zone.roofType === 'flat' : pente.plat,
      deg: Number.isFinite(Number(zone.pitchDeg)) ? Number(zone.pitchDeg) : null,
      face: nomFace(zone.facingAzimuthDeg),
      azimut: zone.facingAzimuthDeg != null && Number.isFinite(Number(zone.facingAzimuthDeg)) ? Number(zone.facingAzimuthDeg) : null,
      aConfirmer: !estObjet(zone.pitchSource),
    }
  }
  return ferme ? pente : null
}

const estExpert = () => document.querySelector('.cal-coque')?.dataset.expert === '1'

function CartePente({ calepinageId, builderApi, documentVivant, lectureSeule, raisonFermes, enregistreLe, pente, ferme, doc }) {
  const { recharger } = doc
  const [message, setMessage] = useState(null)
  const [inconnue, setInconnue] = useState(false)
  const [envoi, setEnvoi] = useState(false)
  const [modifier, setModifier] = useState(false)
  // Un enregistrement de l'atelier a pu changer les pans : la carte relit le document servi.
  useEffect(() => { if (enregistreLe) recharger() }, [enregistreLe, recharger])
  // R26-9 — arrivée par « Tracer le toit » d'un refus d'angle (`?pan=<nom>&angle=`, `lienManque`) : le pan NOMMÉ s'ouvre.
  // Surface de pose : son onglet de l'étape Toit, CETTE surface, son champ d'angle marqué ; pan de toit : le vrai « Voir ».
  const [parametres, setParametres] = useSearchParams()
  const nomme = parametres.get('pan')
  useEffect(() => {
    if (!nomme || doc.etat !== 'ok') return
    const ou = destinationDuPanNomme(doc.document, nomme, parametres.get('angle'))
    const suivants = new URLSearchParams(parametres)
    suivants.delete('pan')
    suivants.delete('angle')
    if (ou?.onglet) {
      suivants.set(PARAM_ONGLET, ou.onglet)
      suivants.set('surface', ou.surface)
      suivants.set(PARAM_CHAMP, ou.champ)
    } else if (ou?.pan) {
      ;[...document.querySelectorAll('#rp9-areas-list [data-area-select]')].find((b) => b.dataset.areaSelect === ou.pan)?.click()
    }
    setParametres(suivants, { replace: true, state: { etapeChoisie: true } })
  }, [nomme, doc.etat, doc.document, parametres, setParametres])

  const zones = zonesDuDocument(doc.document)
  const idActif = String(builderApi?.panActifId?.() ?? '')
  const zone = idActif
    ? zones.find((z) => String(z.id) === idActif) ?? null
    : zones.find((z) => String(z.id) === panParDefaut(doc.document)) ?? null
  const vivant = zone ? zonesDuDocument(builderApi?.serializeLayout?.()).find((z) => String(z.id) === String(zone.id)) : null
  const vue = penteAffichee(zone, pente, ferme, vivant)

  const confirmer = async () => {
    if (lectureSeule) return
    // ACAL1428 — un toit pas encore dans la conception servie : on confirme le pan VIVANT (le moteur écrit `pitchSource`,
    // « Enregistrer » l'emporte) ; aucune écriture serveur avant « Enregistrer ».
    // Critique — un toit PLAT tracé et pas encore enregistré prend le même chemin (le geste du moteur sur le pan vivant).
    if ((!zone || vue?.vive) && vue && Number.isFinite(vue.deg) && confirmerPenteVivante(document, vue.deg)) {
      setMessage(vue.plat ? 'Toit plat confirmé : il sera enregistré avec le calepinage.'
        : 'Pente confirmée : elle sera enregistrée avec le calepinage.')
      return
    }
    if (doc.etat !== 'ok') { setMessage('Conception illisible : rien n’est enregistré.'); return }
    if (!zone) { setMessage('Enregistrez d’abord le calepinage : ce pan n’est pas encore dans la conception.'); return }
    const plat = zone.roofType === 'flat'
    const deg = plat ? 0 : Number(zone.pitchDeg)
    if (!Number.isFinite(deg)) { setMessage('Ce pan n’a pas de pente : saisissez-la en mode Expert, onglet « Pente ».'); return }
    setEnvoi(true)
    const rendu = await enregistrerPentePan({
      calepinageId, doc, documentVivant, zone, zones, confirmerPlat: plat,
      champs: { pitchDeg: deg, pitchSource: sourceDePente({ degres: deg, source: 'degres' }, {}) },
    })
    setEnvoi(false)
    setMessage(rendu.message)
  }

  const titre = !vue ? null
    : vue.plat ? 'Toit plat'
      : `${degres(vue.deg) ?? '—'}°${vue.face ? ` · face ${vue.face}` : ''}`
  const lu = doc.etat === 'ok' || doc.perime // Lot 69 — le document déjà lu reste affiché (les écritures exigent `ok`)
  // Guidé : l'onglet « Terrain » n'est pas dans les essentiels ; un champ AU SOL (`poseSurfaces` de genre sol) y mène d'ici.
  const champAuSol = lu && !estExpert()
    && aUnChampAuSol(doc.document)
  // P99-02 — Guidé, aucun contour ni champ : l'entrée « champ au sol » est là dès l'étape 1.
  const entreeTerrain = lu && !estExpert() && !ferme && !aUnChampAuSol(doc.document)
  const solSeul = !ferme && lu && estCalepinageAuSol(doc.document)
  const ouvrirTerrain = () => {
    const suivants = new URLSearchParams(parametres)
    suivants.set(PARAM_ONGLET, 'terrain')
    setParametres(suivants, { state: { etapeChoisie: true } })
  }
  const aConfirmer = Boolean(vue && vue.aConfirmer) // ACAL1429 — un plat jamais confirmé l'est aussi
  return (
    <div className="cal-toit-pente" data-testid="cal-toit-pente-carte">
      {doc.etat === 'erreur' && (
        <AvisLectureEnEchec testId="cal-toit-conception-illisible" perimee={doc.perime}
          message="La conception n’a pas pu être lue : rien n’est enregistré." onReessayer={recharger} />
      )}
      {titre ? (
        <div className="cal-toit-pente-cadre">
          {!vue.plat && <Cadran azimut={vue.azimut ?? null} />}
          <div className="cal-toit-pente-corps">
            <div className="cal-toit-pente-tete">
              <span className="cal-toit-pente-valeur">{titre}</span>
              {aConfirmer && <span className="cal-toit-pente-tag">À confirmer</span>}
              {/* ACAL1922 — « Toit plat · confirmé » : le tag suit la valeur, jamais dans son texte. */}
              {!aConfirmer && vue.plat && <span className="cal-toit-pente-tag" data-testid="cal-toit-plat-confirme">· confirmé</span>}
            </div>
            {aConfirmer && !inconnue && (
              <p className="cal-toit-pente-texte">
                {vue.plat
                  ? "Toit plat pris par défaut, pas une mesure : confirmez-le ou vérifiez-le."
                  : "Valeur de départ, pas une mesure : à relever à la visite (fiche du prospect, champs « Inclinaison / pente (°) » et « Orientation »), puis à confirmer ici."}
              </p>
            )}
            {aConfirmer && inconnue && (
              <p className="cal-toit-pente-texte" role="status">
                Valeur de départ gardée, toujours à confirmer : elle sera vérifiée à la visite. Votre toit ne change pas.
                {' '}
                {/* R41 — « Je ne la connais pas » n'est pas à sens unique : on peut la confirmer après coup. */}
                <button type="button" className="cal-bouton-contour" data-testid="cal-toit-pente-revenir"
                  onClick={() => { setInconnue(false); setMessage(null) }}>
                  Finalement, la confirmer
                </button>
              </p>
            )}
          </div>
        </div>
      ) : (
        <p className="cal-toit-pente-texte cal-toit-pente-vide">{solSeul
          ? 'Champ au sol : pas de toit à tracer.'
          : 'Tracez d’abord le contour du toit : sa pente et sa face s’afficheront ici.'}</p>
      )}
      {aConfirmer && !inconnue && (
        <div className="cal-toit-pente-actions">
          <BoutonMarine onClick={confirmer} disabled={lectureSeule || envoi} data-testid="cal-toit-pente-confirmer">
            Confirmer
          </BoutonMarine>
          <button type="button" className="cal-bouton-contour" data-testid="cal-toit-pente-inconnue"
            onClick={() => { setInconnue(true); setMessage(null) }}>
            Je ne la connais pas
          </button>
        </div>
      )}
      {message && <p className="cal-toit-pente-message" role="status">{message}</p>}
      {/* ACAL1341 — un toit plat n'a pas de pente : sa forme change par les tuiles, jamais par ce formulaire. */}
      {!vue?.plat && (
        <details className="cal-toit-pente-modifier" onToggle={(e) => setModifier(e.currentTarget.open)}>
          <summary>Modifier la pente</summary>
          {modifier && (
            <SaisiePente calepinageId={calepinageId} documentVivant={documentVivant} lectureSeule={lectureSeule}
              zoneInitiale={zone?.id ?? ''} onEnregistre={recharger} />
          )}
        </details>
      )}
      {champAuSol && (
        <p className="cal-toit-pente-texte" data-testid="cal-toit-champ-sol">
          Champ au sol : ses dimensions se règlent dans l’onglet « Terrain ».{' '}
          <button type="button" className="cal-bouton-contour" data-testid="cal-toit-champ-sol-ouvrir" onClick={ouvrirTerrain}>
            Ouvrir l’onglet « Terrain »
          </button>
        </p>
      )}
      {entreeTerrain && (
        <p className="cal-toit-pente-texte" data-testid="cal-toit-entree-terrain">
          Pose au sol, sans toit ?{' '}
          <button type="button" className="cal-bouton-contour" data-testid="cal-toit-entree-terrain-ouvrir" onClick={ouvrirTerrain}
            disabled={Boolean(raisonFermes)} title={raisonFermes}>
            Dessiner un champ au sol
          </button>
        </p>
      )}
    </div>
  )
}

/** ACAL1827 — le cadran de la carte de pente (maquette Main) : un N, trois repères et l'aiguille tournée vers la face lue
    (azimut 0 = nord, 180 = sud). Sans azimut lu, le cadran reste nu : aucune face n'est inventée. */
function Cadran({ azimut }) {
  const connu = Number.isFinite(azimut)
  const nom = connu ? nomFace(azimut) : null
  return (
    <svg width="56" height="56" viewBox="0 0 64 64" className="cal-cadran" {...(connu
      ? { role: 'img', 'aria-label': `Face ${nom}, ${Math.round(azimut)}°` } : { 'aria-hidden': 'true' })}>
      <circle className="cal-cadran-disque" cx="32" cy="32" r="29" />
      <path className="cal-cadran-reperes" d="M32 50v5M9 32h5M50 32h5" />
      <text className="cal-cadran-n" x="32" y="25" textAnchor="middle">N</text>
      {connu && (
        <g data-aiguille="" transform={`rotate(${Math.round(azimut)} 32 32)`}>
          <path className="cal-cadran-aiguille" d="M32 32V17" />
          <path className="cal-cadran-pointe" d="M27 21l5-8 5 8z" />
        </g>
      )}
      <circle className="cal-cadran-centre" cx="32" cy="32" r="3.5" />
    </svg>
  )
}

/** Les obstacles du toit (lus dans le tableau « Objets du site » du script) ; un clic sur une ligne la
    sélectionne comme ce tableau le fait. Liste à une seule tabulation (flèches + Entrée). */
function Obstacles({ obstacles, relire, ferme = false, raison }) {
  const [actif, setActif] = useState(0)
  const [choisi, setChoisi] = useState(null)
  // ACAL1971 — « Régler » sur « Obstacles dans leur pan » arrive avec `?champ=<id de l'obstacle fautif>` : l'état est
  // AMORCÉ une fois (ligne active + choisie) et le script reçoit UNE fois le même clic que sur sa ligne du tableau
  // « Objets du site » ; le paramètre est ensuite retiré (replace : « Retour » ne le rejoue pas, un remontage non plus).
  const [parametres, setParametres] = useSearchParams()
  const visee = parametres.get(PARAM_CHAMP)
  const iVisee = visee ? obstacles.findIndex((o) => o.id === visee) : -1
  // Amorçage pendant le rendu (« ajuster l'état » de React) : une seule fois par paramètre reçu, sans effet qui pose l'état.
  const [amorce, setAmorce] = useState(null)
  if (iVisee >= 0 && amorce !== visee) {
    setAmorce(visee)
    setActif(iVisee)
    setChoisi(obstacles[iVisee].id)
  }
  useEffect(() => {
    if (iVisee < 0) return
    selectionnerObstacle(document, obstacles[iVisee])
    relire()
    setParametres((precedents) => {
      const suivants = new URLSearchParams(precedents)
      suivants.delete(PARAM_CHAMP)
      return suivants
    }, { replace: true })
  }, [iVisee, obstacles, relire, setParametres])
  const choisir = (o, i) => {
    setActif(i)
    setChoisi(o.id)
    selectionnerObstacle(document, o)
    relire()
  }
  const clavier = (e) => {
    const n = obstacles.length
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      setActif((i) => (Math.min(i, n - 1) + (e.key === 'ArrowDown' ? 1 : n - 1)) % n)
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      const i = Math.min(actif, n - 1)
      choisir(obstacles[i], i)
    }
  }
  const ajouter = (
    <button type="button" className="cal-lien-action" disabled={ferme} title={raison}
      onClick={() => { GESTES.obstacle(document); relire() }}>
      + Ajouter
    </button>
  )
  return (
    <div className="cal-toit-bloc cal-toit-bloc-obstacles" data-testid="cal-toit-obstacles">
      <SectionEtape action={ajouter} titre={obstacles.length > 0
        ? <>Obstacles{' '}<span className="cal-toit-obstacles-compte">· {obstacles.length}</span></> : 'Obstacles'}>
        {obstacles.length > 0 && (
          <ul role="listbox" aria-label="Obstacles du toit" tabIndex={0} className="cal-toit-obstacles"
            aria-activedescendant={`cal-toit-obstacle-${Math.min(actif, obstacles.length - 1)}`} onKeyDown={clavier}>
            {obstacles.map((o, i) => (
              <li key={`${o.pan}:${o.id}`} id={`cal-toit-obstacle-${i}`} role="option" aria-selected={choisi === o.id}
                data-actif={i === actif ? '1' : '0'} onClick={() => choisir(o, i)}>
                <span className="cal-toit-obstacle-pastille" aria-hidden="true" />
                <span className="cal-toit-obstacle-nom">{o.nom}</span>
                <span className="cal-toit-obstacle-cotes">{[o.cotes, o.hauteur].filter(Boolean).join(' · ')}</span>
              </li>
            ))}
          </ul>
        )}
      </SectionEtape>
    </div>
  )
}

export function Outil({ nom, libelle, presse, desactive = false, onClick, titre }) {
  return (
    <button type="button" className="cal-outil-carte" aria-label={libelle} aria-pressed={presse}
      title={titre} disabled={desactive} onClick={onClick}>
      <Icone nom={nom} taille={20} epaisseur={2} />
    </button>
  )
}

const ESSAIS_VUE_MS = [0, 1500, 4000]

/** La maquette ouvre l'étape en « Plan » : la caméra du dessus est posée à l'entrée (et reposée tant que la carte
    se charge, sauf si l'utilisateur a déjà choisi sa vue). Le segment lit ensuite la vraie caméra (`outils.vue`). */
function useVuePlanALEntree(builderApi) {
  const choisie = useRef(false)
  useEffect(() => {
    if (typeof builderApi?.appliquerVue !== 'function') return undefined
    const minuteurs = ESSAIS_VUE_MS.map((delai) => window.setTimeout(() => {
      if (!choisie.current) builderApi.appliquerVue('dessus')
    }, delai))
    return () => minuteurs.forEach((m) => window.clearTimeout(m))
  }, [builderApi])
  return choisie
}

/** La barre d'outils flottante (bas, centrée) : 4 outils | annuler · rétablir | Plan · 3D. Le 2ᵉ outil dit ce
    qu'il fait : « Tracer un contour » sans toit (le tracé au clic est actif), « Ajouter un pan » avec un toit. */
function BarreOutils({ outils, builderApi, relire, ajout, onAjout, ferme = false, raison }) {
  const [vueChoisie, setVueChoisie] = useState('plan')
  const vueToucheeRef = useVuePlanALEntree(builderApi)
  const geste = (nom) => () => { GESTES[nom](document); relire() }
  const modeLibre = !outils.obstacle && !outils.mesure
  const changerVue = (v) => {
    vueToucheeRef.current = true
    setVueChoisie(v)
    builderApi?.appliquerVue?.(v === '3d' ? 'trois-quarts' : 'dessus')
  }
  const avecToit = outils.ferme || Boolean(ajout)
  // P89-3 — en lecture seule (`ferme`, dit par `raison`), regarder, mesurer et changer de vue restent ouverts.
  return (
    <CarteFlottante role="toolbar" aria-label="Outils du plan" className="cal-barre-outils-carte"
      data-testid="cal-barre-outils-carte">
      <Outil nom="selection" libelle="Sélectionner" presse={modeLibre && outils.ferme} onClick={geste('selection')} />
      {avecToit ? (
        <Outil nom="trace" libelle="Ajouter un pan" presse={Boolean(ajout)} onClick={onAjout} desactive={ferme}
          titre={raison ?? (ajout ? 'Annuler l’ajout du pan (Échap)' : 'Ajouter un pan : tracer un nouveau contour')} />
      ) : (
        <Outil nom="trace" libelle="Tracer un contour" presse={modeLibre} onClick={geste('trace')} desactive={ferme} titre={raison} />
      )}
      <Outil nom="obstacle" libelle="Ajouter un obstacle" presse={outils.obstacle} onClick={geste('obstacle')} desactive={ferme} titre={raison} />
      <Outil nom="mesure" libelle="Mesurer" presse={outils.mesure} onClick={geste('mesure')} />
      <span className="cal-barre-outils-separateur" aria-hidden="true" />
      <Outil nom="annuler" libelle="Annuler" desactive={ferme || !outils.annuler} titre={raison} onClick={geste('annuler')} />
      <Outil nom="retablir" libelle="Rétablir" desactive={ferme || !outils.retablir} titre={raison} onClick={geste('retablir')} />
      <span className="cal-barre-outils-separateur" aria-hidden="true" />
      <Segmente libelle="Vue" grand valeur={outils.vue ?? vueChoisie} onChange={changerVue}
        options={[{ valeur: 'plan', libelle: 'Plan' }, { valeur: '3d', libelle: '3D' }]} />
    </CarteFlottante>
  )
}

function Bulle({ titre, texte }) {
  return (
    <div className="cal-toit-bulle" role="status">
      <p className="cal-toit-bulle-titre">{titre}</p>
      <p className="cal-toit-bulle-texte">{texte}</p>
    </div>
  )
}

/** La bulle « Contour tracé » (maquette Main). Un toit ouvert avec son contour fermé la porte TANT QU'AUCUN coin n'est
    déplacé (ACAL1445) : le moteur garde un déplacement dans son historique, `touche` est le premier instant où il le
    dit — et le reste, annuler jusqu'au début ne la ramène pas. Un tracé fait dans la séance la porte quelques
    secondes. Pendant l'ajout d'un pan, la bulle dit le geste suivant et comment l'annuler. */
function BulleContour({ contourFerme, ferme, historique, ajout, horsEchelle = false, refuse = false }) {
  const [vue, setVue] = useState(0)
  const [touche, setTouche] = useState(false)
  if (touche && !ferme) setTouche(false)
  else if (!touche && ferme && historique) setTouche(true)
  useEffect(() => {
    if (!contourFerme) return undefined
    const minuterie = window.setTimeout(() => setVue(contourFerme), DUREE_BULLE_MS)
    return () => window.clearTimeout(minuterie)
  }, [contourFerme])
  if (horsEchelle) return <Bulle titre="Tracé à vérifier" texte={refuse ? ALERTE_REFUS : ALERTE_ECHELLE} />
  if (ajout) return <Bulle titre="Nouveau pan" texte={astuceAjout()} />
  // Ouvert tel quel (aucun tracé de la séance) : la bulle tient jusqu'au premier coin déplacé.
  if (!contourFerme) return ferme && !touche && !historique ? <Bulle titre="Contour tracé" texte={astuceContour()} /> : null
  if (vue === contourFerme) return null
  return <Bulle titre="Contour tracé" texte={astuceContour()} />
}

/** ACAL1445 — le bloc « Soleil » (maquette Main, à droite de la barre d'outils) : le jour et l'heure du soleil que le
    constructeur utilise pour les ombres, lus sur ses champs. Un repère, pas un contrôle : l'heure se règle à l'étape
    Panneaux. Sans date ni heure lues, rien n'est affiché. */
function BlocSoleil({ soleil }) {
  if (!soleil) return null
  const quand = [jourMois(soleil.date), soleil.heure == null ? '' : `${soleil.heure} h`].filter(Boolean).join(' · ')
  if (!quand) return null
  // Le soleil sur son arc : la position vient de l'heure lue dans la plage du curseur, jamais d'une valeur de départ.
  const t = soleil.heure != null && soleil.max > soleil.min
    ? Math.min(1, Math.max(0, (soleil.heure - soleil.min) / (soleil.max - soleil.min))) : null
  const x = t == null ? null : 32 - 28 * Math.cos(Math.PI * t)
  const y = t == null ? null : 30 - 28 * Math.sin(Math.PI * t)
  return (
    <CarteFlottante role="group" aria-label={`Soleil : ${quand}`} className="cal-toit-soleil" data-testid="cal-toit-soleil"
      title="L’heure du soleil se règle à l’étape Panneaux.">
      <svg width="64" height="34" viewBox="0 0 64 34" aria-hidden="true">
        <path className="cal-soleil-arc" d="M4 30a28 28 0 0156 0" />
        {t != null && <path className="cal-soleil-trajet" d={`M4 30A28 28 0 0 1 ${x.toFixed(1)} ${y.toFixed(1)}`} />}
        {t != null && <circle className="cal-soleil-astre" cx={x.toFixed(1)} cy={y.toFixed(1)} r="6" />}
        <path className="cal-soleil-sol" d="M2 30h60" />
      </svg>
      <span className="cal-toit-soleil-texte">
        <span>Soleil</span>
        <span>{quand}</span>
      </span>
    </CarteFlottante>
  )
}

/** « Ajouter un pan » et son annulation (re-clic ou Échap) : la zone vide ouverte est retirée, le pan d'avant
    redevient actif. Pendant l'ajout, la puce (table des pans) et les cotes gardent le toit d'avant. */
function useAjoutPan(etat, relire) {
  const [ajout, setAjout] = useState(null)
  // L'ajout est fini dès que sa zone a un contour (ou n'existe plus) : lu à chaque relecture de l'état.
  const actif = ajout && !ajoutTermine(document, ajout) ? ajout : null
  const enCours = useRef(null)
  useEffect(() => { enCours.current = actif }, [actif])
  const annuler = useCallback(() => {
    if (enCours.current) annulerAjoutPan(document, enCours.current)
    enCours.current = null
    setAjout(null)
    relire()
  }, [relire])
  const basculer = () => {
    if (actif) { annuler(); return }
    const lance = commencerAjoutPan(document)
    if (lance) {
      enCours.current = { ...lance, cotes: etat.cotes }
      setAjout(enCours.current)
    }
    relire()
  }
  useEffect(() => {
    if (!actif) return undefined
    const surTouche = (e) => { if (e.key === 'Escape') annuler() }
    document.addEventListener('keydown', surTouche)
    return () => document.removeEventListener('keydown', surTouche)
  }, [actif, annuler])
  return [actif, basculer]
}

/** Lot 70 — la valeur de la puce tant que la taille n'est pas CONNUE (lecture en vol, relecture, premier calcul de la
    conception en file) : jamais un chiffre provisoire, jamais le chiffre d'avant. */
export const BESOIN_EN_CALCUL = 'calcul…'

/** Le « Besoin d'après la facture » de la puce : UN seul chiffre, celui que sert `GET cible-factures/`
    (`cible_factures.kwc`, la conception COURANTE du lead). En chargement ou en calcul, « calcul… » ; en échec, le
    bouton qui dit ce qui n'a pas été lu (`motifEchec`) ; lu, le chiffre servi (ou rien : pas de facture). Lot 70 : la
    conception relue n'est plus celle de l'ouverture (recalculée après un enregistrement, `pose_enregistree`) ⇒ le
    chiffre le dit, pour qu'un second chiffre ne passe jamais pour le même calcul. */
function besoinAffiche(facture) {
  if (facture.etat === 'echec') {
    return (
      <button type="button" className="cal-toit-reessayer" onClick={facture.reessayer} data-zone="besoin-echec">
        {`${facture.motifEchec || 'Lecture impossible'} — réessayer`}
      </button>
    )
  }
  if (facture.etat !== 'ok' || facture.tailleInconnue || facture.calculEnCours) return BESOIN_EN_CALCUL
  const texte = texteBesoin(facture.cible)
  if (!texte || !facture.recalculee) return texte
  const raison = facture.recalculee.raison
  return (
    <span data-zone="besoin-recalcule" title={raison ? `Conception recalculée : ${raison}` : 'Conception recalculée'}>
      <ValeurUnite texte={texte} />{' · recalculé'}
    </span>
  )
}

function ResumeCarte({ surface, pans, besoin }) {
  if (!surface) return null
  const refus = separerRaison('Surface du toit', surface) // T109-1
  const blocs = [
    ['Surface du toit', refus?.court ?? surface],
    pans ? ['Pans', String(pans)] : null,
    besoin ? ['Besoin d\'après la facture', besoin] : null,
  ].filter(Boolean)
  return (
    <CarteFlottante className="cal-sur-carte-resume" data-testid="cal-sur-carte-resume" data-raison={refus ? '1' : undefined}>
      {blocs.map(([libelle, valeur], i) => (
        <div key={libelle} className="cal-sur-carte-resume-bloc">
          {i > 0 && <span className="cal-sur-carte-resume-filet" aria-hidden="true" />}
          <Indicateur libelle={libelle} valeur={typeof valeur === 'string' ? <ValeurUnite texte={valeur} /> : valeur} />
        </div>
      ))}
      {refus && <p className="cal-raison-valeur">{refus.raison}</p>}
    </CarteFlottante>
  )
}

export default function EtapeToit({
  calepinageId, builderApi = null, documentVivant = null, lectureSeule = false, enregistreLe = null, contexte: servi = null, contexteEnCours = false,
  action = null, outilsFermes = false,
}) {
  const raisonFermes = outilsFermes ? raisonLectureSeule(servi) : undefined
  const [etat, relire] = useEtatToit()
  const doc = useDocumentCalepinage(calepinageId) // une seule lecture : la carte de pente et le repli du formulaire de toit
  // La taille des factures : l'accesseur PARTAGÉ avec l'étape Panneaux (trois états ; le design-context de
  // l'atelier, `ecranProps.contexte`, prime — relu ici seulement sans lui, REP-995).
  const facture = useCibleFactures(calepinageId, servi, { attendre: contexteEnCours })
  const [ajout, basculerAjout] = useAjoutPan(etat, relire)
  // ACAL1410 — tant qu'aucun contour n'est fermé, le champ d'adresse (#rp9-search) flotte au-dessus de la carte en Guidé
  // (la règle de 50-coque-atelier.css lit cet attribut de la coque) ; il disparaît dès qu'un toit est tracé.
  const sansToit = !etat.outils.ferme
  useEffect(() => {
    const coque = document.querySelector('.cal-coque')
    if (!coque || !sansToit) return undefined
    coque.dataset.sansToit = '1'
    return () => { delete coque.dataset.sansToit }
  }, [sansToit])
  // ACAL1945 — à l'étape Toit du Guidé, la carte ne montre aucun panneau posé (maquette Main) : le drapeau lu par le moteur
  // (`layoutEditor.ts::poseMasquee`) vit tant que l'étape est montée ; à la sortie il tombe et le moteur re-rend la pose.
  useEffect(() => {
    const coque = document.querySelector('.cal-coque')
    if (!coque || coque.dataset.expert === '1') return undefined
    coque.dataset.poseMasquee = '1'
    document.dispatchEvent(new CustomEvent('cal:pose-etape'))
    return () => { delete coque.dataset.poseMasquee; document.dispatchEvent(new CustomEvent('cal:pose-etape')) }
  }, [])
  // T4-X7-018 — un tracé signalé « à la mauvaise échelle » : la phrase du script qui le contredit (« Surface trop petite pour une
  // rangée ») est masquée (`data-contredit`, 50-coque-atelier.css), aucune surface absurde n'est imprimée (puce de la carte) et
  // l'action suivante est désactivée avec son motif — jamais un chiffre inventé à la place.
  const horsEchelle = etat.horsEchelle
  useEffect(() => {
    if (!horsEchelle) return undefined
    const statut = document.getElementById('rp9-status')
    statut?.setAttribute('data-contredit', '1')
    return () => statut?.removeAttribute('data-contredit')
  }, [horsEchelle])
  // Lot 70 — aucun pan (forme choisie sans « Créer le toit », rien tracé) : l'action suivante est désactivée, le motif DIT à côté.
  const repliToit = !ajout && etat.cotes.mode === 'creer' && (doc.etat === 'ok' || doc.perime) && aUnChampAuSol(doc.document)
  const creation = (
    <>
      <div className="cal-toit-bloc cal-toit-bloc-forme">
        <SectionEtape titre="Forme" />
      </div>
      <Dimensions cotes={ajout || outilsFermes ? { ...(ajout ?? etat).cotes, desactive: true } : etat.cotes} relire={relire} pans={etat.pans} raison={raisonFermes} />
    </>
  )
  const motifPied = horsEchelle ? MOTIF_ECHELLE : (etat.sansToit ? MOTIF_SANS_TOIT : null)
  return (
    <div className="cal-etape-toit">
      {/* Lot 73 (sol-guide-2) — un champ AU SOL sans toit : « Créer le toit » n'est plus le geste principal (une commerciale le
          validait par-dessus le champ) ; le formulaire reste monté, replié, le geste reste possible. */}
      {repliToit ? (
        <details className="cal-toit-pente-modifier" data-testid="cal-toit-creer-replie">
          <summary>Ce calepinage est un champ au sol. Ajouter aussi un toit ?</summary>
          {creation}
        </details>
      ) : creation}
      <div className="cal-toit-bloc cal-toit-bloc-pente">
        <SectionEtape titre={!etat.outils.ferme && (doc.etat === 'ok' || doc.perime) && estCalepinageAuSol(doc.document) ? 'Champ au sol' : 'Pente et orientation'}>
          <CartePente calepinageId={calepinageId} builderApi={builderApi} documentVivant={documentVivant}
            lectureSeule={lectureSeule} raisonFermes={raisonFermes} enregistreLe={enregistreLe} pente={etat.pente} ferme={etat.outils.ferme && !horsEchelle} doc={doc} />
        </SectionEtape>
      </div>
      <Obstacles obstacles={etat.obstacles} relire={relire} ferme={outilsFermes} raison={raisonFermes} />
      {motifPied && action && (
        <PiedEtape>
          <BoutonOr plein fleche disabled title={motifPied} aria-describedby="cal-toit-motif-pied" data-testid="cal-action-etape-suivante">
            {action.libelle}
          </BoutonOr>
          <span id="cal-toit-motif-pied" className={horsEchelle ? 'sr-only' : 'cal-pan-note'} data-zone="motif-pied">{motifPied}</span>
        </PiedEtape>
      )}
      <SurCarte>
        {!horsEchelle && <ResumeCarte surface={etat.surface} pans={etat.pans} besoin={estAtelierPompage(servi) ? null : besoinAffiche(facture)} />}
        <BulleContour contourFerme={etat.contourFerme} ferme={etat.outils.ferme} historique={etat.outils.annuler} ajout={ajout} horsEchelle={etat.horsEchelle} refuse={etat.traceRefuse} />
        <BarreOutils outils={etat.outils} builderApi={builderApi} relire={relire} ajout={ajout} onAjout={basculerAjout} ferme={outilsFermes} raison={raisonFermes} />
        <BlocSoleil soleil={etat.soleil} />
      </SurCarte>
    </div>
  )
}
