import { Suspense, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import calepinageApi from '../../../../api/calepinageApi'
import { ecouterMateriel } from '../../../../api/calepinageMateriel'
import { ErrorBoundary, SkeletonCard, SkeletonText } from '../../../../ui'
import BarreEnregistrement from '../BarreEnregistrement'
import {
  abonnerIssuesDevis, cleIssueDevis, estAtelierPompage, formaterMomentCalcul, lireIssueDevis,
} from '../contexteAtelier'
import { ecouterResultat, publierPoseModifiee, publierResultat } from '../simulationFraiche' // T4-X9-004 — un seul résultat relu, partagé
import { useModeExpertParAdresse } from '../modeExpert'
import { PARAM_ONGLET, resoudreOnglet } from '../onglets'
import { useCarteSoleilALEntree } from '../carteSoleilALEntree' // ACAL1984 — l'ensoleillement à l'entrée de Panneaux, aussi en Expert
import { usePlanALEntreeDEtape } from './usePlanALEntreeDEtape' // T4-X5-017 — cadrage sorti tel quel (partagé avec le plein écran)
import {
  CADRES, ETAPES, ecranCoque, etapeDeOnglet, memoriserEtape, ongletDansLaFeuille, premierOngletEtape, totalARegler, useParcours,
  noterEtapeAvantRestauration, lireEtapeAvantRestauration, oublierEtapeAvantRestauration,
  vueParcours,
} from '../parcoursGuide'
import {
  DELAIS_RELECTURE_MS, PLAFOND_RECALCUL_MS, suiteDeRelectures, useAReglerPret, useEtatLecturePret, useLecturePretInitiale,
} from '../../commun/lecturePretAEnvoyer'
import { ContexteDevisSigne } from '../../commun/devisSigne'
import { useRefusPublie } from '../../production/refusPublie'
import BandeauArchive from './BandeauArchive'
import BandeauDevisLie from './BandeauDevisLie'
import { mentionSimulation } from '../../production/chiffresServis'
import { BandeauAlertes } from './BandeauxCoque'
import { LienDevisAgricole } from '../../commun/OutilPosePompage'
import BarreProjet from './BarreProjet'
import { MOTIF_SANS_PANNEAU, refusConnuDuDetail } from '../../refusDevis'
import { usePoseVivante } from './etapes/panneaux/constructeur'
import { documentServiVide, estObjet, useCalepinageAuSol, useDocumentADeQuoiPoser, useToitDansOutil } from './etapes/EtapeToit.helpers'
import { ecartDePanneaux, sousTitrePose } from './projet'
import { amenerDansLaVue, attendreElement } from '../ouvrirChamp'
import { ID_QUESTION_MATERIEL, usePanneauxDuDevis } from '../../commun/ecartsDevis' // lot 90 (B69)
import { ContexteCoque, ContextePresentation } from './contexteCoque'
import PanneauEtape from './PanneauEtape'
import { BoutonOr } from './primitives'
import RailEtapes from './RailEtapes'
import { useToastsHorsDuBouton } from './toastsAtelier'
import { raisonLectureSeule } from '../../conflitEcriture'

/* ============================================================================
   COQUE (maquettes 22/11) — L'ATELIER PLEIN ÉCRAN DU MODULE CALEPINAGE.
   ----------------------------------------------------------------------------
   Bandeau du projet en haut ; rail des étapes à gauche ; au centre la carte
   (`#rp9-studio-scene`) OU l'écran d'une étape « pleine » ; à droite le panneau
   d'étape (`#rp9-studio-inspecteur`). Route sans la mise en page de l'ERP
   (`plein: true`, `WithAtelier`). Le mode lead (CRM) n'y passe jamais.

   L'ÉTAPE EST DANS L'URL (`?onglet=`), lue par la MÊME fonction que le rail
   d'onglets (`vueParcours`) : aucun second état. Le niveau expert et le parcours
   sont tenus ICI et descendent au rail d'onglets (`AtelierPanneaux` › `Rail`).

   RIEN N'EST DÉMONTÉ : la carte et les groupes du constructeur (`groupes`) sont
   montés pour toute la session ; une étape ne fait que les masquer (`hidden`).
   Quand la carte réapparaît, la coque émet `resize` (la carte suit aussi sa
   boîte par ResizeObserver — MapLibre 6) pour qu'elle se redessine.

   Guidé : l'écran de l'étape (`ECRANS_ETAPE`, champs `cadre` / `titre`) ; Expert
   et « Avancé » : l'ancien inspecteur entier (`avance`), rail d'onglets compris.

   TABLETTE (640 à 1 279 px, maquette v2 Tablette, ACAL1835) : la coque flottante du bureau,
   panneau d'étape à DROITE (344 px), rail replié en pictogrammes. TÉLÉPHONE (< 640 px) : le
   panneau d'étape devient le TIROIR du bas (`tiroir`, poignée pour l'agrandir), le rail une
   barre du bas. Mise en page : 56-coque-responsive.css.

   PRÉSENTATION (« Montrer au client », `ContextePresentation` posé par client/VueClient) :
   le MÊME atelier, sa carte 3D seule visible ; bandeau, rail, panneau et calques d'étape
   sont MASQUÉS (`hidden`, jamais démontés : les contrôles du constructeur restent là, le
   soleil leur est renvoyé) ; l'habillage client (`presentation.rendu`) est rendu autour.
   ========================================================================== */

// ACAL1835 — le tiroir du bas est celui du TÉLÉPHONE seul : la tablette garde le panneau flottant à droite.
const REQUETE_TIROIR = '(max-width: 639px)'

/** Vrai quand la largeur range le panneau d'étape en tiroir du bas (même seuil que la feuille 56). */
function useTiroir() {
  const lire = () => (typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? !!window.matchMedia(REQUETE_TIROIR)?.matches : false)
  const [tiroir, setTiroir] = useState(lire)
  useEffect(() => {
    const mq = typeof window.matchMedia === 'function' ? window.matchMedia(REQUETE_TIROIR) : null
    if (!mq?.addEventListener) return undefined
    const suivre = () => setTiroir(!!mq.matches)
    mq.addEventListener('change', suivre)
    return () => mq.removeEventListener('change', suivre)
  }, [])
  return tiroir
}

const TOTAL = ETAPES.length

/** Lot 69 (toit-vide) — le refus d'ouvrir une étape après le Toit quand aucun toit n'est tracé : ce qui manque, et où. */
export const REFUS_SANS_TOIT = 'Tracez d’abord le toit ou la surface de pose : à l’étape Toit, saisissez les dimensions puis '
  + 'cliquez sur « Créer le toit » (ou ajoutez un pan). Les panneaux se posent ensuite.'

// H7 — la feuille « Avancé » ne reste jamais par-dessus ce qu'elle n'a pas ouvert. Elle se referme : sur Échap, sur un
// changement d'adresse (lien ou onglet suivi depuis elle — CAL221 : « Comparer les variantes » laissait la feuille sur
// « Retenir »), sur un clic hors d'elle, et quand un geste fait DEPUIS elle ouvre un autre dialogue (posé hors d'elle).
const GARDE_FEUILLE = '.cal-coque-avance, [data-testid="cal-rail-avance"], [role="dialog"], [role="alertdialog"], '
  + '[role="listbox"], [role="menu"], [data-radix-popper-content-wrapper], [data-sonner-toaster]'
const AUTRE_DIALOGUE = '[role="dialog"]:not(.cal-coque-avance), [role="alertdialog"], [aria-modal="true"]'
// Une liste de choix ouverte DEPUIS la feuille (lead, client) flotte hors d'elle, en `role="dialog"` : elle en fait partie.
const LISTE_FLOTTANTE = '[data-radix-popper-content-wrapper]'
const ESSAIS_DIALOGUE_MS = [50, 400, 1500]

function useFermetureFeuille(feuille, fermer, cleLieu) {
  const fermerRef = useRef(fermer)
  useEffect(() => { fermerRef.current = fermer })
  // L'adresse au moment où la feuille s'ouvre : tenue à jour tant qu'elle est fermée (aucun état posé au montage).
  const lieuOuvert = useRef(cleLieu)
  useEffect(() => {
    if (feuille && lieuOuvert.current !== cleLieu) fermerRef.current()
  }, [feuille, cleLieu])
  useEffect(() => { if (!feuille) lieuOuvert.current = cleLieu })
  useEffect(() => {
    if (!feuille) return undefined
    // ACAL1253 — un popover Radix (liste « Lead de la copie », bulle « ? ») porte le rôle `dialog` sans être un autre
    // dialogue : ancré dans la feuille, la refermer le détachait de son champ et la duplication ne se confirmait plus.
    const dialoguesHors = () => [...document.querySelectorAll(AUTRE_DIALOGUE)]
      .filter((d) => !d.closest(`.cal-coque-avance, ${LISTE_FLOTTANTE}`)).length
    const minuteurs = []
    const echap = (e) => { if (e.key === 'Escape' && !e.target?.closest?.(LISTE_FLOTTANTE)) fermerRef.current() }
    const dehors = (e) => { if (!e.target?.closest?.(GARDE_FEUILLE)) fermerRef.current() }
    const dedans = (e) => {
      if (!e.target?.closest?.('.cal-coque-avance')) return
      const avant = dialoguesHors()
      ESSAIS_DIALOGUE_MS.forEach((ms) => minuteurs.push(window.setTimeout(() => {
        if (dialoguesHors() > avant) fermerRef.current()
      }, ms)))
    }
    window.addEventListener('keydown', echap)
    document.addEventListener('pointerdown', dehors, true)
    document.addEventListener('click', dedans, true)
    return () => {
      window.removeEventListener('keydown', echap)
      document.removeEventListener('pointerdown', dehors, true)
      document.removeEventListener('click', dedans, true)
      minuteurs.forEach((m) => window.clearTimeout(m))
    }
  }, [feuille])
}

// R104-3 — le verdict vient de `chiffresServis.js` (la nature servie), le même que l'étape Résultats ; ici, l'heure en plus.
const etatSimulation = (data) => (data?.calcule_le && mentionSimulation(data)
  ? `${mentionSimulation(data)} · ${formaterMomentCalcul(data.calcule_le)}` : null)

/** Le résultat SERVI (`resultat/`) à toute étape : « Simulation à jour · HH:MM » à
    Résultats, et la ligne « N panneaux · x kWc (· onduleur) » du bandeau (maquettes). `null` tant qu'il n'est pas lu. */
function useResultatServi(calepinageId, actif, relecture) {
  const [data, setData] = useState(null)
  // N22 — l'enregistrement après lequel la lecture tenue a été faite : tant qu'il n'est pas le dernier, elle ne dit pas « à jour ».
  const [lueA, setLueA] = useState(relecture)
  const relectureCourante = useRef(relecture)
  useEffect(() => {
    if (!actif || !calepinageId) return undefined
    let vivant = true
    relectureCourante.current = relecture
    Promise.resolve()
      .then(() => calepinageApi.calepinages.resultat(calepinageId))
      .then((rep) => {
        if (!vivant) return
        setData(rep?.data ?? null)
        setLueA(relecture)
        // T4-X9-004 (rejeu R5B, 26/11) — relu à CHAQUE enregistrement : publié aux autres lecteurs du même résultat
        // (bandeau de provenance de l'Expert, résumé « Avancé »), qui gardaient sinon la lecture de l'ouverture — la
        // taille de pose d'avant (« Moteur du devis sur cette pose » à côté d'une pose de 5,68 kWc enregistrée).
        if (rep?.data) publierResultat(calepinageId, rep.data)
      })
      .catch(() => { if (vivant) setData(null) })
    return () => { vivant = false }
  }, [calepinageId, actif, relecture])
  // ACAL1653 (revue) — la fin d'une simulation, publiée par l'étape Résultats, remplace la lecture tenue ici : le bandeau
  // (`etatPropre`) dit « Simulation à jour · HH:MM » du calcul qui vient de finir, sans recharger, et jamais celui d'avant.
  useEffect(() => (actif ? ecouterResultat(calepinageId, (resultat) => { if (resultat) { setData(resultat); setLueA(relectureCourante.current) } }) : undefined),
    [calepinageId, actif])
  // Lot 67 — tant que le serveur dit la conception EN RECALCUL (`conception.en_recalcul`), le résultat est relu de lui-même
  // (mêmes délais que le lot 58, jamais plus de 90 s) et publié : l'en-tête passe au nouvel onduleur sans autre geste. Une
  // réponse arrivée après l'arrêt de la suite (démontage, nouvelle lecture sans recalcul) n'est jamais publiée.
  const enRecalcul = actif && data?.conception?.en_recalcul === true
  useEffect(() => {
    if (!enRecalcul || !calepinageId) return undefined
    let vivant = true
    const delai = (k) => DELAIS_RELECTURE_MS[Math.min(k, DELAIS_RELECTURE_MS.length - 1)]
    const arreter = suiteDeRelectures({
      immediat: false,
      delai,
      relire: () => calepinageApi.calepinages.resultat(calepinageId).then((rep) => {
        if (vivant && rep?.data) publierResultat(calepinageId, rep.data)
      }),
      continuer: (k, total) => total + delai(k + 1) <= PLAFOND_RECALCUL_MS,
    })
    return () => { vivant = false; arreter() }
  }, [calepinageId, enRecalcul])
  return [actif ? data : null, lueA === relecture]
}

/** ACAL2177 — la plus récente des deux heures SERVIES (`null` ignorée) : jamais l'horloge du navigateur. */
const plusRecente = (a, b) => (b && (!a || Date.parse(b) > Date.parse(a)) ? b : a ?? null)

/** Le détail servi : l'heure de la dernière version (`versions.derniere_le`) et celle de l'en-tête (`enteteLe`, qui
    compte aussi `saisie_electrique_le`), relu après chaque saisie électrique. T4-B4-009 : le
    bandeau ne lit plus le nom du lead ici (il remplaçait le nom du calepinage APRÈS le chargement, puis à chaque
    relecture) — un seul nom, celui du calepinage. */
function useDetailServi(calepinageId, relecture, sceneModifiee = false) {
  const [detail, setDetail] = useState({ le: null, enteteLe: null, panneaux: null, refusDevis: null, lu: false, relecture: undefined })
  // ACAL2177 — une saisie électrique (publiée par le client d'API) ne crée aucune version : le détail est relu, sans
  // effacer la lecture tenue (`relecture` inchangée).
  const [saisies, setSaisies] = useState(0)
  useEffect(() => ecouterMateriel(calepinageId, () => setSaisies((n) => n + 1)), [calepinageId])
  // Lot 41 — la lecture servie APRÈS laquelle la scène a été modifiée (« état d'après une lecture », posé au rendu) :
  // tant que la scène n'a pas bougé depuis la dernière lecture, cette lecture reste l'état connu.
  const [modifieeApres, setModifieeApres] = useState(false) // `false` : jamais modifiée (une relecture vaut une chaîne ou null)
  if (sceneModifiee && detail.lu && modifieeApres !== detail.relecture) setModifieeApres(detail.relecture)
  useEffect(() => {
    if (!calepinageId) return undefined
    let vivant = true
    Promise.resolve()
      .then(() => calepinageApi.calepinages.get(calepinageId))
      .then((rep) => {
        const n = rep?.data?.layout_nb_panneaux
        if (vivant) {
          const le = rep?.data?.versions?.derniere_le ?? null
          setDetail({ le, enteteLe: plusRecente(le, rep?.data?.saisie_electrique_le), panneaux: Number.isInteger(n) ? n : null,
            refusDevis: refusConnuDuDetail(rep?.data), lu: Boolean(rep?.data), relecture })
        }
      })
      .catch(() => {
        if (!vivant) return
        // Une relecture de saisie qui échoue garde la lecture déjà tenue de ce même enregistrement.
        setDetail((p) => (p.lu && p.relecture === relecture ? p
          : { le: null, enteteLe: null, panneaux: null, refusDevis: null, lu: false, echec: true, relecture }))
      })
    return () => { vivant = false }
  }, [calepinageId, relecture, saisies])
  // T4-U4-015 — l'heure lue AVANT le dernier enregistrement n'est jamais servie pour lui (aucun « 16:10 » le temps
  // que la relecture revienne) : `null` jusqu'à la relecture qui suit cet enregistrement.
  // Lot 23 / O-1 — `lu` : le serveur a relu le document APRÈS cet enregistrement ; `panneaux` : le compte de ce document
  // (`layout_nb_panneaux`, la même règle que `totalPose`), `null` quand il n'est pas servi.
  const courant = detail.relecture === relecture
  // Lot 41 — une relecture d'un document que personne n'a modifié depuis la dernière lecture (celle qui suit « Générer le
  // devis », un renvoi à l'identique) : la barre garde son dernier état connu (« ✓ Enregistré » et son heure) le temps
  // qu'elle revienne, au lieu de reproposer « Enregistrer le calepinage ». Une scène modifiée puis enregistrée attend, elle,
  // la relecture (T4-U4-015, lot 23 / O-1).
  const garde = !courant && detail.lu && !sceneModifiee && modifieeApres !== detail.relecture
  if (garde) return { le: detail.le, enteteLe: detail.enteteLe, panneaux: detail.panneaux, refusDevis: detail.refusDevis, lu: true, echec: false }
  return { le: courant ? detail.le : null, enteteLe: courant ? detail.enteteLe : null, panneaux: courant ? detail.panneaux : null,
    refusDevis: courant ? detail.refusDevis : null, lu: courant && detail.lu, echec: courant && detail.echec === true }
}

/** Le vrai bouton de devis du bloc, quand il est monté et à l'écran (hors `hidden`). */
function boutonDevisVisible() {
  const bouton = document.querySelector('[data-testid="cal-generer-devis"], [data-testid="cal-resynchroniser-devis"]')
  return bouton && !bouton.closest('[hidden]') ? bouton : null
}

/** Lot 69 (v2-reserves) — la durée MAX pendant laquelle un clic du haut attend la fin de la lecture de la fiche : au-delà, le
    clic en attente est abandonné (jamais un « Générer le devis » parti seul bien plus tard, sans que rien ait dit qu'il attendait). */
export const ATTENTE_LECTURE_MAX_MS = 30000
/** Q1 — ce que dit le bandeau quand un clic du haut n'a rien lancé et que l'étape n'en donne pas la raison. */
const MOTIF_DEVIS_PAS_PARTI = 'Le devis n’est pas parti : le bouton de l’étape Documents n’est pas encore disponible. Réessayez.'
const MOTIF_BOUTON_ABSENT = 'Le devis n’est pas parti : l’étape Documents ne le propose pas pour ce calepinage.'

/** ACAL2078 — le bouton du haut, cliqué hors de l'étape Documents : on attend que le vrai bouton y soit monté et ACTIF, puis on le
    clique UNE fois (même route que le bloc). `etat.minuterie` garde un seul lancement en attente ; s'il reste désactivé ou absent, on
    l'amène à l'écran et le bandeau ANNONCE pourquoi rien n'est parti (Q1 : le focus d'un bouton désactivé ne faisait rien). Lot 69 — pendant la lecture de la fiche (`data-lecture`), l'attente
    est BORNÉE (`ATTENTE_LECTURE_MAX_MS`), s'arrête dès que la lecture échoue (`etat.echec`) et se DIT (`etat.signaler(true)`). */
function cliquerBoutonDevisQuandPret(etat, essais = 30, debut = Date.now()) {
  const bouton = boutonDevisVisible()
  if (bouton && !bouton.disabled) { etat.minuterie = null; etat.signaler?.(false); bouton.click(); return }
  const enLecture = bouton?.dataset.lecture === 'oui'
  const abandon = enLecture && (etat.echec === true || Date.now() - debut >= ATTENTE_LECTURE_MAX_MS)
  // Q1 — une raison dite et stable (une demi-seconde après l'arrivée du bouton) ne s'attend pas trois secondes.
  const motif = bouton?.dataset.motif
  if (!abandon && !(motif && Date.now() - debut >= 500) && (essais > 0 || enLecture)) {
    etat.signaler?.(enLecture)
    etat.minuterie = window.setTimeout(() => cliquerBoutonDevisQuandPret(etat, essais - 1, debut), 100)
    return
  }
  etat.minuterie = null
  etat.signaler?.(false)
  bouton?.scrollIntoView?.({ block: 'center' })
  etat.annoncer?.(motif || (bouton ? MOTIF_DEVIS_PAS_PARTI : MOTIF_BOUTON_ABSENT))
}

/* ACAL1292 — les réglages de tracé (puces du constructeur, masquées en Guidé) : chaque bouton CLIQUE le contrôle d'origine et en
   relit l'état ; aucun second état. « Nord vrai » = l'orientation de la grille remise sur le nord (`#rp9-grille-axe`, valeur vide). */
const TRACE = [['rp9-snap-angle', 'Angles droits'], ['rp9-snap-zones', 'Aimanter aux pans'], ['rp9-grille-chip', 'Grille'], ['rp9-grille-axe', 'Nord vrai']]
function RangeeTrace() {
  const [, relire] = useState(0)
  const el = (id) => document.getElementById(id)
  const actif = (id) => (id === 'rp9-grille-axe' ? el(id).value === '' : el(id).getAttribute('aria-pressed') === 'true')
  const basculer = (id) => {
    if (id === 'rp9-grille-axe') { el(id).value = ''; el(id).dispatchEvent(new Event('change', { bubbles: true })) } else el(id).click()
    relire((n) => n + 1)
  }
  return (
    <div className="cal-segmente" role="group" aria-label="Tracé">
      {TRACE.filter(([id]) => el(id)).map(([id, nom]) => (
        <button key={id} type="button" aria-pressed={actif(id)} onClick={() => basculer(id)}>{nom}</button>
      ))}
    </div>
  )
}

/** Lot 73 (A) — un contour servi que l'outil hydrate en pan : `geometrie.outline` (celui du layout, ou le contour du client
    quand le layout ne décrit aucun toit) ou l'`outline` de tête d'un document v1. Un contour vide (`[]`) n'en est pas un. */
const contourNonVide = (v) => Array.isArray(v) && v.length > 0
const contourServi = (geo) => contourNonVide(geo?.outline) || contourNonVide(geo?.roof_layout?.outline)

/** ACAL2035 (rejeu 24) — « Réviser le devis » ouvre l'atelier du brouillon : la coque le DIT, avec le lien
    (`state.versionCreee`, posé par la révision). Le devis envoyé, lui, n'est pas touché par la révision. */
function VersionCreee({ creee }) {
  if (creee?.id == null) return null
  const version = Number.isInteger(creee.version) ? creee.version : 2
  return (
    <p role="status" data-zone="version-creee">
      {`Version ${version} créée (brouillon `}
      <Link to={`/ventes/devis/${creee.id}`}>{creee.reference || 'voir le devis'}</Link>
      {'). Le devis envoyé n’a pas changé.'}
    </p>
  )
}

/* P89-3 — en lecture seule, les contrôles du constructeur qui MODIFIENT le toit sont inertes (ni clic, ni clavier) ; mesurer et
   régler le soleil restent ouverts : regarder n'écrit rien. Le DOM appartient au script : seul l'attribut `inert` est posé. */
const OUTILS_DESSIN = ['#rp9-clear', '#rp9-add-area', '#rp9-parcelle', '#rp9-parcelle-clear', '#rp9-formes-toit', '#rp9-toit-cotes',
  '#rp9-config > *'].join(', ')
const OUTILS_LECTURE = '[data-mesure-kind], #rp9-mesure-list, #rp9-mesure-note, #rp9-sun-controls'
function useOutilsDessinInertes(ferme, raison) {
  const groupe = useRef(null)
  useEffect(() => {
    if (!ferme) return undefined
    const outils = [...(groupe.current?.querySelectorAll(OUTILS_DESSIN) ?? [])]
      .filter((el) => !el.matches(OUTILS_LECTURE) && !el.querySelector(OUTILS_LECTURE))
    // Un élément `inert` ne reçoit plus le survol : la raison se pose sur son parent.
    outils.forEach((el) => { el.setAttribute('inert', ''); el.parentElement?.setAttribute('title', raison) })
    return () => outils.forEach((el) => { el.removeAttribute('inert'); el.parentElement?.removeAttribute('title') })
  }, [ferme, raison])
  return groupe
}

export default function CoqueAtelier({
  calepinageId, retour, titre, sousTitre, enregistrement = null, libelleDevis, devisPossible = true, devisAJour = null,
  devisFige = null,
  carte, statut = null, groupes = {}, alertes = null, avance: contenuAvance = null,
  ecranProps = {}, enregistreLe = null, onEtape = null, onReviser = null, renderAtelierPanneaux = null,
}) {
  const presentation = useContext(ContextePresentation)
  const groupeToit = useOutilsDessinInertes(ecranProps.outilsFermes === true, raisonLectureSeule(ecranProps.contexte))
  useToastsHorsDuBouton() // ACAL2001 : les messages ne se posent plus sur le bouton d'étape
  const tiroir = useTiroir() && !presentation
  const [deplie, setDeplie] = useState(false)
  const [replie, setReplie] = useState(false) // ACAL2093 — panneau flottant replié par sa poignée (tablette)
  const [parametres, setParametres] = useSearchParams()
  const [expert, basculerExpert] = useModeExpertParAdresse()
  const parcours = useParcours(calepinageId, enregistreLe) // T4-U1-023 — relu à chaque enregistrement
  // ACAL2143 (lot 51) — au téléphone, le rail ne montre plus ses « N à régler » (pictogrammes seuls) et l'alerte vit dans le
  // tiroir fermé : la poignée du tiroir porte le TOTAL du rail, par son calcul (`totalARegler`, celui de BoutonDevis). Compte en
  // relecture : aucun nombre (le rail dit « lecture… »).
  const lecturePret = useAReglerPret(calepinageId)
  const refusPublie = useRefusPublie(calepinageId)
  const chargementPret = useLecturePretInitiale(calepinageId)
  const devisSigne = ecranProps.contexte?.calepinage?.devis_lie?.statut === 'accepte' // P95-03
  const aReglerTiroir = useEtatLecturePret(calepinageId) || devisSigne ? 0
    : totalARegler({ pret: lecturePret, refus: refusPublie, manque: parcours.manque, chargement: chargementPret })
  const cleActive = resoudreOnglet(parametres.get(PARAM_ONGLET))?.cle ?? null
  const { cleEtape } = vueParcours(cleActive, parcours.etats, expert, parcours.memorisee)
  const ecran = ecranCoque(cleActive, resoudreOnglet(cleActive), parcours.etats, expert, parcours.memorisee)
  // J1 — présentation : la carte, toujours (la 3D est la scène du client, quelle que soit l'étape du parcours).
  const cadre = expert || presentation ? CADRES.CARTE : (ecran?.cadre ?? CADRES.CARTE)
  // « Avancé » (guidé) : une FEUILLE à part, posée par-dessus l'écran (l'écran guidé reste intact dessous) ;
  // Expert : l'ancienne disposition entière (contrôles du constructeur, rangées sous la carte, recherche).
  const [avanceOuvert, setAvanceOuvert] = useState(false)
  const avance = expert || avanceOuvert
  // T4-X8-006 — au téléphone, la feuille s'ouvre AUSSI en Expert (sous 640 px, l'inspecteur n'a que le tiroir du bas).
  const feuille = avanceOuvert && (!expert || tiroir)
  const lieu = useLocation()
  useFermetureFeuille(feuille, () => setAvanceOuvert(false), `${lieu.pathname}${lieu.search}`)
  const carteVisible = cadre === CADRES.CARTE

  // N7 — « Versions de la pose » est rangé sous Documents sans en être l'étape : en guidé, la barre garde allumée celle
  // d'où l'on vient (aucune à l'arrivée par le lien). Ajustement au rendu, comme `ongletVu` plus bas.
  const surLesVersions = !expert && cleActive === 'versions'
  const [etapeDOrigine, setEtapeDOrigine] = useState(() => lireEtapeAvantRestauration(calepinageId)) // N24 — rechargée après « Confirmer »
  useEffect(() => oublierEtapeAvantRestauration(calepinageId), [calepinageId])
  if (!surLesVersions && etapeDOrigine !== cleEtape) setEtapeDOrigine(cleEtape)

  // T4-X3-007 — un lien SUIVI dans l'atelier (clic sur un lien qui change `?onglet=`) vers un panneau que l'écran de l'étape
  // ne monte pas ouvre la feuille « Avancé » sur lui. Le clic sur une étape change aussi `?onglet=` (vers son premier
  // panneau) : ce changement-là, posé par `choisirEtape`, porte `state.etapeChoisie` et n'ouvre jamais la feuille.
  // ACAL1958 / ACAL1727 — l'ARRIVÉE sur l'atelier (adresse collée, page rechargée) n'est pas un geste : elle montre l'étape
  // et son bouton de pied. La feuille couvrait la moitié droite, bouton compris, et interceptait le clic.
  const [ongletVu, setOngletVu] = useState(null)
  if (ongletVu !== cleActive) { // ajustement au rendu (React : « state dérivé d'une valeur qui change »), sans effet
    setOngletVu(cleActive)
    const arrivee = ongletVu === null // premier rendu : adresse tapée ou page rechargée, aucun geste
    // Lot 22 (reprise 939e200d4) — à l'arrivée, un panneau DEMANDÉ ouvre quand même la feuille : le lien envoyé
    // `/calepinage/<id>/<clé>` (RedirectionOnglet pose `ongletDemande`), ou un `?onglet=` qui n'est l'adresse d'aucune
    // étape (`pertes`). L'adresse d'une étape (`?onglet=production`, écrite par le clic sur l'étape, relue au
    // rechargement) et l'atelier sans onglet restent sur l'étape et son bouton de pied (ACAL1958).
    const demande = lieu.state?.ongletDemande === true
      || (cleActive !== null && cleActive !== premierOngletEtape(etapeDeOnglet(cleActive), expert))
    if ((!arrivee || demande) && lieu.state?.etapeChoisie !== true && !presentation && ongletDansLaFeuille(cleActive, expert)) setAvanceOuvert(true)
    // ACAL1815 — téléphone + Expert : un lien vers un onglet ouvre le tiroir (réduit, son panneau mesurait 0 px).
    if (lieu.state?.etapeChoisie !== true && !presentation && tiroir && expert && cleActive) setDeplie(true)
  }

  // Lot 69 (toit-vide) — un calepinage réellement neuf (rien à poser ni dans le document servi, ni dans l'outil) n'ouvre pas
  // les étapes après le Toit : ni le rail, ni le bouton du pied, ni l'adresse. Le refus dit quoi faire et où. Dans le doute
  // la garde laisse passer : elle ne s'arme qu'en Guidé (ni Expert, ni pompage, ni vue client), sur un calepinage dont le
  // document SERVI (design-context, déjà en mémoire : aucune lecture de plus) est lu et vide, après l'hydratation de l'outil,
  // et quand l'outil lui-même dit n'avoir ni pan fermé ni surface de pose (`false`, jamais `null` = inconnu). Un dossier
  // dont le serveur sert un dessin (pans, relevé, modèle, champ au sol) n'est donc jamais retenu ni renvoyé au Toit.
  const geometrieServie = ecranProps.contexte?.geometrie
  // Lot 73 (A) — un brouillon PROPOSÉ (pas encore repris) donnera peut-être un toit au rechargement : garde inerte.
  // Lot 69 (onduleur-sol, relecture) — de même tant que la lecture du brouillon SERVEUR est en cours (`useAtelierBoot`) :
  // il arrive après le premier rendu, la garde l'attend au lieu de refuser puis de perdre l'étape demandée.
  const gardeArmable = !presentation && !expert && !estAtelierPompage(ecranProps.contexte) && Boolean(calepinageId)
    && estObjet(geometrieServie) && documentServiVide(geometrieServie.roof_layout) && ecranProps.brouillonPropose !== true
    && ecranProps.brouillonEnLecture !== true
  // Tant que l'outil n'a pas hydraté (`hydratee === false`) rien n'a pu y être tracé : le refus tombe sans attendre l'outil
  // (5 à 7 s d'écran interdit « Chargement… » sinon) SEULEMENT si aucune source de toit n'attend l'hydratation (lot 73 A) :
  // ni contour servi (`geometrie.outline`, celui du client ou du format v1, que l'outil hydrate en pan), ni brouillon
  // repris. Sinon l'outil hydraté tranche ; une hydratation qui ne viendra pas (chargement raté) ne refuse jamais.
  // B81 — le design-context n'a pas pu être lu : le devis lié (peut-être envoyé) est inconnu, « Générer le devis » n'est pas offert.
  const devisInconnu = ecranProps.chargementEchoue === true && ecranProps.contexte == null
  const outilHydrate = enregistrement?.hydratee === true
  const toitEnAttente = contourServi(geometrieServie) || ecranProps.brouillonRepris === true
  const refusImmediat = enregistrement?.hydratee === false && !toitEnAttente && ecranProps.chargementEchoue !== true
  const outilADeQuoiPoser = useDocumentADeQuoiPoser(gardeArmable && outilHydrate ? (ecranProps.builderApi ?? null) : null)
  const champAuSol = useCalepinageAuSol(ecranProps.builderApi ?? null, // P99-02 — le titre du panneau suit la surface
    outilHydrate && !presentation && cleEtape === 'toit', geometrieServie?.roof_layout)
  const sansToit = gardeArmable && (refusImmediat || (outilHydrate && outilADeQuoiPoser === false))
  const [refusSansToit, setRefusSansToit] = useState(false)
  if (refusSansToit && !sansToit) setRefusSansToit(false) // de quoi poser (ou garde inerte) : le refus tombe
  const rangDeLEtape = ETAPES.findIndex((e) => e.cle === cleEtape)
  const horsToit = sansToit && rangDeLEtape > 0
  if (horsToit && !refusSansToit) setRefusSansToit(true) // arrivée par l'adresse : le refus se dit aussi
  // Lot 69 (onduleur-sol, relecture) — l'onglet DEMANDÉ que le refus remplace par le Toit est retenu (jamais écrasé) : quand
  // le refus tombe parce qu'un toit apparaît (brouillon proposé, toit tracé), l'adresse y revient — si elle est restée au Toit.
  const ongletRemplace = useRef(null)
  useEffect(() => {
    if (!horsToit) return
    const toit = premierOngletEtape('toit', false)
    ongletRemplace.current ??= { demande: parametres.get(PARAM_ONGLET), toit }
    const suivants = new URLSearchParams(parametres)
    suivants.set(PARAM_ONGLET, toit)
    setParametres(suivants, { replace: true, state: { etapeChoisie: true } })
  }, [horsToit, parametres, setParametres])
  useEffect(() => {
    const retenu = ongletRemplace.current
    if (sansToit || !retenu) return
    ongletRemplace.current = null
    if (!retenu.demande || parametres.get(PARAM_ONGLET) !== retenu.toit) return
    const suivants = new URLSearchParams(parametres)
    suivants.set(PARAM_ONGLET, retenu.demande)
    setParametres(suivants, { replace: true, state: { etapeChoisie: true } })
  }, [sansToit, parametres, setParametres])

  const choisirEtape = (cle) => {
    const premier = premierOngletEtape(cle, expert)
    setAvanceOuvert(false) // une étape choisie referme la feuille « Avancé »
    if (sansToit && ETAPES.findIndex((e) => e.cle === cle) > 0) { setRefusSansToit(true); return }
    if (!premier || premier === cleActive) return
    const suivants = new URLSearchParams(parametres)
    suivants.set(PARAM_ONGLET, premier)
    setParametres(suivants, { state: { etapeChoisie: true } })
  }
  const choisirRef = useRef(choisirEtape)
  useLayoutEffect(() => { choisirRef.current = choisirEtape }) // dès le commit : en effet passif, un clic lisait l'ancien refus
  const allerA = useCallback((cle) => choisirRef.current(cle), [])
  // L93K-1834-1 — en Expert, le panneau empile toutes les étapes : « Documents », cliqué au rail, amène aux documents (ils étaient
  // 14 000 px plus bas). Un geste de la personne pendant l'attente l'arrête (`attendreElement`).
  const choisirAuRail = (cle) => {
    allerA(cle)
    if (expert && cle === 'documents') attendreElement('cdoc-docs-titre', { surTrouve: (el) => amenerDansLaVue(el, 'start') })
  }
  useEffect(() => { onEtape?.({ etape: cleEtape, expert, allerA }) }, [onEtape, cleEtape, expert, allerA])
  // ACAL1731 — l'étape où l'on s'arrête (choisie par l'URL) est mémorisée sur cet appareil : l'atelier y rouvre.
  useEffect(() => { if (cleActive && !presentation) memoriserEtape(calepinageId, cleEtape) },
    [calepinageId, cleActive, cleEtape, presentation])

  const rang = ETAPES.findIndex((e) => e.cle === cleEtape)
  const suivante = rang >= 0 ? ETAPES[rang + 1] : null
  const action = !expert && suivante && ETAPES[rang].action
    ? { libelle: ETAPES[rang].action, onClick: () => choisirEtape(suivante.cle) } : null

  // Emplacements ouverts aux écrans (coque/emplacements.jsx) : nœuds DOM + pied « pris ».
  const [noeudSurCarte, setNoeudSurCarte] = useState(null)
  const [noeudPanneau, setNoeudPanneau] = useState(null)
  const [noeudPiedPanneau, setNoeudPiedPanneau] = useState(null)
  const [noeudPiedPlein, setNoeudPiedPlein] = useState(null)
  const [noeudDevis, setNoeudDevis] = useState(null)
  const [noeudControle, setNoeudControle] = useState(null)
  const [noeudPresentation, setNoeudPresentation] = useState(null)
  const [piedsPris, setPiedsPris] = useState(0)
  // ACAL2138 — au téléphone, la carte résumé est repliée (cadrageZoneLibre) : ses trois valeurs, publiées par l'étape, passent sur la poignée.
  const [resumeTiroir, setResumeTiroir] = useState(null)
  const prendrePied = useCallback(() => {
    setPiedsPris((n) => n + 1)
    return () => setPiedsPris((n) => n - 1)
  }, [])
  const pleine = cadre === CADRES.PLEIN
  const valeurCoque = useMemo(() => ({
    noeuds: {
      surCarte: noeudSurCarte, panneau: noeudPanneau, pied: pleine ? noeudPiedPlein : noeudPiedPanneau,
      controle: noeudControle,
    },
    prendrePied,
    publierResume: setResumeTiroir,
    tiroir,
  }), [noeudSurCarte, noeudPanneau, noeudPiedPanneau, noeudPiedPlein, noeudControle, pleine, prendrePied, tiroir])

  // La carte réapparaît (retour d'une étape pleine) : elle se recale sur sa boîte (resize).
  const builderApiCoque = ecranProps.builderApi ?? null
  useToitDansOutil(ecranProps.onToitDansOutil ?? null) // lot 64 (rejeu b) — Guidé comme Expert : jamais par l'étape Toit seule
  const builderRef = useRef(builderApiCoque)
  useEffect(() => { builderRef.current = builderApiCoque })
  const carteAvant = useRef(carteVisible)
  useEffect(() => {
    if (carteVisible && !carteAvant.current) window.requestAnimationFrame(() => window.dispatchEvent(new Event('resize')))
    carteAvant.current = carteVisible
  }, [carteVisible])
  // H1 (tour 3) — RÈGLE DE LA COQUE : chaque étape à carte s'ouvre en « Plan », le toit cadré et centré (au-dessus
  // du tiroir au téléphone), sauf si l'utilisateur a choisi une vue dans la séance ou touche la carte entre-temps.
  // ACAL1422 — déplier / replier le tiroir (tablette, téléphone) change la zone libre : le cadrage et la bulle de cause du
  // glisse (ACAL551) la remesurent, sinon ils gardent l'ancienne.
  usePlanALEntreeDEtape({ builderRef, actif: carteVisible && !presentation, cleEtape, tiroir, deplie, replie, builderApiCoque })
  // Suites v2 — la carte dessine ce que dessine la maquette de l'étape : cotes, contour or et coins au Toit ; chaînes et
  // onduleur à l'Électrique. En Expert et au client, aucune étape n'est déclarée : tout reste comme avant.
  useEffect(() => { builderApiCoque?.etapeAtelier?.(expert || presentation ? null : cleEtape) }, [builderApiCoque, cleEtape, expert, presentation])
  // ACAL1984 — l'Expert ne monte aucun écran d'étape : au rechargement, les panneaux restaient sans teinte (verre nu, sombre).
  // La coque allume la carte d'accès à l'entrée de Panneaux par le MÊME crochet que l'écran guidé, une fois le constructeur prêt.
  useCarteSoleilALEntree(expert && !presentation && cleEtape === 'panneaux' && Boolean(builderApiCoque))

  // J1 — présentation : ni résultat ni détail pour le bandeau (masqué) — aucune lecture de plus devant le client.
  const [resultatServi, resultatAJour] = useResultatServi(calepinageId, !presentation, enregistreLe)
  // La ligne de pose du bandeau suit la pose de la carte tant que la scène est modifiée (module changé, retraits, remplissage).
  // T4-U4-016 / T4-U4-024 — avec le constructeur, à toute heure : le document (pans + sol + ombrières) prime sur le résultat
  // servi, qui retarde sur l'enregistrement ; un document encore vide (avant l'hydratation) ne dit pas « Aucun panneau ».
  const documentLisible = Boolean(builderApiCoque) && enregistrement?.hydratee === true // jamais avant l'hydratation (ACAL311)
  const poseLue = usePoseVivante(!presentation && (enregistrement?.modifiee === true || documentLisible),
    documentLisible ? builderApiCoque : null)
  const etatPropre = cleEtape === 'resultats' && !expert && resultatAJour ? etatSimulation(resultatServi) : null
  const detailServi = useDetailServi(presentation ? null : calepinageId, enregistreLe, enregistrement?.modifiee === true)
  const derniereVersionLe = detailServi.le
  // Lot 23 / O-1 (rejeu R85) — document enregistré à 0 panneau, 5 posés d'eux-mêmes au rechargement : la scène était prise
  // pour référence et la barre disait « ✓ Enregistré ». La pose à l'écran (document du constructeur) est comparée au compte
  // du document que le serveur a relu après l'enregistrement : un écart est une modification non enregistrée.
  // L93 — jamais enregistré de pose : le compte servi est `null`, pas 0 ; le refus « Aucun panneau posé » vaut alors zéro (126 panneaux
  // à l'écran, et la barre refusait le devis au lieu de proposer l'enregistrement).
  const panneauxServis = detailServi.panneaux ?? (detailServi.refusDevis === MOTIF_SANS_PANNEAU ? 0 : null)
  const ecartAuServi = documentLisible && panneauxServis != null && poseLue != null && poseLue.panneaux !== panneauxServis
  // « Enregistré » ne se dit que sur la relecture du serveur, jamais sur la seule fin de la requête.
  const enregistrementVrai = enregistrement && {
    ...enregistrement,
    modifiee: enregistrement.modifiee === true || ecartAuServi,
    hydratee: enregistrement.hydratee !== false && detailServi.lu,
  }
  // Lot 23 / O-2 — la scène diffère du document enregistré : publié aux lecteurs de la simulation (Total du constructeur,
  // résumé, bande de l'étape Panneaux), qui n'y disent plus le chiffre simulé d'une autre pose. Jamais depuis la vue client.
  const sceneModifiee = !presentation && (enregistrement?.modifiee === true || ecartAuServi)
  // ACAL2079 (critique L, L2) — le brouillon n'est dit dans l'en-tête (« non enregistré : N panneaux ») que sur CE signal :
  // une pose enregistrée dont le résultat servi compte autrement (simulation antérieure, relecture pas encore revenue)
  // n'est jamais dite « non enregistré ». Une carte encore vide que personne n'a modifiée (scène pas encore posée) non plus.
  const poseVivante = sceneModifiee && poseLue && (poseLue.panneaux > 0 || enregistrement?.modifiee === true) ? poseLue : null
  useEffect(() => { if (!presentation) publierPoseModifiee(calepinageId, sceneModifiee) }, [calepinageId, sceneModifiee, presentation])
  useEffect(() => () => { if (!presentation) publierPoseModifiee(calepinageId, false) }, [calepinageId, presentation])

  // ACAL1437 — un bouton qui dit « Générer » génère quand son bloc est à l'écran (Documents, ou Expert), même route.
  // D4 (ACAL935) — une création de devis est en cours : le bouton du haut le DIT (même état que le bouton du bloc) et ne se reclique pas.
  const devisEnCours = useSyncExternalStore(abonnerIssuesDevis,
    () => lireIssueDevis(cleIssueDevis(calepinageId, 'creation-en-cours')) === true, () => false)
  const attenteSimulation = useSyncExternalStore(abonnerIssuesDevis, // ACAL2096 — 409 « simulation en cours » : la phrase, aussi en haut
    () => lireIssueDevis(cleIssueDevis(calepinageId, 'attente-simulation')) === true, () => false)
  const lancementDevis = useRef({ minuterie: null })
  const [attenteLecture, setAttenteLecture] = useState(false) // Lot 69 — un clic attend la lecture de la fiche : le haut le DIT
  const [motifClic, setMotifClic] = useState(null) // Q1 — pourquoi le dernier clic du haut n'a rien lancé
  useEffect(() => { Object.assign(lancementDevis.current, { signaler: setAttenteLecture, annoncer: setMotifClic }) }, [])
  const lectureEnEchec = detailServi.echec
  useEffect(() => { lancementDevis.current.echec = lectureEnEchec }, [lectureEnEchec])
  const onDevis = () => {
    if (devisEnCours) return
    setMotifClic(null)
    const bouton = boutonDevisVisible()
    if (bouton && !bouton.disabled) {
      // Le bouton est déjà là : ce clic lance LA génération — un lancement encore en attente (clic précédent) est annulé, sinon il la doublerait.
      window.clearTimeout(lancementDevis.current.minuterie)
      lancementDevis.current.minuterie = null
      bouton.click()
      return
    }
    if (lancementDevis.current.minuterie) return // un lancement attend déjà le bouton : deux clics, une génération
    if (cleEtape !== 'documents') allerA('documents')
    cliquerBoutonDevisQuandPret(lancementDevis.current)
  }
  // P95-10 — « Passer outre » du bandeau : le MÊME bouton que celui d'« Avancé » (ses contrôles, son aperçu, son dialogue).
  const onPasserOutre = () => {
    if (lancementDevis.current.minuterie) return
    // Guidé : la feuille « Avancé » le montre, sauf à l'étape Documents, où seul l'Expert porte ce geste (ACAL351).
    if (!expert && cleEtape === 'documents') basculerExpert(true)
    if (tiroir || (!expert && cleEtape !== 'documents')) setAvanceOuvert(true)
    cliquerBoutonDevisQuandPret(lancementDevis.current, 100)
  }
  useEffect(() => () => window.clearTimeout(lancementDevis.current.minuterie), [])
  // Lot 90 (B69) — le devis lié n'a pas le nombre de panneaux de la pose : le geste qui les réconcilie, là où le nombre se lit.
  const lie = ecranProps.contexte?.calepinage?.devis_lie
  const panneauxDevis = usePanneauxDuDevis({ calepinageId, contexte: ecranProps.contexte, resultat: resultatServi,
    actif: !presentation, relecture: enregistreLe })
  const onEcart = !ecartDePanneaux(resultatServi, poseVivante, panneauxDevis) ? null
    : lie?.statut === 'envoye' ? (onReviser && ecranProps.contexte?.revision_possible === true
      ? { geste: 'Réviser le devis (nouvelle version)', onClick: () => onReviser(lie.id, lie.reference ?? '') } : null)
      : { geste: 'Ouvrir l’étape Documents pour mettre le devis à jour', onClick: () => {
        if (cleEtape !== 'documents') allerA('documents')
        attendreElement(ID_QUESTION_MATERIEL, { surTrouve: (el) => amenerDansLaVue(el, 'start') })
      } }

  // N24 — depuis les versions, le rechargement qui suit la restauration emporte l'étape d'origine avec lui.
  const rechargementDesVersions = surLesVersions && etapeDOrigine && ecranProps.onRecharger ? {
    onRecharger: () => { noterEtapeAvantRestauration(calepinageId, etapeDOrigine); return ecranProps.onRecharger() },
  } : {}
  const Ecran = ecran?.composant ?? null
  const ecranMonte = Ecran && (
    <ErrorBoundary key={`${cleEtape}:${cleActive ?? ''}`} fallback={(
      <p role="alert" className="text-sm text-destructive">
        {`L'étape « ${ecran.titre ?? cleEtape} » n'a pas pu s'afficher. Rechargez la page si le problème persiste.`}
      </p>
    )}>
      <Suspense fallback={(
        <div role="status" aria-label="Chargement…" className="space-y-3">
          <SkeletonCard />
          <SkeletonText lines={2} />
        </div>
      )}>
        {/* Un onglet ouvert par l'URL (`?onglet=`) : l'écran monté EST son panneau (`cal-onglet-panneau`,
            le hook du rail d'onglets, qui ne monte pas de panneau en guidé dans la coque). */}
        <div className="cal-coque-ecran-hote" data-testid={cleActive ? 'cal-onglet-panneau' : undefined}>
          <Ecran {...ecranProps} {...rechargementDesVersions} calepinageId={calepinageId} parcours={parcours} ouvert={cleActive}
            action={action} enregistreLe={derniereVersionLe || enregistreLe} enregistrementEnCours={enregistrement?.enCours === true}
            actionDevis={<span ref={setNoeudDevis} className="contents" />} />
        </div>
      </Suspense>
    </ErrorBoundary>
  )
  const piedParDefaut = action && piedsPris === 0 && !pleine ? (
    <BoutonOr plein fleche onClick={action.onClick} data-testid="cal-action-etape-suivante">{action.libelle}</BoutonOr>
  ) : null

  return (
    <ContexteDevisSigne.Provider value={devisSigne}>
    <ContexteCoque.Provider value={valeurCoque}>
      <div className="rp9-host cal-coque" data-testid="cal-coque" data-etape={cleEtape} data-cadre={cadre}
        data-avance={expert ? '1' : '0'} data-expert={expert ? '1' : '0'} data-feuille={feuille ? '1' : undefined} data-lecture-seule={ecranProps.outilsFermes === true ? '1' : undefined}
        data-presentation={presentation ? '1' : undefined}>
        <BarreProjet cache={!!presentation} retour={retour} titre={titre} expert={expert} onExpert={basculerExpert}
          sousTitre={sousTitrePose(resultatServi, poseVivante, { pompage: estAtelierPompage(ecranProps.contexte), panneauxDevis }) || sousTitre} onEcart={onEcart}
          libelleDevis={libelleDevis} devisAJour={sceneModifiee ? null : devisAJour} refusDevis={sceneModifiee ? null : detailServi.refusDevis} devisEnCours={devisEnCours} attenteSimulation={attenteSimulation} attenteLecture={attenteLecture} motifClic={cleEtape === 'documents' ? motifClic : null} onDevis={devisPossible && !devisInconnu ? onDevis : null}
          devisFige={devisFige}
          lienDevis={estAtelierPompage(ecranProps.contexte) && (
            <LienDevisAgricole contexte={ecranProps.contexte} data-testid="cal-generer-devis-haut" style={undefined}
              className="cal-bouton-marine cal-bouton-devis inline-flex items-center justify-center no-underline" />
          )}
          enregistrement={enregistrementVrai && <BarreEnregistrement {...enregistrementVrai} etatPropre={etatPropre}
            derniereVersionLe={detailServi.enteteLe} />} />
        <BandeauAlertes cache={!!presentation} calepinageId={calepinageId}>
          <BandeauArchive contexte={ecranProps.contexte} calepinageId={calepinageId} onRecharger={ecranProps.onRecharger ?? null} />
          <BandeauDevisLie contexte={ecranProps.contexte} lectureSeule={ecranProps.lectureSeule === true}
            onReviser={onReviser} onPasserOutre={onPasserOutre} />
          <VersionCreee creee={lieu.state?.versionCreee} />
          {refusSansToit && sansToit && (
            <div className="cal-alerte-entiere" data-testid="cal-refus-sans-toit" data-ton="a-regler" role="alert">
              <p><strong>À régler</strong></p>
              <p>{REFUS_SANS_TOIT}</p>
            </div>
          )}
          {alertes}
        </BandeauAlertes>
        <div id="rp9-studio" className="cal-coque-corps">
          <RailEtapes calepinageId={calepinageId} cache={!!presentation} etapeActive={surLesVersions ? etapeDOrigine : cleEtape} parcours={parcours} onChoisir={choisirAuRail}
            avance={feuille || (expert && !tiroir)} onAvance={setAvanceOuvert} />
          <main className="cal-coque-centre">
            <div id="rp9-studio-scene" className="cal-coque-scene" hidden={!carteVisible}>
              {carte}
              <div ref={setNoeudSurCarte} className="cal-coque-sur-carte" hidden={presentation ? true : undefined} />
              {statut}
              {presentation && <div ref={setNoeudPresentation} className="cal-coque-sur-carte-client" />}
            </div>
            {!carteVisible && (<>
              <div className="cal-coque-plein">
                {/* ACAL1727 — « Étape N sur 5 » + titre (cadre plein seulement ; le Schéma garde son panneau à droite).
                    Maquettes v2 Resultats et Documents : AUCUNE tête visible — la position reste dite aux lecteurs
                    d'écran (`sr-only`), le rail montre déjà l'étape active (`aria-current="step"`). */}
                {pleine && rang >= 0 && ecran?.titre && (
                  <div className="sr-only" data-testid="cal-plein-etape-tete">
                    <p>{`Étape ${rang + 1} sur ${TOTAL}`}</p>
                    <h2>{ecran.titre}</h2>
                  </div>
                )}
                {ecranMonte}
              </div>
              {/* ACAL868 (R13) — le pied du cadre plein est HORS du corps qui défile, comme celui du panneau
                  d'étape : « Préparer les documents » se voit sans défiler. */}
              <div ref={setNoeudPiedPlein} className="cal-coque-plein-pied" />
            </>)}
          </main>
          <PanneauEtape numero={rang >= 0 ? rang + 1 : null} total={TOTAL} titre={champAuSol && cleEtape === 'toit' ? 'Le champ au sol' : (ecran?.titre ?? null)}
            cache={(pleine && !avance) || !!presentation} refCorps={setNoeudPanneau} refPied={setNoeudPiedPanneau}
            pied={piedParDefaut} tiroir={tiroir} deplie={deplie} onDeplier={setDeplie} refControle={setNoeudControle} aRegler={aReglerTiroir}
            resume={resumeTiroir}
            replie={replie} onReplier={presentation ? null : setReplie}>
            {/* J1 — présentation : l'écran d'étape n'est pas monté (il ne tient aucun nœud `rp9-*`, il les LIT) — sa
                caméra d'entrée (« Plan » à l'étape Toit) ne remet jamais la vue client de dessus. */}
            {carteVisible && !presentation && ecranMonte}
            <div ref={groupeToit} className="cal-coque-groupe" data-groupe="toit" hidden={!(expert || cleEtape === 'toit')}>
              {groupes.outils}
              {groupes.toit}
            </div>
            <div className="cal-coque-groupe" data-groupe="pose" hidden={!(expert || cleEtape === 'panneaux')}>
              {groupes.pose}
            </div>
            <div className="cal-coque-avance" hidden={!avance} role={feuille ? 'dialog' : undefined}
              aria-label={feuille ? 'Avancé' : undefined}>
              {feuille && (
                <div className="cal-coque-feuille-tete">
                  <h2>Avancé</h2>
                  <button type="button" className="cal-coque-feuille-fermer" onClick={() => setAvanceOuvert(false)}>Fermer</button>
                </div>
              )}
              {feuille && <RangeeTrace />}
              {contenuAvance}
              {renderAtelierPanneaux?.({
                expert, onBasculerExpert: basculerExpert, parcours, portailDevis: noeudDevis,
              })}
            </div>
          </PanneauEtape>
        </div>
        {presentation?.rendu?.({
          calepinageId, builderApi: ecranProps.builderApi ?? null, noeudScene: noeudPresentation,
          // H1 (demande H2) — le contexte déjà servi à l'atelier : la vue client ne relit pas design-context.
          contexte: ecranProps.contexte ?? null, onRecharger: ecranProps.onRecharger ?? null,
        })}
      </div>
    </ContexteCoque.Provider>
    </ContexteDevisSigne.Provider>
  )
}
