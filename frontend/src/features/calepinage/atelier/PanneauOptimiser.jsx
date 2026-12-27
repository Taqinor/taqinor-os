import { useEffect, useRef, useState } from 'react'
import { AlertTriangle } from 'lucide-react'
import { partageDuChamp } from '@roofpro/recouvrementPans'
import calepinageApi from '../../../api/calepinageApi'
import { useHasPermission } from '../../../hooks/useHasPermission'
import useResource from '../../../hooks/useResource'
import { dateHeureMaroc, formatNumber } from '../../../lib/format'
import { Button, Card, Input, Label, Spinner } from '../../../ui'
import { refusDepuisErreur, refusDepuisJob } from '../production/suiviSimulation'
import useSuiviJob from '../production/useSuiviJob'
import { useModeExpert } from './modeExpert'
import { demandeMoteur, motifChampVide, motifRefus, repereDeLaDemande } from '../ModeTerrain.helpers'
import { contourTraceM, documentSurfacePose, KIND_SOL, remplacerSurface, saisieDepuisSurface, totalPose } from '../surfacePose'

/* ============================================================================
   ACAL469 — L'ONGLET « OPTIMISER » : lancer le balayage d'un pan, voir la carte
   des résultats, appliquer l'optimum en un geste.
   ----------------------------------------------------------------------------
   Contrat partagé `calepinage_balayage.json` (ACAL388) : `POST balayage/` rend
   un accusé 202, suivi par `useSuiviJob` (comme `PanneauProduction`) ; le
   résultat (`grille[]`, `optimum`, `complete`, `socle_manquant`) est AFFICHÉ tel
   que servi — aucun calcul de rendement ici. La couleur d'une case est la
   position de son `rendement_specifique_kwh_kwc` entre le plus bas et le plus
   haut de la grille.

   « Appliquer l'optimum » épingle inclinaison et azimut dans l'atelier par
   `builderApi.appliquerSection('choixConception', …)` : rien n'est enregistré
   avant « Enregistrer le calepinage ».
   ========================================================================== */
const AXES = [
  { nom: 'inclinaison_deg', libelle: 'Inclinaison (°)', defaut: { min: '15', max: '35', pas: '20' } },
  { nom: 'azimut_deg', libelle: 'Azimut (°, 180 = Sud)', defaut: { min: '150', max: '210', pas: '30' } },
]
/* ACAL2115 (R42-19) + lot 63 — les cases qu'un tour de balayage calcule viennent du SERVEUR : `balayage_tour` du
   détail (`calepinage_detail.json`), soit la limite douce que porte la tâche `calepinage.balayer` et les cases qu'elle
   laisse calculer (`tasks.py::tour_de_balayage`), jamais un nombre écrit ici. Non servi ⇒ rien n'est annoncé. */
const tourServi = (detail) => {
  const tour = detail?.balayage_tour
  return Number.isFinite(tour?.cases) && Number.isFinite(tour?.limite_s) ? tour : null
}
const BORNES_DEFAUT = Object.fromEntries(AXES.map((a) => [a.nom, a.defaut]))
const casesDeLaGrille = (bornes) => AXES.reduce((n, a) => {
  const [min, max, pas] = ['min', 'max', 'pas'].map((c) => Number(bornes[a.nom][c]))
  return pas > 0 && max >= min ? n * (Math.floor((max - min) / pas + 1e-9) + 1) : n
}, 1)

/* ACAL1629 + rejeu 18 — seul un axe de la grille (« axes.inclinaison_deg »), corrigeable dans
   ce formulaire, est nommé devant la phrase. Toute autre clé publiée (« production » de PVGIS
   injoignable, « parametres.… », « meteo.… », « pan ») n'est jamais montrée : la phrase du
   serveur suffit (la clé reste au journal du serveur, `tasks.py::_publier_echec`). */
const CHAMP_DE_LA_GRILLE = /^axes[.[]/

/* ACAL1629 (suite) — la phrase générique d'un job de balayage en échec (aucun motif servi, ou
   un nom d'exception brut d'un ancien job) parle du balayage, jamais de « la simulation ». */
const MOTIF_BALAYAGE_PAR_DEFAUT = 'Le balayage a échoué : relancez-le.'

/* Lot 52 (point 5, dossier 2100) — une relecture du job qui échoue (réponse au-delà des 20 s d'axios, coupure
   brève) n'est PAS une perte de suivi : le balayage continue côté serveur, ses cases faites y restent. L'écran relit
   le job 2 s plus tard ; le suivi n'est dit perdu qu'après RELECTURES_SANS_REPONSE échecs d'affilée (jusqu'à
   3 × (20 + 2) s, au-delà des 45 s de silence de `tasks.py::SUIVI_PERDU_S` après lesquelles le serveur arrête la
   grille et publie les cases faites) ; « Relire le balayage » les affiche alors. */
const INTERVALLE_SUIVI_MS = 2000
const RELECTURES_SANS_REPONSE = 3

const nombre = (v) => (v === '' || v === null ? NaN : Number(v))

/* Lot 90 (B27) — ce que l'application change à la pose : « 110 → 88 panneaux (78,65 → 62,92 kWc) » était tu. Lu des deux
   poses, avant et après ; nombre inchangé ou illisible : rien. Se place avant « … le calepinage pour… ». */
function changementDePose(avant, apres) {
  const [n0, n1] = [avant?.panneaux, apres?.panneaux].map(Number)
  if (avant?.panneaux == null || apres?.panneaux == null || !Number.isFinite(n0) || !Number.isFinite(n1) || n0 === n1) return ' : enregistrez'
  const kwc = (v) => formatNumber(v, { decimals: 2 })
  const puissance = avant.kwc > 0 && apres.kwc > 0 ? ` (${kwc(avant.kwc)} → ${kwc(apres.kwc)} kWc)` : ''
  return `. Le nombre de panneaux change : ${formatNumber(n0, { decimals: 0 })} → ${formatNumber(n1, { decimals: 0 })}${puissance}. Enregistrez`
}

/* ACAL813 — « Optimiser pour le mois de » : critère `{nom: 'mois', mois}` du
   balayage (ACAL812) ; la réponse est LUE de `optimum_mois`, `optimum` et
   `ecart_mois_kwh`. « Toute l'année » (défaut) ne poste aucun critère. */
const nomDuMois = (m) => new Date(2000, m - 1, 1).toLocaleDateString('fr-FR', { month: 'long' })
const MOIS = Array.from({ length: 12 }, (_, i) => i + 1)
const degres = (v) => `${formatNumber(v, { decimals: 0 })}°`
/* Lot 66 (point 3) — un optimum dit son inclinaison ET, quand la grille balaie l'azimut, sa direction (rose à 8 vents,
   comme la vue client) suivie des degrés servis : « 15° orienté sud-est (150°) ». */
const ROSE_DES_VENTS = ['nord', 'nord-est', 'est', 'sud-est', 'sud', 'sud-ouest', 'ouest', 'nord-ouest']
const versLaRose = (az) => ROSE_DES_VENTS[Math.round((((Number(az) % 360) + 360) % 360) / 45) % 8]
const poseDite = (p) => (p.azimut_deg === undefined || p.azimut_deg === null || !Number.isFinite(Number(p.azimut_deg))
  ? degres(p.inclinaison_deg)
  : `${degres(p.inclinaison_deg)} orienté ${versLaRose(p.azimut_deg)} (${degres(p.azimut_deg)})`)
// Une case non calculée (`manque.cases[]`) dite par ses seuls axes servis : jamais « undefined° ».
const caseDite = (c) => (c?.inclinaison_deg == null
  ? `azimut ${degres(c?.azimut_deg)}` : poseDite(c))

function OptimumDuMois({ resultat, mois, onAppliquer }) {
  const duMois = resultat?.optimum_mois
  const annee = resultat?.optimum
  if (!mois || !duMois || !annee) return null
  const ecart = Number(resultat.ecart_mois_kwh)
  const nom = nomDuMois(mois)
  /* ACAL813 (lot 69) — balayage achevé avec des cases non calculées : la conclusion dit sur combien de cases elle
     repose et lesquelles manquent (`manque.cases` servi), jamais une conclusion muette sur sa base. */
  const manquantes = Array.isArray(resultat.manque?.cases) ? resultat.manque.cases : []
  const faites = Array.isArray(resultat.grille) ? resultat.grille.length : 0
  /* Lot 69 (point 4a) — un écart qui s'affiche nul (arrondi au kWh) n'a pas de signe : « 0 kWh », jamais « + 0 kWh ». */
  const arrondi = Math.round(Math.abs(ecart))
  const signe = arrondi === 0 ? '' : `${ecart >= 0 ? '+' : '−'} `
  return (
    <div className="flex flex-wrap items-center gap-3">
      <p className="text-sm" data-testid="acal813-mois">
        {poseDite(duMois)} pour {nom}, {poseDite(annee)} pour l’année
        {Number.isFinite(ecart) ? ` : ${signe}${formatNumber(Math.abs(ecart), { decimals: 0 })} kWh en ${nom}` : ''}
        {manquantes.length > 0
          ? ` — sur ${faites} cases calculées sur ${faites + manquantes.length} ; non calculée${manquantes.length > 1 ? 's' : ''} : ${manquantes.map(caseDite).join(', ')}`
          : ''}
      </p>
      {onAppliquer && (
        <Button variant="outline" className="min-h-11" onClick={() => onAppliquer(duMois)} data-testid="acal813-appliquer">
          Appliquer pour ce mois
        </Button>
      )}
    </div>
  )
}

/** Fond de case : du plus bas (clair) au plus haut (vert) rendement de la grille. */
function fondDeCase(valeur, bas, haut) {
  const t = haut > bas ? (valeur - bas) / (haut - bas) : 1
  return `hsl(${Math.round(40 + 80 * t)} 60% 85%)`
}

/* Lot 42 (R42-12) — `pans_optimisables` du détail servi (`calepinage_detail.json`) : un rang par pan
   `{numero, cle, libelle, optimisable, motif}`. Clé absente (ancien serveur) : `null`, le champ libre d'avant. */
const pansServis = (detail) => (Array.isArray(detail?.pans_optimisables) ? detail.pans_optimisables : null)
const nomDuPan = (p, mot = 'pan') => `${p.libelle} (${mot} n° ${p.numero})`

/* Lot 63 (R27-8) — `dernier_balayage` du détail servi (`calepinage_detail.json`) : le dernier balayage mené à son terme,
   relu TEL QUEL à la réouverture (`le`, `pan`, `critere`, `resultat`) ; `perime` + `motif_perime` quand la pose a changé
   depuis. Clé absente ou `null` : rien à relire. */
const dernierServi = (detail) => (detail?.dernier_balayage?.resultat ? detail.dernier_balayage : null)

/* Lot 66 (point 2) — la surface de pose que désigne le pan BALAYÉ : `pans_optimisables[].cle` est l'id de la surface
   (`balayage.py::_cible`, « surface-<rang> » sans id). `null` : un pan de toit, ou un document sans cette surface. */
function surfaceDuPan(pansDuDetail, numero, surfaces) {
  const cle = pansDuDetail?.find((p) => Number(p.numero) === Number(numero))?.cle
  if (cle == null || !Array.isArray(surfaces)) return null
  return surfaces.find((s, i) => s && String(s.id || `surface-${i + 1}`) === String(cle)) ?? null
}

/* Une latitude lisible du site (épingle du document, sinon repère servi par le détail), sinon `null` : le moteur
   applique alors sa propre règle, jamais une latitude devinée ici (même lecture que `useLatitudeDuSite`). */
const latitudeLisible = (...brutes) => brutes.map((b) => (b === null || b === undefined || b === '' ? NaN : Number(b)))
  .find((v) => Number.isFinite(v) && v >= -90 && v <= 90) ?? null

/* R42-12 (2028) — tant que le détail n'est pas LU, l'écran ne sait pas si le serveur publie les pans : jamais le champ
   libre ni « Lancer » pendant la lecture ou après son échec (un pan deviné finissait en 409). L'échec est dit en clair. */
const motifLectureDesPans = (err) => {
  const statut = err?.response?.status
  if (statut >= 500) return 'Les pans de ce calepinage n’ont pas pu être lus : le serveur a rencontré une erreur ; réessayez dans un instant.'
  if (!err?.response) return 'Les pans de ce calepinage n’ont pas pu être lus : vérifiez la connexion puis réessayez.'
  return 'Les pans de ce calepinage n’ont pas pu être lus : rechargez la page puis réessayez.'
}


const renseigne = (v) => v !== undefined && v !== null && String(v).trim() !== ''

/** Lot 67 — les champs absents d'un champ au sol, cités par leur libellé d'écran (ModeTerrain.jsx). */
function ceQuiManque(saisie, contourM) {
  const manques = [
    !contourM && !(renseigne(saisie.largeurM) && renseigne(saisie.profondeurM)) && '« Largeur du terrain (m) » et « Profondeur du terrain (m) »',
    !(renseigne(saisie.moduleLongM) && renseigne(saisie.moduleCourtM)) && '« Module — grand côté (m) » et « Module — petit côté (m) »',
    !renseigne(saisie.puissanceWc) && '« Module — puissance (Wc) »',
  ].filter(Boolean)
  return manques.length ? manques.join(', ') : null
}

export default function PanneauOptimiser({ calepinageId, builderApi = null, lectureSeule = false }) {
  const [expert] = useModeExpert()
  const peutGerer = useHasPermission('calepinage_gerer')
  // Même lecture du détail que les autres panneaux de l'atelier (`useResource`, cf. EtapeSchema, PanneauEconomie).
  const { data: detail, loading: lectureEnCours, error: lectureEchouee, refetch: relire } = useResource(
    (id) => calepinageApi.calepinages.get(id), calepinageId ?? null, {
      select: (r) => r?.data ?? null, enabled: calepinageId != null, errorMessage: motifLectureDesPans,
    })
  const detailLu = !lectureEnCours && !lectureEchouee
  const pans = pansServis(detail)
  const tour = tourServi(detail)
  const premierOptimisable = pans?.find((p) => p.optimisable) ?? null
  const aucunOptimisable = pans !== null && !premierOptimisable
  const nonOptimisables = (pans ?? []).filter((p) => !p.optimisable)
  /* Lot 69 — un projet ENTIÈREMENT au sol parle de « champ », pas de « pan » (mot de toiture) ; un dossier de toiture,
     ou mixte, garde ses mots inchangés. Le genre vient des surfaces de pose relues de l'atelier, jamais d'une supposition. */
  const surfacesPose = builderApi?.serializeLayout?.()?.poseSurfaces
  const auSol = !!pans?.length && pans.every((p) => surfaceDuPan(pans, p.numero, surfacesPose)?.kind === KIND_SOL)
  const mot = auSol ? 'champ' : 'pan'
  const [panSaisi, setPan] = useState(null)
  // Le pan choisi par défaut est le premier optimisable servi ; sans la clé, le pan 1 d'avant.
  const pan = panSaisi ?? (pans ? String(premierOptimisable?.numero ?? '') : '1')
  const [bornes, setBornes] = useState(BORNES_DEFAUT)
  const [resultatFinal, setResultat] = useState(null)
  const [refus, setRefus] = useState(null)
  const [message, setMessage] = useState(null)
  // Lot 66 (point 4) — tant que rien n'est choisi ici, la liste reprend le mois du dernier balayage servi (R27-8).
  const [moisSaisi, setMois] = useState(null)
  const moisServi = dernierServi(detail)?.critere?.mois
  const mois = moisSaisi ?? (moisServi ? String(moisServi) : '')
  const [moisLance, setMoisLance] = useState(null)
  const [panLance, setPanLance] = useState(null)
  const [suiviPerdu, setSuiviPerdu] = useState(false)
  const [lanceIci, setLanceIci] = useState(false)
  const [relectureAttendue, setRelectureAttendue] = useState(false)
  const jobLance = useRef(null)
  const echecsDAffilee = useRef(0)
  const relecture = useRef(null)
  useEffect(() => () => clearTimeout(relecture.current), [])
  const suivi = useSuiviJob({
    intervalleMs: INTERVALLE_SUIVI_MS,
    surIssue: (issue, job) => {
      if (issue.etat === 'succes') setResultat(job?.resultat ?? null)
      else setRefus(refusDepuisJob(job, MOTIF_BALAYAGE_PAR_DEFAUT))
    },
    surInterruption: () => {
      echecsDAffilee.current += 1
      if (echecsDAffilee.current >= RELECTURES_SANS_REPONSE) { setSuiviPerdu(true); return }
      setRelectureAttendue(true)
      relecture.current = setTimeout(() => { setRelectureAttendue(false); suivi.reprendre(jobLance.current) }, INTERVALLE_SUIVI_MS)
    },
  })
  // Une relecture qui RÉPOND (le job publié, `statut` compris) remet le compte des échecs d'affilée à zéro.
  useEffect(() => { if (suivi.job?.statut) echecsDAffilee.current = 0 }, [suivi.job])
  const relireLeBalayage = () => {
    setSuiviPerdu(false)
    echecsDAffilee.current = 0
    suivi.reprendre(jobLance.current)
  }

  const modifier = (axe, cle, valeur) => setBornes((b) => ({ ...b, [axe]: { ...b[axe], [cle]: valeur } }))

  const lancer = () => {
    if (aucunOptimisable || !detailLu) return
    clearTimeout(relecture.current)
    setRelectureAttendue(false)
    setSuiviPerdu(false)
    echecsDAffilee.current = 0
    setRefus(null)
    setMessage(null)
    setResultat(null)
    setLanceIci(true)
    const axes = AXES.map((a) => ({
      nom: a.nom,
      min: nombre(bornes[a.nom].min), max: nombre(bornes[a.nom].max), pas: nombre(bornes[a.nom].pas),
    }))
    const corps = { pan: nombre(pan), axes }
    if (mois) corps.critere = { nom: 'mois', mois: Number(mois) }
    setMoisLance(mois ? Number(mois) : null)
    setPanLance(corps.pan)
    const appel = Promise.resolve(calepinageApi.calepinages.balayer(calepinageId, corps)).then((res) => {
      jobLance.current = res?.data?.job_id ?? null
      return res
    })
    suivi.lancer(appel, {
      surSynchrone: () => setRefus({ champ: '', motif: 'Réponse inattendue du serveur : le balayage n’a pas démarré.' }),
      surErreur: (e) => setRefus(refusDepuisErreur(e)),
    })
  }

  /* Lot 63 (ACAL2115) — temps permis atteint, le serveur POURSUIT le balayage dans le même job (resté « running ») et
     publie à chaque tour les cases faites : elles s'affichent pendant le suivi, la phrase servie dit que la suite vient. */
  const enCours = suivi.enCours && suivi.job?.statut === 'running'
  // R27-8 — tant que rien n'est lancé ici, le dernier balayage rangé est relu tel quel (critère et mois compris).
  const dernier = lanceIci ? null : dernierServi(detail)
  const resultat = resultatFinal ?? (enCours ? suivi.job?.resultat ?? null : null) ?? dernier?.resultat ?? null
  const moisAffiche = dernier ? (dernier.critere?.mois ?? null) : moisLance
  const grille = Array.isArray(resultat?.grille) ? resultat.grille : []
  /* Lot 52 (point 2) — moins de DEUX cases calculées : rien n'est comparé, donc ni optimum, ni écart, ni
     « Appliquer » ; l'écran dit le compte servi (cases faites + `manque.cases`) et le geste. Partiel à deux cases
     ou plus : l'optimum est celui des cases calculées (règle du motif servi, `balayage.py::_manque`). */
  const comparable = grille.length >= 2
  const casesDemandees = grille.length + (Array.isArray(resultat?.manque?.cases) ? resultat.manque.cases.length : 0)
  /* ACAL813 (lot 69) — une conclusion ne se dit que sur un balayage ACHEVÉ : tant qu'il court, l'avancement seul (cases
     faites, phrase servie) est affiché, ni optimum, ni phrase du mois. */
  const optimum = comparable && !enCours ? (resultat?.optimum ?? null) : null
  const rendements = grille.map((l) => l.rendement_specifique_kwh_kwc)
  const bas = Math.min(...rendements)
  const haut = Math.max(...rendements)
  const colonnes = AXES.filter((a) => grille.some((l) => l[a.nom] !== undefined))
  /* Lot 54 (ACAL2115, rejeu 23) — la ligne `reference: true` est la POSE ACTUELLE du pan, servie en tête
     et calculée la première (ajoutée quand elle n'est pas dans la grille) : nommée « Pose actuelle ». */
  const aPoseActuelle = grille.some((l) => l.reference === true)
  const appliquable = !!optimum && !!builderApi?.appliquerSection && !lectureSeule
    && colonnes.length > 0 && !enCours && !dernier?.perime

  /* Lot 66 (ACAL813 clause 5) — l'atelier ne pose un pavage de toit qu'au sud ou aligné sur le toit
     (`prefill.ts::lireChoixConception`) : l'azimut épinglé est RELU de l'atelier ; s'il n'est pas celui servi, il
     n'est ni dit appliqué ni laissé épinglé à une autre valeur. Seule l'inclinaison reste épinglée (année et mois). */
  /* Lot 66 (point 2) — le pan balayé est une surface de pose : l'optimum est posé sur ELLE, jamais dans
     `choixConception` (qui règle les pans de toit). Un champ au sol est reposé par le moteur à l'inclinaison et à
     l'azimut servis puis remplacé à sa place ; rien n'est enregistré avant « Enregistrer le calepinage ». */
  const poserSurLeChamp = (point, surface) => {
    // D-ACAL-228 — la surface est nommée par son nom affiché, jamais par son identifiant interne.
    const nom = surface.label ? `« ${surface.label} »` : (surface.kind === KIND_SOL ? 'ce champ au sol' : 'cette surface')
    // Le mode Guidé ne montre pas les onglets Terrain et Ombrière : on dit d'abord de choisir « Expert » (boutons « Guidé | Expert » de la barre, ou menu « Plus »).
    const ouvrirOnglet = (onglet) => (expert ? '' : 'choisissez « Expert » (boutons « Guidé | Expert », en haut de l’écran ou dans le menu « Plus »), puis ')
      + `ouvrez l’étape Toit, onglet « ${onglet} »` + (expert ? ' (mode Expert)' : '')
    if (surface.kind !== KIND_SOL) {
      // ACAL2160 — la seule autre surface optimisable est l'ombrière (le serveur refuse la façade).
      setMessage(`L’optimum n’est pas appliqué : ${nom} n’est pas un champ au sol. Pour reporter l’inclinaison et l’azimut, ${ouvrirOnglet('Ombrière')}.`)
      return
    }
    const ouvrirTerrain = ouvrirOnglet('Terrain')
    const saisie = { ...saisieDepuisSurface(surface) }
    if (point.inclinaison_deg !== undefined) saisie.tiltDeg = String(point.inclinaison_deg)
    if (point.azimut_deg !== undefined) saisie.rowAzimuthDeg = String(point.azimut_deg)
    const contourM = contourTraceM(surface)
    const site = builderApi.serializeLayout()
    // P102-01 — ce qu'un pan ou un autre champ occupe déjà reste vide.
    const partage = partageDuChamp({ areas: site?.zones, surfacesPose: site?.poseSurfaces }, surface)
    const suitePartage = partage ? ` ${partage.phrase}` : ''
    const demande = demandeMoteur(saisie, { contourM, partiesCommunesM: partage?.morceauxM ?? [] })
    if (!demande) {
      // Lot 67 (e2-F1) — dire en clair CE qui manque et OÙ le saisir.
      const manque = ceQuiManque(saisie, contourM)
      setMessage(manque
        ? `L’optimum n’est pas appliqué : pour ${nom}, il manque ${manque}. Renseignez ces champs : ${ouvrirTerrain}.`
        : `L’optimum n’est pas appliqué : les valeurs saisies pour ${nom} (« Largeur du terrain (m) », « Profondeur du terrain (m) », « Module — grand côté (m) », « Module — petit côté (m) », « Module — puissance (Wc) ») ne sont pas lisibles. Corrigez-les : ${ouvrirTerrain}.`)
      return
    }
    const lat = latitudeLisible(site?.pin?.lat, detail?.contexte_geographique?.pin?.lat)
    setMessage(`Pose de ${nom} en cours…`)
    Promise.resolve(calepinageApi.moteur.pose({ demande, ...(lat === null ? {} : { sol: { latitude_deg: lat } }) }))
      .then((res) => {
        const data = res?.data ?? null
        const vide = motifChampVide(data, KIND_SOL)
        if (!data || vide) { setMessage(`L’optimum n’est pas appliqué à ${nom}. ${vide || 'Le moteur n’a rendu aucun plan.'}${suitePartage}`); return }
        const repere = repereDeLaDemande(saisie, contourM)
        const nouvelle = documentSurfacePose(saisie, repere ? { ...data, _repereTables: repere } : data, KIND_SOL, surface)
        builderApi.appliquerSection('poseSurfaces', remplacerSurface(builderApi.serializeLayout()?.poseSurfaces, nouvelle))
        const change = changementDePose(totalPose({ poseSurfaces: [surface] }), totalPose({ poseSurfaces: [nouvelle] }))
        setMessage(`Inclinaison ${degres(nouvelle.tiltDeg)} et azimut ${degres(nouvelle.rowAzimuthDeg)} posés sur ${nom}${change} le calepinage pour les conserver.${suitePartage}`)
      })
      .catch((e) => setMessage(`L’optimum n’est pas appliqué à ${nom} : ${motifRefus(e?.response?.data) || 'le moteur de pose n’a pas répondu, réessayez.'}`))
  }

  const appliquer = (point = optimum) => {
    const surface = builderApi.serializeLayout
      ? surfaceDuPan(pans, dernier ? dernier.pan : panLance, builderApi.serializeLayout()?.poseSurfaces) : null
    if (surface) { poserSurLeChamp(point, surface); return }
    const lirePose = () => totalPose(builderApi.serializeLayout?.())
    const avant = lirePose()
    const corps = { epingles: [] }
    if (point.inclinaison_deg !== undefined) { corps.tilt = point.inclinaison_deg; corps.epingles.push('tilt') }
    if (point.azimut_deg !== undefined) { corps.azimuth = point.azimut_deg; corps.epingles.push('azimuth') }
    builderApi.appliquerSection('choixConception', corps)
    const relu = builderApi.serializeLayout?.()?.choixConception
    if (corps.azimuth === undefined || !builderApi.serializeLayout || Number(relu?.azimuth) === Number(corps.azimuth)) {
      setMessage(`Optimum appliqué à l’atelier${changementDePose(avant, lirePose())} le calepinage pour le conserver.`)
      return
    }
    const { azimuth, ...sansAzimut } = corps
    builderApi.appliquerSection('choixConception', { ...sansAzimut, epingles: corps.epingles.filter((a) => a !== 'azimuth') })
    setMessage(`L’azimut de ${degres(azimuth)} n’a pas pu être appliqué : l’atelier pose ce pan plein sud ou aligné sur le toit, jamais à un autre angle.${corps.tilt !== undefined ? ` Seule l’inclinaison de ${degres(corps.tilt)} est appliquée${changementDePose(avant, lirePose())} le calepinage pour la conserver.` : ''}`)
  }

  return (
    <Card className="space-y-3 p-4" data-testid="acal469-panneau">
      <p className="text-sm text-muted-foreground">
        Balayage d’un pan à orientation libre (champ au sol, ombrière, toit plat à châssis).
        Rien n’est enregistré avant « Enregistrer le calepinage ».
      </p>
      <p className="text-sm text-muted-foreground" data-testid="acal1629-meteo">
        L’optimisation demande une année type ou une série horaire : si la météo de la
        société est réglée sur plusieurs années, passez la fenêtre météo à un an
        (Réglages simulation) avant de lancer.
      </p>
      {aucunOptimisable && (
        <p className="text-sm text-warning" role="status" data-testid="acal469-aucun-pan">
          {pans.length
            ? `Aucun ${mot} de ce calepinage ne se prête à l’optimisation : leur orientation est imposée (motif ci-dessous).`
            : 'Ce calepinage n’a encore aucun pan : rien à optimiser.'}
        </p>
      )}
      {lectureEnCours && (
        <p className="text-sm text-muted-foreground" role="status" data-testid="acal469-pans-lecture">
          Lecture des pans du calepinage…
        </p>
      )}
      {lectureEchouee && (
        <div className="flex flex-wrap items-center gap-3" role="alert" data-testid="acal469-pans-echec">
          <p className="text-sm text-danger">{lectureEchouee}</p>
          <Button variant="outline" onClick={() => relire()} data-testid="acal469-pans-reessayer">Réessayer</Button>
        </div>
      )}
      {nonOptimisables.length > 0 && (
        <ul className="space-y-1 text-sm text-muted-foreground">
          {nonOptimisables.map((p) => (
            <li key={p.numero} data-testid="acal469-pan-motif">
              {nomDuPan(p, mot)}{p.motif ? ` : ${p.motif}` : ''}
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-end gap-3">
        {detailLu && <div>
          <Label htmlFor="acal469-pan">{auSol ? 'Champ n°' : 'Pan n°'}</Label>
          {pans ? (
            <select id="acal469-pan" value={pan} onChange={(e) => setPan(e.target.value)} data-testid="acal469-pan-choix"
              className="min-h-11 w-full rounded-md border border-input bg-card px-2 text-sm text-foreground">
              {!premierOptimisable && <option value="">{`Aucun ${mot} à optimiser`}</option>}
              {pans.map((p) => (
                <option key={p.numero} value={String(p.numero)} disabled={!p.optimisable} title={p.motif || undefined}>
                  {nomDuPan(p, mot)}
                </option>
              ))}
            </select>
          ) : (
            <Input id="acal469-pan" type="number" step="any" value={pan} onChange={(e) => setPan(e.target.value)} />
          )}
        </div>}
        <div>
          <Label htmlFor="acal813-critere">Optimiser pour le mois de</Label>
          <select id="acal813-critere" value={mois} onChange={(e) => setMois(e.target.value)}
            className="min-h-11 w-full rounded-md border border-input bg-card px-2 text-sm text-foreground">
            <option value="">Toute l’année</option>
            {MOIS.map((m) => <option key={m} value={m}>{nomDuMois(m)}</option>)}
          </select>
        </div>
        {AXES.map((a) => (
          <fieldset key={a.nom} className="flex items-end gap-2">
            <legend className="text-xs text-muted-foreground">{a.libelle}</legend>
            {['min', 'max', 'pas'].map((cle) => (
              <div key={cle}>
                <Label htmlFor={`acal469-${a.nom}-${cle}`}>{cle}</Label>
                <Input
                  id={`acal469-${a.nom}-${cle}`} type="number" step="any"
                  value={bornes[a.nom][cle]} onChange={(e) => modifier(a.nom, cle, e.target.value)}
                />
              </div>
            ))}
          </fieldset>
        ))}
        {tour && casesDeLaGrille(bornes) > tour.cases && (
          <p className="text-sm text-warning" data-testid="acal2115-grille-longue">
            Grille de {casesDeLaGrille(bornes)} cases : au-delà de {tour.cases} cases, un tour de {tour.limite_s} s ne
            suffit pas ; il se poursuit seul.{' '}
            {casesDeLaGrille(BORNES_DEFAUT) <= tour.cases && (
              <Button type="button" variant="outline" size="sm" className="min-h-11" onClick={() => setBornes(BORNES_DEFAUT)}>
                Reprendre la grille de {casesDeLaGrille(BORNES_DEFAUT)} cases
              </Button>
            )}
          </p>
        )}
        {peutGerer && !lectureSeule && (
          <Button onClick={lancer} disabled={suivi.enCours || relectureAttendue || aucunOptimisable || !detailLu} data-testid="acal469-lancer">
            {suivi.enCours || relectureAttendue ? 'Balayage en cours…' : 'Lancer'}
          </Button>
        )}
        {(suivi.enCours || relectureAttendue) && <Spinner />}
      </div>

      {refus && (
        <p className="text-sm text-danger" role="alert" data-testid="acal469-refus">
          {/* R42-12 — `pan` : la phrase du serveur nomme déjà le pan, pas de préfixe brut « pan : ». */}
          {refus.champ && CHAMP_DE_LA_GRILLE.test(refus.champ) ? `${refus.champ} : ` : ''}{refus.motif}
        </p>
      )}

      {relectureAttendue && (
        <p className="text-sm text-muted-foreground" role="status" data-testid="lot52-relecture">
          Le serveur tarde à répondre : nouvelle lecture du balayage dans un instant.
        </p>
      )}
      {suiviPerdu && (
        <div className="flex flex-wrap items-center gap-3" role="alert" data-testid="lot52-suivi-perdu">
          <p className="text-sm text-danger">
            Le suivi du balayage a été interrompu : le serveur ne répond plus. Les cases déjà calculées ne sont pas
            perdues : « Relire le balayage » les affiche dès qu’il répond.
          </p>
          <Button variant="outline" className="min-h-11" onClick={relireLeBalayage} data-testid="lot52-relire">
            Relire le balayage
          </Button>
        </div>
      )}

      {dernier && (
        <p className="text-sm text-muted-foreground" role="status" data-testid="lot63-dernier-balayage">
          Dernier balayage du {dateHeureMaroc(dernier.le)}, optimisé pour{' '}
          {dernier.critere?.mois ? nomDuMois(dernier.critere.mois) : 'toute l’année'}
          {dernier.pan != null ? ` — pan n° ${dernier.pan}` : ''}.
        </p>
      )}
      {dernier?.perime && (
        <div className="flex items-start gap-2 rounded-md border border-warning/40 bg-warning/10 p-3 text-sm" role="status" data-testid="lot63-perime">
          <AlertTriangle size={16} className="mt-0.5 shrink-0 text-warning" aria-hidden="true" />
          <span>{dernier.motif_perime}</span>
        </div>
      )}

      {resultat && resultat.complete === false && (
        <div className="flex items-start gap-2 rounded-md border border-warning/40 bg-warning/10 p-3 text-sm" data-testid="acal469-incomplet">
          <AlertTriangle size={16} className="mt-0.5 shrink-0 text-warning" aria-hidden="true" />
          <span>
            Balayage incomplet : certaines cases n’ont pas pu être calculées
            {Array.isArray(resultat.socle_manquant) && resultat.socle_manquant.length
              ? ` (${resultat.socle_manquant.join(', ')})` : ''}.
          </span>
        </div>
      )}

      {resultat?.manque?.motif && (
        /* ACAL2115 — arrêté au temps permis (ou client parti) : les cases faites sont là, la phrase dit le reste. */
        <div className="flex items-start gap-2 rounded-md border border-warning/40 bg-warning/10 p-3 text-sm" data-testid="acal2115-partiel">
          <AlertTriangle size={16} className="mt-0.5 shrink-0 text-warning" aria-hidden="true" />
          <span>{resultat.manque.motif}</span>
        </div>
      )}

      {grille.length > 0 && (
        <table className="w-full text-sm" data-testid="acal469-grille">
          <thead>
            <tr>
              {colonnes.map((a) => <th key={a.nom} className="text-left">{a.libelle}</th>)}
              <th className="text-right">P50 (kWh)</th>
              <th className="text-right">kWh/kWc</th>
              {aPoseActuelle && <th className="text-left" />}
            </tr>
          </thead>
          <tbody>
            {grille.map((l, i) => (
              <tr key={i}>
                {colonnes.map((a) => <td key={a.nom}>{formatNumber(l[a.nom], { decimals: 0 })}</td>)}
                <td className="text-right">{formatNumber(l.p50_kwh, { decimals: 0 })}</td>
                <td
                  className="text-right" data-testid="acal469-case"
                  style={{ background: fondDeCase(l.rendement_specifique_kwh_kwc, bas, haut) }}
                >
                  {formatNumber(l.rendement_specifique_kwh_kwc, { decimals: 1 })}
                </td>
                {aPoseActuelle && (
                  <td data-testid={l.reference ? 'lot54-pose-actuelle' : undefined}>
                    {l.reference ? 'Pose actuelle' : ''}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {resultat && !comparable && !enCours && (
        <p className="text-sm" role="status" data-testid="lot52-cases">
          {grille.length} case calculée sur {casesDemandees} : il faut au moins deux cases calculées pour les comparer.
          {' '}Relancez le balayage (« Lancer ») {casesDemandees > grille.length
            ? 'pour calculer les autres.' : 'avec une grille d’au moins deux cases.'}
        </p>
      )}
      {optimum && (
        <p className="text-sm" data-testid="acal469-optimum">
          Optimum{resultat.manque ? ` parmi les ${grille.length} cases calculées` : ''} : {colonnes.map((a) => `${a.libelle} ${formatNumber(optimum[a.nom], { decimals: 0 })}`).join(' · ')}
          {' — '}{formatNumber(optimum.rendement_specifique_kwh_kwc, { decimals: 1 })} kWh/kWc
          {optimum.reference === true ? ' (pose actuelle)' : ''}
        </p>
      )}
      <OptimumDuMois resultat={comparable && !enCours ? resultat : null} mois={moisAffiche} onAppliquer={appliquable ? appliquer : null} />
      {appliquable && (
        <Button onClick={() => appliquer()} data-testid="acal469-appliquer">Appliquer l’optimum</Button>
      )}
      {message && <p className="text-sm" role="status" data-testid="acal469-message">{message}</p>}
    </Card>
  )
}
