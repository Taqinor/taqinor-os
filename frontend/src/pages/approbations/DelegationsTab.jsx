import { useCallback, useEffect, useState } from 'react'
import { useSelector } from 'react-redux'
import { Trash2, UserCog } from 'lucide-react'
import automationApi from '../../api/automationApi'
import fetchAllPages from '../../utils/fetchAllPages'
import api from '../../api/axios'
import {
  Badge, Button, Card, EmptyState, Form, FormActions, FormField,
  FormSection, Input, Select, SelectTrigger, SelectValue, SelectContent, SelectItem, Spinner,
  toast,
} from '../../ui'
import { useConfirmDialog } from '../../ui/confirm'
import { useServerFieldErrors } from '../../hooks/useServerFieldErrors'
import { EchecChargement } from './commun'
import { comptesProposes } from '../parametres/comptesEquipe'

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

export default function DelegationsTab() {
  const { confirmDelete } = useConfirmDialog()
  const currentUserId = useSelector((s) => s.auth.user?.id)
  // `role` porte le palier de menu (`menu_tier`) servi par le serveur.
  const palier = useSelector((s) => s.auth.role)
  const [delegations, setDelegations] = useState([])
  const [users, setUsers] = useState([])
  // La liste des comptes (`/users/`) est réservée à ces deux paliers : les
  // autres ne la demandent pas, l'écran ne provoque aucun refus.
  const peutChoisir = ['admin', 'responsable'].includes(palier)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [echec, setEchec] = useState(false)
  const [suppleant, setSuppleant] = useState('')
  // Jours « AAAA-MM-JJ » des deux champs date.
  const [periode, setPeriode] = useState({ du: '', au: '' })
  const { errors, setFromResponse, clearAll } = useServerFieldErrors()

  const load = useCallback(() => {
    setLoading(true)
    // Toutes les pages (fetchAllPages), jamais la seule page 1.
    return Promise.all([
      fetchAllPages((page, extra) => automationApi.getDelegations({ page, ...extra }).then((r) => r.data)),
      peutChoisir
        ? fetchAllPages((page, extra) => api.get('/users/', { params: { page, ...extra } }).then((r) => r.data))
        : [],
    ])
      .then(([delegRows, userRows]) => {
        setDelegations(delegRows?.results ?? delegRows ?? [])
        setUsers(userRows?.results ?? userRows ?? [])
        setEchec(false)
      })
      .catch(() => setEchec(true))
      .finally(() => setLoading(false))
  }, [peutChoisir])

  // Chargement initial — le setState a lieu dans les callbacks async.
  // eslint-disable-next-line react-hooks/set-state-in-effect -- chargement initial : setState dans le callback async, jamais synchrone (D-ENF22)
  useEffect(() => { load() }, [load])

  const create = async (e) => {
    e.preventDefault()
    if (!suppleant || !periode.du || !periode.au) {
      toast.error('Choisissez un suppléant et les deux dates.')
      return
    }
    setSaving(true)
    clearAll()
    // AERR125 — la délégation couvre tout le dernier jour choisi (heure locale,
    // fin 23:59:59.999), un seul jour compris.
    const debut = new Date(`${periode.du}T00:00:00.000`)
    const fin = new Date(`${periode.au}T23:59:59.999`)
    try {
      await automationApi.createDelegation({
        suppleant: Number(suppleant),
        date_debut: debut.toISOString(),
        date_fin: fin.toISOString(),
      })
      toast.success('Délégation créée.')
      setSuppleant('')
      setPeriode({ du: '', au: '' })
      load()
    } catch (err) {
      const refus = err?.response?.data
      if (refus?.date_fin || refus?.date_debut) {
        setFromResponse(refus) // nommé sous la période (AERR125)
        return
      }
      toast.error(err?.response?.data?.detail
        || [refus?.suppleant].flat()[0]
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
      {/* Même règle que le serveur : le délégant ou l'administrateur. */}
      {(palier === 'admin' || d.delegant === currentUserId) && (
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
        {!peutChoisir ? (
          <p className="text-sm text-muted-foreground">
            Seuls les responsables et les administrateurs choisissent un suppléant. Si une personne
            vous choisit, sa délégation s’affiche ici.
          </p>
        ) : (
          <Form onSubmit={create} className="gap-4">
            <FormSection title="Mon suppléant" description="Il est averti. Pendant la période, il voit et décide les demandes qui m’attendent, sauf les demandes d’achat et les documents pour l’instant.">
              <FormField label="Suppléant" required htmlFor="delegation-suppleant">
                <Select value={suppleant ? String(suppleant) : undefined} onValueChange={setSuppleant}>
                  <SelectTrigger id="delegation-suppleant"><SelectValue placeholder="Choisir un suppléant…" /></SelectTrigger>
                  <SelectContent>
                    {comptesProposes(users).filter((u) => u.id !== currentUserId && u.is_active !== false).map((u) => (
                      <SelectItem key={u.id} value={String(u.id)}>{u.username}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>
              <FormField label="Du" required htmlFor="delegation-du" error={errors.date_debut}>
                <Input id="delegation-du" type="date" value={periode.du}
                       onChange={(e) => setPeriode((p) => ({ ...p, du: e.target.value }))} />
              </FormField>
              <FormField label="Au" required htmlFor="delegation-au" error={errors.date_fin}>
                <Input id="delegation-au" type="date" value={periode.au} min={periode.du || undefined}
                       onChange={(e) => setPeriode((p) => ({ ...p, au: e.target.value }))} />
              </FormField>
            </FormSection>
            <p className="text-sm text-muted-foreground">
              Sans date de fin, la délégation ne peut pas être activée. Elle s’arrête seule le soir
              de cette date.
            </p>
            <FormActions sticky={false}>
              <Button type="submit" loading={saving} disabled={!suppleant || !periode.du || !periode.au}>
                Activer la délégation
              </Button>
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
          description={peutChoisir
            ? 'Créez une délégation pour qu’un suppléant traite vos demandes pendant votre absence.'
            : 'Personne ne vous a choisi comme suppléant.'}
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
