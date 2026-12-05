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
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Navigation, MapPin, Play, Clock, Truck, CircleDot, CheckCircle2 } from 'lucide-react'
import visitesApi from '../../api/visitesApi'
import PageHeader from '../../components/layout/PageHeader'
import { Button, Card, Badge, Spinner, EmptyState } from '../../ui'
import { toast } from '../../ui/confirm'
import MessageVisiteDialog from '../../features/crm/relances/MessageVisiteDialog'
import { lireToutesLesPages } from '../../utils/fetchAllPages'
import {
  STATUT_VISITE_LABEL, geoUrl, heureServeur, libelleCreneau, etapeTerrain,
  trierParHeure, joursDeLaSemaine, libelleJour, finCreneau,
} from './visiteHelpers'
import {
  EtatSynchro, installerVidageAuPremierPlan, pointerJalon, positionAppareil,
} from '../../features/visites/visitesOffline'

const VUES = [
  { cle: 'jour', libelle: 'Aujourd’hui' },
  { cle: 'semaine', libelle: 'Semaine' },
]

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
  const parId = new Map((courtes || []).map((c) => [String(c.id), c]))
  return (lignes || []).map((l) => {
    const c = parId.get(String(l.id))
    return c ? { ...l, heure_debut: c.heure_debut ?? null, duree_minutes: c.duree_minutes ?? null } : l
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
// « En route depuis HH:MM » (heure SERVEUR), « En cours », puis les statuts clos.
const CLOS = ['terminee', 'validee', 'annulee']
function etatVisite(v) {
  if (v.statut === 'brouillon') {
    const h = heureServeur(v.en_route_le)
    if (v.en_route_le) return { cle: 'route', texte: h ? `En route depuis ${h}` : 'En route', Icone: Truck, teinte: 'bg-warning/10 text-warning' }
    return { cle: 'prevue', texte: 'Prévue', Icone: Clock, teinte: 'bg-muted text-foreground' }
  }
  if (v.statut === 'en_cours') return { cle: 'cours', texte: 'En cours', Icone: CircleDot, teinte: 'bg-primary/10 text-foreground' }
  return {
    cle: 'clos',
    texte: STATUT_VISITE_LABEL[v.statut] ?? v.statut,
    Icone: CheckCircle2,
    teinte: 'bg-success/10 text-success',
  }
}

const TYPE_VISITE = {
  toiture: 'Résidentiel · toiture',
  point_eau: 'Agricole · pompage',
  ci: 'Commercial · site professionnel',
}

// AVIS323 — « N/M points » servis ; repli sur les manquants si non servis.
function avancement(v) {
  if (v.points_total != null && v.points_faits != null) return `${v.points_faits}/${v.points_total} points`
  return `${v.manquants_count ?? 0} manquant(s)`
}

function heureDe(v) {
  if (!v.heure_debut) return 'sans heure'
  const debut = String(v.heure_debut).slice(0, 5)
  const fin = finCreneau(debut, v.duree_minutes)
  return fin ? `${debut}–${fin}` : debut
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
  // premier choix (l'ouverture ne coûte qu'UN appel : `ma-journee`).
  const [vue, setVue] = useState('jour')
  const [semaine, setSemaine] = useState(null)
  const [semaineErreur, setSemaineErreur] = useState(null)
  // AVIS56 (D-VIS-3) — « Prévenir le client » : visites dont « En route » a
  // abouti (en ligne ou en file) ; `message` = dialogue ouvert {leadId, visiteId}.
  const [parti, setParti] = useState({})
  const [message, setMessage] = useState(null)

  const load = useCallback(() => {
    setLoading(true)
    setErreur(null)
    visitesApi.getMaJournee()
      .then((res) => setJournee(res.data ?? null))
      .catch(() => setErreur('Chargement de votre journée impossible.'))
      .finally(() => setLoading(false))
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
  const triees = trierParHeure(journee?.visites ?? [])
  const visites = [
    ...triees.filter((v) => !CLOS.includes(v.statut)),
    ...triees.filter((v) => CLOS.includes(v.statut)),
  ]
  const prochaineId = visites.find((v) => !CLOS.includes(v.statut))?.id
  const enRetard = journee?.en_retard_count ?? 0
  const etapeDe = (v) => etapeTerrain(v, jalonsLocaux[v.id] || {}, { parHorodatage: true })
  // AVIS23 — la visite déjà commencée (arrivé) : reprise en UN geste.
  const enCours = visites.find((v) => etapeDe(v) === 'terminer' && (v.arrivee_le || jalonsLocaux[v.id]?.arrivee))
  const baseSemaine = journee?.date || aujourdhuiIso()

  return (
    <div className="page max-w-[720px]">
      <PageHeader
        title="Ma journée"
        subtitle={journee?.date ? `Visites du ${jourEnFrancais(journee.date)}` : 'Vos visites terrain'}
      />

      <div className="mb-3 inline-flex rounded-lg border border-border p-1" role="group" aria-label="Période affichée">
        {VUES.map((o) => (
          <button
            key={o.cle}
            type="button"
            aria-pressed={vue === o.cle}
            onClick={() => choisirVue(o.cle)}
            className={`min-h-12 rounded-md px-4 text-sm font-medium ${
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
        <p role="alert" className="text-sm text-destructive">{erreur}</p>
      ) : (
        <>
          {enRetard > 0 && (
            <p role="status" className="mb-3 rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-sm text-warning">
              {enRetard === 1
                ? '1 visite en retard est reprise dans la liste.'
                : `${enRetard} visites en retard sont reprises dans la liste.`}
            </p>
          )}

          {enCours && (
            <Button
              type="button"
              className="mb-3 min-h-14 w-full"
              aria-label={`Reprendre la visite en cours — ${enCours.lead_nom ?? ''}`.trim()}
              onClick={() => navigate(`/visites/${enCours.id}`)}
            >
              <Play size={16} strokeWidth={1.75} aria-hidden="true" />
              Reprendre la visite en cours
            </Button>
          )}

          {visites.length === 0 ? (
            // État vide HONNÊTE : rien n'est planifié aujourd'hui — on ne
            // remplit pas l'écran avec autre chose pour faire joli.
            <EmptyState
              title="Aucune visite aujourd’hui"
              description="Rien n’est planifié pour vous à cette date. Une visite planifiée par le bureau apparaîtra ici."
            />
          ) : (
            <ul className="space-y-3">
              {visites.map((v) => {
                const geo = geoUrl(v.gps_lat, v.gps_lng, v.lead_nom)
                const heureRoute = heureServeur(v.en_route_le)
                const heureArrivee = heureServeur(v.arrivee_le)
                const local = jalonsLocaux[v.id] || {}
                const etape = etapeDe(v)
                const etat = etatVisite(v)
                const fait = CLOS.includes(v.statut)
                const prochaine = v.id === prochaineId
                const grand = prochaine ? 'min-h-14' : 'min-h-12'
                return (
                  <li key={v.id}>
                    <Card className={`space-y-3 p-3 ${fait ? 'opacity-70' : ''}`} data-testid={`journee-visite-${v.id}`}>
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">{v.lead_nom}</p>
                          <p className="text-xs text-muted-foreground">
                            {v.date_prevue ? `${libelleCreneau(v)}` : ''}
                          </p>
                          <p className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                            <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 ${etat.teinte}`}>
                              <etat.Icone size={13} strokeWidth={1.75} aria-hidden="true" />
                              {etat.texte}
                            </span>
                            {TYPE_VISITE[v.gabarit] && (
                              <span className="text-muted-foreground">{TYPE_VISITE[v.gabarit]}</span>
                            )}
                          </p>
                          {(v.ville || v.adresse) && (
                            <p className="mt-1 flex items-start gap-1 text-xs text-muted-foreground">
                              <MapPin size={13} strokeWidth={1.75} aria-hidden="true" className="mt-0.5 shrink-0" />
                              <span className="min-w-0">
                                {[v.adresse, v.ville].filter(Boolean).join(', ')}
                              </span>
                            </p>
                          )}
                        </div>
                        <Badge tone={v.complet ? 'success' : 'neutral'} className="shrink-0">
                          {v.complet ? 'Complète' : avancement(v)}
                        </Badge>
                      </div>

                      {(heureArrivee || (heureRoute && v.statut !== 'brouillon')) && (
                        <p className="text-xs text-muted-foreground">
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

                      <div className="flex flex-wrap items-center gap-2">
                        {etape === 'route' && (
                          <Button
                            type="button"
                            variant={prochaine ? 'default' : 'outline'}
                            className={`${grand} flex-1`}
                            disabled={enVol === v.id}
                            onClick={() => progresser(v, 'route')}
                          >
                            En route
                          </Button>
                        )}
                        {etape === 'arrivee' && (
                          <Button
                            type="button"
                            variant={prochaine ? 'default' : 'outline'}
                            className={`${grand} flex-1`}
                            disabled={enVol === v.id}
                            onClick={() => progresser(v, 'arrivee')}
                          >
                            Arrivé
                          </Button>
                        )}
                        {parti[v.id] && etape === 'arrivee' && (
                          <Button
                            type="button"
                            variant="outline"
                            className="min-h-12"
                            onClick={() => prevenir(v)}
                          >
                            Prévenir le client
                          </Button>
                        )}
                        <Button
                          type="button"
                          variant={prochaine && etape === 'terminer' ? 'default' : 'outline'}
                          className={`${prochaine && etape === 'terminer' ? 'min-h-14' : 'min-h-12'} flex-1`}
                          onClick={() => navigate(`/visites/${v.id}`)}
                        >
                          Ouvrir la visite
                        </Button>
                        {/* AVIS323 — UNE commande d'itinéraire : `geo:` (sélecteur
                            natif d'appli de navigation). Aucun lien sans GPS ni
                            sur une visite terminée. */}
                        {geo && !fait && (
                          <a
                            href={geo}
                            className="inline-flex min-h-12 items-center gap-1 rounded-md border px-3 text-sm"
                          >
                            <Navigation size={15} strokeWidth={1.75} aria-hidden="true" />
                            Itinéraire
                          </a>
                        )}
                      </div>
                    </Card>
                  </li>
                )
              })}
            </ul>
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
function SemaineVue({ base, visites, erreur, onOuvrir }) {
  if (visites === null) return <Spinner />
  const jours = joursDeLaSemaine(base)
  return (
    <div className="space-y-3" data-testid="journee-semaine">
      {erreur && <p role="alert" className="text-sm text-destructive">{erreur}</p>}
      {jours.map((jour) => {
        const duJour = trierParHeure(visites.filter((v) => v.date_prevue === jour && v.statut !== 'annulee'))
        return (
          <section key={jour} aria-labelledby={`jour-${jour}`} data-testid={`semaine-${jour}`}>
            <h2 id={`jour-${jour}`} className="mb-1 text-sm font-semibold">
              {libelleJour(jour)}
              <span className="font-normal text-muted-foreground">
                {duJour.length ? ` · ${duJour.length} visite${duJour.length > 1 ? 's' : ''}` : ''}
              </span>
            </h2>
            {duJour.length === 0 ? (
              <p className="text-sm text-muted-foreground">Aucune visite</p>
            ) : (
              <ul className="space-y-2">
                {duJour.map((v) => (
                  <li key={v.id}>
                    <button
                      type="button"
                      onClick={() => onOuvrir(v.id)}
                      className="flex min-h-12 w-full items-center gap-3 rounded-lg border border-border bg-card px-3 py-2 text-left"
                    >
                      <span className="w-24 shrink-0 text-sm font-medium tabular-nums">{heureDe(v)}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm">{v.lead_nom || `Visite ${v.id}`}</span>
                        <span className="block text-xs text-muted-foreground">
                          {[v.ville, etatVisite(v).texte].filter(Boolean).join(' · ')}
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
