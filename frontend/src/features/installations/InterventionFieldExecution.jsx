// F5–F8 — panneaux d'exécution terrain d'une intervention, montés dans le
// volet détail de la page Interventions :
//   * F5 — liste de préparation (matériel du chantier + outils du kit), cases
//     « chargé », pourcentage, confirmation « Tout est chargé » (requise pour
//     quitter « À préparer »), drapeau « manquant » → bon de commande brouillon.
//   * F6 — départ-dépôt / check-in GPS (géolocalisation navigateur, aucun
//     service externe) / retour, et distance-au-site.
//   * F7/F8 — capture guidée par shot list (avant/pendant/après), galerie, et
//     checklist des photos obligatoires manquantes (garde « Terminée »).
// Tout le texte est en français ; les identifiants techniques restent en anglais.
import { nomCreneau } from './nomsCreneaux'
import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  CheckCircle2, MapPin, Navigation, Truck, Camera, Trash2, AlertTriangle,
  PackageCheck, ShoppingCart, Images, RotateCw, Upload, X, Phone, UserPlus,
  ShieldCheck, Wrench, Clock, ChevronLeft, ChevronRight, Mic, ScanBarcode, Check, CloudUpload, Smartphone, ImageOff, PenLine,
} from 'lucide-react'
import installationsApi from '../../api/installationsApi'
import BoutonAide from './terrain/BoutonAide'
import useAideTerrain from './terrain/useAideTerrain'
import AidePosee from '../onboarding/priseEnMain/AidePosee'
import savApi from '../../api/savApi'
import fetchAllPages from '../../utils/fetchAllPages'
import {
  Button, Badge, Spinner, Skeleton, Checkbox, Progress, toast,
  Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription,
} from '../../ui'
import { dateHeureMaroc, formatDate, formatNumber } from '../../lib/format'
import { telHref } from '../../lib/contactLinks'
import { downloadVCard } from '../../lib/vcard'
import {
  withOfflineFallback, FIELD_OPS, BINARY_OPS, queuePhoto, OutboxQuotaError, binaryOutbox, fieldOutbox,
} from './offline/fieldOutbox'
import { estConflit } from './offline/outbox'
import { makeOpId, notifyOfflineOutboxChange } from '../../lib/offlineOutbox'
import { useFieldOutbox } from './offline/useFieldOutbox'
import { toastWithUndo } from '../../lib/toast'
import { useConfirm } from '../../providers/confirm-context'
import { suivreEnvoi } from './offline/envoisEnCours'
import ConsentementGpsBloquant, { consentementBloquant } from './ConsentementGpsBloquant'
import { fuseauMaroc, heureMaroc, todayLocalIso } from '../../lib/dateLocale'
// EZ8 — le badge de synchro est monté LÀ où les photos partent en file.
import OfflineSyncIndicator from './offline/OfflineSyncIndicator'
import {
  useSuppressionAvecMotif, SafetyPanel, SerialsPanel, MemosPanel,
  FichePanel, ConsommationPanel, ReservesPanel, ToolReturnPanel,
} from './InterventionCapturePanels'
import PlanPoseTerrain from './PlanPoseTerrain'
import { SignatureClientPanel } from './SignatureClientPanel'
import CameraCapture from '../pwa/CameraCapture'
// fix-tel S2 — « Sur le toit » est une route plein écran : le verrou d'écran local reste monté.
import AppLockGate from '../pwa/AppLockGate'
import { compressPhotoForUpload } from '../../pages/preferences/prefs'
import ChantierChecklist from '../../pages/installations/ChantierChecklist'
import {
  makeCapturedPage, rotatePageInList, removePageFromList, rotateImageBlob,
} from '../ged/capture'
import { garantieLabel, garantieColor } from '../sav/equipement'
import { TICKET_OPEN_STATUSES, TICKET_STATUS_LABELS } from '../sav/ticketStatuses'
import { phraseEquipements, phraseTicketsSav } from './fiche/phrases'
import { brouillonDuMot, etatJournee, finDeJourneeLe } from './terrain/etatJournee'
import { garderDepuisImage, lireVignette } from './terrain/vignettes'
import { lireAvecCopie, lirePhotos, lirePreparation, lireSecurite, lireSeriesAttendues } from './terrain/copieTerrain'
import { motifPhotoSecurite, usePhotoSecurite } from './terrain/photoSecurite'
import AvisPhotoSecurite from './terrain/AvisPhotoSecurite'
import {
  arretAvecSaisies, direRefus, lireCoches, pointsAvecCoches, preparationAvecCoches, renvoyerRefus, useSaisiesEnAttente,
  useArretAvecHeures, useGesteGarde, oublierSaisie,
} from './terrain/saisiesEnAttente'
import { phraseDuRefus, raisonEchec } from './terrain/raisonEchec'
import PastilleEnvoi from './terrain/PastilleEnvoi'
import ChargementNonConfirme from './terrain/ChargementNonConfirme'
import { ecritureOuverte } from './ecritures'
import { readCache } from '../offlinesync/readCache'
import { surTourneeTardive } from '../offlinesync/lectureRapide'

// N91/F21 — message commun quand une action a été MISE EN FILE (hors-ligne) :
// elle se synchronisera toute seule au retour du réseau.
const QUEUED_MSG = 'Hors ligne — enregistré, synchro au retour du réseau.'

// EZ8 — une photo n'est PLUS perdue sur une coupure réseau : elle part dans la
// file BINAIRE de l'outbox terrain EXISTANT (jamais un 2ᵉ outbox — VX105 ×3) et
// se rejoue toute seule au retour du réseau. Le message « reprenez-la » ne reste
// que pour ce qui n'a VRAIMENT pas pu être filé (stockage saturé).
function isNetworkFailure(err) {
  return (typeof navigator !== 'undefined' && navigator.onLine === false) || !err?.response
}

// Revue chantier 26/10/2026 — position BEST-EFFORT d'une photo : un seul
// `getCurrentPosition` (3 s max, position récente acceptée). Ne rejette
// JAMAIS : sans GPS (refus, délai, navigateur), seule l'heure de l'appareil
// part — l'upload n'attend jamais plus de 3 s ni n'échoue pour ça.
function positionPhoto(timeoutMs = 3000) {
  const client_ts = new Date().toISOString()
  const geo = typeof navigator !== 'undefined' ? navigator.geolocation : null
  if (!geo?.getCurrentPosition) return Promise.resolve({ client_ts })
  return new Promise((resolve) => {
    let fini = false
    const finir = (valeur) => { if (!fini) { fini = true; resolve(valeur) } }
    const minuterie = setTimeout(() => finir({ client_ts }), timeoutMs)
    try {
      geo.getCurrentPosition(
        (pos) => {
          clearTimeout(minuterie)
          finir({
            lat: pos.coords.latitude, lng: pos.coords.longitude,
            accuracy_m: pos.coords.accuracy, client_ts,
          })
        },
        () => { clearTimeout(minuterie); finir({ client_ts }) },
        { enableHighAccuracy: false, timeout: timeoutMs, maximumAge: 60000 },
      )
    } catch { clearTimeout(minuterie); finir({ client_ts }) }
  })
}

// Refus du serveur : jamais couvert par une copie (même règle que copieTerrain).
const estRefus = (err) => [401, 403, 404].includes(err?.response?.status)

function useAuRetourDuReseau(relire) {
  useEffect(() => {
    window.addEventListener('online', relire)
    return () => window.removeEventListener('online', relire)
  }, [relire])
}

// Les photos de CETTE intervention encore gardées sur le téléphone (une photo refusée n'attend plus).
const photosEnAttente = (saisies, id) => saisies.photos.filter((o) => (
  o.op_type === BINARY_OPS.PHOTO_INTERVENTION && !o.serverError && String(o.meta?.intervention) === String(id)))

// Met la photo en file, ou dit HONNÊTEMENT qu'elle n'a pas pu l'être.
// `blob` est la photo DÉJÀ compressée (VX77) — jamais l'original de 4-8 Mo.
async function filerPhoto(blob, { intervention, slot, geo }) {
  try {
    await queuePhoto(blob, { intervention, slot, geo })
    return true
  } catch (e) { direPhotoPerdue(e); return false }
}
function direPhotoPerdue(e) {
  toast.error(e instanceof OutboxQuotaError || e?.quota ? e.message
    : 'Photo NON envoyée — réseau indisponible et mise en file impossible. '
      + 'Reprenez-la au retour du réseau.', { duration: Infinity })
}

// Envoi d'UNE photo (PhotosPanel, « Sur le toit » et la photo « chantier
// nettoyé » de Fin de journée : le même geste).
// Tour 5 — la photo est d'abord GARDÉE dans la file, puis envoyée en fond : 12 Mpx en 3G prenaient sept secondes,
// boutons éteints. La promesse rend `true` dès qu'elle est gardée ; `apresEnvoi` est appelé quand le serveur l'a.
// eslint-disable-next-line react-refresh/only-export-components -- geste partagé avec terrain/FinDeJournee (ACHT1517)
export function envoyerPhoto(id, file, slot, { clientOpId = makeOpId(), apresEnvoi, fileDite = false } = {}) {
  // Compté « à envoyer » dès la prise : compression et position comprises.
  return suivreEnvoi(async () => {
    // VX77 — compresse AVANT la file (bord long ≤1600px, JPEG q0.75) : la
    // photo brute d'un appareil moderne (4-8 Mo) fait caler/timeout la 3G
    // rurale. Les PDF/SVG passent intouchés (compressImage() no-op).
    // NTMOB12 — respecte la préférence « Qualité photo » (Mes préférences).
    const [blob, geo] = await Promise.all([compressPhotoForUpload(file), positionPhoto()])
    try {
      await queuePhoto(blob, { intervention: id, slot, geo, clientOpId })
    } catch (plein) {
      // Téléphone plein : reste l'envoi direct, si le réseau répond.
      try { await installationsApi.ajouterPhotoMuet(id, blob, slot, undefined, geo) }
      catch (err) {
        if (!isNetworkFailure(err)) throw err
        direPhotoPerdue(plein)
        return false
      }
      toast.success('Photo ajoutée.')
      apresEnvoi?.()
      return true
    }
    partirEnFond(clientOpId, apresEnvoi, fileDite)
    return true
  })
}
// `fileDite` : l'écran marque déjà la photo « à envoyer » — aucun message ne vient couvrir ses étapes.
async function partirEnFond(cle, apresEnvoi, fileDite) {
  if (navigator.onLine !== false) await binaryOutbox.flush().catch(() => null)
  const reste = (await binaryOutbox.pending().catch(() => [])).find((o) => o.client_op_id === cle)
  notifyOfflineOutboxChange()
  if (reste?.serverError) toast.error(`Photo refusée : ${reste.serverError}`)
  else if (reste) { if (!fileDite) toast.success('Photo en file — envoi automatique au retour du réseau.') }
  else { toast.success('Photo ajoutée.'); apresEnvoi?.() }
}

// Tour 3 (T3-J2) — feuille fermée avant « Envoyer » : la rafale rejoint la file d'envoi, jamais perdue.
async function garderRafale(id, pages, ensuite) {
  let gardees = 0
  for (const p of pages) {
    const oriente = p.rotation === 0 ? p.file : await rotateImageBlob(p.file, p.rotation).catch(() => p.file)
    const blob = await compressPhotoForUpload(oriente).catch(() => oriente)
    if (await filerPhoto(blob, { intervention: id, slot: p.slot?.cle })) gardees += 1
  }
  if (!gardees) return
  const s = gardees > 1 ? 's' : ''
  toast.success(`${gardees} photo${s} de la rafale gardée${s} : l’envoi se fait tout seul.`)
  if (navigator.onLine !== false) {
    await binaryOutbox.flush().catch(() => null)
    notifyOfflineOutboxChange()
  }
  ensuite?.()
}

function photoUploadError(err) {
  // Erreur APPLICATIVE (le serveur a répondu) : à voir tout de suite, jamais
  // filée — la refiler ne ferait que rejouer le même refus.
  toast.error(err?.response?.data?.detail ?? 'Téléversement impossible.')
}

const PHASES = [
  ['avant', 'Avant'],
  ['pendant', 'Pendant'],
  ['apres', 'Après'],
]

// ── F5 — Liste de préparation ────────────────────────────────────────────────
// Une ligne à cocher. Coche refusée par le serveur : l'état se lit, sans case à appuyer.
function LigneACocher({ ouverte, fait, busy, onCocher, children }) {
  const Ligne = ouverte ? 'label' : 'div'
  return (
    <Ligne className="flex items-center gap-2 rounded border border-border p-2">
      {ouverte && <Checkbox checked={fait} disabled={busy} onCheckedChange={(v) => onCocher(!!v)} />}
      {children}
      {!ouverte && <Badge tone={fait ? 'success' : 'neutral'}>{fait ? 'Chargé' : 'À charger'}</Badge>}
    </Ligne>
  )
}
// Confirmation refusée par le serveur : ni bouton ni consigne ; « Tout est chargé » se lit une fois confirmé.
function ConfirmationCharge({ confirme, aEnvoyer, complet, ouverte, busy, onConfirmer }) {
  if (!ouverte) {
    return confirme && <Badge tone="success" className="self-start"><CheckCircle2 className="size-3" aria-hidden="true" /> Tout est chargé</Badge>
  }
  return (
    <>
      <Button size="sm" data-aide="geste-cocher-materiel" onClick={onConfirmer} disabled={busy || confirme || !complet}
        variant={confirme ? 'success' : 'default'}>
        {confirme ? (
          <><CheckCircle2 className="size-4" aria-hidden="true" /> {aEnvoyer ? 'Tout est chargé — à envoyer' : 'Tout est chargé'}</>
        ) : 'Confirmer « Tout est chargé »'}
      </Button>
      {!confirme && (
        <p className="text-[11.5px] text-muted-foreground">
          La confirmation « Tout est chargé » est requise avant de quitter
          « À préparer ».
        </p>
      )}
    </>
  )
}
// Manques → bon de commande brouillon. Le serveur refuserait la commande : le compte reste lu, sans bouton.
function ManquesDuChantier({ nb, ouvert, busy, onCommander }) {
  if (!(nb > 0)) return null
  if (!ouvert) return <p className="text-muted-foreground">Lignes manquantes : {nb}</p>
  return (
    <Button size="sm" variant="outline" onClick={onCommander} disabled={busy}>
      <PackageCheck className="size-4" aria-hidden="true" />
      Commander les manques ({nb})
    </Button>
  )
}
export function PreparationPanel({ intervention, onChanged, versDemandeAchat = true }) {
  const id = intervention.id
  const navigate = useNavigate()
  const [lue, setLue] = useState(null)
  const [copieDu, setCopieDu] = useState(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)

  // B11 — la liste se relit sur la copie du téléphone quand le réseau manque.
  const load = useCallback(() => lirePreparation(id)
    .then((r) => { setLue(r.data); setCopieDu(r.copieDu) })
    .catch(() => setLue(null))
    .finally(() => setLoading(false)), [id])
  useEffect(() => { load() }, [load])
  const { ops } = useSaisiesEnAttente(load)
  const chargement = useGesteGarde(lue, ops, FIELD_OPS.CONFIRMER_CHARGE, id)
  const prep = preparationAvecCoches(lue, ops, id)

  const toggleMateriel = async (ligne, charge) => {
    setBusy(true)
    try {
      const r = await withOfflineFallback(
        () => installationsApi.cocherMateriel(id, ligne.id, charge),
        FIELD_OPS.COCHER_MATERIEL, { intervention: id, ligne: ligne.id, charge })
      if (r.queued) {
        // Hors ligne : reflète l'état localement (l'op est filée) et resync au
        // retour réseau.
        setLue((p) => p && ({
          ...p,
          materiel: (p.materiel ?? []).map((l) => l.id === ligne.id ? { ...l, charge } : l),
        }))
        toast.success(QUEUED_MSG)
      // ERR-QAH-CHANTIERS-PREPARATION-MATERIEL-DISAPPEARS — `withOfflineFallback`
      // enveloppe la réponse en ligne dans `{ queued, data }` où `data` est la
      // réponse AXIOS BRUTE (pas encore désenveloppée) : il faut lire `r.data.data`
      // (le corps JSON) et non `r.data` (l'objet AxiosResponse), sinon `prep` perd
      // `materiel`/`outils`/`completion` et l'écran se vide.
      } else { setLue(r.data.data) }
      onChanged?.()
    } catch { toast.error('Mise à jour impossible.') } finally { setBusy(false) }
  }
  const toggleOutil = async (ligne, coche) => {
    setBusy(true)
    try {
      const r = await withOfflineFallback(
        () => installationsApi.cocherOutil(id, ligne.id, coche),
        FIELD_OPS.COCHER_OUTIL, { intervention: id, ligne: ligne.id, coche })
      if (r.queued) {
        setLue((p) => p && ({
          ...p,
          outils: (p.outils ?? []).map((l) => l.id === ligne.id ? { ...l, coche } : l),
        }))
        toast.success(QUEUED_MSG)
      // ERR-QAH-CHANTIERS-PREPARATION-MATERIEL-DISAPPEARS — même correctif que
      // `toggleMateriel` ci-dessus : `r.data.data`, pas `r.data`.
      } else { setLue(r.data.data) }
      onChanged?.()
    } catch { toast.error('Mise à jour impossible.') } finally { setBusy(false) }
  }
  const confirmer = async () => {
    setBusy(true)
    try {
      // Des cases attendent encore leur envoi : la confirmation prend la même file et part après elles.
      const enAttente = ops.some((o) => [FIELD_OPS.COCHER_MATERIEL, FIELD_OPS.COCHER_OUTIL].includes(o.op_type)
        && !o.serverError && String(o.payload?.intervention) === String(id))
      const r = await withOfflineFallback(
        () => (enAttente ? Promise.reject(new Error('à la suite des cases')) : installationsApi.confirmerCharge(id)),
        FIELD_OPS.CONFIRMER_CHARGE, { intervention: id })
      if (!r.queued) setLue(r.data.data)
      onChanged?.()
      toast.success(r.queued ? QUEUED_MSG : 'Préparation confirmée — « Tout est chargé ».')
    } catch (e) {
      toast.error(e?.response?.data?.detail ?? 'Toutes les lignes doivent être cochées.')
    } finally { setBusy(false) }
  }
  const commander = async () => {
    setBusy(true)
    try {
      const r = await installationsApi.commanderManques(id)
      toast.success(`Bon de commande brouillon créé (${r.data.nb_lignes} ligne(s)).`)
    } catch (e) {
      toast.error(e?.response?.data?.detail ?? 'Commande impossible.')
    } finally { setBusy(false) }
  }

  if (loading) return (
    <p className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
      <Spinner className="size-4" /> Chargement de la préparation…
    </p>
  )
  if (!prep) return (
    <p className="py-4 text-sm text-muted-foreground">Préparation indisponible.</p>
  )

  const completion = prep.completion ?? 0
  const allChecked = (prep.materiel ?? []).every((m) => m.charge)
    && (prep.outils ?? []).every((o) => o.coche)

  return (
    <div className="flex flex-col gap-4 py-2 text-sm">
      {copieDu && (
        <p role="status" className="rounded border border-border p-2 text-[13px]">
          Sans réseau : liste gardée sur le téléphone le {dateHeureMaroc(copieDu)}. Vos cases et « Tout est chargé » partent au retour du réseau.
        </p>
      )}
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between">
          <span className="text-muted-foreground">Préparation</span>
          <span className="font-medium">{completion}%</span>
        </div>
        <Progress value={completion} />
      </div>

      {/* ── Matériel (nomenclature gelée du chantier) ── */}
      <div className="flex flex-col gap-1.5">
        <span className="text-muted-foreground">Matériel</span>
        {(prep.materiel ?? []).length === 0
          ? <span className="text-muted-foreground">Aucun matériel à préparer.</span>
          : (prep.materiel ?? []).map((m) => (
            <LigneACocher key={m.id} fait={m.charge} busy={busy} onCocher={(v) => toggleMateriel(m, v)}
              ouverte={ecritureOuverte(intervention, 'cocher_materiel')}>
              <span className="flex-1">{m.designation}</span>
              <Badge tone="neutral">× {formatNumber(m.quantite_requise, { maxDecimals: 2 })}</Badge>
              {m.manquant && (
                <Badge tone="danger" title={`Manque ${formatNumber(m.quantite_manquante, { maxDecimals: 2 })}`}>
                  <AlertTriangle className="size-3" aria-hidden="true" /> Manquant
                </Badge>
              )}
            </LigneACocher>
          ))}
      </div>

      {/* ── Outils (kit d'outillage) ── */}
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between">
          <span className="text-muted-foreground">Outillage</span>
          {prep.kit_nom && <Badge tone="info">{prep.kit_nom}</Badge>}
        </div>
        {(prep.outils ?? []).length === 0
          ? <span className="text-muted-foreground">Aucun kit d'outillage sélectionné.</span>
          : (prep.outils ?? []).map((o) => (
            <LigneACocher key={o.id} fait={o.coche} busy={busy} onCocher={(v) => toggleOutil(o, v)}
              ouverte={ecritureOuverte(intervention, 'cocher_outil')}>
              <span className="flex-1">{o.libelle}</span>
            </LigneACocher>
          ))}
      </div>

      <ManquesDuChantier nb={prep.nb_manques} busy={busy} onCommander={commander}
        ouvert={ecritureOuverte(intervention, 'commander_manques')} />

      {/* VX227 — un besoin NON prévu par la nomenclature part vers une nouvelle
          demande d'achat, chantier pré-sélectionné (le tap ouvre la DA avec le
          contexte terrain déjà renseigné, sans ressaisie). */}
      {/* fin-tel — sur le téléphone (« Tout le détail »), pas de saut vers la page
          bureau des demandes d'achat : « Il me manque du matériel » de Ma journée
          sert le technicien, sans aucun prix. */}
      {versDemandeAchat && intervention.installation && (
        <Button size="sm" variant="ghost" disabled={busy}
          onClick={() => navigate(
            `/chantiers/demandes-achat?chantier=${intervention.installation}&intervention=${id}`)}>
          <ShoppingCart className="size-4" aria-hidden="true" />
          Autre besoin non prévu → Nouvelle demande d'achat
        </Button>
      )}

      {/* ── Confirmation « Tout est chargé » ── */}
      <ConfirmationCharge confirme={prep.tout_charge || chargement.fait} aEnvoyer={chargement.aEnvoyer}
        complet={allChecked} busy={busy} onConfirmer={confirmer}
        ouverte={ecritureOuverte(intervention, 'confirmer_charge')} />
    </div>
  )
}

// Écrans plein écran (sans barre) : tant que la journée se lit, ou si elle n'est pas lue, le retour reste offert.
export const RetourMaJournee = () => (
  <Link to="/ma-journee" className="inline-flex min-h-12 items-center underline">Retour à Ma journée</Link>)
export const JourneeEnLecture = () => (
  <div className="flex flex-col items-start gap-1 p-4 text-sm">
    <p role="status" className="flex items-center gap-2"><Spinner className="size-4" /> Chargement…</p>
    <RetourMaJournee />
  </div>)

// Pourquoi une lecture manque : « reserve » (403, relire ne changera rien) ou « echec » ; `null` = lue.
const manqueDe = (lecture) => (lecture.status === 'fulfilled' ? null
  : lecture.reason?.response?.status === 403 ? 'reserve' : 'echec')
const lignesDe = (lecture) => {
  const rows = lecture.status === 'fulfilled' ? lecture.value : []
  return Array.isArray(rows) ? rows : (rows?.results ?? [])
}
const RIEN_LU = { equipements: [], tickets: [], dateMes: null, ticketsSav: null, parc: null, manques: {} }

function useInfosClient(installationId) {
  const [infos, setInfos] = useState(RIEN_LU)
  const [loading, setLoading] = useState(true)
  const [essai, setEssai] = useState(0)
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- load-on-mount loading state (D-ENF22)
    if (!installationId) { setLoading(false); return undefined }
    let alive = true
    setLoading(true)
    const toutes = (lire, filtres) => fetchAllPages((page, { page_size: pageSize } = {}) =>
      lire({ installation: installationId, ...filtres, page, page_size: pageSize }, { suppressErrorToast: true }).then((r) => r.data))
    Promise.allSettled([
      toutes(savApi.getEquipements), toutes(savApi.getTickets, { ouvert: 'tous' }),
      installationsApi.getInstallation(installationId),
    ]).then(([eq, tk, inst]) => {
      if (!alive) return
      const fiche = inst.status === 'fulfilled' ? inst.value.data : null
      setInfos({
        equipements: lignesDe(eq), tickets: lignesDe(tk),
        dateMes: fiche?.date_mise_en_service ?? null,
        ticketsSav: fiche?.tickets_sav ?? null, // P47-05 : { nombre, visibles, code, motif }
        parc: fiche?.equipements_parc ?? null, // même forme ; absent = rien n'est affirmé
        manques: { equipements: manqueDe(eq), tickets: manqueDe(tk), fiche: manqueDe(inst) },
      })
    }).finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [installationId, essai])
  return { ...infos, loading, relire: () => setEssai((n) => n + 1) }
}

const RESERVES = 'réservés : votre profil ne permet pas de les lire.'
// La phrase servie d'abord ; sans elle, une lecture refusée ou ratée n'est jamais dite « aucun ».
const phraseDuParc = ({ parc, equipements, manques }) =>
  phraseEquipements(parc, equipements.length, 'Aucun équipement enregistré.')
    ?? { reserve: `Équipements ${RESERVES}`, echec: 'Équipements non chargés.' }[manques.equipements] ?? null
const phraseDesTickets = ({ ticketsSav, tickets, manques }) => (!ticketsSav && manques.tickets === 'reserve'
  ? `Tickets SAV ${RESERVES}`
  : phraseTicketsSav(ticketsSav, tickets.length, 'Aucun ticket SAV ouvert.') ?? 'Aucun ticket SAV ouvert.')

// ── VX107 — Résumé client LECTURE SEULE (garantie + dernier ticket SAV +
//    mise en service). « C'est encore sous garantie ? Vous êtes déjà venus ? »
//    répondu sur site sans appeler le bureau ni ouvrir la fiche de 1 600 lignes.
//    Mêmes appels savApi déjà en prod (InstallationDetail) — aucune route
//    nouvelle, ZÉRO écriture. (Migre vers RecordShell quand ARC46 atterrira.)
function ClientInfoPanel({ intervention }) {
  const installationId = intervention.installation
  const infos = useInfosClient(installationId)
  const { equipements, tickets, dateMes, loading, relire } = infos

  if (!installationId) return null
  if (loading) return (
    <div className="flex items-center gap-2 rounded border border-border bg-muted/40 p-2 text-[12px] text-muted-foreground">
      <Spinner className="size-3.5" /> Chargement des infos client…
    </div>
  )

  const mainEq = equipements[0]
  const phraseParc = phraseDuParc(infos)
  // Dernier ticket OUVERT (le plus récent) — jamais un ticket clos.
  const lastOpen = [...tickets]
    .filter((t) => TICKET_OPEN_STATUSES.includes(t.statut))
    .sort((a, b) => String(b.date_creation ?? '').localeCompare(String(a.date_creation ?? '')))[0]

  return (
    <div className="flex flex-col gap-1.5 rounded border border-border bg-muted/40 p-2 text-[12.5px]">
      <span className="font-medium">Infos client</span>
      {/* Garantie du matériel principal. Liste vide : la phrase de `equipements_parc` (compte ou motif) ;
          sans cette clé rien n'est dit, « aucun » et « réservé » ne se distinguent pas. */}
      {!mainEq && phraseParc && (
        <div className="flex items-center gap-1.5 text-muted-foreground">
          <ShieldCheck className="size-3.5 shrink-0" aria-hidden="true" />
          <span>{phraseParc}</span>
        </div>
      )}
      {mainEq && (
        <div className="flex items-center gap-1.5">
          <ShieldCheck className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span className="flex min-w-0 flex-wrap items-center gap-1 [overflow-wrap:anywhere]">
            <span className="text-muted-foreground">{mainEq.designation || mainEq.produit_nom || 'Matériel'} :</span>
            <span style={{ color: garantieColor(mainEq) }} className="font-medium">
              {garantieLabel(mainEq)}
            </span>
            {equipements.length > 1 && (
              <span className="text-muted-foreground">+ {equipements.length - 1} autre(s)</span>
            )}
          </span>
        </div>
      )}
      {/* Dernier ticket SAV ouvert. */}
      <div className="flex items-center gap-1.5">
        <Wrench className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
        {lastOpen ? (
          // P49-04 — la description passe à la ligne : en une seule ligne, elle sortait du cadre.
          <span className="flex min-w-0 flex-wrap items-center gap-1 [overflow-wrap:anywhere]">
            <span className="font-medium">{lastOpen.reference}</span>
            <Badge tone="warning">{TICKET_STATUS_LABELS[lastOpen.statut] ?? lastOpen.statut}</Badge>
            {lastOpen.description && (
              <span className="min-w-0 text-muted-foreground">— {lastOpen.description}</span>
            )}
          </span>
        ) : (
          <span className="text-muted-foreground">
            {phraseDesTickets(infos)}
          </span>
        )}
      </div>
      {/* Date de mise en service. */}
      {dateMes && (
        <div className="flex items-center gap-1.5 text-muted-foreground">
          <Clock className="size-3.5 shrink-0" aria-hidden="true" />
          <span>Mise en service le {formatDate(dateMes)}</span>
        </div>
      )}
      {Object.values(infos.manques).includes('echec') && (
        <Button variant="outline" className="min-h-12 self-start" onClick={relire}>
          <RotateCw className="size-4" aria-hidden="true" /> Réessayer
        </Button>
      )}
    </div>
  )
}

// ── F6 — Trajet & check-in GPS ───────────────────────────────────────────────
// Un geste déjà fait reste proposé, pour corriger son heure : le bouton dit ce qu'il fait, l'heure est lue au-dessus.
function GesteHeure({ fait, icone: Icone, premier, refaire, ...bouton }) {
  const Signe = fait ? PenLine : Icone
  return <Button size="sm" variant="outline" {...bouton}><Signe className="size-4" aria-hidden="true" /> {fait ? refaire : premier}</Button>
}
// Départ et arrivée relèvent la position : route ouverte mais notice pas encore acceptée, la phrase dit où l'accepter.
function GestesTrajet({ intervention, aEnvoyer, busy, onDepart, onArrivee, onRetour }) {
  const { depart_depot_le: depart, arrivee_site_le: arrivee, retour_depot_le: retour } = intervention
  // Un geste gardé sur le téléphone ne se repropose pas avant d'être parti : il serait noté deux fois.
  const departOuvert = !aEnvoyer.has('depart_depot_le') && ecritureOuverte(intervention, 'depart_depot')
  const arriveeOuverte = !aEnvoyer.has('arrivee_site_le') && ecritureOuverte(intervention, 'checkin')
  const position = ecritureOuverte(intervention, 'position')
  return (
    <>
      {!position && (departOuvert || arriveeOuverte) && (
        <p>Acceptez d&apos;abord la notice de position dans «&nbsp;<Link to="/ma-journee" className="underline">Ma journée</Link>&nbsp;».</p>
      )}
      <div className="flex flex-wrap gap-2">
        {departOuvert && position && (
          <GesteHeure fait={depart} icone={Truck} premier="Départ dépôt" refaire="Changer l’heure du départ dépôt"
            onClick={onDepart} disabled={busy} />
        )}
        {/* Une fois l'arrivée notée, ce n'est plus le geste à faire : plus de bouton plein. */}
        {arriveeOuverte && position && (
          <GesteHeure fait={arrivee} icone={Navigation} premier="Check-in (arrivée)" refaire="Changer l’heure d’arrivée"
            variant={arrivee ? 'outline' : undefined} data-aide="geste-pointer-arrivee" onClick={onArrivee} disabled={busy} />
        )}
        {!aEnvoyer.has('retour_depot_le') && ecritureOuverte(intervention, 'retour') && (
          <GesteHeure fait={retour} icone={Truck} premier="Retour dépôt" refaire="Changer l’heure du retour dépôt"
            onClick={onRetour} disabled={busy} />
        )}
      </div>
    </>
  )
}
export function TrajetPanel({ intervention: servi, onChanged }) {
  const id = servi.id
  const { la: intervention, aEnvoyer } = useArretAvecHeures(servi, useSaisiesEnAttente().ops)
  const [busy, setBusy] = useState(false)
  const confirmer = useConfirm()

  // Tour 5 — un geste qui remplace une heure notée, ou qui termine la journée (le retour), se confirme puis laisse
  // « Annuler » quelques secondes. Il attend dans la file avec l'heure de l'appui : écran fermé, il part quand même.
  const poserAvecAnnuler = async (opType, payload, quoi, clientTs) => {
    const cle = await fieldOutbox.enqueue(opType, payload, { clientTs })
    notifyOfflineOutboxChange()
    const enFile = async () => (await fieldOutbox.pending()).find((o) => o.client_op_id === cle)
    const annuler = async () => {
      if (!(await enFile())) { toast.error('Trop tard pour annuler : l’heure est déjà envoyée. Prévenez votre responsable.'); return }
      oublierSaisie(cle)
      await fieldOutbox.discard(cle)
      notifyOfflineOutboxChange()
    }
    const envoyer = async () => {
      if (navigator.onLine === false) return
      await fieldOutbox.flush().catch(() => null)
      const reste = await enFile()
      notifyOfflineOutboxChange()
      if (reste?.serverError) toast.error(`${quoi}, heure non enregistrée : ${reste.serverError}`)
      else if (!reste) onChanged?.()
    }
    toastWithUndo({ message: `${quoi} : ${heureMaroc(clientTs)}.`, onUndo: annuler, onCommit: envoyer })
  }
  // `null` = refusé ; `false` = premier geste, sans question ; sinon l'instant de l'appui confirmé.
  const instantConfirme = async (deja, titre, phrase) => {
    if (!deja && !phrase) return false
    const ok = await confirmer({
      title: titre,
      description: [deja && `Une heure est déjà notée : ${heureMaroc(deja)}. Elle sera remplacée.`, phrase].filter(Boolean).join(' '),
      confirmLabel: deja ? 'Remplacer' : 'Noter', destructive: false,
    })
    return ok ? new Date().toISOString() : null
  }

  const stampDepart = async () => {
    const instant = await instantConfirme(intervention.depart_depot_le, 'Remplacer l’heure de départ ?')
    if (instant === null) return
    setBusy(true)
    try {
      if (instant) { await poserAvecAnnuler(FIELD_OPS.DEPART_DEPOT, { intervention: id }, 'Départ du dépôt', instant); return }
      const r = await withOfflineFallback(
        () => installationsApi.departDepot(id),
        FIELD_OPS.DEPART_DEPOT, { intervention: id }, { refus: { cible: `depart:${id}`, libelle: 'Départ du dépôt' } })
      toast.success(r.queued ? QUEUED_MSG : 'Départ dépôt enregistré.')
      onChanged?.()
    } catch { toast.error('Enregistrement impossible.') } finally { setBusy(false) }
  }
  const stampRetour = async () => {
    const deja = intervention.retour_depot_le
    const instant = await instantConfirme(deja, deja ? 'Remplacer l’heure de retour ?' : 'Noter le retour au dépôt ?',
      'Votre journée sur ce chantier se termine et votre position n’est plus relevée.')
    if (!instant) return
    setBusy(true)
    try { await poserAvecAnnuler(FIELD_OPS.RETOUR, { intervention: id }, 'Retour au dépôt', instant) }
    catch { toast.error('Enregistrement impossible.') } finally { setBusy(false) }
  }
  const checkin = async () => {
    const instant = await instantConfirme(intervention.arrivee_site_le, 'Remplacer l’heure d’arrivée ?')
    if (instant === null) return
    if (!navigator.geolocation) {
      // Repli sans coordonnées : on horodate quand même l'arrivée.
      sendCheckin(null, null, instant)
      return
    }
    setBusy(true)
    navigator.geolocation.getCurrentPosition(
      (pos) => sendCheckin(pos.coords.latitude, pos.coords.longitude, instant),
      () => sendCheckin(null, null, instant),
      { enableHighAccuracy: true, timeout: 8000 },
    )
  }
  const sendCheckin = async (lat, lng, instant) => {
    setBusy(true)
    try {
      if (instant) { await poserAvecAnnuler(FIELD_OPS.CHECKIN, { intervention: id, lat, lng }, 'Arrivée sur site', instant); return }
      const r = await withOfflineFallback(
        () => installationsApi.checkin(id, lat, lng),
        FIELD_OPS.CHECKIN, { intervention: id, lat, lng }, { refus: { cible: `arrivee:${id}`, libelle: 'Arrivée sur site' } })
      toast.success(r.queued ? QUEUED_MSG : 'Arrivée sur site enregistrée.')
      onChanged?.()
    } catch { toast.error('Check-in impossible.') } finally { setBusy(false) }
  }

  const dist = intervention.distance_site_km
  // Un fait du jour se lit à l'heure seule ; plus ancien, avec sa date.
  const quand = (iso) => {
    if (!iso) return '—'
    return todayLocalIso(new Date(iso), fuseauMaroc(iso)) === todayLocalIso() ? heureMaroc(iso) : dateHeureMaroc(iso)
  }
  // XFSM8 — notes d'accès du chantier, reprises telles quelles (jamais
  // ressaisies) : contact sur site, horaires, consignes particulières.
  const hasAcces = intervention.contact_site_nom || intervention.contact_site_telephone
    || intervention.horaires_acces || intervention.acces_instructions

  return (
    <div className="flex flex-col gap-3 py-2 text-sm">
      {/* VX107 — résumé client lecture seule (garantie / dernier ticket SAV /
          mise en service), consultable sans quitter le Sheet d'intervention. */}
      <ClientInfoPanel intervention={intervention} />
      {hasAcces && (
        <div className="flex flex-col gap-1 rounded border border-border bg-muted/40 p-2">
          <span className="font-medium">Accès au site</span>
          {(intervention.contact_site_nom || intervention.contact_site_telephone) && (
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span>Contact : {intervention.contact_site_nom || '—'}</span>
              {/* VX246(e) — le numéro du contact site devient un lien tap-to-call
                  (au lieu d'un texte à recomposer à la main sur le terrain). */}
              {telHref(intervention.contact_site_telephone) && (
                <a className="link-blue inline-flex items-center gap-1"
                   href={telHref(intervention.contact_site_telephone)}>
                  <Phone size={13} aria-hidden="true" />
                  {intervention.contact_site_telephone}
                </a>
              )}
              {/* VX246(d) — bouton discret : enregistre le contact (.vcf) dans le
                  carnet d'adresses du téléphone d'un appui ; sans numéro servi, il n'y a rien à enregistrer. */}
              {telHref(intervention.contact_site_telephone) && <button type="button"
                className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
                title="Enregistrer le contact (.vcf)"
                onClick={() => downloadVCard({
                  fullName: intervention.contact_site_nom,
                  mobile: intervention.contact_site_telephone,
                })}>
                <UserPlus size={13} aria-hidden="true" />
                vCard
              </button>}
            </span>
          )}
          {intervention.horaires_acces && <span>Horaires : {intervention.horaires_acces}</span>}
          {intervention.acces_instructions && <span>{intervention.acces_instructions}</span>}
        </div>
      )}
      {[['Départ dépôt', 'depart_depot_le'], ['Arrivée sur site', 'arrivee_site_le'], ['Retour dépôt', 'retour_depot_le']]
        .map(([label, champ]) => (
          <Row key={champ} label={label}
            value={`${quand(intervention[champ])}${aEnvoyer.has(champ) ? ' · fait — à envoyer' : ''}`} />))}
      {dist != null && (
        <div className="flex items-center gap-1.5 rounded border border-border p-2">
          <MapPin className="size-4 text-primary" aria-hidden="true" />
          <span>Distance au chantier : <b>{dist} km</b></span>
        </div>
      )}
      <GestesTrajet intervention={intervention} aEnvoyer={aEnvoyer} busy={busy}
        onDepart={stampDepart} onArrivee={checkin} onRetour={stampRetour} />
    </div>
  )
}

function Row({ label, value }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-muted-foreground">{label}</span>
      <span>{value}</span>
    </div>
  )
}

// ── F7/F8 — Capture guidée + galerie + photos obligatoires manquantes ────────
function GestesCreneau({ slot, busy, camera, onPhoto, onRafale, onCamera }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <Button size="sm" className="min-h-11" variant="outline" disabled={busy} onClick={() => onPhoto(slot.cle)}>
        <Camera className="size-4" aria-hidden="true" /> Photo
      </Button>
      {/* VX44 — rafale : plusieurs photos d'affilée sans rouvrir
          le sélecteur, revues avant l'envoi groupé. */}
      <Button size="sm" className="min-h-11" variant="outline" disabled={busy} onClick={() => onRafale(slot)}
        title="Prendre plusieurs photos de suite">
        <Images className="size-4" aria-hidden="true" /> Rafale
      </Button>
      <Button size="sm" className="min-h-11" variant="outline" disabled={busy} onClick={() => onCamera(slot.cle)}
        title="Prendre une photo avec la caméra en direct">
        <Camera className="size-4" aria-hidden="true" /> {camera ? 'Fermer' : 'Caméra'}
      </Button>
    </div>
  )
}
// VX44 — file de rafale : plusieurs photos prises « de suite » sont revues (tourner/retirer) puis envoyées d'un coup.
function RafaleAVerifier({ rafale, busy, onPivoter, onRetirer, onEnvoyer, onEffacer }) {
  const emplacements = [...new Set(rafale.map((p) => p.slot?.libelle).filter(Boolean))]
  return (
    <div className="flex flex-col gap-2 rounded border border-primary/40 bg-primary/5 p-2">
      {/* T4-J7 — « à envoyer » se dit de la file d'envoi ; ici rien n'est parti : à vérifier d'abord. */}
      <span className="text-[13px] font-medium">
        {rafale.length} photo{rafale.length > 1 ? 's' : ''} à vérifier
        {emplacements.length ? ` — ${emplacements.join(', ')}` : ''}
      </span>
      <span className="text-[13px] text-muted-foreground">
        {busy ? 'Envoi en cours…' : 'Touchez « Envoyer » ; si vous fermez, elles sont gardées et partent seules.'}
      </span>
      <div className="flex flex-wrap gap-2">
        {rafale.map((p) => (
          <div key={p.id} className="flex w-24 flex-col items-center gap-1">
            <img src={URL.createObjectURL(p.file)} alt=""
              style={{ transform: `rotate(${p.rotation}deg)` }}
              className="size-20 rounded border border-border object-cover" />
            {emplacements.length > 1 && <span className="w-full truncate text-center text-[12px]">{p.slot?.libelle}</span>}
            <div className="flex gap-1">
              <button type="button" disabled={busy} onClick={() => onPivoter(p.id)}
                title="Pivoter" aria-label="Pivoter la photo"
                className="flex size-11 items-center justify-center rounded border border-border bg-card disabled:opacity-50">
                <RotateCw className="size-5" aria-hidden="true" />
              </button>
              <button type="button" disabled={busy} onClick={() => onRetirer(p.id)}
                title="Retirer" aria-label="Retirer la photo"
                className="flex size-11 items-center justify-center rounded border border-destructive/40 bg-card text-destructive disabled:opacity-50">
                <X className="size-5" aria-hidden="true" />
              </button>
            </div>
          </div>
        ))}
      </div>
      <div className="flex items-center gap-2">
        <Button size="sm" className="min-h-11" onClick={onEnvoyer} disabled={busy}>
          <Upload className="size-4" aria-hidden="true" />
          Envoyer {rafale.length} photo{rafale.length > 1 ? 's' : ''}
        </Button>
        <Button size="sm" className="min-h-11" variant="ghost" onClick={onEffacer} disabled={busy}>
          Tout effacer
        </Button>
      </div>
    </div>
  )
}
// `terrain` : l'écran de l'équipe sur place, où la photo attend la signature de la sécurité ; le bureau n'est pas concerné.
export function PhotosPanel({ intervention, onChanged, terrain = false, versSecurite }) {
  const id = intervention.id
  // Ajout refusé par le serveur : les photos se voient, sans aucun geste de prise. La corbeille suit `peut_supprimer`.
  const ajoutOuvert = ecritureOuverte(intervention, 'ajouter_photo')
  const navigate = useNavigate()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  // Sans réseau : l'instant de la copie affichée, ou la raison quand il n'y en a pas.
  const [copieDu, setCopieDu] = useState(null)
  const [echec, setEchec] = useState(null)
  const fileRef = useRef(null)
  const burstRef = useRef(null)
  const pendingSlot = useRef(null)
  const burstSlotRef = useRef(null)
  const nextPageId = useRef(1)
  // FG385 — créneau dont la caméra en direct est ouverte (null = aucune).
  const [camSlot, setCamSlot] = useState(null)
  const securite = usePhotoSecurite(terrain && ajoutOuvert ? id : null)
  // VX44 — rafale : file d'attente de photos {id, file, rotation} prises « de
  // suite » (le pattern multi-pages de NumeriserPage), revues (retirer/tourner)
  // avant l'envoi groupé vers le MÊME créneau. `pendingSlot` = le créneau ciblé.
  // T4-J7 — chaque photo porte SON emplacement : ouvrir « Rafale » sur un second ne déplace rien.
  const [rafale, setRafale] = useState([]) // [{id, file, rotation, slot: {cle, libelle}}]

  const load = useCallback(() => lirePhotos(id)
    .then((r) => { setData(sansSons(r.data)); setCopieDu(r.copieDu); setEchec(null) })
    .catch((err) => {
      if (estRefus(err)) setData(null)
      setEchec({ refus: estRefus(err), raison: raisonEchec(err, 'réponse illisible') })
    })
    .finally(() => setLoading(false)), [id])
  useEffect(() => { load() }, [load])
  useAuRetourDuReseau(load)
  const enAttente = photosEnAttente(useSaisiesEnAttente(load), id)

  const pick = (slot) => { pendingSlot.current = slot; fileRef.current?.click() }
  // VX44 — ouvre le sélecteur multi-fichiers pour une prise en rafale sur un
  // créneau : plusieurs photos s'accumulent avant l'envoi groupé.
  const pickRafale = (slot) => {
    burstSlotRef.current = slot
    burstRef.current?.click()
  }
  const onBurstFiles = (e) => {
    const files = Array.from(e.target.files ?? [])
    e.target.value = ''
    if (!files.length) return
    const slot = burstSlotRef.current
    setRafale((prev) => [
      ...prev,
      ...files.map((f) => ({ ...makeCapturedPage(nextPageId.current++, f), slot })),
    ])
  }
  const rotateRafale = (pid) => setRafale((prev) => rotatePageInList(prev, pid))
  const removeRafale = (pid) => setRafale((prev) => removePageFromList(prev, pid))
  const clearRafale = () => setRafale([])
  const rafaleRef = useRef([])
  const envoiRafaleRef = useRef(false)
  const onChangedRef = useRef(onChanged)
  useEffect(() => { rafaleRef.current = rafale; onChangedRef.current = onChanged })
  useEffect(() => () => {
    const pages = rafaleRef.current
    rafaleRef.current = []
    // Envoi déjà lancé : il va à son terme tout seul, rien à doubler.
    if (envoiRafaleRef.current || !pages.length) return
    garderRafale(id, pages, () => onChangedRef.current?.())
  }, [id])
  // Envoi groupé : applique la rotation choisie (canvas), compresse, puis
  // téléverse chaque photo vers le créneau — une seule recharge à la fin.
  const sendRafale = async () => {
    if (rafale.length === 0) return
    setBusy(true); envoiRafaleRef.current = true
    // EZ8 — la rafale ne s'arrête plus à la première coupure : chaque photo
    // qui ne passe pas est FILÉE, on continue avec les suivantes, et le bilan
    // est annoncé une seule fois (envoyées / en file / perdues).
    let envoyees = 0
    let filees = 0
    let perdues = 0
    // Toute la rafale est « à envoyer » dès maintenant, une photo de moins à chaque réponse.
    const finies = rafale.map(() => {
      let finir
      suivreEnvoi(() => new Promise((ok) => { finir = ok }))
      return finir
    })
    let rang = 0
    try {
      // Une seule position pour toute la rafale (même endroit, même moment).
      const geo = await positionPhoto()
      for (const p of rafale) {
        const oriented = p.rotation === 0 ? p.file : await rotateImageBlob(p.file, p.rotation)
        const toSend = await compressPhotoForUpload(oriented)
        try {
          await installationsApi.ajouterPhoto(id, toSend, p.slot?.cle, undefined, geo)
          envoyees += 1
        } catch (err) {
          if (!isNetworkFailure(err)) { photoUploadError(err); perdues += 1 }
          else if (await filerPhoto(toSend, { intervention: id, slot: p.slot?.cle, geo })) filees += 1
          else perdues += 1
        }
        finies[rang++]()
      }
      if (envoyees > 0) {
        toast.success(`${envoyees} photo${envoyees > 1 ? 's' : ''} ajoutée${envoyees > 1 ? 's' : ''}.`)
      }
      if (filees > 0) {
        toast.success(
          `${filees} photo${filees > 1 ? 's' : ''} en file — envoi automatique au retour du réseau.`)
      }
      clearRafale(); rafaleRef.current = []
      await load(); onChanged?.()
    } finally { finies.forEach((finir) => finir()); setBusy(false); envoiRafaleRef.current = false }
    return { envoyees, filees, perdues }
  }
  // Flux d'upload commun (choix de fichier ET capture caméra en direct).
  const uploadPhoto = async (file, slot) => {
    if (!file) return
    setBusy(true)
    try {
      await envoyerPhoto(id, file, slot, { apresEnvoi: () => { load(); onChanged?.() } })
    } catch (err) {
      photoUploadError(err)
    } finally { setBusy(false) }
  }
  const onFile = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    await uploadPhoto(file, pendingSlot.current)
  }
  const suppression = useSuppressionAvecMotif(
    (photoId, motif) => installationsApi.supprimerPhoto(id, photoId, motif),
    async () => { toast.success('Photo mise à la corbeille.'); await load(); onChanged?.() })
  // P410-02 — une mise à la corbeille se confirme en nommant la photo, comme un mémo ; l'écran dit le résultat.
  const confirm = useConfirm()
  const remove = async (photo, libelle) => {
    const origine = [libelle && `« ${libelle} »`, photo.uploaded_by_nom && `de ${photo.uploaded_by_nom}`,
      photo.created_at && `du ${dateHeureMaroc(photo.created_at)}`].filter(Boolean).join(' ')
    if (await confirm({
      title: 'Mettre cette photo à la corbeille ?',
      description: `Photo ${origine ? `${origine} ` : ''}: ${photo.filename || 'sans nom de fichier'}. Elle part à la corbeille : elle peut être restaurée pendant 30 jours. L'historique garde la trace.`,
      confirmLabel: 'Mettre à la corbeille', cancelLabel: 'Garder', destructive: true,
    })) suppression.remove(photo.id)
  }

  if (loading) return (
    <p className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
      <Spinner className="size-4" /> Chargement des photos…
    </p>
  )
  if (!data) return (
    <div className="flex flex-col items-start gap-2 py-4 text-sm">
      <OfflineSyncIndicator />
      <p role="status" className="text-muted-foreground">Photos non chargées : {echec?.raison}.</p>
      {enAttente.length > 0 && <p>{enAttente.length} à envoyer</p>}
      <Button variant="outline" className="min-h-12" onClick={load}>
        <RotateCw className="size-4" aria-hidden="true" /> Réessayer
      </Button>
      {!echec?.refus && ajoutOuvert && (<>
        <AvisPhotoSecurite photo={securite} />
        <Button variant="outline" className="min-h-12" disabled={busy || securite.ferme} onClick={() => pick(undefined)}>
          <Camera className="size-4" aria-hidden="true" /> Prendre une photo sans emplacement
        </Button>
      </>)}
      <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp"
        className="hidden" onChange={onFile} />
    </div>
  )

  const manquants = data.obligatoires_manquants ?? []

  return (
    <div className="flex flex-col gap-4 py-2 text-sm" data-aide="geste-prendre-photos">
      {/* EZ8 — badge de synchro À L'ENDROIT où les photos partent en file :
          compteur exact (actions + photos) et bouton « Synchroniser ».
          Silencieux quand tout est envoyé. */}
      <OfflineSyncIndicator />
      {copieDu && <p role="status" className="text-[13px] text-muted-foreground">Copie gardée sur ce téléphone à {heureMaroc(copieDu)}</p>}
      {ajoutOuvert && (<>
        <AvisPhotoSecurite photo={securite} versSecurite={versSecurite ?? (() => navigate(`/ma-journee/sur-le-toit/${id}?detail=safety`))} />
        <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp"
          className="hidden" onChange={onFile} />
        <input ref={burstRef} type="file" accept="image/png,image/jpeg,image/webp"
          multiple capture="environment" className="hidden" onChange={onBurstFiles} />
      </>)}

      {rafale.length > 0 && (
        <RafaleAVerifier rafale={rafale} busy={busy} onPivoter={rotateRafale} onRetirer={removeRafale}
          onEnvoyer={sendRafale} onEffacer={clearRafale} />)}

      {suppression.champ}

      {/* VX227 — lien croisé discret vers les photos avant/pendant/après du
          chantier : les deux magasins de photos (intervention vs chantier) ne
          sont jamais fusionnés, mais restent navigables l'un vers l'autre. */}
      {intervention.installation && (
        <button type="button"
          onClick={() => navigate(`/chantiers?id=${intervention.installation}`)}
          className="flex items-center gap-1.5 self-start text-[12px] text-muted-foreground underline decoration-dotted underline-offset-2 hover:text-foreground">
          <Images className="size-3.5" aria-hidden="true" />
          Voir aussi les photos du chantier
        </button>
      )}

      {manquants.length > 0 && (
        <div className="rounded border border-destructive/40 bg-destructive/5 p-2">
          <div className="flex items-center gap-1.5 font-medium text-destructive">
            <AlertTriangle className="size-4" aria-hidden="true" />
            Photos obligatoires manquantes
          </div>
          <ul className="mt-1 list-disc pl-5 text-[12px] text-muted-foreground">
            {manquants.map((m) => <li key={m.cle}>{m.libelle}</li>)}
          </ul>
          <p className="mt-1 text-[11.5px] text-muted-foreground">
            Requises avant de passer l'intervention à « Terminée ».
          </p>
        </div>
      )}

      {PHASES.map(([phase, label]) => {
        const slots = data.groupes?.[phase] ?? []
        if (!slots.length) return null
        return (
          <div key={phase} className="flex flex-col gap-2">
            <span className="font-medium text-muted-foreground">{label}</span>
            {slots.map((slot) => (
              <div key={slot.cle} className="rounded border border-border p-2">
                {/* Rejeu P4-1 (défaut 7) — à 390 px, les trois gestes passent SOUS le nom, jamais hors de l'écran. */}
                <div data-tete-creneau className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                  <span className="flex flex-wrap items-center gap-1.5">
                    {slot.libelle}
                    {slot.obligatoire && <Badge tone="danger">Obligatoire</Badge>}
                  </span>
                  {ajoutOuvert && (
                    <GestesCreneau slot={slot} busy={busy || securite.ferme} camera={camSlot === slot.cle} onPhoto={pick} onRafale={pickRafale}
                      onCamera={(cle) => setCamSlot((s) => (s === cle ? null : cle))} />
                  )}
                </div>
                {ajoutOuvert && !securite.ferme && camSlot === slot.cle && (
                  <div className="mb-2 max-w-sm">
                    <CameraCapture
                      onCapture={(file) => uploadPhoto(file, slot.cle)}
                      onClose={() => setCamSlot(null)}
                    />
                  </div>
                )}
                {enAttente.some((o) => o.meta.slot === slot.cle) && (
                  <p className="text-[13px]">{enAttente.filter((o) => o.meta.slot === slot.cle).length} à envoyer</p>
                )}
                {slot.photos.length === 0
                  ? !enAttente.some((o) => o.meta.slot === slot.cle)
                    && <span className="text-[13px] text-muted-foreground">Aucune photo.</span>
                  : (
                    <div className="flex flex-wrap gap-2">
                      {slot.photos.map((p) => (
                        <PhotoThumb key={p.id} photo={p} onRemove={(photo) => remove(photo, slot.libelle)} busy={busy || suppression.busy} />
                      ))}
                    </div>
                  )}
              </div>
            ))}
          </div>
        )
      })}

      {/* Photos rattachées à un créneau désormais retiré/désactivé. */}
      {photosHorsCreneau(data).length > 0 && (
        <div className="flex flex-col gap-2">
          <span className="font-medium text-muted-foreground">Hors créneau</span>
          {photosHorsCreneau(data).map((slot) => (
            <div key={slot.cle} className="flex flex-wrap gap-2 rounded border border-border p-2">
              {slot.photos.map((p) => (
                <PhotoThumb key={p.id} photo={p} onRemove={(photo) => remove(photo, slot.libelle)} busy={busy || suppression.busy} />
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// P410-03 — un son (mémo de réserve) n'est pas une photo : ni affiché, ni compté.
function sansSons(data) {
  if (!data) return data
  const images = (l) => (l ?? []).filter((p) => !String(p.mime ?? '').startsWith('audio/'))
  const creneaux = (l) => (l ?? []).map((slot) => ({ ...slot, photos: images(slot.photos) }))
  return {
    ...data,
    groupes: Object.fromEntries(Object.entries(data.groupes ?? {}).map(([phase, l]) => [phase, creneaux(l)])),
    // Un créneau retiré est servi avec sa clé pour libellé : son nom lisible, jamais « chantier_nettoye ».
    autres: creneaux(data.autres).filter((slot) => slot.photos.length > 0)
      .map((slot) => (slot.libelle === slot.cle ? { ...slot, libelle: nomCreneau(slot.cle) } : slot)),
    sans_creneau: images(data.sans_creneau),
  }
}

// Photos d'un créneau retiré (`autres`) et photos prises sans créneau (`sans_creneau`).
function photosHorsCreneau(data) {
  const sans = data?.sans_creneau ?? []
  return [...(data?.autres ?? []), ...(sans.length ? [{ cle: 'sans_creneau', photos: sans }] : [])]
}

// Rejeu P4-1 (défaut 1, côté écran) — une photo enregistrée dont l'image ne se
// charge pas (404, réseau) se DIT en clair, jamais l'icône d'image cassée.
// `secours` : l'image gardée par l'écran (photo prise à l'instant), montrée pendant le chargement et en cas d'échec.
export function ImageChantier({ src, alt = '', repli = 'Image non affichée', classeRepli = '', secours, onLoad, ...reste }) {
  const [echec, setEchec] = useState(null)
  const [vignette, setVignette] = useState(null)
  // Réseau revenu : l'original est redemandé, sans recharger l'écran.
  useAuRetourDuReseau(useCallback(() => setEchec(null), []))
  if (echec !== src) {
    return <img {...reste} src={src} alt={alt}
      style={secours ? { background: `url("${secours}") center / cover` } : undefined}
      onLoad={(e) => { garderDepuisImage(src, e.currentTarget); onLoad?.(e) }}
      onError={() => {
        setEchec(src)
        lireVignette(src).then((data) => setVignette({ src, data }))
      }} />
  }
  // La vignette gardée sur le téléphone vaut mieux qu'un texte.
  if (vignette?.src === src && vignette.data) return <img {...reste} src={vignette.data} alt={alt} />
  if (secours) return <img {...reste} src={secours} alt={alt} onLoad={(e) => garderDepuisImage(src, e.currentTarget)} />
  return <span className={classeRepli} data-image-illisible>{repli}</span>
}

// Nom court d'une tuile de photo : sans « de l'installation » ni ce qui suit « et » ; « (avant) » reste à part, et un
// nom trop long à côté de lui se réduit à son premier mot (« Tableau (avant) ») plutôt que d'être coupé.
function nomVisuel(libelle) {
  const [, tete, suffixe] = /^(.*?)\s*(\([^)]*\))?$/.exec(libelle ?? '')
  const court = tete.replace(/\s+de l['’]installation/i, '').split(/\s+et\s+/)[0]
  return [suffixe && court.length > 14 ? court.split(/\s+/)[0] : court, suffixe]
}
function NomTuile({ libelle }) {
  const [base, suffixe] = nomVisuel(libelle)
  return (
    <span className="ch-toit__nom" data-suffixe={suffixe ? '' : undefined}>
      <span>{base}</span>{suffixe && <>{' '}<span>{suffixe}</span></>}
    </span>
  )
}

// Tour 5 — l'image d'une photo prise ici vient du téléphone : `[{ id, source }]` (fichier, ou envoi en file). Tour 6 —
// elle reste valable jusqu'à la fermeture de l'écran : la visionneuse ouverte pendant l'envoi ne se vide pas, et la
// photo envoyée garde un repli tant que son image servie n'est pas là.
function useImagesLocales(photos) {
  const [adresses, setAdresses] = useState({})
  const faites = useRef(new Map())
  useEffect(() => {
    const { current: m } = faites
    let change = false
    for (const { id, source } of photos) {
      if (m.has(id)) continue
      // Les navigateurs récents ont une MÉTHODE `bytes()` sur tout fichier : c'est le type qui dit ce que l'on a.
      const image = source instanceof Blob ? source : new Blob([source.bytes], { type: source.type })
      // Image illisible : la tuile garde son nom et « à envoyer ».
      try { m.set(id, URL.createObjectURL(image)) } catch { m.set(id, null) }
      change = true
    }
    if (change) setAdresses(Object.fromEntries(m))
  }, [photos])
  useEffect(() => {
    const { current: m } = faites
    return () => { m.forEach((url) => { if (url) URL.revokeObjectURL(url) }); m.clear() }
  }, [])
  return adresses
}

function PhotoThumb({ photo, onRemove, busy }) {
  // fin-tel B — la photo s'ouvre SUR PLACE (visionneuse plein écran), jamais
  // dans un nouvel onglet du navigateur hors de l'appli.
  const [vue, setVue] = useState(false)
  const eteinte = Boolean(photo.photo_figee) && photo.peut_supprimer === false
  const idRaison = useId()
  return (
    <div className="relative">
      <button type="button" onClick={() => setVue(true)} aria-label={`Voir la photo ${photo.filename ?? ''}`.trim()}>
        <ImageChantier src={photo.url} alt={photo.filename} loading="lazy"
          className="size-20 rounded border border-border object-cover"
          classeRepli="flex size-20 items-center justify-center rounded border border-border bg-muted py-1 pl-1 pr-5 text-center text-[13px] leading-tight text-muted-foreground" />
      </button>
      <VisionneusePhoto photo={vue ? { url: photo.url, libelle: photo.filename } : null}
        onFermer={() => setVue(false)} />
      {/* P411-01 — pas de corbeille quand le serveur dit qu'il la refusera à ce compte ;
          D-CHL5-96 — éteinte, avec la raison, sur une photo portée par un PV signé. */}
      {(photo.peut_supprimer !== false || photo.photo_figee) && (
        <button type="button" disabled={busy || eteinte}
          onClick={() => onRemove(photo)} aria-describedby={eteinte ? idRaison : undefined}
          title={eteinte ? photo.photo_figee : 'Mettre la photo à la corbeille'}
          aria-label={`Mettre la photo ${photo.filename ? `${photo.filename} ` : ''}à la corbeille`}
          className="absolute -right-3 -top-3 flex size-12 items-center justify-center disabled:opacity-50">
          {/* 24 px à l'œil, 48 px sous le doigt. */}
          <span className="flex size-6 items-center justify-center rounded-full bg-destructive text-white shadow">
            <Trash2 className="size-3.5" aria-hidden="true" /></span>
        </button>
      )}
      <div data-horodatage className="mt-0.5 max-w-20 text-[13px] leading-tight text-muted-foreground">
        {photo.lat != null && photo.lng != null && (
          <span title="Photo géolocalisée" aria-label="Photo géolocalisée">📍 </span>
        )}
        {dateHeureMaroc(photo.created_at)}
      </div>
      {/* Au téléphone, pas de survol : la raison se lit sous la photo. */}
      {eteinte && <p id={idRaison} className="mt-0.5 max-w-40 text-[13px] leading-tight text-muted-foreground">{photo.photo_figee}</p>}
    </div>
  )
}

// ── ACHT1350 — « Sur le toit » (téléphone, maquette TelIntervention) ─────────
// Nouvelle mise en page des gestes EXISTANTS, sans nouvelle route serveur :
// arrivée (TrajetPanel : un seul relevé GPS, à l'arrivée), sécurité
// (SafetyPanel), photos (envoyerPhoto + file binaire), check-list du chantier
// (op `chantier.cocher_checklist`) ; séries, mémos et les 12 onglets restent
// dans le volet (`onTab`). Compteurs lus de `ma_tournee_journee` ; aucun prix.
const ETAPES_TOIT = [
  // lot 2 (ACHT1407) — « Arrivée », comme la maquette.
  ['Arrivée', 'Arrivée déclarée par le bouton « Check-in »'],
  ['Sécurité', 'Consignes à cocher puis signer'],
  ['Pose et photos', 'Photos demandées, check-list, numéros de série'],
  ['Fin de journée', 'Chantier nettoyé, photo, note pour demain'],
  ['Signature du client', 'Le dernier jour seulement'],
]
// fix-tel S2 — un geste terrain (scanner un numéro de série, dicter une note
// vocale…) s'ouvre SUR l'écran courant, en feuille basse, avec les MÊMES
// panneaux (mêmes opérations hors ligne, mêmes charges utiles) que l'ancien
// volet : jamais un renvoi vers un autre écran.
export function VoletSurPlace({ titre, description, ouvert, onFermer, children }) {
  return (
    <Sheet open={ouvert} onOpenChange={(o) => { if (!o) onFermer() }}>
      <SheetContent side="bottom" className="chantiers-v2 ch-volet max-h-[85vh] w-full overflow-y-auto">
        <SheetHeader>
          <SheetTitle>{titre}</SheetTitle>
          <SheetDescription>{description}</SheetDescription>
        </SheetHeader>
        {children}
      </SheetContent>
    </Sheet>
  )
}

// fin-tel B — visionneuse sur place : feuille plein écran, l'image et « Fermer ».
export function VisionneusePhoto({ photo, onFermer }) {
  return (
    <Sheet open={!!photo} onOpenChange={(o) => { if (!o) onFermer() }}>
      <SheetContent side="bottom" showClose={false}
        className="chantiers-v2 ch-visionneuse inset-0 h-[100dvh] max-h-[100dvh] w-full gap-0 rounded-none border-0 p-0">
        <SheetHeader className="ch-visionneuse__tete">
          <SheetTitle>{photo?.libelle || 'Photo'}</SheetTitle>
          <SheetDescription className="sr-only">Photo du chantier, en grand.</SheetDescription>
        </SheetHeader>
        {photo && <ImageChantier className="ch-visionneuse__image" src={photo.url} secours={photo.secours} alt={photo.libelle || 'Photo du chantier'}
          classeRepli="ch-visionneuse__image ch-visionneuse__repli"
          repli="La photo est enregistrée, mais son image ne s’affiche pas. Réessayez plus tard ; si cela dure, prévenez le bureau." />}
        <button type="button" className="ch-visionneuse__fermer" onClick={onFermer}>
          <X aria-hidden="true" /> Fermer</button>
      </SheetContent>
    </Sheet>
  )
}

// fin-tel A — « Tout le détail » s'ouvre SUR le téléphone, en plein écran, avec
// un retour vers « Sur le toit » : les MÊMES panneaux que l'ancien volet (mêmes
// opérations, mêmes charges utiles), sans le statut manuel ni le code brut.
const PANNEAUX_DETAIL = [
  ['prep', 'Préparation'], ['trajet', 'Trajet'], ['safety', 'Sécurité'], ['fiche', 'Fiche'],
  ['plan', 'Plan'], ['photos', 'Photos'], ['serials', 'N° de série'], ['conso', 'Consommation'],
  ['memos', 'Notes vocales'], ['reserves', 'Réserves'], ['signature', 'Signature'], ['outils', 'Outils'],
]
function DetailSurLeToit({ intervention: stop, onChanged, onRetour, ongletInitial, pastille }) {
  // Une adresse à l'onglet inconnu ouvre la première partie, jamais un écran vide.
  const [onglet, setOnglet] = useState(PANNEAUX_DETAIL.some(([cle]) => cle === ongletInitial) ? ongletInitial : 'prep')
  // Z32 — cet écran est plein (pas de coquille) : il pose lui-même la bulle du geste désigné.
  const [relu, setRelu] = useState(0)
  const aide = useAideTerrain(relu)
  const apresGeste = useCallback((...a) => { setRelu((n) => n + 1); return onChanged?.(...a) }, [onChanged])
  const p = { intervention: stop, onChanged: apresGeste }
  // L'onglet actif reste visible dans la rangée qui défile (FB-01), sans faire défiler la page.
  const onglets = useRef(null)
  useEffect(() => {
    const rangee = onglets.current
    const actif = rangee?.querySelector('[aria-pressed="true"]')
    if (!actif) return
    const r = rangee.getBoundingClientRect()
    const a = actif.getBoundingClientRect()
    rangee.scrollLeft += a.left - r.left - (r.width - a.width) / 2
  }, [onglet])
  return (
    <div className="chantiers-v2 ch-toit ch-toit-detail">
      <header className="ch-toit__tete">
        <button type="button" className="ch-toit__retour" onClick={onRetour} aria-label="Sur le toit">
          <ChevronLeft aria-hidden="true" /></button>
        <span className="ch-toit__titre">
          <strong>{stop.client_nom || stop.installation_reference || `Intervention ${stop.id}`}</strong>
          {stop.site_ville && <small>{stop.site_ville}</small>}
        </span>
        {pastille}
        <BoutonAide donnees={aide} />
      </header>
      <nav ref={onglets} className="ch-toit-detail__onglets" aria-label="Parties de l’intervention">
        {PANNEAUX_DETAIL.map(([cle, libelle]) => (
          <button key={cle} type="button" aria-pressed={onglet === cle} onClick={() => setOnglet(cle)}>{libelle}</button>
        ))}
      </nav>
      <main className="ch-toit-detail__corps">
        {onglet === 'prep' && <PreparationPanel {...p} versDemandeAchat={false} />}
        {onglet === 'trajet' && <TrajetPanel {...p} />}
        {onglet === 'safety' && <SafetyPanel {...p} />}
        {onglet === 'fiche' && <FichePanel {...p} />}
        {onglet === 'plan' && <PlanPoseTerrain installationId={stop.installation} />}
        {onglet === 'photos' && <PhotosPanel {...p} terrain versSecurite={() => setOnglet('safety')} />}
        {onglet === 'serials' && <SerialsPanel {...p} terrain />}
        {onglet === 'conso' && <ConsommationPanel {...p} />}
        {onglet === 'memos' && <MemosPanel {...p} />}
        {onglet === 'reserves' && <ReservesPanel {...p} />}
        {onglet === 'signature' && <SignatureDuDernierJour {...p} />}
        {onglet === 'outils' && <ToolReturnPanel {...p} />}
      </main>
      <AidePosee donnees={aide} ecran={onglet} />
    </div>
  )
}

// Avant le dernier jour, le cadre de signature ne s'offre pas ; une pose finie tôt le demande.
function SignatureDuDernierJour(props) {
  const [quandMeme, setQuandMeme] = useState(false)
  const { id, jour_chantier: j, signe_le: signe } = props.intervention
  const { ops } = useSaisiesEnAttente()
  const garde = useGesteGarde(props.intervention, ops, FIELD_OPS.SIGNER_CLIENT, id)
  const signee = !!signe || garde.fait
  if (quandMeme || signee || !(j?.n < j?.total)) {
    return (<>
      <SignatureClientPanel {...props} />
      {/* B4-01 — le client a signé : la suite est la fin de journée. */}
      {signee && (
        <Button asChild variant="outline" className="min-h-11">
          <Link to={`/ma-journee/fin-de-journee/${id}`} data-aide="geste-signer-fin-journee">Terminer la journée</Link>
        </Button>
      )}
    </>)
  }
  return (
    <div className="flex flex-col items-start gap-3 py-2" data-aide="geste-signer-fin-journee">
      <p>Le client signe le dernier jour.</p>
      {ecritureOuverte(props.intervention, 'signer_client') && (
        <Button variant="outline" onClick={() => setQuandMeme(true)}>Faire signer aujourd&apos;hui quand même</Button>
      )}
    </div>
  )
}

// lot 3 (ACHT1407 écart 2) — « jour 2 sur 4 » : rang servi par `jour_chantier`
// {n, total} (contrat ma_tournee_journee, même règle que Ma journée) ; absent
// ou null = rien d'affiché, jamais un rang inventé.
// Au-delà, un libellé ne tient pas sur une ligne de tuile (104 px) : il en prend deux, jamais coupé.
const estLong = (libelle) => (libelle ?? '').length > 15
const libelleJour = (j) => (j && j.n > 0 && j.total > 0 ? `jour ${j.n} sur ${j.total}` : null)
// Sous-titre Sécurité : les noms courts qui tiennent EN ENTIER sur la ligne (~42 signes à 390 px).
const SOUS_TITRE_MAX = 42
// Le mot du métier pour chaque consigne du catalogue ; une consigne de la société garde son libellé.
const CONSIGNE_COURTE = {
  epi_portes: 'EPI', consignation_electrique: 'consignation', zone_securisee: 'balisage', echelle_stable: 'échelle',
  ci_hauteur: 'harnais', ci_levage: 'levage', ci_toiture_fragile: 'toiture fragile', ci_coactivite: 'coactivité',
  ci_habilitation: 'habilitation', ci_consignation_exploitant: 'consignation exploitant', ci_permis_feu: 'permis de feu',
  ci_extincteur: 'extincteur', ci_consignation_poste_mt: 'consignation au poste',
}
const majuscule = (t) => (t ? t[0].toUpperCase() + t.slice(1) : t)
/* Ce que compte le total des numéros de série, su seulement par la liste des produits attendus ; un produit
   d'un autre type (batterie, compteur), ou une liste non lue, laisse « appareils ». */
function motDesSeries(produits) {
  const noms = (produits ?? []).filter((p) => p.attendu > 0).map((p) => p.designation ?? '')
  const panneaux = noms.filter((n) => /^(panneau|module)/i.test(n)).length
  const onduleurs = noms.filter((n) => /^(micro-?)?onduleur/i.test(n)).length
  if (!panneaux || panneaux + onduleurs < noms.length) return 'appareils'
  return onduleurs ? 'panneaux et onduleurs' : 'panneaux'
}
function nomsCourts(consignes) {
  const noms = consignes.map((c) => CONSIGNE_COURTE[c.cle] ?? (c.libelle ?? '').split('(')[0].trim()).filter(Boolean)
  for (let n = noms.length; n > 0; n -= 1) {
    const reste = noms.length - n
    const texte = noms.slice(0, n).join(', ') + (reste ? ` et ${reste} autre${reste > 1 ? 's' : ''}` : '')
    if (texte.length <= SOUS_TITRE_MAX) return majuscule(texte)
  }
  return noms.length ? `${noms.length} consigne${noms.length > 1 ? 's' : ''}` : undefined
}
// L'heure du Maroc (formateur commun), jamais celle du téléphone ni de sa base de fuseaux.
const heureDe = (iso) => (iso ? heureMaroc(iso) || null : null)

// Photo demandée, pas encore prise. Ajout refusé par le serveur : la tuile dit ce qui manque, sans se toucher.
function TuileAPrendre({ slot, suivante, ouverte, onPrendre }) {
  const long = estLong(slot.libelle) || undefined
  if (!ouverte) {
    return <div className="ch-toit__tuile" data-long={long} data-etat="a-prendre"><NomTuile libelle={slot.libelle} /><small>à prendre</small></div>
  }
  return (
    <button type="button" className="ch-toit__tuile" data-long={long} data-etat={suivante ? 'suivante' : 'a-prendre'}
      aria-label={[slot.libelle, suivante && 'suivante'].filter(Boolean).join(' ')} onClick={() => onPrendre(slot)}>
      <Camera aria-hidden="true" />
      <NomTuile libelle={slot.libelle} />
      {suivante && <small>suivante</small>}
    </button>
  )
}
// Les deux prochains points de la check-list. Coche refusée par le serveur : chaque point se lit avec son état.
function PointsSuivants({ items, ouverte, coche, busy, onCocher }) {
  const Ligne = ouverte ? 'label' : 'div'
  return items.filter((it) => !it.fait).slice(0, 2).map((it) => (
    <Ligne key={it.cle} className="ch-toit__case">
      {ouverte && <Checkbox aria-label={it.libelle} checked={coche === it.cle} disabled={busy} onCheckedChange={(v) => v && onCocher(it)} />}
      {it.libelle}
      {!ouverte && <Badge tone="neutral" className="ml-auto">À faire</Badge>}
    </Ligne>
  ))
}
// Toute la check-list, sur place : à cocher, ou seulement à lire quand le serveur refuserait la coche.
function VoletChecklist({ stop, items, ouvert, onFermer, onChanged }) {
  const cochable = ecritureOuverte(stop, 'chantier_cocher_checklist')
  return (
    <VoletSurPlace ouvert={ouvert} onFermer={onFermer} titre="Check-list"
      description={cochable ? 'Cochez chaque point fait. Un point coché par erreur se décoche ici.' : 'Les points du chantier et leur état.'}>
      {cochable ? <ChantierChecklist installationId={stop.installation} intervention={stop} onChanged={onChanged} /> : (
        <ul className="flex flex-col gap-2 py-2 text-sm">
          {items.map((it) => (
            <li key={it.cle} className="flex min-h-11 items-center justify-between gap-2 rounded border border-border p-2">
              {it.libelle} <Badge tone={it.fait ? 'success' : 'neutral'}>{it.fait ? 'Fait' : 'À faire'}</Badge>
            </li>
          ))}
        </ul>
      )}
    </VoletSurPlace>
  )
}

export function SurLeToit({ intervention: stop, onChanged, retour }) {
  const id = stop.id
  const [relu, setRelu] = useState(0) // C05 — un geste écrit ici : la prise en main se relit
  const aide = useAideTerrain(relu)
  const fileRef = useRef(null)
  const cible = useRef(null)
  const [safety, setSafety] = useState(null)
  // P42-09 — tant que la sécurité n'est pas lue, aucun temps n'est dit « En cours ».
  const [securiteLue, setSecuriteLue] = useState(false)
  const [securiteEnPanne, setSecuriteEnPanne] = useState(false)
  const [slots, setSlots] = useState([])
  const [items, setItems] = useState([])
  const [seriesDe, setSeriesDe] = useState('appareils')
  // C7 (rejeu) — check-list refusée (403/404) ou non chargée : dit en clair,
  // jamais « 0 / 8 » sans cases ; le reste de l'écran continue.
  const [checklistRefus, setChecklistRefus] = useState(null)
  const [busy, setBusy] = useState(false)
  // fix-tel S2 — « Scanner » et la note vocale s'ouvrent ICI (feuille basse).
  const [volet, setVolet] = useState(null)
  // fin-tel — visionneuse d'une photo prise, et « Tout le détail » plein écran.
  const [vue, setVue] = useState(null)
  // lot 3 (ACHT1407 écart 3) — `detail` = l'onglet ouvert (null = fermé). Il vit
  // dans l'adresse (`?detail=`) : le Retour du téléphone referme le détail au
  // lieu de quitter « Sur le toit ».
  const [recherche, setRecherche] = useSearchParams()
  const { state: origine } = useLocation()
  const naviguer = useNavigate()
  const detail = recherche.get('detail')
  const setDetail = (onglet) => setRecherche({ detail: onglet }, { state: { depuisLeToit: true } })
  const fermerDetail = () => (origine?.depuisLeToit ? naviguer(-1) : setRecherche({}, { replace: true }))
  const { online, pending, pendingPhotos, failed, flushing, enCours = 0, flush, persistentPhotos } = useFieldOutbox()
  // Tour 5 — les photos prises ici et pas encore relues du serveur : `{ id, cle, source, enPrep, rang }`. La tuile ET la
  // pastille lisent cette liste : « Tout est envoyé » n'arrive jamais avant que la tuile suive.
  const [prises, setPrises] = useState([])
  const enPrep = useRef(new Set())
  const rang = useRef(0)

  // Lues par cet écran ou par le panneau des consignes : une lecture réussie de l'un débloque l'autre.
  const consignesLues = useCallback((data) => { setSafety(data); setSecuriteEnPanne(false) }, [])
  // Un échec ne vide jamais ce qui est affiché : dernières valeurs, sinon la copie du téléphone.
  const load = useCallback(() => Promise.all([
    lireSecurite(id, consignesLues).then((r) => consignesLues(r.data))
      .catch((err) => setSecuriteEnPanne(!!err?.response)).finally(() => setSecuriteLue(true)),
    (async () => {
      // Ce qui avait déjà quitté le téléphone AVANT cette lecture y figure : seul cela sort de la liste.
      const gardees = new Set((await binaryOutbox.pending()).map((o) => o.client_op_id))
      const prep = new Set(enPrep.current)
      const jusqua = rang.current
      const poser = (data, copieDu) => {
        setSlots(Object.values(sansSons(data)?.groupes ?? {}).flat().filter((s) => s.obligatoire))
        if (!copieDu) setPrises((l) => l.filter((p) => gardees.has(p.id) || prep.has(p.id) || p.rang > jusqua))
      }
      const { data, copieDu } = await lirePhotos(id, (tardive) => poser(tardive, null))
      poser(data, copieDu)
    })().catch(() => undefined),
    lireSeriesAttendues(id).then((r) => setSeriesDe(motDesSeries(r.data?.produits))).catch(() => undefined),
    stop.installation && (async () => {
      const poser = async (data) => {
        setItems(pointsAvecCoches(data?.items ?? [], await lireCoches(stop.installation)))
        setChecklistRefus(null)
      }
      await poser((await lireAvecCopie('checklist', stop.installation,
        () => installationsApi.getChecklist(stop.installation, { suppressErrorToast: true }), poser)).data)
    })()
      .catch((err) => {
        const refus = [403, 404].includes(err?.response?.status)
        if (refus) setItems([])
        setChecklistRefus(refus
          ? 'Check-list du chantier non accessible avec votre profil : prévenez votre responsable.'
          : 'Check-list du chantier non chargée (réseau) : elle reviendra au prochain rechargement.')
      }),
  ]), [id, stop.installation, consignesLues])
  useEffect(() => { load() }, [load])
  const recharger = useCallback(() => { load(); onChanged?.() }, [load, onChanged])
  // Une relecture par écriture directe ; les envois de la file relisent déjà d'eux-mêmes.
  const apresGeste = useCallback(() => { setRelu((n) => n + 1); recharger() }, [recharger])
  // L'écran se relit seul : au retour du réseau, puis quand la file diminue.
  useAuRetourDuReseau(recharger)
  const saisies = useSaisiesEnAttente(recharger)
  // La file a changé : ses photos entrent dans la liste (écran rouvert compris), une photo refusée en sort.
  const [fileVue, setFileVue] = useState(saisies.photos)
  if (saisies.photos !== fileVue) {
    setFileVue(saisies.photos)
    const refusees = new Set(saisies.photos.filter((o) => o.serverError).map((o) => o.client_op_id))
    setPrises((l) => [...l.filter((p) => !refusees.has(p.id)),
      ...photosEnAttente(saisies, id).filter((o) => !l.some((p) => p.id === o.client_op_id))
        .map((o) => ({ id: o.client_op_id, cle: o.meta.slot, source: o, rang: 0 }))])
  }
  const imagesLocales = useImagesLocales(prises)
  // L'image de la dernière photo prise ici pour un créneau, y compris une fois envoyée.
  const [prisesIci, setPrisesIci] = useState({})
  const secoursDe = (cle) => imagesLocales[prisesIci[cle]] ?? undefined
  // Les comptes affichés comprennent ce qui attend encore sur le téléphone.
  const affiche = arretAvecSaisies(stop, saisies)
  const { la, aEnvoyer } = useArretAvecHeures(stop, saisies.ops)

  const prendre = (slot) => { cible.current = slot?.cle; fileRef.current?.click() }
  const onFile = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    const cle = cible.current
    const jeton = makeOpId()
    rang.current += 1
    enPrep.current.add(jeton)
    setPrises((l) => [...l, { id: jeton, cle, source: file, enPrep: true, rang: rang.current }])
    setPrisesIci((v) => ({ ...v, [cle]: jeton }))
    let gardee = false
    try { gardee = await envoyerPhoto(id, file, cle, { clientOpId: jeton, apresEnvoi: recharger, fileDite: true }) }
    catch (err) { photoUploadError(err) }
    enPrep.current.delete(jeton)
    setPrises((l) => (gardee ? l.map((p) => (p.id === jeton ? { ...p, enPrep: false } : p)) : l.filter((p) => p.id !== jeton)))
  }
  // Même op que ChantierChecklist (N91/ACHT71) ; série jamais exigée ici.
  // Tour 6 — la case ne reste cochée que si le serveur, ou la file, a pris la coche.
  const [coche, setCoche] = useState(null)
  const cocher = async (item) => {
    setBusy(true); setCoche(item.cle)
    const cible = `checklist:${stop.installation}:${item.cle}`
    try {
      const r = await withOfflineFallback(
        () => installationsApi.cocherChecklistMuet(stop.installation, { cle: item.cle, fait: true }),
        FIELD_OPS.COCHER_CHECKLIST,
        { chantier: stop.installation, cle: item.cle, fait: true, equipements: [] },
        { refus: { cible, libelle: item.libelle } })
      if (!r.queued) { onChanged?.(); await load(); return }
      // La case cochée et « N à envoyer » le disent : un message couvrirait les étapes 4 et 5.
      setItems((p) => p.map((it) => (it.cle === item.cle ? { ...it, fait: true } : it)))
    } catch (err) { if (err?.response?.status !== 401) await direRefus(cible, phraseDuRefus(err, 'Mise à jour impossible.'), err) }
    finally { setBusy(false); setCoche(null) }
  }
  // Pastille « N en échec » : tout ce qui a été refusé repart, puis l'écran relit ce que le serveur a pris.
  const reessayer = async () => {
    const prises = await renvoyerRefus(saisies.ops, flush, stop.installation)
    setItems((l) => pointsAvecCoches(l, prises)); recharger()
  }

  const arrivee = heureDe(la.arrivee_site_le)
  const consignes = safety?.items ?? []
  // B11 — la signature gardée sur le téléphone ouvre la suite, comme l'arrivée.
  const signee = useGesteGarde(safety, saisies.ops, FIELD_OPS.SIGNER_SAFETY, id)
  const signe = !!safety?.signe || signee.fait
  // B4-01 — la 5e ligne dit la signature du client telle qu'elle est.
  const gardeClient = useGesteGarde(stop, saisies.ops, FIELD_OPS.SIGNER_CLIENT, id)
  const clientSigne = !!stop.signe_le || gardeClient.fait
  const dernierJour = !(stop.jour_chantier?.n < stop.jour_chantier?.total)
  const aFaireSigner = !clientSigne && dernierJour && ecritureOuverte(stop, 'signer_client')
  const courant = !arrivee ? 0 : !signe ? 1 : 2
  const enLecture = !!arrivee && !securiteLue
  const priseDe = (cle) => prises.findLast((p) => p.cle === cle)
  const suivante = slots.find((s) => !s.photos?.length && !priseDe(s.cle))
  // Une photo en préparation est déjà dans `enCours` ; une photo partie compte jusqu'à sa relecture.
  const attente = pending + Math.max(pendingPhotos, prises.filter((p) => !p.enPrep).length) + enCours
  const reessayable = online && !attente && !flushing && !!failed?.some((o) => !estConflit(o))
  // Tour 8 — une photo prise compte tout de suite (« à envoyer » le dit à côté).
  const pdServi = stop.photos_demandees
  // `max` : le compte servi et les tuiles sont relus par deux appels, l'un peut précéder l'autre.
  const pd = pdServi && { ...pdServi, faits: Math.max(pdServi.faits,
    Math.min(pdServi.total, slots.filter((s) => s.photos?.length || priseDe(s.cle)).length)) }
  const cl = affiche.checklist
  const cochable = ecritureOuverte(stop, 'chantier_cocher_checklist')
  const ajoutOuvert = ecritureOuverte(stop, 'ajouter_photo')
  const dicteeOuverte = ecritureOuverte(stop, 'ajouter_memo')
  const se = affiche.series
  const valeurs = [
    [arrivee, aEnvoyer.has('arrivee_site_le') ? 'Fait — à envoyer au retour du réseau'
      : stop.arrivee_gps_lat != null ? 'Position enregistrée une fois, à l\'arrivée'
        : arrivee ? 'Arrivée déclarée, sans position' : 'Heure et position non enregistrées'],
    [safety ? `${signe ? consignes.length : consignes.filter((c) => c.coche).length} sur ${consignes.length}` : 'à renseigner',
      nomsCourts(consignes)],
  ]
  // lot 2 (ACHT1407) — maquette : nom et valeur sur la 1re ligne, la
  // description dessous sur toute la largeur (une ligne) ; le temps 4 mène à
  // « Fin de journée » (il ne restait qu'un texte mort).
  // lot 3 (ACHT1407 écart 3) — maquette : un temps FAIT se rouvre d'un appui
  // (« Arrivée, faite à 08:12. Rouvrir ») ; il ouvre « Tout le détail » sur sa
  // partie, d'où les 12 parties restent atteignables. Le lien « Tout le détail
  // de l'intervention », absent de la maquette, ne reste que tant qu'aucun
  // temps n'est fait (rien d'autre n'y mènerait).
  const ROUVRIR = ['trajet', 'safety']
  // Tour 4 (G8) — « Arrivée » s'ouvre sur place ; les douze parties restent un appui plus loin.
  const rouvrir = (onglet) => (onglet === 'trajet' ? setVolet('trajet') : setDetail(onglet))
  // lot 3 (ACHT1521, R5-3) — la journée terminée (retour au dépôt noté) : le
  // temps 4 ne dit plus « à venir », il dit l'heure du retour.
  const retourLe = heureDe(la.retour_depot_le)
  // Rejeu P4-1 (défaut 8) — journée FINIE (même règle que Fin de journée) : plus
  // aucun geste de travail. Les cinq temps se relisent avec ce qui a été fait et
  // ce qui ne l'a pas été (« non signée »), et s'ouvrent encore pour corriger.
  // Un retour noté sans « Terminée » (dernier jour) garde ses gestes : on revient
  // ici pour compléter.
  const journeeFinie = etatJournee(la) === 'finie'
  const bilan = journeeFinie ? [
    { fait: !!arrivee, valeur: arrivee ?? 'non déclarée' },
    { fait: signe, valeur: !safety ? 'à renseigner' : signe ? valeurs[1][0] : 'non signée' },
    { fait: !!pd && pd.faits >= pd.total, valeur: pd ? `${pd.faits} sur ${pd.total} demandées` : 'à renseigner' },
    { fait: true, valeur: heureDe(finDeJourneeLe(stop)) ?? 'faite' },
  ] : []
  const ouvrir = ['trajet', 'safety', 'photos']
  const signature = (i) => (i !== 4 ? null : clientSigne ? [gardeClient.aEnvoyer ? 'signée, à envoyer' : 'signée', 'Signature prise']
    : aFaireSigner ? ['à faire', 'Le client signe sur ce téléphone'] : null)
  const ligne = (i) => {
    const fini = i === 3 && (!!retourLe || journeeFinie)
    const fait = bilan[i]?.fait ?? (i < courant || fini || (i === 4 && clientSigne))
    const contenu = (
      <>
        <span className="ch-toit__puce">{fait ? <Check aria-label="Fait" /> : i + 1}</span>
        <span className="ch-toit__ligne-texte">
          <span className="ch-toit__ligne-tete">
            <strong>{ETAPES_TOIT[i][0]}</strong>
            <em>{signature(i)?.[0] ?? bilan[i]?.valeur ?? (fini ? retourLe : fait ? valeurs[i]?.[0] : 'à venir')}</em>
          </span>
          <small>{fini ? (retourLe ? 'Journée terminée, retour au dépôt noté' : 'Journée terminée') : signature(i)?.[1] ?? valeurs[i]?.[1] ?? ETAPES_TOIT[i][1]}</small>
        </span>
      </>
    )
    return (
      <li key={i} className="ch-toit__ligne" data-etape={ETAPES_TOIT[i][0]}
        data-etat={fait ? 'fait' : 'a-venir'}>
        {i === 3
          ? <Link to={`/ma-journee/fin-de-journee/${id}`} className="ch-toit__ligne-lien">{contenu}</Link>
          : i === 4 && signature(i) ? (
            <button type="button" className="ch-toit__ligne-lien"
              aria-label={`${ETAPES_TOIT[i][0]} : ${signature(i)[0]}. Ouvrir`}
              onClick={() => setDetail('signature')}>{contenu}</button>
          ) : journeeFinie && ouvrir[i] ? (
            <button type="button" className="ch-toit__ligne-lien"
              aria-label={`${ETAPES_TOIT[i][0]} : ${bilan[i].valeur}. Ouvrir`}
              onClick={() => rouvrir(ouvrir[i])}>{contenu}</button>
          ) : i < courant && ROUVRIR[i] ? (
            <button type="button" className="ch-toit__ligne-lien"
              aria-label={`${ETAPES_TOIT[i][0]}, faite${valeurs[i]?.[0] ? ` : ${valeurs[i][0]}` : ''}. Rouvrir`}
              onClick={() => rouvrir(ROUVRIR[i])}>{contenu}</button>
          ) : contenu}
      </li>
    )
  }
  const pose = (
    <>
      <p className="ch-toit__rang" data-compteur="photos"><span>Photos demandées</span>
        {prises.length > 0 && <small className="ch-toit__a-envoyer"><CloudUpload aria-hidden="true" />{prises.length} à envoyer</small>}
        <span>{pd ? <><b>{pd.faits}</b> sur {pd.total}</> : 'à renseigner'}</span></p>
      <div className="ch-toit__grille">
        {slots.map((s) => (s.photos?.length ? (
          // fin-tel B — la photo prise s'ouvre SUR PLACE, en plein écran (jamais un nouvel onglet).
          <button key={s.cle} type="button" className="ch-toit__tuile" data-etat="prise" data-long={estLong(s.libelle) || undefined}
            aria-label={`Voir la photo ${s.libelle}`}
            onClick={() => setVue({ url: s.photos[0].url, libelle: s.libelle, secours: secoursDe(s.cle) })}>
            {/* lot 3 (ACHT1407) — maquette : libellé sur un dégradé en bas, coche
                blanche dans une pastille verte cerclée, en haut à droite. */}
            <ImageChantier src={s.photos[0].url} secours={secoursDe(s.cle)} classeRepli="ch-toit__illisible"
              repli={<><ImageOff aria-hidden="true" /><span className="sr-only">Image non affichée</span></>} />
            <NomTuile libelle={s.libelle} />
            <i className="ch-toit__pastille" data-role="prise"><Check aria-hidden="true" /></i>
          </button>
        ) : priseDe(s.cle) ? (
          // Pas encore envoyée : son image vient du téléphone et s'ouvre en grand, comme une photo envoyée.
          <button key={s.cle} type="button" className="ch-toit__tuile" data-etat="prise" data-attente="" data-long={estLong(s.libelle) || undefined}
            aria-label={`Voir la photo ${s.libelle}, à envoyer`}
            onClick={() => setVue({ url: imagesLocales[priseDe(s.cle).id], libelle: s.libelle })}>
            {imagesLocales[priseDe(s.cle).id] && <img src={imagesLocales[priseDe(s.cle).id]} alt="" />}
            <NomTuile libelle={s.libelle} />
            <i className="ch-toit__pastille" data-role="a-envoyer"><CloudUpload aria-hidden="true" /> à envoyer</i>
          </button>
        ) : (
          <TuileAPrendre key={s.cle} slot={s} suivante={s === suivante} ouverte={ajoutOuvert} onPrendre={prendre} />
        )))}
      </div>
      {checklistRefus && items.length === 0 ? (
        <p className="ch-toit__rang" data-compteur="checklist"><span>Check-list</span>
          <small role="status">{checklistRefus}</small></p>
      ) : (
        // Une étape cochée quitte les « deux suivants » : la liste entière s'ouvre ici, où elle se décoche.
        <button type="button" className="ch-toit__rang ch-toit__rang-lien" data-compteur="checklist"
          aria-label={`Check-list : ${cl ? `${cl.faits} sur ${cl.total}` : 'à renseigner'}. Voir tout${cochable ? ', cocher ou décocher' : ''}`}
          disabled={!stop.installation} onClick={() => setVolet('checklist')}>
          <span>Check-list<ChevronRight aria-hidden="true" /></span>
          {cl && cl.faits < cl.total && <small>les deux suivants</small>}
          <span>{cl ? <><b>{cl.faits}</b> / {cl.total}</> : 'à renseigner'}</span></button>)}
      <PointsSuivants items={items} ouverte={cochable} coche={coche} busy={busy} onCocher={cocher} />
      <div className="ch-toit__series" data-compteur="series">
        {/* lot 3 (ACHT1407) — deux lignes comme la maquette : le libellé, puis
            « 96 / 216 ». Le compte du jour se lit en Fin de journée. « panneaux » seulement
            si le total ne compte qu'eux (`motDesSeries`). */}
        <span><small>Numéros de série</small>
          <span><b>{se?.faits ?? 0}</b> / {se?.total != null ? `${se.total} ${seriesDe}` : 'à renseigner'}</span></span>
        {ecritureOuverte(stop, 'ajouter_serial')
          && <button type="button" onClick={() => setVolet('serials')}><ScanBarcode aria-hidden="true" /> Scanner</button>}
      </div>
    </>
  )

  // La photo du bouton doré attend la pose ; une sécurité non lue faute de réseau ne la bloque pas (rien ne la
  // débloquerait sur le toit), une réponse en erreur du serveur si : « Réessayer » est sous le doigt.
  const motifPhoto = journeeFinie || enLecture || !ajoutOuvert ? null
    : !arrivee ? 'Photo possible une fois l’arrivée notée.'
      // Une signature gardée sur le téléphone vaut signature : le serveur la recevra au retour du réseau.
      : motifPhotoSecurite({ safety: signe ? { signe } : safety, enPanne: securiteEnPanne })

  const pastille = (
    <PastilleEnvoi className="ch-toit__envoi" echecs={failed?.length} attente={attente} enCours={flushing}
      mot={!!brouillonDuMot(id)} horsLigne={!online}
      {...(pending + pendingPhotos > 0 && online ? { onClick: flush, disabled: flushing, action: 'Envoyer maintenant' }
        : reessayable ? { onClick: reessayer, action: 'Réessayer maintenant' } : {})} />
  )

  if (detail) {
    return <DetailSurLeToit intervention={stop} onChanged={apresGeste} key={detail} ongletInitial={detail} onRetour={fermerDetail} pastille={pastille} />
  }
  return (
    <div className="chantiers-v2 ch-toit">
      <header className="ch-toit__tete">
        {retour && <Link to={retour} className="ch-toit__retour" aria-label="Retour à Ma journée"><ChevronLeft aria-hidden="true" /></Link>}
        <span className="ch-toit__titre">
          <strong>{stop.client_nom || stop.installation_reference || `Intervention ${id}`}</strong>
          <small>{[stop.type_intervention_display || 'Intervention', libelleJour(stop.jour_chantier)].filter(Boolean).join(' · ')}</small>
        </span>
        {/* lot 3 (ACHT1407) — maquette : l'état d'envoi tient dans la pastille du
            bandeau. Avec du réseau et des envois en attente, un appui les fait
            partir (le même `flush` que « Synchroniser »). */}
        {pastille}
        <BoutonAide donnees={aide} />
      </header>
      <main className="ch-toit__corps">
        {/* Le bandeau détaillé ne reste que pour ce que la pastille ne sait pas
            dire : un envoi REFUSÉ (détail, rejouer, abandonner) ou des photos en
            attente sur un stockage qui peut les perdre (EZ8). */}
        {(failed?.length > 0 || (pendingPhotos > 0 && !persistentPhotos)) && <OfflineSyncIndicator detailOuvert />}
        {/* fix-tel S2 — barres et compte sur UNE ligne : les 5 étapes tiennent à 844 px. */}
        {enLecture ? (
          <div className="flex flex-col gap-2" aria-busy="true">
            <p className="sr-only" role="status">Chargement de la journée…</p>
            <Skeleton className="h-5 rounded-full" /><Skeleton className="h-24 rounded-2xl" /><Skeleton className="h-96 rounded-2xl" />
          </div>
        ) : (<>
        <div className="ch-toit__progression">
          <div className="ch-toit__barres" aria-hidden="true">
            {ETAPES_TOIT.map(([nom], i) => (
              <span key={nom} data-etat={journeeFinie ? ((i === 4 ? clientSigne : bilan[i]?.fait) ? 'fait' : 'a-venir')
                : i < courant ? 'fait' : i === courant ? 'courant' : 'a-venir'} />))}
          </div>
          <p className="ch-toit__compte">{journeeFinie ? <b>Journée terminée</b>
            // B07 — le rang de l'étape à l'écran, pas un compte du jour : « N sur 5 aujourd'hui »
            // n'est dit que par la carte « Ma prise en main », d'après la réponse de `moi/`.
            : <>Étape <b>{courant + 1}</b> sur 5</>}</p>
        </div>
        <ChargementNonConfirme stop={affiche} onConfirmer={() => setDetail('prep')} />
        {journeeFinie ? <ol className="ch-toit__liste">{[0, 1, 2, 3, 4].map(ligne)}</ol> : (<>
        {courant > 0 && <ol className="ch-toit__liste">{[0, 1].slice(0, courant).map(ligne)}</ol>}
        <section className="ch-toit__courante" data-etape={ETAPES_TOIT[courant][0]}>
          <h1><span className="ch-toit__puce">{courant + 1}</span>{ETAPES_TOIT[courant][0]}
            {(courant !== 1 || safety) && <small>En cours</small>}</h1>
          {courant === 0 && <TrajetPanel intervention={stop} onChanged={apresGeste} />}
          {courant === 1 && <SafetyPanel intervention={stop} onChanged={apresGeste} onLu={consignesLues} />}
          {courant === 2 && pose}
        </section>
        {/* fin-tel A — le détail s'ouvre ICI, en plein écran, avec un retour.
            lot 3 (ACHT1407 écart 3) — dès qu'un temps est fait, on y entre en le
            rouvrant : le lien, absent de la maquette, n'est plus rendu. */}
        {courant === 0 && (
          <button type="button" className="ch-toit__detail" onClick={() => setDetail('prep')}>Tout le détail de l’intervention</button>)}
        <ol className="ch-toit__liste" data-a-venir="">{[0, 1, 2, 3, 4].slice(courant + 1).map(ligne)}</ol>
        </>)}
        </>)}
      </main>
      <footer className="ch-toit__pied">
        {/* lot 2 (ACHT1407, écart C) — la phrase de la maquette ; la note vocale
            ne part qu'avec le réseau (pas de file, VX105) : hors ligne, le micro
            se ferme et le pied le dit, au lieu de promettre puis de refuser. */}
        <p id="ch-toit-pied"><Smartphone aria-hidden="true" /><span>{motifPhoto ?? (online || journeeFinie || !dicteeOuverte
          ? 'Tout est gardé sur le téléphone, même sans réseau.'
          : 'Tout est gardé. La dictée demande le réseau.')}</span></p>
        {motifPhoto && !online && dicteeOuverte && <p id="ch-toit-micro"><span>La dictée demande le réseau.</span></p>}
        {journeeFinie ? (
          <div><Link to={`/ma-journee/fin-de-journee/${id}`} className="ch-toit__bilan">Voir le bilan du jour</Link></div>
        ) : (ajoutOuvert || dicteeOuverte) && (<div>
          {dicteeOuverte && <button type="button" className="ch-toit__micro" disabled={!online} aria-describedby={online ? undefined : motifPhoto ? 'ch-toit-micro' : 'ch-toit-pied'}
            aria-label={online ? 'Note vocale' : 'Note vocale, au retour du réseau'} onClick={() => setVolet('memos')}>
            <Mic aria-hidden="true" /></button>}
          {ajoutOuvert && <button type="button" className="ch-toit__or" data-aide="geste-prendre-photos" disabled={enLecture || !!motifPhoto}
            aria-describedby={motifPhoto ? 'ch-toit-pied' : undefined} onClick={() => prendre(suivante)}>
            <Camera aria-hidden="true" /> Prendre la photo suivante</button>}
        </div>)}
        {ajoutOuvert && <input ref={fileRef} type="file" accept="image/*" capture="environment" hidden onChange={onFile} />}
      </footer>
      <VoletSurPlace ouvert={volet === 'trajet'} onFermer={() => setVolet(null)}
        titre="Arrivée" description="Les heures notées aujourd'hui. Refaire un geste remplace son heure, après confirmation.">
        <TrajetPanel intervention={stop} onChanged={apresGeste} />
        <button type="button" className="ch-toit__detail" onClick={() => { setVolet(null); setDetail('prep') }}>Tout le détail de l’intervention</button>
      </VoletSurPlace>
      <VoletSurPlace ouvert={volet === 'serials'} onFermer={() => setVolet(null)}
        titre="Numéros de série" description="Scannez ou saisissez le numéro : il est gardé sur le téléphone, même sans réseau.">
        <SerialsPanel intervention={stop} onChanged={apresGeste} terrain />
      </VoletSurPlace>
      <VoletChecklist stop={stop} items={items} ouvert={volet === 'checklist'} onFermer={() => setVolet(null)} onChanged={recharger} />
      <VoletSurPlace ouvert={volet === 'memos'} onFermer={() => setVolet(null)}
        titre="Note vocale" description="Elle part dès la fin de l’enregistrement.">
        <MemosPanel intervention={stop} onChanged={recharger} />
      </VoletSurPlace>
      <VisionneusePhoto photo={vue} onFermer={() => setVue(null)} />
    </div>
  )
}

const MUET = { suppressErrorToast: true } // l'écran dit lui-même la panne
// Route `/ma-journee/sur-le-toit/:id` : l'arrêt du jour, derrière le MÊME
// consentement GPS que « Ma journée » ; « Tout le détail » s'ouvre sur place.
export function SurLeToitPage() {
  const { id } = useParams()
  const [stop, setStop] = useState(null)
  const [consentement, setConsentement] = useState(null)
  // Pourquoi la journée n'est pas lue, quand aucun arrêt n'est à montrer.
  const [raison, setRaison] = useState(null)
  const charger = useCallback(() => {
    const jour = todayLocalIso()
    const trouver = (stops) => (stops ?? []).find((x) => String(x.id) === id)
    return installationsApi.getMaTournee(jour, MUET)
      .then((r) => {
        const stops = r.data?.stops ?? []
        Promise.resolve(readCache.put('tournee', jour, stops)).catch(() => undefined)
        setRaison(null)
        setStop(trouver(stops) ?? false)
      })
      // Une panne n'est pas « pas dans votre journée » : garder l'arrêt affiché, sinon la copie.
      .catch(async (err) => {
        const copie = estRefus(err) ? null : await readCache.get('tournee', jour).catch(() => null)
        setRaison(raisonEchec(err, 'réponse illisible'))
        setStop((actuel) => (actuel === null ? trouver(copie?.data) ?? null : actuel))
      })
  }, [id])
  useEffect(() => { charger() }, [charger])
  // Tour 9 — la copie sert dès que le réseau se tait ; la réponse, quand elle vient, prend sa place.
  useEffect(() => surTourneeTardive(charger), [charger])
  // Arrêt à l'écran : c'est « Sur le toit » qui relit au retour du réseau.
  useEffect(() => {
    if (stop) return undefined
    window.addEventListener('online', charger)
    return () => window.removeEventListener('online', charger)
  }, [stop, charger])
  useEffect(() => {
    installationsApi.getMonConsentementGps(MUET).then((r) => setConsentement(r?.data ?? null)).catch(() => {})
  }, [])
  if (consentementBloquant(consentement)) {
    // L'arrêt a été lu avant l'accord : relu après, il rend « Départ dépôt » et « Check-in ».
    return <ConsentementGpsBloquant consentement={consentement}
      onAccepte={(data) => { setConsentement(data ?? { ...consentement, statut: 'actif' }); charger() }} />
  }
  if (stop === null && raison) return (
    <div className="flex flex-col items-start gap-2 p-4 text-sm">
      <p role="status">Journée non chargée : {raison}.</p>
      <Button variant="outline" className="min-h-12" onClick={charger}>
        <RotateCw className="size-4" aria-hidden="true" /> Réessayer
      </Button>
      <RetourMaJournee />
    </div>
  )
  if (stop === null) return <JourneeEnLecture />
  if (!stop) return <p className="p-4 text-sm">Cette intervention n'est pas dans votre journée. <Link to="/ma-journee" className="underline">Ma journée</Link></p>
  return <><AppLockGate /><SurLeToit intervention={stop} onChanged={charger} retour="/ma-journee" /></>
}
