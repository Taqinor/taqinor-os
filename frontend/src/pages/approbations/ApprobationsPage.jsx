import { useCallback, useEffect, useMemo, useState, useRef } from 'react'
import { useSelector } from 'react-redux'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { CheckCircle2, Inbox, Trash2, UserCog, XCircle } from 'lucide-react'
import reportingApi from '../../api/reportingApi'
import automationApi from '../../api/automationApi'
import fetchAllPages from '../../utils/fetchAllPages'
import api from '../../api/axios'
import { formatMAD } from '../../lib/format'
import {
  Badge, Button, Card, DataTable, DateRangePicker, EmptyState, Form,
  FormActions, FormField, FormSection, Input, Label, Select, SelectTrigger,
  SelectValue, SelectContent, SelectItem, Spinner, Tabs, TabsList, TabsTrigger,
  TabsContent, Textarea, toast,
} from '../../ui'
import { ResponsiveDialog } from '../../ui/ResponsiveDialog'
import { useConfirmDialog } from '../../ui/confirm'
import { ChargementPage } from '../../ui/ChargementPage'
import { useServerFieldErrors } from '../../hooks/useServerFieldErrors'

/* ============================================================================
   XKB1/ZCTR7-9 — Boîte d'approbations centralisée (agrégateur cross-app).
   ----------------------------------------------------------------------------
   Écran UNIQUE listant TOUT ce qui attend l'approbation de l'utilisateur
   courant, à travers les sources exposées par
   `reporting/approbations-en-attente/` (automation/ged/installations/
   workflow — SOLMVP41 : la source `contrats` est partie avec l'app
   contrats, `ged` reste et le sera quand son câblage atterrira) —
   UNFILTRÉ par défaut (contrairement à `WorkflowsScreen` qui n'affiche
   que `source=workflow`).
   Décision unitaire ou en masse (sélection multi-lignes), filtres
   source/priorité, tri urgence/ancienneté/montant. company + acting user
   toujours résolus SERVEUR (jamais posté par le client). ========================================================================== */

const SOURCE_LABELS = {
  automation: 'Automatisation',
  ged: 'GED',
  installations: 'Installations',
  workflow: 'Workflow',
}

const SOURCES = Object.keys(SOURCE_LABELS)

// L5 E4 — sans choix de l'utilisateur, la file demande « urgence » : les
// demandes en retard d'abord, puis les plus anciennes.
const TRI_PAR_DEFAUT = 'urgence'

const TRI_OPTIONS = [
  { value: TRI_PAR_DEFAUT, label: 'Par défaut : en retard d’abord, puis le plus ancien' },
  { value: 'anciennete', label: 'Ancienneté (plus vieux d’abord)' },
  { value: 'montant', label: 'Montant (décroissant)' },
]

function fetchApprobations(params) {
  return reportingApi.approbationsEnAttente(params)
    .then((r) => ({ items: r.data?.items ?? [], slaJours: r.data?.sla_jours }))
}

// L5 A10 — « Approuver » / « Refuser » : 48 px de haut au téléphone (au bureau
// au doigt, la règle commune « pointer: coarse » donne 44 px).
const CIBLE_TELEPHONE = 'max-md:min-h-12'

// L5 B6 — l'attente en mots ; ancienneté non servie : rien.
function attenteEnMots(jours) {
  if (jours === null || jours === undefined) return ''
  if (jours === 0) return 'demandé aujourd’hui'
  return `attend depuis ${jours} ${jours > 1 ? 'jours ouvrés' : 'jour ouvré'}`
}

// Échec de chargement : jamais confondu avec « rien à afficher ».
function EchecChargement({ titre, onReessayer, ...props }) {
  return (
    <EmptyState
      icon={XCircle}
      tone="error"
      title={titre}
      description="Le serveur n’a pas répondu."
      action={<Button type="button" variant="outline" onClick={onReessayer}>Réessayer</Button>}
      {...props}
    />
  )
}

/* ============================================================================
   VX103 — Onglet « Délégations » : suppléant + plage de dates, pur câblage sur
   l'API existante (`automation/approval-delegations/`, XKB3). Pendant que la
   délégation est active, le suppléant voit les items du délégant dans l'onglet
   « File » ci-dessus (déjà géré serveur par `visible_demandeur_ids_for`) — rien
   à faire ici pour ça. *(@coord NTWFL3 étend la couverture backend de cette
   même délégation au moteur WorkflowStepInstance — cette UI ne suppose pas la
   seule couverture ApprovalRequest.)* ============================================================================ */
function isDelegationActive(d) {
  const now = new Date()
  return new Date(d.date_debut) <= now && now <= new Date(d.date_fin)
}

function DelegationsTab() {
  const { confirmDelete } = useConfirmDialog()
  const currentUserId = useSelector((s) => s.auth.user?.id)
  // `role` porte le palier de menu (`menu_tier`) servi par le serveur.
  const palier = useSelector((s) => s.auth.role)
  const [delegations, setDelegations] = useState([])
  const [users, setUsers] = useState([])
  const [choixRefuse, setChoixRefuse] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [echec, setEchec] = useState(false)
  const [suppleant, setSuppleant] = useState('')
  const [range, setRange] = useState({ start: null, end: null })
  const { errors, setFromResponse, clearAll } = useServerFieldErrors()

  const load = () => {
    setLoading(true)
    // Toutes les pages (fetchAllPages), jamais la seule page 1.
    return Promise.all([
      fetchAllPages((page, extra) => automationApi.getDelegations({ page, ...extra }).then((r) => r.data)),
      // `/users/` est réservé aux responsables et administrateurs : son refus
      // (403) ne doit pas masquer la liste des délégations.
      fetchAllPages((page, extra) => api.get('/users/', { params: { page, ...extra } }).then((r) => r.data))
        .catch((err) => {
          if (err?.response?.status === 403) return null
          throw err
        }),
    ])
      .then(([delegRows, userRows]) => {
        setDelegations(delegRows?.results ?? delegRows ?? [])
        setUsers(userRows?.results ?? userRows ?? [])
        setChoixRefuse(userRows === null)
        setEchec(false)
      })
      .catch(() => setEchec(true))
      .finally(() => setLoading(false))
  }

  // Chargement initial — le setState a lieu dans les callbacks async.
  // eslint-disable-next-line react-hooks/set-state-in-effect -- chargement initial : setState dans le callback async, jamais synchrone (D-ENF22)
  useEffect(() => { load() }, [])

  const create = async (e) => {
    e.preventDefault()
    if (!suppleant || !range.start || !range.end) {
      toast.error('Choisissez un suppléant et une plage de dates.')
      return
    }
    setSaving(true)
    clearAll()
    // AERR125 — le sélecteur ramène `end` à 00:00 : la délégation couvre tout le
    // dernier jour choisi (fin 23:59:59.999 locale), un seul jour compris.
    const debut = new Date(range.start)
    debut.setHours(0, 0, 0, 0)
    const fin = new Date(range.end)
    fin.setHours(23, 59, 59, 999)
    try {
      await automationApi.createDelegation({
        suppleant: Number(suppleant),
        date_debut: debut.toISOString(),
        date_fin: fin.toISOString(),
      })
      toast.success('Délégation créée.')
      setSuppleant('')
      setRange({ start: null, end: null })
      load()
    } catch (err) {
      const refus = err?.response?.data
      if (refus?.date_fin || refus?.date_debut) {
        setFromResponse(refus) // nommé sous la période (AERR125)
        return
      }
      toast.error(err?.response?.data?.detail
        || err?.response?.data?.suppleant?.[0]
        || err?.response?.data?.non_field_errors?.[0]
        || 'Création impossible.')
    } finally {
      setSaving(false)
    }
  }

  const revoke = async (d) => {
    const ok = await confirmDelete({
      title: 'Révoquer cette délégation ?',
      description: `La délégation vers « ${d.suppleant_nom || d.suppleant} » sera immédiatement retirée.`,
      confirmLabel: 'Révoquer',
    })
    if (!ok) return
    try {
      await automationApi.deleteDelegation(d.id)
      toast.success('Délégation révoquée.')
      load()
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Révocation impossible.')
    }
  }

  const userLabel = (id) => users.find((u) => u.id === id)?.username || `#${id}`

  const now = new Date()
  const actives = delegations.filter((d) => isDelegationActive(d))
  const avenir = delegations.filter((d) => new Date(d.date_debut) > now)
  const passees = delegations.filter((d) => new Date(d.date_fin) < now)

  const renderRow = (d) => (
    <li
      key={d.id}
      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2.5"
    >
      <span className="flex items-center gap-2 text-sm">
        <UserCog className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <span>
          <strong className="font-medium text-foreground">{d.delegant_nom || userLabel(d.delegant)}</strong>
          {' → '}
          <strong className="font-medium text-foreground">{d.suppleant_nom || userLabel(d.suppleant)}</strong>
        </span>
        {isDelegationActive(d) && <Badge tone="success">Active</Badge>}
        <span className="text-xs text-muted-foreground">
          {new Date(d.date_debut).toLocaleDateString('fr-FR')} → {new Date(d.date_fin).toLocaleDateString('fr-FR')}
        </span>
      </span>
      {/* Même règle que le serveur : le délégant, l'administrateur, et un
          responsable qui n'est pas lui-même le suppléant. */}
      {(palier === 'admin' || d.delegant === currentUserId
        || (palier === 'responsable' && d.suppleant !== currentUserId)) && (
        <Button
          size="sm" variant="ghost"
          onClick={() => revoke(d)}
          data-testid={`delegation-revoke-${d.id}`}
        >
          <Trash2 /> Révoquer
        </Button>
      )}
    </li>
  )

  return (
    <div className="flex flex-col gap-5">
      <Card className="p-4 sm:p-5">
        {choixRefuse ? (
          <p className="text-sm text-muted-foreground">
            Le choix d’un suppléant n’est pas disponible pour ce compte.
          </p>
        ) : (
          <Form onSubmit={create} className="gap-4">
            <FormSection title="Nouvelle délégation" description="Pendant votre absence, votre suppléant voit et décide vos demandes en attente.">
              <FormField label="Suppléant" required htmlFor="delegation-suppleant">
                <Select value={suppleant ? String(suppleant) : undefined} onValueChange={setSuppleant}>
                  <SelectTrigger id="delegation-suppleant"><SelectValue placeholder="Choisir un suppléant…" /></SelectTrigger>
                  <SelectContent>
                    {users.map((u) => (
                      <SelectItem key={u.id} value={String(u.id)}>{u.username}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>
              <FormField label="Période" required htmlFor="delegation-periode"
                         error={errors.date_fin || errors.date_debut}>
                <DateRangePicker id="delegation-periode" value={range} onChange={setRange} />
              </FormField>
            </FormSection>
            <FormActions sticky={false}>
              <Button type="submit" loading={saving}>Déléguer</Button>
            </FormActions>
          </Form>
        )}
      </Card>

      {loading ? (
        <p className="flex items-center gap-2 py-6 text-sm text-muted-foreground"><Spinner /> Chargement…</p>
      ) : echec ? (
        <EchecChargement titre="Chargement des délégations impossible" onReessayer={load} />
      ) : delegations.length === 0 ? (
        <EmptyState
          icon={UserCog}
          title="Aucune délégation"
          description="Créez une délégation pour qu'un suppléant traite vos demandes pendant votre absence."
        />
      ) : (
        <div className="flex flex-col gap-5">
          {actives.length > 0 && (
            <div className="flex flex-col gap-2">
              <h3 className="text-sm font-semibold text-foreground">Actives</h3>
              <ul className="flex flex-col gap-2">{actives.map(renderRow)}</ul>
            </div>
          )}
          {avenir.length > 0 && (
            <div className="flex flex-col gap-2">
              <h3 className="text-sm font-semibold text-foreground">À venir</h3>
              <ul className="flex flex-col gap-2">{avenir.map(renderRow)}</ul>
            </div>
          )}
          {passees.length > 0 && (
            <div className="flex flex-col gap-2">
              <h3 className="text-sm font-semibold text-muted-foreground">Passées</h3>
              <ul className="flex flex-col gap-2">{passees.map(renderRow)}</ul>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// APAR41 — dialogue MAISON de saisie d'un motif OBLIGATOIRE (refus unitaire,
// demande de complément) : remplace `window.prompt`. Le bouton de
// confirmation reste inerte tant que le motif est vide ; Annuler n'envoie rien.
function MotifDialog({ etat, onChange, onAnnuler, onConfirmer, submitting }) {
  if (!etat) return null
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => { if (!o) onAnnuler() }}
      title={etat.titre}
      description="Le motif est obligatoire : il est transmis tel quel au demandeur."
      footer={(
        <>
          <Button variant="ghost" onClick={onAnnuler} disabled={submitting}>
            Annuler
          </Button>
          <Button variant={etat.destructive ? 'destructive' : 'default'}
                  onClick={onConfirmer}
                  disabled={submitting || !etat.motif.trim()}>
            {etat.bouton}
          </Button>
        </>
      )}
    >
      <Textarea
        aria-label={etat.libelle}
        value={etat.motif}
        onChange={(e) => onChange(e.target.value)}
        rows={3}
      />
    </ResponsiveDialog>
  )
}

const MOTIF_REFUS = {
  titre: 'Refuser la demande', libelle: 'Motif du refus',
  bouton: 'Confirmer le refus', destructive: true,
}
const MOTIF_COMPLEMENT = {
  titre: 'Demander un complément', libelle: 'Motif du complément demandé',
  bouton: 'Demander le complément', destructive: false,
}

function ApprobationsFileTab() {
  // WIR176 — les liens de notification approbation atterrissent ici via
  // `/approbations?source=<automation|installations|ged|…>` : le filtre
  // « Source » se pré-règle sur le paramètre d'URL au premier rendu (jamais
  // relu après, comme les autres filtres de cet onglet). Les relances serveur
  // pointent sur `/approbations/<source>/<id>` : même pré-réglage, par le
  // chemin. Une source inconnue ouvre la boîte non filtrée.
  const [searchParams] = useSearchParams()
  const { source: sourceChemin } = useParams()
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [source, setSource] = useState(() => {
    const demandee = sourceChemin || searchParams.get('source')
    return SOURCES.includes(demandee) ? demandee : ''
  })
  const [priorite, setPriorite] = useState('')
  const [trier, setTrier] = useState(TRI_PAR_DEFAUT)
  // Seuil « en retard » de la société, tel que le serveur le donne ; inconnu
  // tant qu'il ne le donne pas (aucun nombre supposé).
  const [slaJours, setSlaJours] = useState(null)
  const [decidingKey, setDecidingKey] = useState(null)
  // AERR59 — relecture rejetée : on garde les lignes à l'écran et on le DIT.
  const [pasAJour, setPasAJour] = useState(false)
  const [dejaCharge, setDejaCharge] = useState(false)

  const params = useMemo(() => {
    const p = { trier }
    if (source) p.source = source
    if (priorite) p.priorite = priorite
    return p
  }, [source, priorite, trier])

  // A9 — la table reste montée pendant une relecture : on peut donc décider à
  // nouveau avant la réponse. Seule la DERNIÈRE lecture lancée s'applique.
  const derniereLecture = useRef(0)
  // Filtres du moment : les boutons des lignes sont mémorisés et garderaient
  // sinon ceux d'avant le dernier changement de filtre.
  const filtresCourants = useRef(params)
  // Sélection de la table (elle survit à la relecture), relevée à chaque rendu.
  const selection = useRef({ keys: [], clear: null })

  // Une lecture réussie (seuls des setters : stable d'un rendu à l'autre).
  const appliquer = useCallback((data) => {
    setItems(data.items)
    setSlaJours(Number.isInteger(data.slaJours) ? data.slaJours : null)
    setPasAJour(false)
    setDejaCharge(true)
  }, [])

  // Recharge manuelle (bouton, après décision) : `loading` bascule à `true`
  // AVANT l'appel réseau (hors effet, aucun souci de setState synchrone).
  const reload = () => {
    setLoading(true)
    const lecture = ++derniereLecture.current
    const aJour = () => lecture === derniereLecture.current
    return fetchApprobations(filtresCourants.current)
      .then((data) => { if (aJour()) appliquer(data) })
      .catch(() => { if (aJour()) setPasAJour(true) })
      .finally(() => { if (aJour()) setLoading(false) })
  }

  // Chargement initial / à chaque changement de filtre : `loading` ne bascule
  // JAMAIS à `true` de façon synchrone dans l'effet (déjà vrai par défaut au
  // premier rendu, et remis à `true` par `reload()` pour les rechargements
  // manuels) — seul `setLoading(false)`/`setItems` sont posés dans `.then`/
  // `.catch`/`.finally`, jamais dans le corps de l'effet.
  useEffect(() => {
    let active = true
    filtresCourants.current = params
    const lecture = ++derniereLecture.current
    const aJour = () => active && lecture === derniereLecture.current
    fetchApprobations(params)
      .then((data) => { if (aJour()) appliquer(data) })
      .catch(() => { if (aJour()) setPasAJour(true) })
      .finally(() => { if (aJour()) setLoading(false) })
    return () => { active = false }
  }, [params, appliquer])

  // APAR41 — refus unitaire : dialogue de motif maison (plus de prompt natif).
  const [motifRefus, setMotifRefus] = useState(null) // { item, motif, ...MOTIF_REFUS } | null

  const decider = async (item, decision, motif = '') => {
    const key = `${item.source}-${item.id}`
    if (decidingKey) return
    if (decision === 'refuser' && !motif.trim()) {
      setMotifRefus({ item, motif: '', ...MOTIF_REFUS })
      return
    }
    setDecidingKey(key)
    try {
      await reportingApi.deciderApprobation(item.source, item.id, decision, motif.trim())
      toast.success(decision === 'approuver' ? 'Demande approuvée.' : 'Demande refusée.')
      setItems((l) => l.filter((x) => `${x.source}-${x.id}` !== key)) // AERR59
      // La ligne décidée était cochée : elle ne doit pas rester comptée. La
      // table ne sait que tout décocher.
      if (selection.current.keys.includes(key)) selection.current.clear?.()
      reload()
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Action impossible.')
    } finally {
      setDecidingKey(null)
    }
  }

  // VX235(a) — `window.prompt` appliquait UN motif à N demandes HÉTÉROGÈNES
  // (« un motif menteur pour tous ») : le refus en masse ouvre désormais un
  // ResponsiveDialog listant chaque item avec son PROPRE motif (un motif
  // commun optionnel les pré-remplit tous, chacun reste modifiable ensuite).
  const [refuserMasse, setRefuserMasse] = useState(null) // { items, motifs, motifCommun, submitting } | null

  const deciderEnMasse = async (selectedRows, decision, clear) => {
    if (decision === 'refuser') {
      setRefuserMasse({
        items: selectedRows,
        motifs: Object.fromEntries(selectedRows.map((it) => [`${it.source}-${it.id}`, ''])),
        motifCommun: '',
        submitting: false,
        clear,
      })
      return
    }
    const payload = selectedRows.map((it) => ({ source: it.source, id: it.id }))
    try {
      const res = await reportingApi.deciderApprobationsEnMasse(payload, decision, '')
      const resultats = res.data?.resultats ?? []
      const ok = resultats.filter((r) => r.ok).length
      const echecs = resultats.filter((r) => !r.ok)
      if (echecs.length === 0) {
        toast.success(`${ok} demande(s) traitée(s).`)
      } else {
        const raisons = echecs.map((r) => {
          const ligne = selectedRows.find(
            (it) => it.source === r.source && String(it.id) === String(r.id))
          return `${ligne?.libelle || `#${r.id}`} : ${r.detail || 'Action impossible.'}`
        })
        toast.error(`${ok} traitée(s), ${echecs.length} échec(s). ${raisons.join(' · ')}`)
        // Rien n'a abouti : rien à relire, la sélection reste telle quelle.
        if (ok === 0) return
      }
      clear?.()
      reload()
    } catch {
      toast.error('Action en masse impossible.')
    }
  }

  const appliquerMotifCommun = () => {
    setRefuserMasse((s) => (s ? {
      ...s,
      motifs: Object.fromEntries(Object.keys(s.motifs).map((k) => [k, s.motifCommun])),
    } : s))
  }

  const confirmRefuserMasse = async () => {
    if (!refuserMasse) return
    const { items, motifs, clear } = refuserMasse
    const vides = items.filter((it) => !motifs[`${it.source}-${it.id}`]?.trim())
    if (vides.length > 0) {
      toast.error('Un motif est obligatoire pour chaque demande refusée.')
      return
    }
    setRefuserMasse((s) => (s ? { ...s, submitting: true } : s))
    const resultats = await Promise.all(items.map((it) => {
      const key = `${it.source}-${it.id}`
      return reportingApi.deciderApprobation(it.source, it.id, 'refuser', motifs[key].trim())
        .then(() => ({ ok: true }))
        .catch((err) => ({ ok: false, detail: err?.response?.data?.detail || 'Action impossible.' }))
    }))
    const ok = resultats.filter((r) => r.ok).length
    const ko = resultats.length - ok
    if (ko === 0) {
      toast.success(`${ok} demande(s) refusée(s).`)
    } else {
      toast.error(`${ok} refusée(s), ${ko} échec(s).`)
    }
    clear?.()
    if (ko === 0) {
      setRefuserMasse(null)
    } else {
      // Le dialogue reste ouvert sur les seuls échecs : motifs conservés,
      // raison affichée sous chaque demande.
      const raisons = Object.fromEntries(
        items.map((it, i) => [`${it.source}-${it.id}`, resultats[i].detail]))
      setRefuserMasse((s) => (s ? {
        ...s,
        items: items.filter((_, i) => !resultats[i].ok),
        raisons,
        submitting: false,
      } : s))
    }
    reload()
  }

  // L5 B2 — la demande, puis qui et combien, la source ensuite. La 1re colonne
  // est le titre de la carte au téléphone.
  const columns = useMemo(() => [
    {
      id: 'libelle', header: 'Demande',
      accessor: (r) => r.libelle || `#${r.id}`,
      // VX100 — clic → la pièce (lien réel fourni par le serveur, ex.
      // chantier/contrat) ; jamais de lien fabriqué côté front.
      cell: (v, r) => (r.lien ? (
        <Link to={r.lien} className="font-medium text-info hover:underline">{v}</Link>
      ) : v),
    },
    { id: 'demandeur', header: 'Demandeur', width: 160, accessor: (r) => r.demandeur || '—' },
    {
      // Chiffre en grand de la carte du téléphone : sans montant, rien n'y
      // est affiché (le tiret reste au bureau).
      id: 'montant', header: 'Montant', width: 140, align: 'right', mobileMetric: true,
      accessor: (r) => (r.montant ?? null),
      cell: (v) => (v === null || v === undefined
        ? <span className="hidden dt-desktop:inline">—</span>
        : formatMAD(v)),
    },
    {
      id: 'source', header: 'Source', width: 140,
      accessor: (r) => SOURCE_LABELS[r.source] || r.source,
      cell: (v, r) => <Badge tone="neutral">{SOURCE_LABELS[r.source] || r.source}</Badge>,
    },
    {
      id: 'priorite', header: 'Priorité', width: 110,
      accessor: (r) => r.priorite || '—',
      // L5 B3 — le rouge est réservé au retard et à l'urgent.
      cell: (v, r) => (r.priorite
        ? <Badge tone={r.priorite === 'urgente' ? 'danger' : 'warning'}>{r.priorite}</Badge>
        : '—'),
    },
    {
      id: 'anciennete', header: 'Ancienneté', width: 190,
      accessor: (r) => r.anciennete_jours ?? 0,
      // Aucune couleur tant que ce n'est pas en retard. `whitespace-normal` :
      // la carte du téléphone tronquerait la phrase sur une ligne.
      cell: (v, r) => (
        <span className={r.en_retard ? 'whitespace-normal font-medium text-destructive' : 'whitespace-normal'}>
          {r.en_retard
            ? `En retard · ${attenteEnMots(r.anciennete_jours)}`
            : attenteEnMots(r.anciennete_jours)}
        </span>
      ),
    },
    {
      // VX218 — niveau d'escalade YEVNT9, lisible côté DEMANDEUR (jusqu'ici
      // seuls les managers voyaient la notif d'escalade ; le demandeur ne
      // savait jamais où en était sa propre demande). `None` = jamais
      // relancé (aucune fabrication) ; seule la source `automation` est
      // balayée par ce sweep aujourd'hui, les autres n'affichent rien ici.
      id: 'niveau_escalade', header: 'Relance', width: 150,
      accessor: (r) => r.niveau_escalade || '',
      cell: (v, r) => {
        if (!r.niveau_escalade) return '—'
        const label = r.niveau_escalade === 'escalade' ? 'Escaladée' : 'Relancée'
        return <Badge tone="warning">{label}</Badge>
      },
    },
    {
      id: 'actions', header: '', width: 220, align: 'right',
      accessor: () => '',
      cell: (v, r) => {
        const key = `${r.source}-${r.id}`
        return (
          <div className="flex justify-end gap-2">
            <Button
              size="sm" variant="secondary" className={CIBLE_TELEPHONE}
              disabled={decidingKey === key}
              onClick={() => decider(r, 'approuver')}
              data-testid={`approbation-approve-${key}`}
            >
              <CheckCircle2 /> Approuver
            </Button>
            <Button
              size="sm" variant="ghost" className={CIBLE_TELEPHONE}
              disabled={decidingKey === key}
              onClick={() => decider(r, 'refuser')}
              data-testid={`approbation-reject-${key}`}
            >
              <XCircle /> Refuser
            </Button>
          </div>
        )
      },
    },
  // eslint-disable-next-line react-hooks/exhaustive-deps -- decider recréé par rendu (D-ENF22)
  ], [decidingKey])

  const bulkActions = (selectedRows, selectedKeys, clear) => {
    selection.current = { keys: selectedKeys, clear }
    return [
      {
        id: 'approuver-masse', label: 'Approuver la sélection', icon: CheckCircle2,
        onClick: () => deciderEnMasse(selectedRows, 'approuver', clear),
      },
      {
        id: 'refuser-masse', label: 'Refuser la sélection', icon: XCircle, destructive: true,
        onClick: () => deciderEnMasse(selectedRows, 'refuser', clear),
      },
    ]
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <div className="flex flex-col gap-1">
          <span className="text-xs font-medium text-muted-foreground">Source</span>
          <Select value={source || 'all'} onValueChange={(v) => setSource(v === 'all' ? '' : v)}>
            <SelectTrigger className="w-48" aria-label="Filtrer par source"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Toutes les sources</SelectItem>
              {SOURCES.map((s) => <SelectItem key={s} value={s}>{SOURCE_LABELS[s]}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-1">
          <span className="text-xs font-medium text-muted-foreground">Priorité</span>
          <Select value={priorite || 'all'} onValueChange={(v) => setPriorite(v === 'all' ? '' : v)}>
            <SelectTrigger className="w-40" aria-label="Filtrer par priorité"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Toutes</SelectItem>
              <SelectItem value="urgente">Urgente</SelectItem>
              <SelectItem value="haute">Haute</SelectItem>
              <SelectItem value="normale">Normale</SelectItem>
              <SelectItem value="basse">Basse</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-1">
          <span className="text-xs font-medium text-muted-foreground">Tri</span>
          <Select value={trier} onValueChange={setTrier}>
            <SelectTrigger className="w-80 max-w-full" aria-label="Trier"><SelectValue /></SelectTrigger>
            <SelectContent>
              {TRI_OPTIONS.map((o) => (
                <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {pasAJour && dejaCharge && !loading && (
        <div className="flex flex-wrap items-center gap-2" role="status" data-testid="approbations-pas-a-jour">
          <span className="text-sm text-muted-foreground">
            Liste pas à jour — le serveur n’a pas répondu. Les demandes affichées
            datent du dernier chargement réussi.
          </span>
          <Button type="button" size="sm" variant="outline" onClick={reload}>Réessayer</Button>
        </div>
      )}

      {slaJours !== null && items.length > 0 && (
        <p className="mb-2 text-sm text-muted-foreground">
          En retard : {slaJours} {slaJours > 1 ? 'jours ouvrés' : 'jour ouvré'} ou plus
        </p>
      )}

      {loading && items.length === 0 ? (
        <ChargementPage />
      ) : pasAJour && !dejaCharge ? (
        <EchecChargement
          titre="Chargement des approbations impossible"
          onReessayer={reload}
          className="my-6"
          data-testid="approbations-echec-chargement"
        />
      ) : items.length === 0 && !pasAJour ? (
        <EmptyState
          icon={Inbox}
          title="Aucune demande en attente"
          description="Rien n'attend votre décision pour le moment."
          className="my-6"
        />
      ) : (
        <DataTable
          data={items}
          columns={columns}
          getRowId={(row) => `${row.source}-${row.id}`}
          selectable
          bulkActions={bulkActions}
          searchable
          searchPlaceholder="Rechercher une demande…"
          pageSize={25}
          aria-label="Approbations en attente"
        />
      )}

      <MotifDialog
        etat={motifRefus}
        onChange={(v) => setMotifRefus((st) => (st ? { ...st, motif: v } : st))}
        onAnnuler={() => setMotifRefus(null)}
        onConfirmer={() => {
          const { item, motif } = motifRefus
          setMotifRefus(null)
          decider(item, 'refuser', motif)
        }}
        submitting={Boolean(decidingKey)}
      />

      {refuserMasse && (
        <ResponsiveDialog
          open
          onOpenChange={(o) => { if (!o) setRefuserMasse(null) }}
          title={`Refuser ${refuserMasse.items.length} demande(s)`}
          description="Un motif propre à chaque demande — le motif commun ci-dessous ne fait que pré-remplir, chaque ligne reste modifiable."
          footer={(
            <>
              <Button variant="ghost" onClick={() => setRefuserMasse(null)} disabled={refuserMasse.submitting}>
                Annuler
              </Button>
              <Button variant="destructive" onClick={confirmRefuserMasse} disabled={refuserMasse.submitting}>
                {refuserMasse.submitting ? 'Refus…' : 'Confirmer le refus'}
              </Button>
            </>
          )}
        >
          <div className="flex flex-col gap-3">
            <div className="flex items-end gap-2">
              <div className="flex flex-1 flex-col gap-1">
                <span className="text-xs font-medium text-muted-foreground">Motif commun (optionnel)</span>
                <Textarea
                  value={refuserMasse.motifCommun}
                  onChange={(e) => setRefuserMasse((s) => (s ? { ...s, motifCommun: e.target.value } : s))}
                  rows={2}
                />
              </div>
              <Button type="button" variant="outline" size="sm" onClick={appliquerMotifCommun}>
                Appliquer à tous
              </Button>
            </div>
            <ul className="flex flex-col gap-3">
              {refuserMasse.items.map((it) => {
                const key = `${it.source}-${it.id}`
                return (
                  <li key={key} className="flex flex-col gap-1 border-b border-border pb-2 last:border-0">
                    <span className="text-sm font-medium">{it.libelle || `#${it.id}`}</span>
                    <Textarea
                      aria-label={`Motif du refus — ${it.libelle || `#${it.id}`}`}
                      value={refuserMasse.motifs[key] || ''}
                      onChange={(e) => setRefuserMasse((s) => (s ? {
                        ...s, motifs: { ...s.motifs, [key]: e.target.value },
                      } : s))}
                      rows={2}
                    />
                    {refuserMasse.raisons?.[key] && (
                      <span role="alert" className="text-xs text-destructive">
                        {refuserMasse.raisons[key]}
                      </span>
                    )}
                  </li>
                )
              })}
            </ul>
          </div>
        </ResponsiveDialog>
      )}
    </div>
  )
}

// WIR62 / XKB2 — Demandes d'approbation ad-hoc : un admin définit un type
// (champs requis, palier approbateur), un employé soumet une demande, un
// approbateur décide. Le backend (automation) porte toute la logique et la
// séparation des tâches (SOD) ; cet onglet n'est que l'UI qui manquait.
function DemandesAdHocTab() {
  const { confirmDelete } = useConfirmDialog()
  const currentUserId = useSelector((s) => s.auth.user?.id)
  const [types, setTypes] = useState([])
  const [demandes, setDemandes] = useState([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [echec, setEchec] = useState(false)
  // Formulaire « définir un type » (admin ; le backend 403 les non-admins).
  const [typeForm, setTypeForm] = useState({ nom: '', champs: '', palier: 'responsable' })
  // Formulaire « soumettre une demande ».
  const [demTypeId, setDemTypeId] = useState('')
  const [demValues, setDemValues] = useState({})
  // WIR261 — resoumission après un complément d'information demandé
  // (ZCTR8) : payload corrigé avant de rouvrir le cycle.
  const [resoumettreState, setResoumettreState] = useState(null) // { demande, values } | null
  // APAR41 — refus / complément : motif saisi dans le dialogue maison.
  const [motifDemande, setMotifDemande] = useState(null) // { id, action, motif, ... } | null

  const load = () => {
    setLoading(true)
    const toutes = (appel) => fetchAllPages((page, extra) => appel({ page, ...extra }).then((r) => r.data))
    Promise.all([
      toutes(automationApi.getApprovalRequestTypes),
      // WIR261 — le cycle « complément d'information » (ZCTR8) restait
      // entièrement inatteignable : seul `status=pending` était chargé, les
      // demandes `info_requested` n'apparaissaient jamais. On charge les
      // deux statuts et on fusionne.
      toutes((p) => automationApi.getApprovalRequests({ ...p, status: 'pending' })),
      toutes((p) => automationApi.getApprovalRequests({ ...p, status: 'info_requested' })),
    ])
      .then(([t, d, di]) => {
        const liste = (rows) => (Array.isArray(rows) ? rows : (rows?.results ?? []))
        setTypes(liste(t))
        const pending = liste(d)
        const infoRequested = liste(di)
        setDemandes([...pending, ...infoRequested])
        setEchec(false)
      })
      .catch(() => setEchec(true))
      .finally(() => setLoading(false))
  }
  // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch-on-mount: reuses the shared `load` refresh helper (D-ENF22)
  useEffect(() => { load() }, [])

  const creerType = async () => {
    if (!typeForm.nom.trim()) { toast.error('Nom du type requis.'); return }
    setBusy(true)
    try {
      const champs_requis = typeForm.champs
        .split(',').map((c) => c.trim()).filter(Boolean)
      await automationApi.saveApprovalRequestType(null, {
        nom: typeForm.nom.trim(),
        champs_requis,
        palier_approbateur: typeForm.palier,
        enabled: true,
      })
      toast.success('Type créé.')
      setTypeForm({ nom: '', champs: '', palier: 'responsable' })
      load()
    } catch (err) { toast.error(err?.response?.data?.detail || 'Création impossible.') }
    finally { setBusy(false) }
  }

  const selectedType = types.find((t) => String(t.id) === String(demTypeId))
  const soumettre = async () => {
    if (!demTypeId) { toast.error('Choisissez un type de demande.'); return }
    setBusy(true)
    try {
      await automationApi.createApprovalRequest({
        request_type: demTypeId,
        payload: demValues,
      })
      toast.success('Demande soumise.')
      setDemTypeId(''); setDemValues({})
      load()
    } catch (err) {
      const refus = err?.response?.data
      // Le serveur nomme les champs manquants sous `payload`, sans `detail`.
      toast.error(refus?.detail || refus?.payload?.[0] || 'Soumission impossible.')
    }
    finally { setBusy(false) }
  }

  const decider = async (id, approve, motif = '') => {
    // APAR41 — un refus porte le motif RÉEL saisi (plus jamais « Refusé »).
    if (!approve && !motif.trim()) {
      setMotifDemande({ id, action: 'refus', motif: '', ...MOTIF_REFUS })
      return
    }
    setBusy(true)
    try {
      if (approve) await automationApi.approveApprovalRequest(id, '')
      else await automationApi.rejectApprovalRequest(id, motif.trim())
      toast.success('Décision enregistrée.')
      load()
    } catch (err) { toast.error(err?.response?.data?.detail || 'Décision impossible.') }
    finally { setBusy(false) }
  }

  // WIR261 — ZCTR8 : l'approbateur renvoie la demande à l'émetteur SANS la
  // rejeter (motif obligatoire, comme le refus en masse XKB1).
  const demanderComplement = async (id, motif = '') => {
    if (!motif.trim()) {
      setMotifDemande({ id, action: 'complement', motif: '', ...MOTIF_COMPLEMENT })
      return
    }
    setBusy(true)
    try {
      await automationApi.demandeInfoApprovalRequest(id, motif.trim())
      toast.success('Complément demandé.')
      load()
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Demande de complément impossible.')
    } finally {
      setBusy(false)
    }
  }

  // WIR261 — le demandeur rouvre le cycle après un complément d'information :
  // le payload part pré-rempli avec les valeurs déjà soumises, corrigeables
  // avant renvoi (serveur : seul le demandeur original peut resoumettre).
  const ouvrirResoumettre = (demande) => {
    setResoumettreState({ demande, values: { ...(demande.payload || {}) } })
  }

  const confirmResoumettre = async () => {
    if (!resoumettreState) return
    setBusy(true)
    try {
      await automationApi.resoumettreApprovalRequest(
        resoumettreState.demande.id, resoumettreState.values)
      toast.success('Demande resoumise.')
      setResoumettreState(null)
      load()
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Resoumission impossible.')
    } finally {
      setBusy(false)
    }
  }

  // WIR261 — suppression d'un type (réservé admin, `IsAdminRole` côté
  // serveur) : un 403 (responsable/normal) est toléré proprement, jamais un
  // crash — même patron que les autres refus de séparation des tâches ici.
  const supprimerType = async (type) => {
    // AERR66 — la boîte nomme le type avant toute suppression.
    if (!await confirmDelete({ title: `Supprimer le type de demande « ${type.nom} » ?`, description: `« ${type.nom} » sera définitivement supprimé.` })) return
    setBusy(true)
    try {
      await automationApi.deleteApprovalRequestType(type.id)
      toast.success('Type supprimé.')
      load()
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Suppression impossible (réservé admin ?).')
    } finally {
      setBusy(false)
    }
  }

  if (loading) return <Spinner />
  if (echec) {
    return <EchecChargement titre="Chargement des demandes impossible" onReessayer={load} />
  }

  return (
    <div className="flex flex-col gap-5">
      {/* (a) Admin — définir un type de demande. */}
      <Card className="space-y-3 p-5">
        <h3 className="text-sm font-semibold">Définir un type de demande (admin)</h3>
        <div className="flex flex-wrap items-end gap-2">
          <div>
            <Label>Nom</Label>
            <Input value={typeForm.nom} placeholder="Note de frais"
                   onChange={(e) => setTypeForm((f) => ({ ...f, nom: e.target.value }))} />
          </div>
          <div>
            <Label>Champs requis (séparés par des virgules)</Label>
            <Input value={typeForm.champs} placeholder="montant, motif"
                   onChange={(e) => setTypeForm((f) => ({ ...f, champs: e.target.value }))} />
          </div>
          <div>
            <Label>Palier approbateur</Label>
            <Select value={typeForm.palier}
                    onValueChange={(v) => setTypeForm((f) => ({ ...f, palier: v }))}>
              <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="responsable">Responsable</SelectItem>
                <SelectItem value="admin">Admin</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <Button type="button" onClick={creerType} disabled={busy}>Créer le type</Button>
        </div>
        {types.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {types.map((t) => (
              <span key={t.id} className="inline-flex items-center gap-1">
                <Badge tone={t.enabled ? 'info' : 'neutral'}>{t.nom}</Badge>
                {/* WIR261 — suppression d'un type (réservé admin : un 403
                    responsable/normal est toléré proprement, cf. supprimerType). */}
                <Button
                  type="button" variant="ghost" size="sm" disabled={busy}
                  aria-label={`Supprimer le type ${t.nom}`}
                  onClick={() => supprimerType(t)}
                >
                  <Trash2 className="size-3.5" />
                </Button>
              </span>
            ))}
          </div>
        )}
      </Card>

      {/* (b) Employé — soumettre une demande. */}
      <Card className="space-y-3 p-5">
        <h3 className="text-sm font-semibold">Soumettre une demande</h3>
        <div className="flex flex-wrap items-end gap-2">
          <div>
            <Label>Type</Label>
            <Select value={demTypeId} onValueChange={(v) => { setDemTypeId(v); setDemValues({}) }}>
              <SelectTrigger className="w-56"><SelectValue placeholder="Choisir un type" /></SelectTrigger>
              <SelectContent>
                {types.filter((t) => t.enabled).map((t) => (
                  <SelectItem key={t.id} value={String(t.id)}>{t.nom}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {(selectedType?.champs_requis || []).map((champ) => (
            <div key={champ}>
              <Label>{champ}</Label>
              <Input
                value={demValues[champ] || ''}
                onChange={(e) => setDemValues((v) => ({ ...v, [champ]: e.target.value }))}
              />
            </div>
          ))}
          <Button type="button" onClick={soumettre} disabled={busy || !demTypeId}>
            Soumettre
          </Button>
        </div>
      </Card>

      {/* (c) Approbateur — demandes en attente/complément demandé + décision. */}
      <Card className="p-5">
        {/* WIR261 — le titre reflète les DEUX statuts désormais chargés
            (pending + info_requested, ZCTR8) : « en attente » seul masquait
            le cycle de complément. */}
        <h3 className="mb-3 text-sm font-semibold">Demandes en attente / complément demandé</h3>
        {demandes.length === 0 ? (
          <EmptyState icon={Inbox} title="Aucune demande en attente"
                      description="Les demandes soumises apparaîtront ici." />
        ) : (
          <ul className="flex flex-col gap-2">
            {demandes.map((d) => {
              const infoRequested = d.status === 'info_requested'
              const mine = currentUserId != null && d.demandeur === currentUserId
              return (
                <li key={d.id} className="flex flex-col gap-1.5 rounded-lg border border-border px-3 py-2 text-sm">
                  <div className="flex items-center justify-between gap-3">
                    <span className="flex flex-col">
                      <span className="font-medium">{d.request_type_nom || `Demande #${d.id}`}</span>
                      <span className="text-muted-foreground">
                        {d.demandeur_nom || '—'}
                        {d.min_approbations > 1 && ` · ${d.approvals_count}/${d.min_approbations} approbations`}
                      </span>
                    </span>
                    <span className="flex items-center gap-2">
                      {infoRequested ? (
                        <>
                          <Badge tone="warning">{d.status_display || 'Complément demandé'}</Badge>
                          {/* WIR261 — resoumettre : réservé au demandeur original
                              (le serveur refuse sinon), jamais présenté à un tiers. */}
                          {mine && (
                            <Button type="button" variant="outline" size="sm" disabled={busy}
                                    onClick={() => ouvrirResoumettre(d)}
                                    data-testid={`approbation-adhoc-resoumettre-${d.id}`}>
                              Resoumettre
                            </Button>
                          )}
                        </>
                      ) : (
                        <>
                          <Button type="button" variant="outline" size="sm" disabled={busy}
                                  className={CIBLE_TELEPHONE}
                                  onClick={() => decider(d.id, true)}>
                            <CheckCircle2 className="size-3.5" /> Approuver
                          </Button>
                          <Button type="button" variant="outline" size="sm" disabled={busy}
                                  className={CIBLE_TELEPHONE}
                                  onClick={() => decider(d.id, false)}>
                            <XCircle className="size-3.5" /> Refuser
                          </Button>
                          <Button type="button" variant="ghost" size="sm" disabled={busy}
                                  onClick={() => demanderComplement(d.id)}
                                  data-testid={`approbation-adhoc-complement-${d.id}`}>
                            Demander un complément
                          </Button>
                        </>
                      )}
                    </span>
                  </div>
                  {infoRequested && d.decision_note && (
                    <span className="text-xs text-muted-foreground">
                      Motif du complément : {d.decision_note}
                    </span>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </Card>

      <MotifDialog
        etat={motifDemande}
        onChange={(v) => setMotifDemande((st) => (st ? { ...st, motif: v } : st))}
        onAnnuler={() => setMotifDemande(null)}
        onConfirmer={() => {
          const { id, action, motif } = motifDemande
          setMotifDemande(null)
          if (action === 'refus') decider(id, false, motif)
          else demanderComplement(id, motif)
        }}
        submitting={busy}
      />

      {resoumettreState && (
        <ResponsiveDialog
          open
          onOpenChange={(o) => { if (!o) setResoumettreState(null) }}
          title="Resoumettre la demande"
          description="Corrigez les valeurs avant de rouvrir le cycle d'approbation."
          footer={(
            <>
              <Button variant="ghost" onClick={() => setResoumettreState(null)} disabled={busy}>
                Annuler
              </Button>
              <Button onClick={confirmResoumettre} disabled={busy}>
                {busy ? 'Envoi…' : 'Resoumettre'}
              </Button>
            </>
          )}
        >
          <div className="flex flex-col gap-3">
            {Object.keys(resoumettreState.values).length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Aucun champ à corriger — resoumettre relance simplement le cycle.
              </p>
            ) : Object.keys(resoumettreState.values).map((champ) => (
              <div key={champ}>
                <Label>{champ}</Label>
                <Input
                  value={resoumettreState.values[champ] ?? ''}
                  onChange={(e) => setResoumettreState((s) => (s ? {
                    ...s, values: { ...s.values, [champ]: e.target.value },
                  } : s))}
                />
              </div>
            ))}
          </div>
        </ResponsiveDialog>
      )}
    </div>
  )
}

export default function ApprobationsPage() {
  return (
    <div className="page">
      <div className="page-header">
        <h1 className="page-title">Approbations en attente</h1>
        <div className="page-subtitle">
          Boîte unique — automatisations, GED, réquisitions
          installations et étapes de workflow en attente de votre décision, plus
          les demandes d'approbation ad-hoc et la gestion de vos délégations
          d'absence.
        </div>
      </div>

      <Tabs defaultValue="file">
        <TabsList>
          <TabsTrigger value="file">File</TabsTrigger>
          <TabsTrigger value="demandes">Demandes ad-hoc</TabsTrigger>
          <TabsTrigger value="delegations">Délégations</TabsTrigger>
        </TabsList>
        <TabsContent value="file">
          <ApprobationsFileTab />
        </TabsContent>
        <TabsContent value="demandes">
          <DemandesAdHocTab />
        </TabsContent>
        <TabsContent value="delegations">
          <DelegationsTab />
        </TabsContent>
      </Tabs>
    </div>
  )
}
