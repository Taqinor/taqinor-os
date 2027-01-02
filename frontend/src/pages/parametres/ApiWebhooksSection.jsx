// Onglet « API & Webhooks » de la page Paramètres (N89) — section AUTONOME.
// Permet de créer/révoquer des clés d'API publiques (la clé en clair n'est
// montrée qu'UNE fois, à la création) et de gérer des webhooks sortants signés
// (le secret n'est lui aussi montré qu'une fois). Aucun secret n'est jamais
// re-affiché après coup : on régénère ou on supprime.
import { useEffect, useRef, useState } from 'react'
import {
  ChevronRight, KeyRound, Webhook as WebhookIcon, Plus, Trash2, Copy, Check, Ban, BookOpen,
  RotateCw, History, Send, Play, Sparkles, Activity,
} from 'lucide-react'
import publicapiApi from '../../api/publicapiApi'
import {
  Card, CardContent, Button, Input, Spinner, Badge, Switch, Checkbox, toast,
  RadioGroup, RadioGroupItem, Segmented,
} from '../../ui'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { formatDateTime } from '../../lib/format'
import { SectionTitle, CarteSection, ChargementCarte, ErreurChamp } from './peComponents'
import toutesLesPages from './toutesLesPages'
import EchecLecture from './EchecLecture'
import useEchecsLecture from './useEchecsLecture'
import useBrouillonGarde from './useBrouillonGarde'
import useRefusCreation from './useRefusCreation'
import { ErreursChamps } from './valeursAvant'
import { toastErreurNonAffichee } from '../../lib/toast'
import { apiErrorMessage } from '../../lib/apiError'

const libelleDe = (choix, code) => choix.find(c => c.code === code)?.label ?? code
const libellesDe = (choix, codes) => codes.map(code => libelleDe(choix, code)).join(', ')

const REFUS_DU_ROLE = /^(?:Portée non détenue|Évènement non détenu) : (.+)$/

/* Le refus « Portée non détenue : read:leads » redit avec les libellés de l'écran ;
   toute autre erreur est rendue telle quelle. */
function refusEnClair(e, catalogue) {
  const data = e?.response?.data
  const dits = {}
  for (const champ of ['scopes', 'events']) {
    const codes = (Array.isArray(data?.[champ]) ? data[champ] : []).map(m => REFUS_DU_ROLE.exec(m)?.[1])
    if (!codes.length || codes.includes(undefined)) continue
    const noms = codes.map(code => `« ${libelleDe(catalogue[champ], code)} »`).join(', ')
    const un = codes.length === 1
    dits[champ] = champ === 'scopes'
      ? `Votre rôle n'a pas ${un ? 'le droit' : 'les droits'} ${noms}. Demandez-${un ? 'le' : 'les'} à un Directeur.`
      : `Votre rôle ne permet pas ${un ? "l'évènement" : 'les évènements'} ${noms}. Demandez ce droit à un Directeur.`
  }
  if (!Object.keys(dits).length) return e
  // `api/axios.js` a déjà affiché le refus brut, avec son texte pour id : le même id le remplace.
  toast.error(Object.values(dits).join(' '), { id: apiErrorMessage(e) })
  return { ...e, response: { ...e.response, data: { ...data, ...dits } } }
}

// Bloc « copier une fois » : affiche un secret généré avec un bouton copier.
function RevealOnce({ label, value, onDismiss }) {
  const [copied, setCopied] = useState(false)
  // Montrée une seule fois : elle vient sous les yeux, jamais hors de l'écran.
  const bloc = useRef(null)
  useEffect(() => {
    bloc.current.scrollIntoView?.({ block: 'center' })
    bloc.current.focus({ preventScroll: true })
  }, [value])
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
      toast.success('Copié.')
    } catch {
      toast.error('Copie impossible — copiez la valeur manuellement.')
    }
    setTimeout(() => setCopied(false), 1800)
  }
  return (
    <div ref={bloc} tabIndex={-1} role="status" className="mt-3 rounded-lg border border-warning/40 bg-warning/10 p-3">
      <p className="mb-1 text-xs font-medium text-warning-text">
        {label}. À copier maintenant : cette valeur ne sera plus affichée.
      </p>
      <div className="flex items-center gap-2">
        <code className="flex-1 break-all rounded bg-background px-2 py-1 text-xs">{value}</code>
        <Button type="button" size="sm" variant="outline" aria-label="Copier" onClick={copy}>
          {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onDismiss}>OK</Button>
      </div>
    </div>
  )
}

// Longue liste à cocher, repliée : la ligne fermée dit ce qui est choisi.
function Choix({ titre, choisis, options, vide, children }) {
  return (
    <details className="group mt-2">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 py-2 [&::-webkit-details-marker]:hidden">
        <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90" aria-hidden="true" />
        <span className="min-w-0">
          <span className="block text-sm font-medium text-foreground">{titre}</span>
          <span className="block text-xs text-muted-foreground group-open:hidden">{libellesDe(options, choisis || []) || vide}</span>
        </span>
      </summary>
      <div className="grid grid-cols-1 gap-x-4 sm:grid-cols-2">{children}</div>
    </details>
  )
}

// FG105 — Référence de l'API publique (endpoints, auth, scopes, évènements,
// recette HMAC). Chargée à la demande depuis /publicapi/docs/ (page statique
// servie par le backend, sans dépendance d'auto-génération).
// WIR158 — Onglet « Nouveautés » : consomme le changelog public
// (`publicapiApi.getChangelog`, PublicChangelogView/AllowAny, réutilise
// core.ChangelogEntry) pour afficher les dernières notes de version dans l'ERP.
const _CHANGELOG_TYPE = {
  feature: { label: 'Nouveauté', tone: 'success' },
  fix: { label: 'Correctif', tone: 'info' },
  breaking: { label: 'Changement majeur', tone: 'danger' },
}

function ChangelogFeed() {
  const [entries, setEntries] = useState(null) // null = en cours
  const [error, setError] = useState(false)

  useEffect(() => {
    let alive = true
    toutesLesPages((params) => publicapiApi.getChangelog(params))
      .then((rows) => { if (alive) setEntries(rows) })
      .catch(() => { if (alive) setError(true) })
    return () => { alive = false }
  }, [])

  return (
    <CarteSection>
        <SectionTitle icon={<Sparkles className="size-4" />} label="Nouveautés" />
        <p className="mb-3 text-sm text-muted-foreground">
          Dernières notes de version publiées (changelog API public).
        </p>
        {error && (
          <p className="text-sm text-destructive">
            Changelog indisponible pour le moment.
          </p>
        )}
        {!error && entries === null && (
          <p className="text-sm text-muted-foreground">
            <Spinner /> Chargement des nouveautés…
          </p>
        )}
        {!error && entries !== null && entries.length === 0 && (
          <p className="text-sm text-muted-foreground">
            Aucune note de version publiée pour le moment.
          </p>
        )}
        {!error && entries !== null && entries.length > 0 && (
          <ul className="space-y-3">
            {entries.slice(0, 10).map((e) => {
              const meta = _CHANGELOG_TYPE[e.type] ?? _CHANGELOG_TYPE.feature
              return (
                <li key={e.id} className="border-b border-border/60 pb-2 last:border-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={meta.tone}>{meta.label}</Badge>
                    <span className="font-medium">{e.titre}</span>
                    {e.version && (
                      <span className="text-xs text-muted-foreground">v{e.version}</span>
                    )}
                    {e.date && (
                      <span className="ml-auto text-xs text-muted-foreground">
                        {formatDateTime(e.date)}
                      </span>
                    )}
                  </div>
                  {e.corps && (
                    <p className="mt-1 text-sm text-muted-foreground">{e.corps}</p>
                  )}
                </li>
              )
            })}
          </ul>
        )}
    </CarteSection>
  )
}

function DocsReference() {
  const [open, setOpen] = useState(false)
  const [doc, setDoc] = useState(null)
  const [error, setError] = useState(false)

  const toggle = () => {
    const next = !open
    setOpen(next)
    if (next && !doc) {
      publicapiApi.getDocs()
        .then(r => setDoc(r.data))
        .catch(() => setError(true))
    }
  }

  return (
    <CarteSection>
        <div className="flex items-center justify-between gap-2">
          <SectionTitle icon={<BookOpen className="size-4" />} label="Référence de l'API" />
          <Button type="button" size="sm" variant="outline" onClick={toggle}>
            {open ? 'Masquer' : 'Voir la référence'}
          </Button>
        </div>
        <p className="mb-3 text-sm text-muted-foreground">
          Documentation des endpoints en lecture seule, de l'authentification par
          clé (<code>Authorization: Api-Key …</code>), des scopes, des évènements
          webhook et de la vérification de signature HMAC.
        </p>

        {open && error && (
          <p className="text-sm text-destructive">
            Référence indisponible pour le moment.
          </p>
        )}
        {open && !doc && !error && (
          <p className="text-sm text-muted-foreground">
            <Spinner /> Chargement de la référence…
          </p>
        )}
        {open && doc && (
          <div className="flex flex-col gap-4 text-sm">
            <p className="text-muted-foreground">{doc.introduction}</p>

            <div>
              <p className="font-medium">Authentification</p>
              <p className="text-muted-foreground">{doc.authentification?.methode}</p>
              <code className="mt-1 block break-all rounded bg-background px-2 py-1 text-xs">
                {doc.authentification?.entete}
              </code>
              <p className="mt-1 text-xs text-muted-foreground">
                {doc.authentification?.note_societe}
              </p>
            </div>

            <div>
              <p className="font-medium">Endpoints (lecture seule)</p>
              <div className="mt-1 flex flex-col gap-2">
                {(doc.endpoints || []).map(ep => (
                  <div key={ep.chemin} className="rounded-lg border border-border p-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <code className="text-xs">GET {ep.chemin}</code>
                      <Badge variant="secondary">{ep.scope}</Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">{ep.description}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Filtres : {(ep.filtres || []).join(', ') || '—'} · Tri :{' '}
                      {(ep.tri || []).join(', ') || '—'} ·{' '}
                      <code>?updated_since={ep.updated_since}</code>
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <p className="font-medium">Synchro incrémentale &amp; filtres</p>
              <p className="text-xs text-muted-foreground">
                {doc.parametres_communs?.synchro_incrementale}
              </p>
              <p className="text-xs text-muted-foreground">
                {doc.parametres_communs?.filtres}
              </p>
            </div>

            <div>
              <p className="font-medium">Évènements webhook</p>
              <p className="text-xs text-muted-foreground">{doc.webhooks?.description}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Entêtes : <code>{doc.webhooks?.entetes?.signature}</code> ·{' '}
                <code>{doc.webhooks?.entetes?.evenement}</code>
              </p>
              <ul className="mt-1 list-inside list-disc text-xs text-muted-foreground">
                {(doc.webhooks?.evenements || []).map(ev => (
                  <li key={ev.code}><code>{ev.code}</code> — {ev.libelle}</li>
                ))}
              </ul>
            </div>

            <div>
              <p className="font-medium">Vérification de la signature HMAC</p>
              <p className="text-xs text-muted-foreground">
                {doc.webhooks?.verification_signature?.algorithme}
              </p>
              <pre className="mt-1 overflow-x-auto rounded bg-background px-2 py-1 text-xs">
                <code>{doc.webhooks?.verification_signature?.exemple_python}</code>
              </pre>
            </div>
          </div>
        )}
    </CarteSection>
  )
}

// NTAPI21 — console de docs interactive (Redoc-like, self-contained, 100 %
// local). Rend l'OpenAPI 3.1 (NTAPI20, `/api/public/v1/openapi.json`) en
// référence lisible et permet un « essai » côté client : l'appel de
// démonstration passe par la SESSION admin (jamais une clé API brute) vers
// le bac à sable NTAPI27, renvoyant une VRAIE réponse (jamais de données
// réelles).
function InteractiveConsole() {
  const [open, setOpen] = useState(false)
  const [schema, setSchema] = useState(null)
  const [error, setError] = useState(false)
  const [trying, setTrying] = useState(false)
  const [tryResult, setTryResult] = useState(null)

  const toggle = () => {
    const next = !open
    setOpen(next)
    if (next && !schema) {
      publicapiApi.getOpenApiSchema()
        .then(r => setSchema(r.data))
        .catch(() => setError(true))
    }
  }

  const essayer = async () => {
    setTrying(true)
    setTryResult(null)
    try {
      const r = await publicapiApi.sandboxTry('leads')
      setTryResult(r.data)
    } catch (e) {
      toastErreurNonAffichee(e, 'Essai impossible.')
    } finally {
      setTrying(false)
    }
  }

  const paths = schema ? Object.entries(schema.paths || {}) : []

  return (
    <CarteSection>
        <div className="flex items-center justify-between gap-2">
          <SectionTitle icon={<BookOpen className="size-4" />} label="Console de documentation interactive" />
          <Button type="button" size="sm" variant="outline" onClick={toggle}>
            {open ? 'Masquer' : 'Ouvrir la console'}
          </Button>
        </div>
        <p className="mb-3 text-sm text-muted-foreground">
          Document OpenAPI 3.1 complet, généré depuis l'API elle-même — dépliez un
          endpoint puis « Essayer » exécute un vrai appel de démonstration contre le
          bac à sable (jamais vos données réelles).
        </p>

        {open && error && (
          <p className="text-sm text-destructive">Document OpenAPI indisponible pour le moment.</p>
        )}
        {open && !schema && !error && (
          <p className="text-sm text-muted-foreground"><Spinner /> Chargement du schéma…</p>
        )}
        {open && schema && (
          <div className="flex flex-col gap-3 text-sm">
            <p className="text-xs text-muted-foreground">
              {schema.info?.title} — v{schema.info?.version} · {paths.length} chemin(s) documenté(s)
            </p>
            <div className="flex flex-col gap-2">
              {paths.map(([chemin, ops]) => (
                <details key={chemin} className="rounded-lg border border-border p-2">
                  <summary className="cursor-pointer max-sm:py-3.5 text-xs font-medium">
                    {Object.keys(ops).map(m => m.toUpperCase()).join(', ')} <code>{chemin}</code>
                  </summary>
                  <div className="mt-2 flex flex-col gap-1 text-xs text-muted-foreground">
                    {Object.entries(ops).map(([method, op]) => (
                      <div key={method}>{method.toUpperCase()} — {op.summary}</div>
                    ))}
                  </div>
                </details>
              ))}
            </div>
            <div className="rounded-lg border border-border p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium">Essai de démonstration — <code>GET /api/public/v1/leads/</code> (bac à sable)</p>
                <Button type="button" size="sm" onClick={essayer} disabled={trying}>
                  <Play className="size-4" /> {trying ? 'Essai…' : 'Essayer'}
                </Button>
              </div>
              {tryResult && (
                <pre className="mt-2 max-h-64 overflow-auto rounded bg-background px-2 py-1 text-xs">
                  <code>{JSON.stringify(tryResult, null, 2)}</code>
                </pre>
              )}
            </div>
          </div>
        )}
    </CarteSection>
  )
}

const FENETRE_OPTIONS = [
  { value: '7', label: '7 j' },
  { value: '30', label: '30 j' },
  { value: '90', label: '90 j' },
]

// NTAPI39/40 — tableau de bord de monitoring des intégrations : appels/
// erreurs/latence sur la fenêtre choisie, top endpoints, santé des webhooks
// sur 24 h (déjà géré ci-dessus mais sans agrégat chiffré), jobs bulk
// récents. Toutes les valeurs viennent telles quelles de
// `apps/publicapi/monitoring.py` (calculées à la lecture, jamais un
// compteur dénormalisé recalculé côté écran).
function MonitoringDashboard() {
  const [jours, setJours] = useState('7')
  const [donnees, setDonnees] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)

  useEffect(() => {
    let vivant = true
    // eslint-disable-next-line react-hooks/set-state-in-effect -- rechargement au changement de fenêtre (D-ENF22)
    setLoading(true)
    setError(false)
    publicapiApi.getMonitoring(Number(jours))
      .then((r) => { if (vivant) setDonnees(r.data) })
      .catch(() => { if (vivant) setError(true) })
      .finally(() => { if (vivant) setLoading(false) })
    return () => { vivant = false }
  }, [jours])

  return (
    <CarteSection>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <SectionTitle icon={<Activity className="size-4" />} label="Activité des connexions" />
          <Segmented options={FENETRE_OPTIONS} value={jours} onChange={setJours} size="sm"
            className="max-sm:[&>button]:h-11" />
        </div>
        <p className="mb-3 text-sm text-muted-foreground">
          Ce que les autres logiciels ont lu, et si les messages sont bien arrivés.
        </p>

        {loading && <p className="text-sm text-muted-foreground"><Spinner /> Chargement…</p>}
        {!loading && error && (
          <p className="text-sm text-destructive">Activité indisponible pour le moment.</p>
        )}

        {!loading && !error && donnees && (
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-lg border border-border p-3">
                <p className="text-xs text-muted-foreground">Lectures ({jours} j)</p>
                <p className="text-lg font-semibold tabular-nums">{donnees.appels.total}</p>
              </div>
              <div className="rounded-lg border border-border p-3">
                <p className="text-xs text-muted-foreground">Lectures en erreur</p>
                <p className="text-lg font-semibold tabular-nums">{donnees.appels.taux_erreur_pct} %</p>
              </div>
              <div className="rounded-lg border border-border p-3">
                <p className="text-xs text-muted-foreground">Temps de réponse</p>
                <p className="text-lg font-semibold tabular-nums">
                  {donnees.appels.latence_moyenne_ms ?? '—'} ms
                </p>
              </div>
              <div className="rounded-lg border border-border p-3">
                <p className="text-xs text-muted-foreground">Le plus lent (sur 20)</p>
                <p className="text-lg font-semibold tabular-nums">
                  {donnees.appels.latence_p95_ms ?? '—'} ms
                </p>
              </div>
            </div>

            {donnees.top_endpoints.length > 0 && (
              <div>
                <p className="mb-1 text-xs font-medium">Les plus lus</p>
                <div className="flex flex-col gap-1">
                  {donnees.top_endpoints.map((ep) => (
                    <div key={ep.chemin} className="flex flex-wrap items-center justify-between gap-2 rounded bg-background px-2 py-1 text-xs">
                      <code>{ep.chemin}</code>
                      <span className="text-muted-foreground">
                        {ep.appels} appel{ep.appels > 1 ? 's' : ''} · {ep.taux_erreur_pct} % erreur
                        {ep.latence_moyenne_ms != null && ` · ${ep.latence_moyenne_ms} ms`}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div>
              <p className="mb-1 text-xs font-medium">Messages envoyés (24 h)</p>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <Badge tone="success">{donnees.webhooks.succes_24h} succès</Badge>
                <Badge tone={donnees.webhooks.echecs_24h > 0 ? 'warning' : 'neutral'}>
                  {donnees.webhooks.echecs_24h} à renvoyer
                </Badge>
                <Badge tone={donnees.webhooks.echecs_definitifs_24h > 0 ? 'danger' : 'neutral'}>
                  {donnees.webhooks.echecs_definitifs_24h} perdu(s)
                </Badge>
                <span className="text-muted-foreground">
                  {donnees.webhooks.webhooks_actifs} actif(s) · {donnees.webhooks.webhooks_desactives} désactivé(s)
                </span>
              </div>
            </div>

            {donnees.jobs.derniers.length > 0 && (
              <div>
                <p className="mb-1 text-xs font-medium">
                  Imports et exports récents ({donnees.jobs.en_cours} en cours, {donnees.jobs.en_echec} en échec)
                </p>
                <div className="flex flex-col gap-1">
                  {donnees.jobs.derniers.map((job) => (
                    <div key={job.id} className="flex flex-wrap items-center justify-between gap-2 rounded bg-background px-2 py-1 text-xs">
                      <span>{job.type} — {job.entite}</span>
                      <span className="text-muted-foreground">
                        {job.statut} · {job.progression_pct} % · {job.traites} traité(s)
                        {job.erreurs > 0 && ` · ${job.erreurs} erreur(s)`}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
    </CarteSection>
  )
}

export default function ApiWebhooksSection() {
  const [echecs, suivre] = useEchecsLecture()
  const [loading, setLoading] = useState(true)
  const [catalogue, setCatalogue] = useState({ scopes: [], events: [] })
  const [keys, setKeys] = useState([])
  const [webhooks, setWebhooks] = useState([])

  // Formulaire de création de clé.
  const [newKeyLabel, setNewKeyLabel] = useState('')
  const [newKeyScopes, setNewKeyScopes] = useState([])
  // NTAPI26 — environnement de la nouvelle clé (`live` par défaut).
  const [newKeyEnv, setNewKeyEnv] = useState('live')
  const [revealedKey, setRevealedKey] = useState(null)
  // NTAPI22 — plan d'API + usage consommé (jour/mois).
  const [plan, setPlan] = useState(null)
  // NTAPI25 — historique de livraison déplié par webhook (id → liste).
  const [openDeliveries, setOpenDeliveries] = useState({})

  // Formulaire de création de webhook.
  const [newHookUrl, setNewHookUrl] = useState('')
  const [newHookLabel, setNewHookLabel] = useState('')
  const [newHookEvents, setNewHookEvents] = useState([])
  const [revealedSecret, setRevealedSecret] = useState(null)

  // Une clé ou un webhook saisi mais pas créé ne se perd pas en silence.
  const saisieCle = { label: newKeyLabel, scopes: newKeyScopes, environnement: newKeyEnv }
  const saisieHook = { target_url: newHookUrl, label: newHookLabel, events: newHookEvents }
  useBrouillonGarde(saisieCle, { depuisLeDepart: true })
  useBrouillonGarde(saisieHook, { depuisLeDepart: true })
  const refusCle = useRefusCreation()
  const refusHook = useRefusCreation()

  // VX244 — un secret webhook / une clé d'API a le plus fort blast-radius du
  // module (intégrations tierces cassées, secret régénéré = tout client déjà
  // branché doit être mis à jour) : confirmation à SÉVÉRITÉ au lieu d'un
  // `window.confirm` unique pour tout. `pendingAction` pilote UN dialog
  // partagé pour les 4 actions destructives de cet écran.
  const [pendingAction, setPendingAction] = useState(null)
  const [actionLoading, setActionLoading] = useState(false)

  const runPendingAction = async () => {
    if (!pendingAction) return
    setActionLoading(true)
    try {
      await pendingAction.run()
    } finally {
      setActionLoading(false)
      setPendingAction(null)
    }
  }

  const loadAll = () => {
    Promise.all([
      suivre('cles', toutesLesPages((params) => publicapiApi.getKeys(params)).then(setKeys)),
      suivre('webhooks', toutesLesPages((params) => publicapiApi.getWebhooks(params)).then(setWebhooks)),
    ]).finally(() => setLoading(false))
  }

  const lireCatalogue = () => suivre('catalogue', publicapiApi.getCatalogue()
    .then(r => setCatalogue(r.data)))

  useEffect(() => {
    lireCatalogue()
    publicapiApi.getPlan().then(r => setPlan(r.data)).catch(() => {})
    loadAll()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- une seule lecture, à l'ouverture (D-ENF22)
  }, [])

  const toggle = (list, setList, code) =>
    setList(list.includes(code) ? list.filter(c => c !== code) : [...list, code])

  const createKey = async () => {
    if (!newKeyLabel.trim()) return
    try {
      const r = await publicapiApi.createKey({
        label: newKeyLabel.trim(), scopes: newKeyScopes, environnement: newKeyEnv })
      setRevealedKey(r.data.key)
      setNewKeyLabel(''); setNewKeyScopes([]); setNewKeyEnv('live')
      refusCle.effacer()
      loadAll()
    } catch (e) { if (!refusCle.noter(refusEnClair(e, catalogue), ['label', 'scopes', 'environnement'])) toastErreurNonAffichee(e, 'Création impossible.') }
  }
  // NTAPI23 — rotation sans coupure : nouvelle clé + grace period sur l'ancienne.
  const rotateKey = (k) => setPendingAction({
    severity: 'medium',
    title: `Remplacer la clé « ${k.label} » ?`,
    description: "Une nouvelle clé est créée tout de suite. L'ancienne marche "
      + 'encore 7 jours, le temps de mettre la nouvelle dans votre logiciel.',
    confirmLabel: 'Remplacer',
    run: async () => {
      try {
        const r = await publicapiApi.rotateKey(k.id)
        setRevealedKey(r.data.key)
        loadAll()
      } catch (e) { toastErreurNonAffichee(refusEnClair(e, catalogue), 'Remplacement impossible.') }
    },
  })
  const toggleDeliveries = async (webhookId) => {
    if (openDeliveries[webhookId]) {
      setOpenDeliveries(prev => { const n = { ...prev }; delete n[webhookId]; return n })
      return
    }
    try {
      const r = await publicapiApi.getWebhookDeliveries(webhookId)
      setOpenDeliveries(prev => ({ ...prev, [webhookId]: r.data }))
    } catch (e) { toastErreurNonAffichee(e, 'Historique indisponible.') }
  }
  const replay = async (webhookId, deliveryId) => {
    try {
      await publicapiApi.replayDelivery(webhookId, deliveryId)
      toast.success('Livraison rejouée.')
      const r = await publicapiApi.getWebhookDeliveries(webhookId)
      setOpenDeliveries(prev => ({ ...prev, [webhookId]: r.data }))
    } catch (e) { toastErreurNonAffichee(e, 'Rejeu impossible.') }
  }
  const sendTestPing = async (webhookId) => {
    try {
      await publicapiApi.testPingWebhook(webhookId)
      toast.success('Message d’essai envoyé.')
      const r = await publicapiApi.getWebhookDeliveries(webhookId)
      setOpenDeliveries(prev => ({ ...prev, [webhookId]: r.data }))
    } catch (e) { toastErreurNonAffichee(e, 'Message d’essai non envoyé.') }
  }
  const revokeKey = (k) => setPendingAction({
    severity: 'medium',
    title: `Désactiver la clé « ${k.label} » ?`,
    description: 'La clé cessera immédiatement de fonctionner pour tout système externe qui l’utilise. Une clé désactivée ne se réactive pas : il faudra en créer une autre.',
    confirmLabel: 'Désactiver',
    run: async () => { try { await publicapiApi.revokeKey(k.id); loadAll() } catch (e) { toastErreurNonAffichee(e, 'Désactivation impossible.') } },
  })
  const deleteKey = (k) => setPendingAction({
    severity: 'high',
    title: 'Suppression définitive de la clé',
    description: `La clé « ${k.label} » sera supprimée définitivement. Tout système externe qui l’utilise cessera de fonctionner.`,
    confirmText: k.label,
    confirmLabel: 'Supprimer définitivement',
    run: async () => { try { await publicapiApi.deleteKey(k.id); loadAll() } catch (e) { toastErreurNonAffichee(e, 'Suppression impossible.') } },
  })

  const createWebhook = async () => {
    if (!newHookUrl.trim()) return
    try {
      const r = await publicapiApi.createWebhook({
        target_url: newHookUrl.trim(), label: newHookLabel.trim(),
        events: newHookEvents })
      setRevealedSecret(r.data.secret)
      setNewHookUrl(''); setNewHookLabel(''); setNewHookEvents([])
      refusHook.effacer()
      loadAll()
    } catch (e) { if (!refusHook.noter(refusEnClair(e, catalogue), ['target_url', 'label', 'events'])) toastErreurNonAffichee(e, 'Création impossible.') }
  }
  const toggleWebhook = async (h) => {
    try { await publicapiApi.updateWebhook(h.id, { enabled: !h.enabled }); loadAll() }
    catch (e) { toastErreurNonAffichee(refusEnClair(e, catalogue), 'Modification impossible.') }
  }
  const rotateSecret = (h) => setPendingAction({
    severity: 'high',
    title: 'Régénérer le secret webhook',
    description: `Toute intégration déjà branchée sur « ${h.label || h.target_url} » cessera de valider les signatures tant qu'elle n'aura pas repris le nouveau secret.`,
    confirmText: 'REGENERER',
    confirmLabel: 'Régénérer le secret',
    run: async () => {
      try { const r = await publicapiApi.rotateWebhookSecret(h.id); setRevealedSecret(r.data.secret) }
      catch (e) { toastErreurNonAffichee(e, 'Rotation du secret impossible.') }
    },
  })
  const deleteWebhook = (h) => setPendingAction({
    severity: 'high',
    title: 'Supprimer ce webhook',
    description: `« ${h.label || h.target_url} » sera définitivement supprimé — les notifications sortantes vers cette URL cesseront.`,
    confirmText: 'SUPPRIMER',
    confirmLabel: 'Supprimer',
    run: async () => { try { await publicapiApi.deleteWebhook(h.id); loadAll() } catch (e) { toastErreurNonAffichee(e, 'Suppression impossible.') } },
  })

  if (loading) {
    return <ChargementCarte />
  }

  return (
    // Au téléphone, chaque bouton et chaque champ de l'écran fait 44 px de haut.
    <div className="contents max-sm:[--control-h:2.75rem] max-sm:[--control-h-sm:2.75rem]">
      {/* ── Clés API ── */}
      <CarteSection>
          <SectionTitle icon={<KeyRound className="size-4" />} label="Clés d'API" />
          <p className="mb-3 text-sm text-muted-foreground">
            Une clé laisse un autre logiciel lire vos données, seulement ce que
            vous cochez. Elle n'est affichée en entier qu'à la création.
          </p>

          {/* NTAPI22 — quota consommé (jour/mois) de la société. */}
          {plan && (
            <p className="mb-3 text-xs text-muted-foreground">
              Lectures aujourd'hui : <strong>{plan.usage_jour}</strong>
              {plan.quota_par_jour ? ` / ${plan.quota_par_jour}` : ''} · ce mois-ci :{' '}
              <strong>{plan.usage_mois}</strong>
              {plan.quota_par_mois ? ` / ${plan.quota_par_mois}` : ''}
            </p>
          )}

          {/* Création */}
          <ErreursChamps.Provider value={refusCle.refus}>
          <div className="rounded-lg border border-border p-3">
            <Input
              aria-label="Nom de la clé"
              placeholder="Nom (ex. Logiciel de comptabilité)"
              value={newKeyLabel}
              onChange={e => setNewKeyLabel(e.target.value)} />
            <ErreurChamp champ="label" />
            <Choix titre="Ce que la clé peut lire" choisis={newKeyScopes}
                   options={catalogue.scopes} vide="Aucun droit choisi : la clé ne lira rien">
              {catalogue.scopes.map(s => (
                <label key={s.code} className="flex max-sm:min-h-11 items-center gap-2 text-sm">
                  <Checkbox
                    checked={newKeyScopes.includes(s.code)}
                    onCheckedChange={() => toggle(newKeyScopes, setNewKeyScopes, s.code)} />
                  {s.label}
                </label>
              ))}
            </Choix>
            <ErreurChamp champ="scopes" />
            <EchecLecture erreur={echecs.catalogue} onRetry={lireCatalogue} />
            {/* NTAPI26 — environnement : `test` opère sur un bac à sable isolé
                (NTAPI27), `live` sur les données réelles. */}
            <RadioGroup
              value={newKeyEnv} onValueChange={setNewKeyEnv}
              className="mt-2 flex flex-wrap gap-x-4 gap-y-0">
              <label className="flex max-sm:min-h-11 items-center gap-2 text-sm">
                <RadioGroupItem value="live" id="key-env-live" /> Données réelles
              </label>
              <label className="flex max-sm:min-h-11 items-center gap-2 text-sm">
                <RadioGroupItem value="test" id="key-env-test" /> Données d’essai
              </label>
            </RadioGroup>
            <ErreurChamp champ="environnement" />
            <Button type="button" className="mt-2" onClick={createKey}
                    disabled={!newKeyLabel.trim() || newKeyScopes.length === 0}>
              <Plus className="size-4" /> Créer la clé
            </Button>
            {revealedKey && (
              <RevealOnce label="Votre nouvelle clé API" value={revealedKey}
                onDismiss={() => setRevealedKey(null)} />
            )}
          </div>
          </ErreursChamps.Provider>

          {/* Liste */}
          <div className="mt-3 flex flex-col gap-2">
            <EchecLecture erreur={echecs.cles} onRetry={loadAll} />
            {!echecs.cles && keys.length === 0 && (
              <p className="text-sm text-muted-foreground">Aucune clé pour l'instant.</p>
            )}
            {keys.map(k => (
              <div key={k.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border px-3 py-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{k.label}</span>
                    {!k.enabled && <Badge variant="secondary">Désactivée</Badge>}
                    {k.enabled && k.auteur_desactive && <Badge variant="secondary">Coupée : le compte de {k.created_by_nom || 'son auteur'} est désactivé</Badge>}
                    {k.enabled && !k.auteur_desactive && k.portees_coupees?.length > 0 && (
                      <Badge variant="secondary">
                        {k.portees_coupees.length === (k.scopes || []).length
                          ? `Coupée — le rôle de ${k.created_by_nom || 'son auteur'} ne permet plus cette clé. Un Directeur peut lui redonner ce droit.`
                          : `Droits coupés : ${libellesDe(catalogue.scopes, k.portees_coupees)} — le rôle de ${k.created_by_nom || 'son auteur'} ne les permet plus. Un Directeur peut lui redonner ce droit.`}
                      </Badge>
                    )}
                    {k.environnement === 'test' && <Badge tone="info">Test</Badge>}
                    {k.expire_le && <Badge tone="outline">Remplacée, marche encore jusqu'au {new Date(k.expire_le).toLocaleDateString('fr-FR')}</Badge>}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    <code>{k.prefix}…</code> · {libellesDe(catalogue.scopes, k.scopes || []) || 'aucun droit'}
                    {' · '}dernier usage : {k.last_used_at ? formatDateTime(k.last_used_at) : 'jamais'}
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  {k.enabled && (
                    <>
                      <Button type="button" size="sm" variant="ghost" onClick={() => rotateKey(k)}>
                        <RotateCw className="size-4" /> Remplacer
                      </Button>
                      <Button type="button" size="sm" variant="ghost" onClick={() => revokeKey(k)}>
                        <Ban className="size-4" /> Désactiver
                      </Button>
                    </>
                  )}
                  <Button type="button" size="sm" variant="ghost" aria-label={`Supprimer la clé ${k.label}`} onClick={() => deleteKey(k)}>
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
      </CarteSection>

      {/* ── Webhooks ── */}
      <CarteSection>
          <SectionTitle icon={<WebhookIcon className="size-4" />} label="Webhooks" />
          <p className="mb-3 text-sm text-muted-foreground">
            Un autre logiciel est prévenu dès qu'une chose arrive ici. Le code
            secret qui prouve que le message vient de vous n'est affiché qu'une fois.
          </p>

          {/* Création */}
          <ErreursChamps.Provider value={refusHook.refus}>
          <div className="rounded-lg border border-border p-3">
            <div className="flex flex-col gap-2">
              <Input
                aria-label="Adresse à prévenir"
                placeholder="Adresse à prévenir (https://…)"
                value={newHookUrl}
                onChange={e => setNewHookUrl(e.target.value)} />
              <ErreurChamp champ="target_url" />
              <Input
                aria-label="Nom (facultatif)"
                placeholder="Nom (facultatif)"
                value={newHookLabel}
                onChange={e => setNewHookLabel(e.target.value)} />
              <ErreurChamp champ="label" />
            </div>
            <Choix titre="Prévenir quand" choisis={newHookEvents}
                   options={catalogue.events} vide="Aucun évènement choisi">
              {catalogue.events.map(ev => (
                <label key={ev.code} className="flex max-sm:min-h-11 items-center gap-2 text-sm">
                  <Checkbox
                    checked={newHookEvents.includes(ev.code)}
                    onCheckedChange={() => toggle(newHookEvents, setNewHookEvents, ev.code)} />
                  {ev.label}
                </label>
              ))}
            </Choix>
            <ErreurChamp champ="events" />
            <div className="mt-2">
              <Button type="button" onClick={createWebhook} disabled={!newHookUrl.trim()}>
                <Plus className="size-4" /> Ajouter le webhook
              </Button>
            </div>
            {revealedSecret && (
              <RevealOnce label="Secret de signature du webhook" value={revealedSecret}
                onDismiss={() => setRevealedSecret(null)} />
            )}
          </div>
          </ErreursChamps.Provider>

          {/* Liste */}
          <div className="mt-3 flex flex-col gap-2">
            <EchecLecture erreur={echecs.webhooks} onRetry={loadAll} />
            {!echecs.webhooks && webhooks.length === 0 && (
              <p className="text-sm text-muted-foreground">Aucun webhook pour l'instant.</p>
            )}
            {webhooks.map(h => (
              <div key={h.id}
                className="flex flex-col gap-2 rounded-lg border border-border px-3 py-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-medium">{h.label || h.target_url}</div>
                    {h.evenements_coupes?.length > 0 && (
                      <Badge variant="secondary">
                        {h.evenements_coupes.length === (h.events || []).length
                          ? "Coupé — le rôle de la personne qui l'a créé ne permet plus cet abonnement. Un Directeur peut lui redonner ce droit."
                          : `Évènements coupés : ${libellesDe(catalogue.events, h.evenements_coupes)} — le rôle de la personne qui l'a créé ne les permet plus. Un Directeur peut lui redonner ce droit.`}
                      </Badge>
                    )}
                    <div className="break-all text-xs text-muted-foreground">
                      {h.target_url} · {libellesDe(catalogue.events, h.events || []) || 'aucun évènement'}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Switch checked={h.enabled} aria-label={`${h.label || h.target_url} actif`} onCheckedChange={() => toggleWebhook(h)} />
                    <Button type="button" size="sm" variant="ghost" onClick={() => sendTestPing(h.id)}>
                      <Send className="size-4" /> Essayer
                    </Button>
                    <Button type="button" size="sm" variant="ghost" onClick={() => toggleDeliveries(h.id)}>
                      <History className="size-4" /> Historique
                    </Button>
                    <Button type="button" size="sm" variant="ghost" onClick={() => rotateSecret(h)}>
                      Régénérer le secret
                    </Button>
                    <Button type="button" size="sm" variant="ghost" aria-label={`Supprimer ${h.label || h.target_url}`} onClick={() => deleteWebhook(h)}>
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                </div>
                {/* NTAPI25 — historique de livraison + rejeu d'une livraison échouée. */}
                {openDeliveries[h.id] && (
                  <div className="flex flex-col gap-1 border-t border-border pt-2">
                    {openDeliveries[h.id].length === 0 && (
                      <p className="text-xs text-muted-foreground">Aucune livraison pour l'instant.</p>
                    )}
                    {openDeliveries[h.id].map(d => (
                      <div key={d.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded bg-background px-2 py-1 text-xs">
                        <span>
                          {libelleDe(catalogue.events, d.event)} : <Badge tone={d.status === 'success' ? 'success' : 'danger'}>{d.status === 'success' ? 'Reçu' : d.status === 'pending' ? 'En attente' : 'Non reçu'}</Badge>
                          {' '}{formatDateTime(d.created_at)}
                          {d.response_status ? ` · HTTP ${d.response_status}` : ''}
                        </span>
                        <Button type="button" size="sm" variant="ghost" onClick={() => replay(h.id, d.id)}>
                          Rejouer
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
      </CarteSection>

      {/* ── Monitoring des intégrations (NTAPI39/40) ── */}
      <MonitoringDashboard />

      {/* Référence (FG105), console (NTAPI21) et nouveautés (WIR158) : pour
          la personne qui branche le logiciel, pas pour l'équipe. */}
      <details className="group">
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-1 py-2 text-sm font-medium text-foreground [&::-webkit-details-marker]:hidden">
          <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90" aria-hidden="true" />
          Documentation pour votre développeur
        </summary>
        <div className="flex flex-col gap-4">
          <DocsReference />
          <InteractiveConsole />
          <ChangelogFeed />
        </div>
      </details>

      <ConfirmDialog
        open={!!pendingAction}
        onOpenChange={(o) => { if (!o) setPendingAction(null) }}
        severity={pendingAction?.severity || 'medium'}
        title={pendingAction?.title || ''}
        description={pendingAction?.description}
        confirmText={pendingAction?.confirmText}
        confirmLabel={pendingAction?.confirmLabel}
        loading={actionLoading}
        onConfirm={runPendingAction}
      />
    </div>
  )
}
