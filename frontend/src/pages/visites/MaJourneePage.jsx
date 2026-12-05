// VTA9 — « MA JOURNÉE » : l'ACCUEIL de l'app Visites (`/visites`).
//
// Recherche field-service : l'écran d'un commercial terrain est SA JOURNÉE —
// jamais un tableau de bord. Une liste, au pouce, dans l'ordre où il va rouler.
//
// Tout vient du serveur (contrat `apps/visites/contract_samples/ma_journee.json`) :
// `complet`/`manquants_count` ne sont PAS recalculés ici, et les horodatages
// `en_route_le`/`arrivee_le` affichés sont ceux que le SERVEUR a écrits en
// répondant à `demarrer-route`/`arriver` — l'écran n'horodate rien localement.
//
// La portée est imposée par le serveur (VTA6) : sans `visites_valider`, il ne
// sert que `commercial=self`. Cet écran ne demande donc aucun filtre « mine ».
//
// AVIS23 (K6) — démarrer la visite du jour en ≤ 2 gestes depuis l'ouverture
// (« En route » / « Ouvrir la visite » sur la carte, tri par heure), reprendre
// en 1 (« Reprendre la visite en cours » en tête), et une vue « Semaine »
// (7 jours, créneaux) à côté d'« Aujourd'hui », chargée au premier choix.
//
// AVIS50 (K6/K7, beauté et simplicité) — modèle Jobber « aujourd'hui » +
// ServiceTitan : la PROCHAINE visite (ou celle en cours) est ÉPINGLÉE en tête
// avec UN bouton principal piloté par le statut (≥ 56 px) et Appeler /
// WhatsApp / Itinéraire en un toucher (≥ 48 px) ; les autres suivent en
// cartes par heure (l'heure en tête de carte). Statut et complétude = icône +
// texte, jamais la couleur seule ; tout le texte en `text-foreground` (≥ 7:1
// sur l'écran terrain) ; trois tailles de texte (titre, base, sm) + badge.
// L'heure du créneau vient de la forme courte (`visites/resume/`, contrat
// visite_resume.json) lue EN PARALLÈLE et sans bloquer : `ma_journee.json`
// est figé (K10) et ne la sert pas. Le téléphone de la visite épinglée vient
// de son agrégat (`client_panel`, contrat visite_terrain.json).
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Navigation, MapPin, Play, Phone, MessageCircle, AlertTriangle, AlertCircle,
  CheckCircle2, ListTodo, Circle, PlayCircle, BadgeCheck, RotateCcw, XCircle, Car, Flag,
} from 'lucide-react'
import visitesApi from '../../api/visitesApi'
import PageHeader from '../../components/layout/PageHeader'
import { Button, Card, Badge, Spinner, EmptyState } from '../../ui'
import { toast } from '../../ui/confirm'
import { lireToutesLesPages } from '../../utils/fetchAllPages'
import { telHref } from '../../lib/contactLinks'
import {
  STATUT_VISITE_LABEL, geoUrl, mapsUrl, heureServeur, etapeTerrain,
  trierParHeure, joursDeLaSemaine, libelleJour, finCreneau, whatsappUrl,
} from './visiteHelpers'
import {
  EtatSynchro, installerVidageAuPremierPlan, pointerJalon, positionAppareil,
} from '../../features/visites/visitesOffline'

const VUES = [
  { cle: 'jour', libelle: 'Aujourd’hui' },
  { cle: 'semaine', libelle: 'Semaine' },
]

// AVIS50 — chaque statut a SON icône (le texte reste le libellé serveur) :
// la couleur n'est jamais le seul signal.
const ICONE_STATUT = {
  brouillon: Circle,
  en_cours: PlayCircle,
  terminee: CheckCircle2,
  validee: BadgeCheck,
  a_refaire: RotateCcw,
  annulee: XCircle,
}

const ICONE = { size: 18, strokeWidth: 1.75, 'aria-hidden': true }
const LIEN_SECONDAIRE = 'inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-md border border-border px-3 text-sm font-medium text-foreground'

// Date du jour LOCALE au format ISO (repli si le serveur ne sert pas `date`).
function aujourdhuiIso() {
  const d = new Date()
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

// AVIS23 — la semaine : la liste « mes visites » (nom, ville, complétude) +
// la forme courte d'AVIS3 (`visites/resume/` : heure, durée), fusionnées par
// id. Sans la forme courte (serveur plus ancien), la semaine s'affiche sans heure.
async function chargerSemaine() {
  const [lignes, courtes] = await Promise.all([
    lireToutesLesPages((p) => visitesApi.getVisites({ mine: 1, ...p })),
    // `resume/` sert `{count, results}` plafonné (200 lignes, sans `next`) :
    // lu par la même enveloppe que toute liste (ADOC38) — une seule page en
    // pratique (count = nombre de lignes), jamais une page 1 tronquée.
    lireToutesLesPages((p) => visitesApi.getVisitesResume({ mine: 1, ...p }))
      .catch(() => []),
  ])
  return fusionnerCreneaux(lignes, courtes)
}

// Ajoute `heure_debut`/`duree_minutes` de la forme courte aux lignes qui ne
// les ont pas (une valeur déjà servie n'est jamais écrasée).
function fusionnerCreneaux(lignes, courtes) {
  const parId = new Map((courtes || []).map((c) => [String(c.id), c]))
  return (lignes || []).map((l) => {
    const c = parId.get(String(l.id))
    if (!c || l.heure_debut) return l
    return { ...l, heure_debut: c.heure_debut ?? null, duree_minutes: c.duree_minutes ?? null }
  })
}

function heureDe(v) {
  if (!v.heure_debut) return 'sans heure'
  const debut = String(v.heure_debut).slice(0, 5)
  const fin = finCreneau(debut, v.duree_minutes)
  return fin ? `${debut}–${fin}` : debut
}

function StatutVisite({ statut }) {
  const Icone = ICONE_STATUT[statut] ?? Circle
  return (
    <span className="inline-flex items-center gap-1">
      <Icone size={15} strokeWidth={1.75} aria-hidden="true" />
      {STATUT_VISITE_LABEL[statut] ?? statut}
    </span>
  )
}

function Completude({ v }) {
  return (
    <Badge tone="outline" className="shrink-0">
      {v.complet
        ? <CheckCircle2 size={13} strokeWidth={2} aria-hidden="true" />
        : <ListTodo size={13} strokeWidth={2} aria-hidden="true" />}
      {v.complet ? 'Complète' : `${v.manquants_count ?? 0} manquant(s)`}
    </Badge>
  )
}

export default function MaJourneePage() {
  const navigate = useNavigate()
  const [journee, setJournee] = useState(null)
  const [loading, setLoading] = useState(true)
  const [erreur, setErreur] = useState(null)
  // Id de la visite dont une action de progression est en vol (bouton occupé).
  const [enVol, setEnVol] = useState(null)
  // AVIS20 — jalons pointés hors réseau, par visite : `{route, arrivee}` = clé
  // de l'op en file (l'heure reste celle du serveur, jamais inventée).
  const [jalonsLocaux, setJalonsLocaux] = useState({})
  // AVIS23 — vue « Aujourd'hui » | « Semaine » ; la semaine se charge au
  // premier choix.
  const [vue, setVue] = useState('jour')
  const [semaine, setSemaine] = useState(null)
  const [semaineErreur, setSemaineErreur] = useState(null)
  // AVIS50 — créneaux (forme courte) et contact de la visite épinglée.
  const [creneaux, setCreneaux] = useState([])
  const [contact, setContact] = useState({ id: null, panel: null })

  const load = useCallback(() => {
    setLoading(true)
    setErreur(null)
    visitesApi.getMaJournee()
      .then((res) => setJournee(res.data ?? null))
      .catch(() => setErreur('Chargement de votre journée impossible.'))
      .finally(() => setLoading(false))
    // Les heures ne bloquent jamais la journée : sans elles, « sans heure ».
    Promise.resolve()
      .then(() => lireToutesLesPages((p) => visitesApi.getVisitesResume({ mine: 1, ...p })))
      .then((rows) => setCreneaux(Array.isArray(rows) ? rows : []))
      .catch(() => setCreneaux([]))
  }, [])

  // eslint-disable-next-line react-hooks/set-state-in-effect -- chargement initial au montage (D-ENF22)
  useEffect(() => { load() }, [load])
  // AVIS20 — la file se vide au retour au premier plan (iPhone : aucune synchro
  // d'arrière-plan) et au retour du réseau.
  useEffect(() => installerVidageAuPremierPlan(), [])

  const choisirVue = (cle) => {
    setVue(cle)
    if (cle === 'semaine' && semaine === null) {
      setSemaineErreur(null)
      chargerSemaine()
        .then((liste) => setSemaine(liste))
        .catch(() => { setSemaine([]); setSemaineErreur('Chargement de la semaine impossible.') })
    }
  }

  // Remplace la visite par l'agrégat renvoyé par l'action (leçon #96 : toutes
  // les actions mutantes renvoient l'agrégat complet) — on ne devine pas
  // l'heure côté client, on prend celle du serveur.
  const appliquer = (id, data) => {
    setJournee((j) => (j ? {
      ...j,
      visites: (j.visites ?? []).map((v) => (v.id === id ? {
        ...v,
        en_route_le: data?.en_route_le ?? v.en_route_le,
        arrivee_le: data?.arrivee_le ?? v.arrivee_le,
        statut: data?.statut ?? v.statut,
      } : v)),
    } : j))
    if (data?.client_panel) setContact({ id, panel: data.client_panel })
  }

  // AVIS20 — un jalon pointé HORS RÉSEAU part en file : l'écran avance (sans
  // inventer d'heure : seul le serveur horodate) et le dit.
  const progresser = async (visite, etape) => {
    setEnVol(visite.id)
    try {
      const gps = await positionAppareil()
      const res = await pointerJalon(
        visite.id, etape === 'route' ? 'demarrer_route' : 'arriver', gps)
      if (res.queued) {
        setJalonsLocaux((j) => ({
          ...j, [visite.id]: { ...(j[visite.id] || {}), [etape]: res.clientOpId },
        }))
      } else {
        appliquer(visite.id, res.data)
      }
    } catch {
      toast.error(etape === 'route'
        ? 'Impossible d’enregistrer le départ.'
        : 'Impossible d’enregistrer l’arrivée.')
    } finally {
      setEnVol(null)
    }
  }

  const visites = trierParHeure(fusionnerCreneaux(journee?.visites ?? [], creneaux))
  const enRetard = journee?.en_retard_count ?? 0
  const etapeDe = (v) => etapeTerrain(v, jalonsLocaux[v.id] || {}, { parHorodatage: true })
  const estArrive = (v) => Boolean(v.arrivee_le || jalonsLocaux[v.id]?.arrivee)
  // AVIS23 — la visite déjà commencée (arrivé) : reprise en UN geste.
  const enCours = visites.find((v) => etapeDe(v) === 'terminer' && estArrive(v))
  // AVIS50 — épinglée : celle en cours, sinon la prochaine encore à faire.
  const epinglee = enCours ?? visites.find((v) => etapeDe(v) != null) ?? null
  const suivantes = visites.filter((v) => v !== epinglee)
  const baseSemaine = journee?.date || aujourdhuiIso()
  const idEpinglee = epinglee?.id ?? null

  // AVIS50 — le téléphone de la visite épinglée (un seul agrégat lu).
  useEffect(() => {
    if (idEpinglee == null || contact.id === idEpinglee) return undefined
    let actif = true
    Promise.resolve()
      .then(() => visitesApi.getVisite(idEpinglee))
      .then((res) => { if (actif) setContact({ id: idEpinglee, panel: res?.data?.client_panel ?? null }) })
      .catch(() => { if (actif) setContact({ id: idEpinglee, panel: null }) })
    return () => { actif = false }
  }, [idEpinglee, contact.id])

  const panel = contact.id === idEpinglee ? contact.panel : null

  const actionPrincipale = (v) => {
    const etape = etapeDe(v)
    if (etape === 'route') {
      return (
        <Button
          type="button" className="min-h-14 w-full text-base"
          disabled={enVol === v.id} onClick={() => progresser(v, 'route')}
        >
          <Car {...ICONE} />
          En route
        </Button>
      )
    }
    if (etape === 'arrivee') {
      return (
        <Button
          type="button" className="min-h-14 w-full text-base"
          disabled={enVol === v.id} onClick={() => progresser(v, 'arrivee')}
        >
          <Flag {...ICONE} />
          Arrivé
        </Button>
      )
    }
    return null
  }

  const carteVisite = (v, { epinglee: estEpinglee = false } = {}) => {
    const geo = geoUrl(v.gps_lat, v.gps_lng, v.lead_nom)
    const maps = mapsUrl(v.gps_lat, v.gps_lng)
    const heureRoute = heureServeur(v.en_route_le)
    const heureArrivee = heureServeur(v.arrivee_le)
    const local = jalonsLocaux[v.id] || {}
    const etape = etapeDe(v)
    const reprise = estEpinglee && v === enCours
    const tel = estEpinglee ? telHref(panel?.telephone) : null
    const wa = estEpinglee ? whatsappUrl(panel?.whatsapp || panel?.telephone) : null
    return (
      <Card
        className={`space-y-3 p-4 text-foreground ${estEpinglee ? 'border-2 border-primary' : ''}`}
        data-testid={`journee-visite-${v.id}`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <p className="text-sm font-semibold tabular-nums">{heureDe(v)}</p>
            <p className="truncate text-base font-semibold">{v.lead_nom}</p>
            {(v.ville || v.adresse) && (
              <p className="flex items-start gap-1 text-sm">
                <MapPin size={15} strokeWidth={1.75} aria-hidden="true" className="mt-0.5 shrink-0" />
                <span className="min-w-0">{[v.adresse, v.ville].filter(Boolean).join(', ')}</span>
              </p>
            )}
            <p className="text-sm">
              {v.date_prevue && v.date_prevue < baseSemaine && (
                <span className="mr-2 inline-flex items-center gap-1 font-semibold">
                  <AlertTriangle size={15} strokeWidth={1.75} aria-hidden="true" />
                  En retard ·
                </span>
              )}
              <StatutVisite statut={v.statut} />
            </p>
          </div>
          <Completude v={v} />
        </div>

        {(heureRoute || heureArrivee) && (
          <p className="text-sm">
            {heureRoute ? `En route à ${heureRoute}` : ''}
            {heureRoute && heureArrivee ? ' · ' : ''}
            {heureArrivee ? `Arrivé à ${heureArrivee}` : ''}
          </p>
        )}

        {/* AVIS21 — jalon pointé hors réseau : son état, en texte. */}
        {(local.route || local.arrivee) && (
          <div className="flex flex-col gap-1">
            {local.route && <EtatSynchro libelle="Départ" clientOpId={local.route} />}
            {local.arrivee && <EtatSynchro libelle="Arrivée" clientOpId={local.arrivee} />}
          </div>
        )}

        {/* Barre d'actions pilotée par le statut (ServiceTitan) : UN bouton
            principal, puis les gestes secondaires en un toucher. */}
        <div className="space-y-2">
          {reprise ? (
            <Button
              type="button"
              className="min-h-14 w-full text-base"
              aria-label={`Reprendre la visite en cours — ${v.lead_nom ?? ''}`.trim()}
              onClick={() => navigate(`/visites/${v.id}`)}
            >
              <Play {...ICONE} />
              Reprendre la visite en cours
            </Button>
          ) : actionPrincipale(v) ?? (
            <Button
              type="button" className="min-h-14 w-full text-base"
              onClick={() => navigate(`/visites/${v.id}`)}
            >
              Ouvrir la visite
            </Button>
          )}
          <div className="flex flex-wrap gap-2">
            {!reprise && etape != null && (
              <Button
                type="button" variant="outline" className="min-h-12 flex-1"
                onClick={() => navigate(`/visites/${v.id}`)}
              >
                Ouvrir la visite
              </Button>
            )}
            {tel && (
              <a href={tel} className={LIEN_SECONDAIRE}>
                <Phone {...ICONE} />
                Appeler
              </a>
            )}
            {wa && (
              <a href={wa} target="_blank" rel="noreferrer" className={LIEN_SECONDAIRE}>
                <MessageCircle {...ICONE} />
                WhatsApp
              </a>
            )}
            {/* `geo:` d'abord (sélecteur natif d'appli de navigation), repli
                Google Maps sur navigateur de bureau. Aucun lien sans GPS. */}
            {geo && (
              <a href={geo} className={LIEN_SECONDAIRE}>
                <Navigation {...ICONE} />
                Itinéraire
              </a>
            )}
            {maps && (
              <a href={maps} target="_blank" rel="noreferrer" className={LIEN_SECONDAIRE}>
                <MapPin {...ICONE} />
                Google Maps
              </a>
            )}
          </div>
        </div>
      </Card>
    )
  }

  return (
    <div className="page max-w-[720px] text-foreground">
      <PageHeader
        title="Ma journée"
        subtitle={journee?.date ? `Visites du ${libelleJour(journee.date)}` : 'Vos visites terrain'}
      />

      <div className="mb-4 grid grid-cols-2 gap-1 rounded-lg border border-border p-1" role="group" aria-label="Période affichée">
        {VUES.map((o) => (
          <button
            key={o.cle}
            type="button"
            aria-pressed={vue === o.cle}
            onClick={() => choisirVue(o.cle)}
            className={`min-h-12 rounded-md px-4 text-sm font-semibold ${
              vue === o.cle ? 'bg-primary text-primary-foreground' : 'text-foreground'}`}
          >
            {o.libelle}
          </button>
        ))}
      </div>

      {vue === 'semaine' ? (
        <SemaineVue
          base={baseSemaine}
          visites={semaine}
          erreur={semaineErreur}
          onOuvrir={(id) => navigate(`/visites/${id}`)}
        />
      ) : loading ? (
        <Spinner />
      ) : erreur ? (
        <p role="alert" className="flex items-center gap-2 text-sm font-medium text-foreground">
          <AlertCircle size={18} strokeWidth={1.75} aria-hidden="true" className="shrink-0 text-destructive" />
          {erreur}
        </p>
      ) : (
        <>
          {enRetard > 0 && (
            <p role="status" className="mb-3 flex items-center gap-2 rounded-md border border-warning bg-warning/10 px-3 py-2 text-sm font-medium text-foreground">
              <AlertTriangle size={18} strokeWidth={1.75} aria-hidden="true" className="shrink-0" />
              {enRetard === 1
                ? '1 visite en retard est reprise dans la liste.'
                : `${enRetard} visites en retard sont reprises dans la liste.`}
            </p>
          )}

          {visites.length === 0 ? (
            // État vide HONNÊTE : rien n'est planifié aujourd'hui — on ne
            // remplit pas l'écran avec autre chose pour faire joli.
            <EmptyState
              title="Aucune visite aujourd’hui"
              description="Rien n’est planifié pour vous à cette date. Une visite planifiée par le bureau apparaîtra ici."
            />
          ) : (
            <div className="space-y-4">
              {epinglee && (
                <section aria-labelledby="journee-epinglee">
                  <h2 id="journee-epinglee" className="mb-2 text-sm font-semibold">
                    {epinglee === enCours ? 'En cours' : 'Prochaine visite'}
                  </h2>
                  {carteVisite(epinglee, { epinglee: true })}
                </section>
              )}
              {suivantes.length > 0 && (
                <section aria-labelledby="journee-ensuite">
                  <h2 id="journee-ensuite" className="mb-2 text-sm font-semibold">
                    {epinglee ? 'Ensuite' : 'Aujourd’hui'}
                  </h2>
                  <ul className="space-y-3">
                    {suivantes.map((v) => <li key={v.id}>{carteVisite(v)}</li>)}
                  </ul>
                </section>
              )}
            </div>
          )}
        </>
      )}
    </div>
  )
}

// AVIS23 — la semaine : 7 jours à partir de la date servie, chaque jour avec
// ses visites triées par heure (« 09:30–10:30 » ou « sans heure ») ; un jour
// vide le DIT ; un toucher ouvre la visite.
function SemaineVue({ base, visites, erreur, onOuvrir }) {
  if (visites === null) return <Spinner />
  const jours = joursDeLaSemaine(base)
  return (
    <div className="space-y-4" data-testid="journee-semaine">
      {erreur && (
        <p role="alert" className="flex items-center gap-2 text-sm font-medium text-foreground">
          <AlertCircle size={18} strokeWidth={1.75} aria-hidden="true" className="shrink-0 text-destructive" />
          {erreur}
        </p>
      )}
      {jours.map((jour) => {
        const duJour = trierParHeure(visites.filter((v) => v.date_prevue === jour && v.statut !== 'annulee'))
        return (
          <section key={jour} aria-labelledby={`jour-${jour}`} data-testid={`semaine-${jour}`}>
            <h2 id={`jour-${jour}`} className="mb-1 text-sm font-semibold">
              {libelleJour(jour)}
              <span className="font-normal">
                {duJour.length ? ` · ${duJour.length} visite${duJour.length > 1 ? 's' : ''}` : ''}
              </span>
            </h2>
            {duJour.length === 0 ? (
              <p className="text-sm">Aucune visite</p>
            ) : (
              <ul className="space-y-2">
                {duJour.map((v) => (
                  <li key={v.id}>
                    <button
                      type="button"
                      onClick={() => onOuvrir(v.id)}
                      className="flex min-h-12 w-full items-center gap-3 rounded-lg border border-border bg-card px-3 py-2 text-left text-foreground"
                    >
                      <span className="w-24 shrink-0 text-sm font-semibold tabular-nums">{heureDe(v)}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-base">{v.lead_nom || `Visite ${v.id}`}</span>
                        <span className="block text-sm">
                          {v.ville ? `${v.ville} · ` : ''}
                          <StatutVisite statut={v.statut} />
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )
      })}
    </div>
  )
}
