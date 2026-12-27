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
  Navigation, MapPin, Play, Phone, MessageCircle, AlertTriangle, AlertCircle, Clock, Truck, ListTodo,
} from 'lucide-react'
import visitesApi from '../../api/visitesApi'
import { useRepereEtSuite } from '../../features/onboarding/priseEnMain/useRepere'
import PageHeader from '../../components/layout/PageHeader'
import EtatFileVisites from '../../features/visites/EtatFileVisites'
import { Badge, Button, Card, Spinner, EmptyState } from '../../ui'
import { toast } from '../../ui/confirm'
import MessageVisiteDialog from '../../features/crm/relances/MessageVisiteDialog'
import VisiteFaiteBouton from '../../features/visites/VisiteFaiteBouton'
import { lireToutesLesPages } from '../../utils/fetchAllPages'
import { telHref } from '../../lib/contactLinks'
import {
  geoUrl, heureServeur, etapeTerrain,
  trierParHeure, joursDeLaSemaine, libelleJour, finCreneau, whatsappUrl, libelleRetard,
} from './visiteHelpers'
import {
  EtatSynchro, installerVidageAuPremierPlan, pointerJalon, positionAppareil,
  lireMaJourneeAvecCopie, garderVisitesDeLaJournee,
} from '../../features/visites/visitesOffline'
import { StatutVisite, CompletudeVisite } from './StatutVisite'

const VUES = [
  { cle: 'jour', libelle: 'Aujourd’hui' },
  { cle: 'semaine', libelle: 'Semaine' },
]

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

// AVIS59 — « samedi 5 décembre » (fr-FR), jamais la date ISO brute. Parse
// explicite en UTC : aucun décalage de fuseau sur une date sans heure.
function jourEnFrancais(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso ?? ''))
  if (!m) return String(iso ?? '')
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])))
    .toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
}

// AVIS323 — libellé d'état du technicien (jamais « Brouillon ») : « Prévue »,
// « En route depuis HH:MM » (heure SERVEUR, AVIS47) ; les autres statuts
// passent par le composant partagé `StatutVisite` (AVIS50 : icône + texte).
// La pastille ajoute une teinte par état — jamais la couleur seule.
const CLOS = ['terminee', 'validee', 'annulee']
const TEINTE_ETAT = {
  prevue: 'bg-muted',
  route: 'bg-warning/10',
  en_cours: 'bg-primary/10',
  clos: 'bg-success/10',
}
// Ligne des heures pointées (« En route à … · Arrivé à … ») — UNE source pour la
// vue Jour et la vue Semaine. « En route depuis » est déjà dans la pastille d'une
// visite pas encore commencée : la ligne ne le répète pas.
function Jalons({ v, className }) {
  const heureRoute = heureServeur(v.en_route_le)
  const heureArrivee = heureServeur(v.arrivee_le)
  if (!(heureArrivee || (heureRoute && v.statut !== 'brouillon'))) return null
  return (
    <span className={`block ${className ?? ''}`} data-testid={`jalons-${v.id}`}>
      {heureRoute ? `En route à ${heureRoute}` : ''}
      {heureRoute && heureArrivee ? ' · ' : ''}
      {heureArrivee ? `Arrivé à ${heureArrivee}` : ''}
    </span>
  )
}

function EtatVisite({ v }) {
  let cle = CLOS.includes(v.statut) ? 'clos' : v.statut
  let contenu = <StatutVisite statut={v.statut} />
  if (v.statut === 'brouillon') {
    const h = heureServeur(v.en_route_le)
    const Icone = v.en_route_le ? Truck : Clock
    cle = v.en_route_le ? 'route' : 'prevue'
    contenu = (
      <span className="inline-flex items-center gap-1">
        <Icone size={14} strokeWidth={1.75} aria-hidden="true" className="shrink-0" />
        {v.en_route_le ? (h ? `En route depuis ${h}` : 'En route') : 'Prévue'}
      </span>
    )
  }
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-foreground ${TEINTE_ETAT[cle] ?? 'bg-muted'}`}>
      {contenu}
    </span>
  )
}

const TYPE_VISITE = {
  toiture: 'Résidentiel · toiture',
  point_eau: 'Agricole · pompage',
  ci: 'Commercial · site professionnel',
}

// AVIS323 — « N/M points » servis ; repli sur la complétude partagée (AVIS50).
function Avancement({ v, className }) {
  if (v.complet || v.points_total == null || v.points_faits == null) {
    return <CompletudeVisite v={v} className={className} />
  }
  return (
    <Badge tone="outline" className={className}>
      <ListTodo size={13} strokeWidth={2} aria-hidden="true" />
      {`${v.points_faits}/${v.points_total} points`}
    </Badge>
  )
}

function heureDe(v) {
  if (!v.heure_debut) return 'sans heure'
  const debut = String(v.heure_debut).slice(0, 5)
  const fin = finCreneau(debut, v.duree_minutes)
  return fin ? `${debut}–${fin}` : debut
}

export default function MaJourneePage() {
  const navigate = useNavigate()
  const [poser, suite] = useRepereEtSuite()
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
  // AVIS56 (D-VIS-3) — « Prévenir le client » : visites dont « En route » a
  // abouti (en ligne ou en file) ; `message` = dialogue ouvert {leadId, visiteId}.
  const [parti, setParti] = useState({})
  const [message, setMessage] = useState(null)
  // AVIS50 — créneaux (forme courte) et contact de la visite épinglée.
  const [creneaux, setCreneaux] = useState([])
  const [depuisCopie, setDepuisCopie] = useState(false)
  const [contact, setContact] = useState({ id: null, panel: null })
  // R2-09 — agrégats renvoyés par « Visite faite », par visite.
  const [constats, setConstats] = useState({})

  const load = useCallback(() => {
    setLoading(true)
    setErreur(null)
    // Finale L5 (C2) — sans réseau, la journée gardée sur l'appareil s'ouvre ;
    // en ligne, les visites du jour sont gardées d'avance pour s'ouvrir sans réseau.
    lireMaJourneeAvecCopie()
      .then((res) => {
        setJournee(res.data ?? null)
        setDepuisCopie(res.depuisCopie === true)
        if (!res.depuisCopie) garderVisitesDeLaJournee(res.data?.visites)
      })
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
      if (etape === 'route') setParti((p) => ({ ...p, [visite.id]: true }))
    } catch {
      toast.error(etape === 'route'
        ? 'Impossible d’enregistrer le départ.'
        : 'Impossible d’enregistrer l’arrivée.')
    } finally {
      setEnVol(null)
    }
  }

  // AVIS56 — l'identité du lead et le numéro ne sont pas dans la ligne de la
  // journée : on lit l'agrégat de la visite au toucher (un seul appel), puis
  // le dialogue sert les textes rédigés. Sans numéro : on le dit, rien d'inventé.
  const prevenir = async (visite) => {
    try {
      const res = await visitesApi.getVisite(visite.id)
      const cp = res.data?.client_panel ?? {}
      if (!res.data?.lead || !(cp.whatsapp || cp.telephone)) {
        toast.error('Aucun numéro pour ce client — impossible de le prévenir.')
        return
      }
      setMessage({ leadId: res.data.lead, visiteId: visite.id })
    } catch {
      toast.error('Messages indisponibles pour le moment — réessayez avec du réseau.')
    }
  }

  // AVIS323 — les visites faites passent en fin de liste (ordre horaire gardé).
  const triees = trierParHeure(fusionnerCreneaux(journee?.visites ?? [], creneaux))
  const visites = [
    ...triees.filter((v) => !CLOS.includes(v.statut)),
    ...triees.filter((v) => CLOS.includes(v.statut)),
  ]
  const enRetard = journee?.en_retard_count ?? 0
  const etapeDe = (v) => etapeTerrain(v, jalonsLocaux[v.id] || {}, { parHorodatage: true })
  const estArrive = (v) => Boolean(v.arrivee_le || jalonsLocaux[v.id]?.arrivee)
  // AVIS23 — la visite déjà commencée (arrivé) : reprise en UN geste.
  const enCours = visites.find((v) => etapeDe(v) === 'terminer' && estArrive(v))
  // AVIS50 — épinglée : celle en cours, sinon la prochaine encore à faire.
  const epinglee = enCours ?? visites.find((v) => etapeDe(v) != null) ?? null
  // T11 (K8, Jobber) — les visites faites ont leur propre section, en fin de liste.
  const suivantes = visites.filter((v) => v !== epinglee && !CLOS.includes(v.statut))
  const faites = visites.filter((v) => v !== epinglee && CLOS.includes(v.statut))
  const baseSemaine = journee?.date || aujourdhuiIso()
  // T18 (K8) — « Ensuite » ne se dit que si tout ce qui suit vient APRÈS la visite épinglée :
  // une visite prévue plus tôt (ou un jour passé) et pas encore faite n'est pas « ensuite ».
  const rang = (v) => `${v.date_prevue ?? ''} ${v.heure_debut ?? ''}`
  const resteAvant = Boolean(epinglee) && suivantes.some((v) => rang(v) < rang(epinglee))
  const idEpinglee = epinglee?.id ?? null
  // Prise en main : « Enregistrer une visite » désigne le bouton principal de la première carte.
  const idRepere = (epinglee ?? suivantes[0] ?? faites[0])?.id
  const repere = (v) => (v.id === idRepere ? poser('geste-terminer-visite', v.exemple) : undefined)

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

  // AVIS323 — seule la visite épinglée porte l'action principale pleine
  // (≥ 56 px) ; sur les autres cartes, la même action est secondaire.
  const actionPrincipale = (v, estEpinglee) => {
    const etape = etapeDe(v)
    if (etape !== 'route' && etape !== 'arrivee') return null
    return (
      <Button
        type="button"
        variant={estEpinglee ? 'default' : 'outline'}
        className={estEpinglee ? 'min-h-14 w-full text-base' : 'min-h-12 w-full'}
        disabled={enVol === v.id} onClick={() => progresser(v, etape)} data-aide={repere(v)}
      >
        {etape === 'route' ? 'En route' : 'Arrivé'}
      </Button>
    )
  }

  const carteVisite = (v, { epinglee: estEpinglee = false } = {}) => {
    const fait = CLOS.includes(v.statut)
    // AVIS323 — UNE commande d'itinéraire (`geo:`, sélecteur natif d'appli de
    // navigation) ; aucune sans GPS ni sur une visite terminée.
    const geo = fait ? null : geoUrl(v.gps_lat, v.gps_lng, v.lead_nom)
    const local = jalonsLocaux[v.id] || {}
    const etape = etapeDe(v)
    const reprise = estEpinglee && v === enCours
    const tel = estEpinglee ? telHref(panel?.telephone) : null
    const wa = estEpinglee ? whatsappUrl(panel?.whatsapp || panel?.telephone) : null
    return (
      // T11 (K8) — une visite faite n'est plus estompée (contraste terrain ≥ 7:1 gardé) :
      // sa section « Faites » et son statut en texte le disent.
      <Card
        className={`space-y-3 p-4 text-foreground ${estEpinglee ? 'border-2 border-primary' : ''}`}
        data-testid={`journee-visite-${v.id}`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            {/* T11 (K8, Jobber) — sur la visite épinglée, heure et adresse à la taille de lecture. */}
            <p className={`${estEpinglee ? 'text-base' : 'text-sm'} font-semibold tabular-nums`}>{heureDe(v)}</p>
            <p className="truncate text-base font-semibold">{v.lead_nom}</p>
            {TYPE_VISITE[v.gabarit] && <p className="text-sm">{TYPE_VISITE[v.gabarit]}</p>}
            {(v.ville || v.adresse) && (
              <p className={`flex items-start gap-1 ${estEpinglee ? 'text-base' : 'text-sm'}`}>
                <MapPin size={15} strokeWidth={1.75} aria-hidden="true" className="mt-0.5 shrink-0" />
                <span className="min-w-0">{[v.adresse, v.ville].filter(Boolean).join(', ')}</span>
              </p>
            )}
            <p className="text-sm">
              {v.date_prevue && v.date_prevue < baseSemaine && (
                <span className="mr-2 inline-flex items-center gap-1 font-semibold">
                  <AlertTriangle size={15} strokeWidth={1.75} aria-hidden="true" />
                  {libelleRetard(v.date_prevue, baseSemaine)} ·
                </span>
              )}
              <EtatVisite v={v} />
            </p>
          </div>
          <Avancement v={v} className="shrink-0" />
        </div>

        {/* AVIS323 — « En route depuis » est déjà dans la pastille d'une visite
            pas encore commencée : la ligne d'heures ne le répète pas. */}
        <Jalons v={v} className="text-sm" />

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
              data-aide={repere(v)}
            >
              <Play {...ICONE} />
              Reprendre la visite en cours
            </Button>
          ) : actionPrincipale(v, estEpinglee) ?? (
            <Button
              type="button"
              variant={estEpinglee ? 'default' : 'outline'}
              className={estEpinglee ? 'min-h-14 w-full text-base' : 'min-h-12 w-full'}
              onClick={() => navigate(`/visites/${v.id}`)}
              data-aide={repere(v)}
            >
              Ouvrir la visite
            </Button>
          )}
          <div className="flex flex-wrap gap-2">
            {/* AVIS56 (D-VIS-3) — après « En route » : prévenir le client en un toucher. */}
            {parti[v.id] && etape === 'arrivee' && (
              <Button
                type="button" variant="outline" className="min-h-12 flex-1"
                onClick={() => prevenir(v)}
              >
                Prévenir le client
              </Button>
            )}
            {!reprise && etape != null && (
              <Button
                type="button" variant="outline" className="min-h-12 flex-1"
                onClick={() => navigate(`/visites/${v.id}`)}
              >
                Ouvrir la visite
              </Button>
            )}
          </div>
          {/* CADV134 — « Visite faite » sans relevé (aujourd'hui ou avant), puis « Devis final » ;
              R2-09 : la carte prend le statut renvoyé (plus de « Prévue » ni « En route ») ;
              l'agrégat est gardé ici car la carte passe dans « Faites » (remontée). */}
          <VisiteFaiteBouton
            visite={v} resultat={constats[v.id]}
            onFait={(agregat) => { setConstats((c) => ({ ...c, [v.id]: agregat })); appliquer(v.id, agregat) }}
          />
          {/* T11 (K8) — Appeler / WhatsApp / Itinéraire : une rangée à parts égales. */}
          {(tel || wa || geo) && <div className="grid auto-cols-fr grid-flow-col gap-2">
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
            {geo && (
              <a href={geo} className={LIEN_SECONDAIRE}>
                <Navigation {...ICONE} />
                Itinéraire
              </a>
            )}
          </div>}
        </div>
      </Card>
    )
  }

  return (
    <div className="page visite-terrain max-w-[720px] text-foreground">
      <PageHeader
        title="Ma journée"
        subtitle={journee?.date ? `Visites du ${jourEnFrancais(journee.date)}` : 'Vos visites terrain'}
      />
      <EtatFileVisites className="mb-3" />
      {suite && <p role="status" className="mb-3 text-base font-semibold text-foreground">{suite}</p>}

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
          deLaJournee={visites}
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
          {depuisCopie && (
            <p role="status" className="mb-3 text-sm font-medium text-foreground">
              Sans réseau : journée affichée telle que gardée sur ce téléphone.
            </p>
          )}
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
            <div data-aide="geste-terminer-visite">
              <EmptyState
                title="Aucune visite aujourd’hui"
                description="Rien n’est planifié pour vous à cette date. Une visite planifiée par le bureau apparaîtra ici."
              />
            </div>
          ) : (
            <div className="space-y-4">
              {epinglee && (
                <section aria-labelledby="journee-epinglee">
                  <h2 id="journee-epinglee" className="mb-2 text-sm font-semibold">
                    {epinglee === enCours ? 'En cours'
                      : (epinglee.date_prevue && epinglee.date_prevue < baseSemaine)
                        ? 'Visite en retard' : 'Prochaine visite'}
                  </h2>
                  {/* T2-01 — la carte épinglée change de visite quand la précédente est faite :
                      clé = id de la visite, sinon l'état de la précédente reste sous le nom suivant. */}
                  <div key={epinglee.id}>{carteVisite(epinglee, { epinglee: true })}</div>
                </section>
              )}
              {suivantes.length > 0 && (
                <section aria-labelledby="journee-ensuite">
                  <h2 id="journee-ensuite" className="mb-2 text-sm font-semibold">
                    {!epinglee ? 'Aujourd’hui' : resteAvant ? 'Reste à faire aujourd’hui' : 'Ensuite'}
                  </h2>
                  <ul className="space-y-3">
                    {suivantes.map((v) => <li key={v.id}>{carteVisite(v)}</li>)}
                  </ul>
                </section>
              )}
              {faites.length > 0 && (
                <section aria-labelledby="journee-faites">
                  <h2 id="journee-faites" className="mb-2 text-sm font-semibold">
                    {`Faites · ${faites.length}`}
                  </h2>
                  <ul className="space-y-3">
                    {faites.map((v) => <li key={v.id}>{carteVisite(v)}</li>)}
                  </ul>
                </section>
              )}
            </div>
          )}
        </>
      )}
      {message && (
        <MessageVisiteDialog
          leadId={message.leadId} visiteId={message.visiteId} type="en_route"
          open onOpenChange={(o) => { if (!o) setMessage(null) }}
        />
      )}
    </div>
  )
}

// AVIS23 — la semaine : 7 jours à partir de la date servie, chaque jour avec
// ses visites triées par heure (« 09:30–10:30 » ou « sans heure ») ; un jour
// vide le DIT ; un toucher ouvre la visite.
function SemaineVue({ base, visites, deLaJournee = [], erreur, onOuvrir }) {
  if (visites === null) return <Spinner />
  const jours = joursDeLaSemaine(base)
  // La liste complète ne sert ni `en_route_le` ni `ville` : on les prend sur la
  // même visite de la journée, pour dire le MÊME état que la vue Jour.
  const duJourParId = new Map(deLaJournee.map((j) => [String(j.id), j]))
  const enrichie = (v) => {
    const j = duJourParId.get(String(v.id))
    if (!j) return v
    return { ...v, en_route_le: v.en_route_le ?? j.en_route_le, arrivee_le: v.arrivee_le ?? j.arrivee_le, ville: v.ville ?? j.ville }
  }
  return (
    <div className="space-y-4" data-testid="journee-semaine">
      {erreur && (
        <p role="alert" className="flex items-center gap-2 text-sm font-medium text-foreground">
          <AlertCircle size={18} strokeWidth={1.75} aria-hidden="true" className="shrink-0 text-destructive" />
          {erreur}
        </p>
      )}
      {jours.map((jour) => {
        const duJour = trierParHeure(visites.filter((v) => v.date_prevue === jour && v.statut !== 'annulee').map(enrichie))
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
                          {/* Le séparateur n'existe qu'avec une ville voisine. */}
                          {v.ville ? <span>{v.ville}<span aria-hidden="true"> · </span></span> : null}
                          {/* AVIS323 — même libellé d'état que les cartes du jour. */}
                          <EtatVisite v={v} />
                        </span>
                        {/* Mêmes heures pointées que la carte du jour. */}
                        <Jalons v={v} className="text-sm" />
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
