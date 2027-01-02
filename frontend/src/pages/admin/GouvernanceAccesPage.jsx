import { useEffect, useState } from 'react'
import { ShieldCheck, Plus, Trash2, AlertTriangle, ClipboardList } from 'lucide-react'
import accessReviewApi from '../../api/accessReviewApi'
import { fetchAllPages } from '../../utils/fetchAllPages'
import {
  Card, CardContent, CardHeader, CardTitle, Button, Input, Badge, Spinner,
  EmptyState, toast, Tabs, TabsList, TabsTrigger, TabsContent,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '../../ui'
import Constats from './Constats'
import { PERMISSION_GROUPS, nomDuDroit } from './droitsParDomaine'
import { useConfirmDialog } from '../../ui/confirm'

// AERR54 — le toast global (api/axios) dit déjà le refus servi ; seul le 404,
// qu'il tait, est dit ici (jamais deux toasts pour une erreur).
const signaler404 = (e, message) => { if (e?.response?.status === 404) toast.error(message) }

/* ============================================================================
   WIR135 — Écran d'administration « Gouvernance des accès ».
   ----------------------------------------------------------------------------
   Surface le backend jusqu'ici sans consommateur (gouverné IsAdminRole) :
   • Campagnes de revue d'accès + attestation/révocation par item (NTSEC19) ;
   • Règles SoD + rapport de violations (NTSEC20) ;
   • Constats sur les comptes (`Constats.jsx`, TR-74 : roles.revue-acces, XPLT12).
   La révocation retire réellement le rôle via roles.services (côté serveur).
   ========================================================================== */

const asList = (data) => (Array.isArray(data) ? data : (data?.results ?? []))

const SEVERITE = { info: ['À savoir', 'info'], warning: ['À surveiller', 'warning'], critique: ['Grave', 'danger'] }
const DECISIONS = { en_attente: 'À décider', maintenu: 'Gardé', revoque: 'Retiré' }
const STATUTS = { ouverte: 'En cours', close: 'Terminée' }

// Le serveur fige le rôle dans un objet JSON {role_id, role_nom}
// (accessreview.services.generate_items) : on affiche son libellé, jamais
// l'objet brut (React #31 relevé par le marcheur aléatoire « parametres »).
const libelleRole = (snapshot) => (snapshot && typeof snapshot === 'object'
  ? (snapshot.role_nom || '—') : (snapshot || '—'))

// ── Campagnes de revue d'accès ────────────────────────────────────────────────
function CampagnesTab() {
  const [campaigns, setCampaigns] = useState([])
  const [nom, setNom] = useState('')
  const [perimetre, setPerimetre] = useState('all')
  const [loading, setLoading] = useState(true)
  const [openId, setOpenId] = useState(null)
  const [echec, setEchec] = useState(false) // AERR141
  const { confirm } = useConfirmDialog()

  // Toutes les pages (ERR-LISTES-PAGE1-17-SITES), jamais la seule page 1.
  const load = () => fetchAllPages((page, o) => accessReviewApi.campaigns.list({ page, ...o })
    .then((r) => r?.data))
    .then((data) => { setCampaigns(asList(data)); setEchec(false) }).catch(() => setEchec(true)).finally(() => setLoading(false))
  useEffect(() => { load() }, [])

  const create = async () => {
    if (!nom.trim()) { toast.error('Donnez un nom à la revue.'); return }
    try {
      await accessReviewApi.campaigns.create({ nom: nom.trim(), perimetre, statut: 'ouverte' })
      setNom(''); load(); toast.success('Revue lancée.')
    } catch (e) { signaler404(e, 'Lancement impossible.') }
  }
  const nomCompte = (it) => (it.user_nom ? `${it.user_nom} (Compte #${it.user})` : `Compte #${it.user}`)
  const attester = async (campaign, item, decision) => {
    // APUB4 — révoquer retire le rôle : confirmation nommant le compte et le rôle.
    if (decision === 'revoque' && !(await confirm({ title: 'Retirer ce rôle ?',
      description: `${nomCompte(item)} perd le rôle « ${libelleRole(item.role_snapshot)} ».`,
      confirmLabel: 'Retirer le rôle', cancelLabel: 'Annuler' }))) return
    try {
      await accessReviewApi.campaigns.attester(campaign.id, { item: item.id, decision })
      const r = await accessReviewApi.campaigns.get(campaign.id)
      setCampaigns((cs) => cs.map((c) => (c.id === campaign.id ? r.data : c)))
      toast.success(decision === 'revoque' ? 'Rôle retiré.' : 'Rôle gardé.')
    } catch (e) { signaler404(e, 'Décision impossible.') }
  }

  if (loading) return <Spinner />
  if (echec && campaigns.length === 0) return <LectureEchouee quoi="Revues des comptes" onRetry={() => { setLoading(true); load() }} />
  return (
    <Card>
      <CardHeader><CardTitle>Revues des comptes</CardTitle></CardHeader>
      <CardContent className="space-y-3" data-testid="campaigns">
        <div className="flex flex-wrap items-end gap-2">
          <Input placeholder="Nom de la revue" value={nom} aria-label="Nom de la revue"
            onChange={(e) => setNom(e.target.value)} className="max-w-[240px]" />
          <Select value={perimetre} onValueChange={setPerimetre}>
            <SelectTrigger aria-label="Comptes à revoir" className="w-[160px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tous les comptes</SelectItem>
              <SelectItem value="role">Par rôle</SelectItem>
              <SelectItem value="module">Par module</SelectItem>
            </SelectContent>
          </Select>
          <Button onClick={create}><Plus size={16} /> Lancer une revue</Button>
        </div>

        {campaigns.length === 0 && <EmptyState title="Aucune revue" className="py-4" />}
        {campaigns.map((c) => (
          <div key={c.id} className="rounded-md border border-border">
            <button type="button"
              className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-muted"
              onClick={() => setOpenId(openId === c.id ? null : c.id)}>
              <span className="font-medium">{c.nom}</span>
              <Badge tone={c.statut === 'ouverte' ? 'success' : 'neutral'}>{STATUTS[c.statut] ?? c.statut}</Badge>
              <span className="ml-auto text-muted-foreground">{(c.items ?? []).length} compte{(c.items ?? []).length > 1 ? 's' : ''}</span>
            </button>
            {openId === c.id && (
              <div className="border-t px-3 py-2">
                {(c.items ?? []).length === 0 && <p className="text-sm text-muted-foreground">Aucun compte.</p>}
                {(c.items ?? []).map((it) => (
                  <div key={it.id} className="flex items-center gap-2 py-1 text-sm">
                    <span>{nomCompte(it)}</span>
                    <span className="text-muted-foreground">{libelleRole(it.role_snapshot)}</span>
                    <Badge tone={it.decision === 'revoque' ? 'danger' : it.decision === 'maintenu' ? 'success' : 'neutral'}>
                      {DECISIONS[it.decision] ?? it.decision}
                    </Badge>
                    {it.decision === 'en_attente' && (
                      <span className="ml-auto flex gap-1">
                        <Button size="sm" variant="ghost" onClick={() => attester(c, it, 'maintenu')}>Garder</Button>
                        <Button size="sm" variant="ghost" onClick={() => attester(c, it, 'revoque')}>Retirer</Button>
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </CardContent>
    </Card>
  )
}

// AERR62 — lecture rejetée : jamais « aucune règle / aucune violation » (faux
// rassurant en sécurité), un avis d'échec + « Réessayer ».
export const LectureEchouee = ({ quoi, onRetry }) => (
  <EmptyState title={`${quoi} illisible(s) : la lecture a échoué.`} className="py-4"
    action={<Button size="sm" variant="outline" onClick={onRetry}>Réessayer</Button>} />
)

const droit = (code) => nomDuDroit(code) ?? code

function ChoixDuDroit({ nom, valeur, onChange }) {
  return (
    <select aria-label={nom} value={valeur} onChange={(e) => onChange(e.target.value)}
      className="h-[var(--control-h)] w-full rounded-md border border-input bg-card px-2 text-base text-foreground focus-ring sm:w-auto sm:max-w-[20rem] sm:text-sm">
      <option value="">{nom}</option>
      {PERMISSION_GROUPS.map((g) => (
        <optgroup key={g.label} label={g.label}>
          {g.codes.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}
        </optgroup>
      ))}
    </select>
  )
}

// ── Règles SoD + violations ───────────────────────────────────────────────────
function SodTab() {
  const [rules, setRules] = useState([])
  const [violations, setViolations] = useState([])
  const [a, setA] = useState('')
  const [b, setB] = useState('')
  const [loading, setLoading] = useState(true)
  const [echec, setEchec] = useState(false)
  const { confirmDelete } = useConfirmDialog()

  const load = () => Promise.all([
    fetchAllPages((page, o) => accessReviewApi.sodRules.list({ page, ...o }).then((r) => r?.data)),
    accessReviewApi.sodRules.violations(),
  ]).then(([r, v]) => {
    setRules(asList(r)); setViolations(asList(v.data)); setEchec(false)
  }).catch(() => setEchec(true)).finally(() => setLoading(false))
  useEffect(() => { load() }, [])

  const create = async () => {
    if (!a.trim() || !b.trim()) { toast.error('Choisissez les deux droits.'); return }
    try {
      await accessReviewApi.sodRules.create({ permission_a: a.trim(), permission_b: b.trim(), severite: 'warning', libelle: `${droit(a)} et ${droit(b)}` })
      setA(''); setB(''); load()
    } catch (e) { signaler404(e, 'Création impossible.') }
  }
  const remove = async (r) => {
    if (!await confirmDelete({  // AERR64 — la boîte nomme les deux permissions
      title: `Supprimer la règle « ${droit(r.permission_a)} et ${droit(r.permission_b)} » ?`,
      description: 'Ce cumul de droits ne sera plus signalé.',
    })) return
    try { await accessReviewApi.sodRules.remove(r.id); load() }
    catch (e) { signaler404(e, 'Suppression impossible.') }
  }
  const seed = async () => {
    try { await accessReviewApi.sodRules.seedStandard(); load(); toast.success('Règles habituelles ajoutées.') }
    catch (e) { signaler404(e, 'Ajout impossible.') }
  }

  if (loading) return <Spinner />
  if (echec) return <LectureEchouee quoi="Cumuls de droits" onRetry={() => { setLoading(true); load() }} />
  return (
    <Card>
      <CardHeader><CardTitle>Droits à ne pas donner à la même personne</CardTitle></CardHeader>
      <CardContent className="space-y-3" data-testid="sod">
        <div className="flex flex-wrap items-end gap-2">
          <ChoixDuDroit nom="Premier droit" valeur={a} onChange={setA} />
          <ChoixDuDroit nom="Second droit" valeur={b} onChange={setB} />
          <Button onClick={create}><Plus size={16} /> Ajouter une règle</Button>
          <Button variant="secondary" onClick={seed}>Ajouter les règles habituelles</Button>
        </div>

        <div className="flex flex-col gap-1.5">
          {rules.length === 0 && <EmptyState title="Aucune règle" className="py-4" />}
          {rules.map((r) => (
            <div key={r.id} className="flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm">
              <span>{droit(r.permission_a)}</span><span className="text-muted-foreground">et</span><span>{droit(r.permission_b)}</span>
              <Badge tone={SEVERITE[r.severite]?.[1] ?? 'neutral'}>{SEVERITE[r.severite]?.[0] ?? r.severite}</Badge>
              <Button size="sm" variant="ghost" className="ml-auto"
                onClick={() => remove(r)} aria-label="Supprimer la règle"><Trash2 size={14} /></Button>
            </div>
          ))}
        </div>

        <div>
          <div className="mb-1 flex items-center gap-1.5 text-sm font-medium">
            <AlertTriangle size={15} className="text-warning" /> Personnes concernées
          </div>
          {violations.length === 0 ? (
            <p className="text-sm text-muted-foreground">Personne ne cumule ces droits.</p>
          ) : (
            <ul className="list-disc pl-5 text-sm" data-testid="violations">
              {violations.map((v, i) => (
                <li key={i}>{v.username} : {droit(v.permission_a)} et {droit(v.permission_b)}</li>
              ))}
            </ul>
          )}
        </div>
      </CardContent>
    </Card>
  )
}

export default function GouvernanceAccesPage() {
  return (
    <div className="space-y-4 p-4">
      <div className="flex items-center gap-2">
        <ShieldCheck className="text-primary" aria-hidden="true" />
        <h1 className="text-lg font-semibold">Gouvernance des accès</h1>
      </div>
      <Tabs defaultValue="constats">
        <TabsList className="flex-wrap">
          <TabsTrigger value="constats"><AlertTriangle size={14} /> Constats</TabsTrigger>
          <TabsTrigger value="campagnes"><ClipboardList size={14} /> Revues</TabsTrigger>
          <TabsTrigger value="sod"><ShieldCheck size={14} /> Cumuls de droits</TabsTrigger>
        </TabsList>
        <TabsContent value="constats"><Constats /></TabsContent>
        <TabsContent value="campagnes"><CampagnesTab /></TabsContent>
        <TabsContent value="sod"><SodTab /></TabsContent>
      </Tabs>
    </div>
  )
}
