import { useCallback, useEffect, useRef, useState } from 'react'
import { LocateFixed, ShieldAlert, ShieldCheck } from 'lucide-react'
import { Button } from '../../ui'
import { ResponsiveDialog } from '../../ui/ResponsiveDialog'
import installationsApi from '../../api/installationsApi'
import { heureMaroc } from '../../lib/dateLocale'
import { finDuSuivi } from './terrain/etatJournee'

/* ============================================================================
   REVUE CHANTIER 26/10/2026 — le suivi devient AUTOMATIQUE (fondateur : « sans
   qu'ils aient rien à faire »), dans le cadre de la loi 09-08 et de la
   délibération CNDP 17-2014 (pas de suivi caché) :
     * `gps_consentement === 'actif'` (consentement posé par le responsable ET
       notice acceptée par le technicien) + intervention « en route » / « sur
       site » ⇒ `watchPosition` démarre tout seul (même throttle 60 s ; haute
       précision seulement sur site) et un BANDEAU visible le dit ;
     * hors ligne, les positions sont gardées en mémoire (200 max, copie dans
       `localStorage`) puis envoyées par lots de 20 (`pingPositionsBatch`), du
       plus ancien au plus récent et AVANT le relevé live suivant ;
     * `'a_accepter'` ⇒ carte de la notice + bouton « J'ai lu et j'accepte » ;
     * `'absent'` / `'revoque'` ⇒ une ligne discrète, aucun suivi.
   Nom de fichier/composant conservés : « Ma journée » l'importe tel quel.
   Coexiste avec le pointage manuel F6 (jamais remplacé). Remplace
   l'interrupteur NTMOB9 (opt-in par session, OFF par défaut) : le consentement
   DURABLE (`GpsConsentRecord`) reste posé par un responsable — ce composant
   n'en pose jamais ; il ne fait que recueillir l'ACCUSÉ DE RÉCEPTION de la
   notice par le technicien lui-même.

   FONDATEUR 27/10/2026 (techniciens = prestataires externes) : le suivi est
   OBLIGATOIRE et INÉVITABLE, jamais caché. Le gros bandeau devient une PUCE
   DISCRÈTE « ● Suivi actif » (point vert, infobulle avec la référence de
   l'intervention, « Pourquoi ? » ouvre la notice dans une fenêtre) ; un
   appareil qui refuse la géolocalisation affiche « ● Suivi interrompu —
   autorisez la géolocalisation » en orange (jamais un toast d'erreur). L'accord
   lui-même est demandé en pleine page par « Ma journée »
   (`ConsentementGpsBloquant`). Tampon hors-ligne / envoi par lots inchangés.
   ========================================================================== */

// Session ouverte = le technicien est en déplacement ou sur place (F3).
const STATUTS_SESSION_OUVERTE = ['en_route', 'sur_site']

// Throttle : au plus une remontée par minute (watchPosition peut déclencher
// bien plus souvent selon l'appareil) — jamais un ping par évènement brut.
const PING_MIN_INTERVAL_MS = 60 * 1000

// Rattrapage hors-ligne : au plus 200 positions gardées en mémoire (les plus
// anciennes tombent), envoyées par lots de 20 (borne serveur de `ping-lot`).
const TAMPON_MAX = 200
const LOT_TAILLE = 20

// Revue 26/10/2026 (F3) — le tampon est recopié dans `localStorage` sous
// `gps-tampon-<id>` : il survit à un rechargement ET au démontage du composant
// quand la session se ferme (« terminée ») hors ligne. Le serveur accepte ce
// rattrapage tant que les points datent d'avant la fin de la session.
// ACHT1953 (téléphone partagé) — la clé porte l'AUTEUR : `gps-tampon-<compte>-<id>`. Un tampon ne part que
// sous la session de son auteur ; pour tout autre compte il attend, intact.
const PREFIXE_TAMPON = 'gps-tampon-'
// Tampons (`<compte>-<id>`) qu'un composant monté gère lui-même.
const tamponsMontes = new Set()
let attenteEnCours = false
const SANS_COMPTE = () => null
const cleTampon = (auteur, id) => `${auteur}-${id}`

function estHorsLigne() {
  return typeof navigator !== 'undefined' && navigator.onLine === false
}

function lireTampon(cle) {
  try {
    const brut = JSON.parse(window.localStorage.getItem(PREFIXE_TAMPON + cle) || '[]')
    return Array.isArray(brut) ? brut : []
  } catch { return [] }
}

// Rend `false` quand le stockage est indisponible (navigation privée) : le
// tampon mémoire reste alors seul gardien des points, sans bruit à l'écran.
function ecrireTampon(cle, points) {
  try {
    if (points.length) window.localStorage.setItem(PREFIXE_TAMPON + cle, JSON.stringify(points))
    else window.localStorage.removeItem(PREFIXE_TAMPON + cle)
    return true
  } catch {
    return false
  }
}

// Envoie `tampon` (muté sur place) par lots de 20, du plus ancien au plus
// récent (F2 : le serveur juge chaque franchissement d'après le relevé
// précédent). Un refus serveur (4xx) jette le lot (le renvoyer en boucle ne
// servirait à rien), une coupure ou une session expirée (401) garde le reste. `persister` après chaque lot.
// `estAuteur` : relu avant CHAQUE lot, la session peut changer pendant l'envoi.
// `fin` : la fin servie par le serveur. Un point pris après elle serait refusé
// (409, et tout son lot avec lui) : il est jeté ici, ceux d'avant partent.
async function envoyerTampon(id, tampon, persister, estAuteur, fin = null) {
  if (!estAuteur()) return
  if (fin && !estHorsLigne()) {
    const limite = new Date(fin)
    const gardes = tampon.filter((p) => !(new Date(p.captured_at) > limite))
    if (gardes.length < tampon.length) { tampon.splice(0, tampon.length, ...gardes); persister() }
  }
  tampon.sort((a, b) => String(a.captured_at).localeCompare(String(b.captured_at)))
  while (tampon.length && !estHorsLigne() && estAuteur()) {
    const lot = tampon.slice(0, LOT_TAILLE)
    try {
      await installationsApi.pingPositionsBatch(id, lot)
    } catch (err) {
      if (!err?.response || err.response.status === 401) break // on garde, on réessaiera
    }
    tampon.splice(0, lot.length)
    persister()
  }
}

/** Positions restées en attente pour une intervention dont la session s'est
 *  fermée hors ligne (composant démonté) : envoyées par « Ma journée » à
 *  l'ouverture et au retour du réseau. Ignore les tampons d'un suivi monté.
 *  `tournee` : la réponse du serveur (`stops`, `journee_terminee_le`), qui dit
 *  jusqu'à quand une position est encore acceptée. `lireCompte` rend l'identifiant du compte connecté.
 *  Les tampons d'un autre compte ne sont pas touchés. Un tampon d'avant ACHT1953 (sans auteur) ne pourrait
 *  plus jamais partir : jeté, comme toute position que le serveur ne prendra pas. */
// eslint-disable-next-line react-refresh/only-export-components -- helper pur co-localisé avec le tampon qu'il vide (D-ENF22)
export async function viderTamponsGpsEnAttente(tournee = null, lireCompte = SANS_COMPTE) {
  const auteur = lireCompte()
  if (auteur == null || attenteEnCours || typeof window === 'undefined' || estHorsLigne()) return
  attenteEnCours = true
  try {
    const cles = []
    try {
      for (let i = 0; i < window.localStorage.length; i += 1) {
        const cle = window.localStorage.key(i)
        if (cle?.startsWith(PREFIXE_TAMPON)) cles.push(cle.slice(PREFIXE_TAMPON.length))
      }
    } catch { return }
    for (const cle of cles) {
      if (/^\d+$/.test(cle)) { ecrireTampon(cle, []); continue } // sans auteur connu
      const id = cle.split('-').pop()
      if (!/^\d+$/.test(id) || cle !== cleTampon(auteur, id) || tamponsMontes.has(cle)) continue
      const tampon = lireTampon(cle)
      const arret = tournee?.stops?.find((s) => String(s.id) === id)
      const fin = arret ? finDuSuivi(arret) : tournee?.journee_terminee_le
      await envoyerTampon(Number(id), tampon, () => ecrireTampon(cle, tampon), () => lireCompte() === auteur, fin)
      if (!tampon.length) ecrireTampon(cle, tampon)
    }
  } finally { attenteEnCours = false }
}

/** Notice d'information (loi 09-08 art. 5), telle que servie par le serveur. */
export function NoticeGeoloc({ notice }) {
  if (!notice) return null
  const liste = (titre, items) => (items?.length ? (
    <div>
      <p className="font-medium">{titre}</p>
      <ul className="list-disc pl-5">
        {items.map((t) => <li key={t}>{t}</li>)}
      </ul>
    </div>
  ) : null)
  return (
    <div className="flex flex-col gap-2 text-[12px]" data-testid="gps-notice">
      <p>{notice.texte}</p>
      {notice.responsable && <p><span className="font-medium">Responsable : </span>{notice.responsable}</p>}
      {liste('Pourquoi', notice.finalites)}
      {liste('Données relevées', notice.donnees)}
      {liste('Qui les voit', notice.destinataires)}
      <p>
        <span className="font-medium">Conservation : </span>
        {notice.retention_jours} jours, puis suppression automatique.
      </p>
      {liste('Vos droits', notice.droits)}
      <p className="text-muted-foreground">
        Récépissé CNDP : {notice.recepisse_cndp} · notice {notice.version}
      </p>
    </div>
  )
}

/** Charge la notice à la demande (jamais au montage du suivi actif). */
function useNotice(charger) {
  const [notice, setNotice] = useState(null)
  useEffect(() => {
    if (!charger || notice) return undefined
    const appel = installationsApi.getMonConsentementGps?.()
    if (!appel) return undefined
    let vivant = true
    appel
      .then((r) => { if (vivant) setNotice(r?.data?.notice ?? null) })
      .catch(() => {})
    return () => { vivant = false }
  }, [charger, notice])
  return notice
}

/** Carte « J'ai lu et j'accepte » — accusé de réception UNIQUE. */
function CarteAccord({ onAccepte }) {
  const notice = useNotice(true)
  const [busy, setBusy] = useState(false)
  const [erreur, setErreur] = useState(null)
  const accepter = async () => {
    setBusy(true); setErreur(null)
    try {
      await installationsApi.accepterConsentementGps()
      onAccepte()
    } catch {
      setErreur("Accord non enregistré — réessayez ou prévenez votre responsable.")
    } finally { setBusy(false) }
  }
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-border bg-card p-3"
      data-testid="gps-carte-accord">
      <p className="flex items-center gap-1.5 text-[13px] font-medium">
        <ShieldCheck className="size-4 text-primary" aria-hidden="true" />
        {notice?.titre || 'Information sur la géolocalisation pendant vos interventions'}
      </p>
      <NoticeGeoloc notice={notice} />
      {erreur && <p className="text-[12px] text-warning" role="alert">{erreur}</p>}
      <Button className="min-h-11" onClick={accepter} loading={busy} disabled={busy}>
        J&apos;ai lu et j&apos;accepte
      </Button>
    </div>
  )
}

/* ACHT1521 (lot 3) — `journeeFinie` : la journée de l'arrêt est finie alors que
   son statut reste « Sur site » (jour intermédiaire, la pose reprend demain). La
   règle appartient à l'appelant (« Ma journée »), jamais recopiée ici. Plus aucun
   relevé n'est pris et la puce le dit ; les positions prises AVANT la fin et
   gardées hors ligne partent encore, comme à toute fermeture de session (F3).
   `compact` : puce d'une seule ligne pour le téléphone (texte court visible,
   libellé entier pour les lecteurs d'écran et l'infobulle).
   `lireCompte` (ACHT1953) : rend le compte connecté à l'instant. L'auteur est celui du montage ; l'appelant
   remonte le composant quand le compte change. Compte inconnu : rien n'est gardé sur l'appareil. */
export default function GpsTrackingToggle({ intervention, journeeFinie = false, compact = false, lireCompte = SANS_COMPTE }) {
  const [auteur] = useState(lireCompte)
  const estAuteur = useCallback(() => auteur != null && lireCompte() === auteur, [auteur, lireCompte])
  // L'accord donné ICI bascule le suivi sans attendre le rechargement de la
  // tournée (le serveur, lui, le sait déjà).
  const [accepteIci, setAccepteIci] = useState(false)
  const [erreur, setErreur] = useState(null)
  const [arrete, setArrete] = useState(false)
  // 27/10/2026 — l'appareil refuse la géolocalisation (PERMISSION_DENIED) :
  // puce orange « Suivi interrompu », jamais un toast d'erreur.
  const [geoRefusee, setGeoRefusee] = useState(false)
  const [pourquoi, setPourquoi] = useState(false)
  const notice = useNotice(pourquoi)
  const dernierEnvoiRef = useRef(0)
  const tamponRef = useRef([])
  const envoiLotRef = useRef(false)
  const fin = finDuSuivi(intervention)
  const finRef = useRef(fin)
  useEffect(() => { finRef.current = fin }, [fin])

  const statut = intervention?.statut
  const sessionOuverte = STATUTS_SESSION_OUVERTE.includes(statut) && !intervention?.annulee
  const interventionId = intervention?.id
  const cle = interventionId && auteur != null ? cleTampon(auteur, interventionId) : null
  const consentement = (accepteIci && intervention?.gps_consentement === 'a_accepter')
    ? 'actif' : intervention?.gps_consentement
  const geoDisponible = typeof navigator !== 'undefined' && !!navigator.geolocation
  const suivi = sessionOuverte && !journeeFinie && consentement === 'actif' && geoDisponible && !arrete

  const garder = useCallback((point) => {
    const t = tamponRef.current
    t.push(point)
    if (t.length > TAMPON_MAX) t.splice(0, t.length - TAMPON_MAX)
    if (cle) ecrireTampon(cle, t)
  }, [cle])

  // Vide le tampon (mémoire + copie locale) par lots de 20, chronologique.
  const viderTampon = useCallback(async () => {
    if (envoiLotRef.current || !cle) return
    envoiLotRef.current = true
    try {
      await envoyerTampon(interventionId, tamponRef.current,
        () => ecrireTampon(cle, tamponRef.current), estAuteur, finRef.current)
    } finally { envoiLotRef.current = false }
  }, [interventionId, cle, estAuteur])

  // F3 — au montage : reprend le tampon laissé par une page rechargée et
  // l'envoie ; au démontage (session fermée) : dernier envoi best-effort —
  // ce qui ne part pas reste dans `localStorage` pour « Ma journée ».
  useEffect(() => {
    if (!cle) return undefined
    tamponsMontes.add(cle)
    const restaure = lireTampon(cle)
    if (restaure.length) {
      tamponRef.current = [...restaure, ...tamponRef.current]
      viderTampon()
    }
    return () => {
      tamponsMontes.delete(cle)
      viderTampon()
    }
  }, [cle, viderTampon])

  // Appelé par le callback `watchPosition` (asynchrone, jamais synchrone
  // dans le corps de l'effet) — seul endroit où `Date.now()` est lu.
  const surPosition = useCallback((position) => {
    setGeoRefusee(false) // autorisation rétablie : la puce repasse au vert
    // Compact : la panne passagère remplace le texte, un relevé doit la lever.
    if (compact) setErreur(null)
    const maintenant = Date.now()
    if (maintenant - dernierEnvoiRef.current < PING_MIN_INTERVAL_MS) return
    dernierEnvoiRef.current = maintenant
    const point = {
      lat: position.coords.latitude,
      lng: position.coords.longitude,
      accuracy_m: position.coords.accuracy ?? null,
      captured_at: new Date(position.timestamp || maintenant).toISOString(),
    }
    if (estHorsLigne()) { garder(point); return }
    const envoyerLive = () => installationsApi.pingPosition({ ...point, intervention: interventionId })
      .then(() => { if (tamponRef.current.length) viderTampon() })
      .catch((err) => {
        const code = err?.response?.status
        if (!code) { garder(point); return } // coupure : rattrapage plus tard
        if (code === 403 || code === 409) {
          setArrete(true)
          setErreur(code === 403
            ? "Suivi de position refusé par le serveur — prévenez votre responsable."
            : "Suivi de position arrêté : l'intervention n'est plus en cours.")
        }
      })
    if (!tamponRef.current.length) { envoyerLive(); return }
    // F2 — les relevés plus anciens du tampon partent AVANT le relevé live.
    // S'il reste du tampon (coupure, ou envoi déjà en cours), le relevé live
    // le rejoint en queue : l'ordre chronologique est gardé.
    viderTampon().then(() => {
      if (tamponRef.current.length) garder(point)
      else envoyerLive()
    })
  }, [interventionId, garder, viderTampon, compact])

  useEffect(() => {
    if (!suivi) return undefined
    const watchId = navigator.geolocation.watchPosition(
      surPosition,
      // code 1 = PERMISSION_DENIED (refus de l'appareil) ; sinon signal GPS
      // momentanément indisponible.
      (err) => {
        if (err?.code === 1) setGeoRefusee(true)
        else setErreur('Position momentanément indisponible.')
      },
      // Haute précision (GPS, plus gourmande) seulement sur le chantier.
      { enableHighAccuracy: statut === 'sur_site', maximumAge: 30000 },
    )
    // Jamais en tâche de fond permanente : coupé dès que la session se ferme
    // (statut hors liste), que le consentement tombe, ou au démontage.
    return () => navigator.geolocation.clearWatch(watchId)
  }, [suivi, statut, surPosition])

  // Retour du réseau : on vide le tampon hors-ligne.
  useEffect(() => {
    if (!(suivi || journeeFinie) || typeof window === 'undefined') return undefined
    const enLigne = () => { viderTampon() }
    window.addEventListener('online', enLigne)
    return () => window.removeEventListener('online', enLigne)
  }, [suivi, journeeFinie, viderTampon])

  if (!sessionOuverte || !consentement) return null
  // Tour 3 — téléphone : plus de suivi, plus de puce (la maquette n'en montre pas).
  if (compact && journeeFinie) return null

  const ref = intervention?.installation_reference || `#${interventionId}`

  if (consentement === 'a_accepter') {
    return <CarteAccord onAccepte={() => setAccepteIci(true)} />
  }

  if (consentement !== 'actif') {
    return (
      <p className={`flex items-center gap-1 text-[13px] text-muted-foreground${compact ? ' min-w-0 max-w-full whitespace-nowrap' : ''}`}
        data-testid="gps-non-active">
        <LocateFixed className={compact ? 'size-3.5 shrink-0' : 'size-3.5'} aria-hidden="true" />
        {compact
          ? <span className="min-w-0 truncate" title="Suivi de position non activé pour vous">Suivi GPS non activé</span>
          : 'Suivi de position non activé pour vous'}
      </p>
    )
  }

  // 27/10/2026 — puce discrète : verte tant que le suivi tourne, orange dès
  // qu'il est interrompu (refus de l'appareil, appareil sans GPS, refus serveur).
  const interrompu = !journeeFinie && (!geoDisponible || geoRefusee || arrete)
  const libelle = journeeFinie
    ? 'Suivi arrêté · journée terminée'
    : !geoDisponible
    ? 'Suivi interrompu — géolocalisation indisponible sur cet appareil'
    : geoRefusee
      ? 'Suivi interrompu — autorisez la géolocalisation'
      : arrete ? 'Suivi interrompu' : 'Suivi actif'
  const panne = geoDisponible && !journeeFinie ? erreur : null
  const libelleCourt = journeeFinie
    ? 'Suivi arrêté'
    : !geoDisponible
    ? 'Pas de GPS'
    : geoRefusee
      ? 'GPS à autoriser'
      : arrete ? 'Suivi interrompu' : panne ? 'Position indisponible' : 'Suivi actif'
  const titre = compact
    ? `${libelle} — intervention ${ref}${panne ? ` — ${panne}` : ''}`
    : `${journeeFinie ? 'Suivi de position arrêté' : interrompu ? 'Suivi de position interrompu' : 'Suivi de position actif'} — intervention ${ref}`

  return (
    <div className={`flex flex-col gap-0.5${compact ? ' min-w-0' : ''}`} data-testid="gps-tracking-toggle">
      <p className={`flex w-fit ${compact ? 'min-w-0 max-w-full flex-nowrap whitespace-nowrap' : 'flex-wrap'} items-center gap-1 text-[13px] ${interrompu ? 'text-warning' : 'text-muted-foreground'}`}
        role="status" data-testid="gps-suivi-puce"
        title={titre}>
        {!compact && <span aria-hidden="true"
          className={`inline-block size-2 rounded-full ${journeeFinie ? 'bg-muted-foreground' : interrompu ? 'bg-warning' : 'bg-success'}`} />}
        {compact ? (
          <button type="button" className="inline-flex min-w-11 max-w-full items-center justify-end gap-1.5"
            onClick={() => setPourquoi(true)} aria-haspopup="dialog">
            <span aria-hidden="true"
              className={`inline-block size-2 shrink-0 rounded-full ${interrompu ? 'bg-warning' : 'bg-success'}`} />
            <span className="min-w-0 truncate" aria-hidden="true">{libelleCourt}</span>
            <span className="sr-only">{`${panne ? `${libelle} — ${panne.replace(/\.$/, '')}` : libelle}. Pourquoi ?`}</span>
          </button>
        ) : (
          <>
            {libelle}
            <button type="button" className="text-primary underline underline-offset-2"
              onClick={() => setPourquoi(true)} aria-haspopup="dialog">Pourquoi ?</button>
          </>
        )}
      </p>
      {!compact && panne && (
        <p className="flex items-center gap-1 text-[13px] text-warning">
          <ShieldAlert className="size-3" aria-hidden="true" /> {panne}
        </p>
      )}
      {pourquoi && (
        <ResponsiveDialog open onOpenChange={(o) => { if (!o) setPourquoi(false) }}
          title={notice?.titre || 'Information sur la géolocalisation pendant vos interventions'}
          className="ch-notice-gps sm:max-w-lg">
          <div className="max-h-[70vh] overflow-y-auto px-1 pb-2">
            {compact && geoRefusee && !journeeFinie && (
              <p className="flex gap-2 pb-2 text-[14px] font-semibold text-foreground">
                <ShieldAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
                Autorisez la géolocalisation pour ce site dans les réglages de votre navigateur.
              </p>
            )}
            {compact && panne && (
              <p className="pb-2 text-[14px] font-semibold text-foreground" role="status">{panne}</p>
            )}
            <NoticeGeoloc notice={notice} />
          </div>
        </ResponsiveDialog>
      )}
    </div>
  )
}

/** « Mes positions du jour » (droit d'accès, loi 09-08 art. 7) — chargé
 *  seulement quand le technicien ouvre le volet. */
export function MesPositionsDuJour() {
  const [ouvert, setOuvert] = useState(false)
  const [positions, setPositions] = useState(null)
  const [erreur, setErreur] = useState(false)
  useEffect(() => {
    if (!ouvert || positions) return undefined
    let vivant = true
    const appel = installationsApi.getMesPositions?.()
    if (!appel) return undefined
    appel
      .then((r) => { if (vivant) { setErreur(false); setPositions(Array.isArray(r?.data) ? r.data : []) } })
      .catch(() => { if (vivant) setErreur(true) })
    return () => { vivant = false }
  }, [ouvert, positions])
  return (
    <details className="rounded-lg border border-border bg-card p-3 text-[12px]"
      data-testid="mes-positions-du-jour"
      onToggle={(e) => setOuvert(e.currentTarget.open)}>
      <summary className="cursor-pointer font-medium">Mes positions du jour</summary>
      <div className="pt-2">
        {erreur && <p className="text-warning">Chargement impossible. Fermez puis rouvrez « Mes positions du jour » quand le réseau est revenu.</p>}
        {!erreur && positions === null && ouvert && <p className="text-muted-foreground">Chargement…</p>}
        {positions?.length === 0 && (
          <p className="text-muted-foreground">Aucune position relevée aujourd&apos;hui.</p>
        )}
        {positions?.length > 0 && (
          <ul className="flex flex-col gap-0.5">
            {positions.map((p) => (
              <li key={p.id}>
                {heureMaroc(p.captured_at)}
                {' — '}
                {p.distance_site_km != null
                  ? `${p.distance_site_km} km du chantier${p.hors_perimetre ? ' (hors périmètre)' : ''}`
                  : `${Number(p.lat).toFixed(4)}, ${Number(p.lng).toFixed(4)}`}
              </li>
            ))}
          </ul>
        )}
        <p className="pt-1 text-muted-foreground">
          Conservées 30 jours puis supprimées automatiquement.
        </p>
      </div>
    </details>
  )
}
