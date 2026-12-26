import { useEffect, useState } from 'react'
import { useSelector } from 'react-redux'
import { Shield, Plus, Trash2, Network, Smartphone, Activity, KeyRound, ServerCog, FileText } from 'lucide-react'
import identityApi from '../../api/identityApi'
import { fetchAllPages } from '../../utils/fetchAllPages'
import parametresApi from '../../api/parametresApi'
import { useConfirmDialog } from '../../ui/confirm'
import { LectureEchouee } from './GouvernanceAccesPage'
import {
  Card, CardContent, CardHeader, CardTitle, Button, Input, Textarea, Label,
  Badge, Spinner, EmptyState, toast,
  Tabs, TabsList, TabsTrigger, TabsContent,
} from '../../ui'

// AERR54 — le toast global (api/axios) dit déjà le refus servi ; seul le 404,
// qu'il tait, est dit ici (jamais deux toasts pour une erreur).
const signaler404 = (e, message) => { if (e?.response?.status === 404) toast.error(message) }

/* ============================================================================
   WIR134 — Écran d'administration « Sécurité & Identité » (apps/identity).
   ----------------------------------------------------------------------------
   Surface le backend jusqu'ici sans aucun consommateur (gouverné IsAdminRole) :
   politique réseau + règles IP/CIDR (NTSEC11), appareils de confiance (NTSEC14),
   posture de sécurité (NTSEC27), break-glass (NTSEC22), comptes de service
   (NTSEC24), bannière légale de connexion + seuil de verrouillage (NTSEC28/FG22).
   Company forcée côté serveur partout.
   ========================================================================== */

const asList = (data) => (Array.isArray(data) ? data : (data?.results ?? []))

// ── Réseau : politique + règles IP/CIDR ──────────────────────────────────────
function ReseauTab() {
  const [policy, setPolicy] = useState(null)
  const [rules, setRules] = useState([])
  const [cidr, setCidr] = useState('')
  const [label, setLabel] = useState('')
  const [loading, setLoading] = useState(true)
  const [echec, setEchec] = useState(false) // AERR141 — illisible ≠ aucun
  const { confirmDelete } = useConfirmDialog()

  // Toutes les pages (ERR-LISTES-PAGE1-17-SITES), jamais la seule page 1.
  const load = () => Promise.all([
    fetchAllPages((page, o) => identityApi.networkPolicies.list({ page, ...o }).then((r) => r?.data)),
    fetchAllPages((page, o) => identityApi.ipRules.list({ page, ...o }).then((r) => r?.data)),
  ]).then(([p, r]) => {
    setPolicy(asList(p)[0] ?? null)
    setRules(asList(r)); setEchec(false)
  }).catch(() => setEchec(true)).finally(() => setLoading(false))
  useEffect(() => { load() }, [])

  const ensurePolicy = async () => {
    if (policy) return policy
    const r = await identityApi.networkPolicies.create({ mode: 'allowlist', applies_to: 'all' })
    setPolicy(r.data)
    return r.data
  }
  const addRule = async () => {
    if (!cidr.trim()) { toast.error('Plage CIDR requise (ex. 10.0.0.0/8).'); return }
    try {
      const p = await ensurePolicy()
      await identityApi.ipRules.create({ policy: p.id, cidr: cidr.trim(), label })
      setCidr(''); setLabel(''); load()
    } catch (e) { signaler404(e, 'Ajout impossible.') }
  }
  const removeRule = async (r) => {
    // AERR64 — retirer la plage du bureau peut couper l'accès de toute la société.
    if (!await confirmDelete({
      title: `Supprimer la plage « ${r.cidr} » ?`,
      description: 'Un poste hors des plages restantes perdra l’accès à l’application.',
    })) return
    try { await identityApi.ipRules.remove(r.id); load() }
    catch (e) { signaler404(e, 'Suppression impossible.') }
  }

  if (loading) return <Spinner />
  if (echec && !policy && rules.length === 0) return <LectureEchouee quoi="Plages IP" onRetry={() => { setLoading(true); load() }} />
  return (
    <Card>
      <CardHeader><CardTitle>Politique réseau (allowlist IP/CIDR)</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm text-muted-foreground">
          Restreint l'accès aux plages d'adresses IP autorisées. Sans règle, aucun
          filtrage n'est appliqué (comportement historique).
        </p>
        <div className="flex flex-col gap-2" data-testid="ip-rules">
          {rules.length === 0 && <EmptyState title="Aucune règle IP" className="py-4" />}
          {rules.map((r) => (
            <div key={r.id} className="flex items-center gap-2 rounded-md border px-3 py-2 text-sm">
              <code className="font-medium">{r.cidr}</code>
              <span className="text-muted-foreground">{r.label}</span>
              <Button size="sm" variant="ghost" className="ml-auto"
                onClick={() => removeRule(r)} aria-label="Supprimer la règle">
                <Trash2 size={14} />
              </Button>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap items-end gap-2 pt-1">
          <Input placeholder="10.0.0.0/8" value={cidr} aria-label="Plage CIDR"
            onChange={(e) => setCidr(e.target.value)} className="max-w-[200px]" />
          <Input placeholder="Libellé (bureau…)" value={label} aria-label="Libellé"
            onChange={(e) => setLabel(e.target.value)} className="max-w-[200px]" />
          <Button onClick={addRule}><Plus size={16} /> Ajouter une règle IP</Button>
        </div>
      </CardContent>
    </Card>
  )
}

// ── Appareils de confiance ────────────────────────────────────────────────────
function AppareilsTab() {
  const [devices, setDevices] = useState([])
  const [loading, setLoading] = useState(true)
  const [echec, setEchec] = useState(false)
  const load = () => fetchAllPages((page, o) => identityApi.trustedDevices.list({ page, ...o })
    .then((r) => r?.data))
    .then((data) => { setDevices(asList(data)); setEchec(false) }).catch(() => setEchec(true)).finally(() => setLoading(false))
  useEffect(() => { load() }, [])

  const forget = async (d) => {
    try { await identityApi.trustedDevices.forget(d.id); toast.success('Appareil oublié — MFA reforcée.'); load() }
    catch (e) { signaler404(e, 'Action impossible.') }
  }
  if (loading) return <Spinner />
  if (echec && devices.length === 0) return <LectureEchouee quoi="Appareils de confiance" onRetry={() => { setLoading(true); load() }} />
  return (
    <Card>
      <CardHeader><CardTitle>Appareils de confiance</CardTitle></CardHeader>
      <CardContent className="space-y-2" data-testid="devices">
        {devices.length === 0 && <EmptyState title="Aucun appareil de confiance" className="py-4" />}
        {devices.map((d) => (
          <div key={d.id} className="flex items-center gap-2 rounded-md border px-3 py-2 text-sm">
            <Smartphone size={15} className="text-muted-foreground" />
            <span className="font-medium">{d.label || 'Appareil'}</span>
            {d.is_active && <Badge tone="success">Actif</Badge>}
            <Button size="sm" variant="ghost" className="ml-auto"
              onClick={() => forget(d)}>Oublier cet appareil</Button>
          </div>
        ))}
      </CardContent>
    </Card>
  )
}

// ── Posture de sécurité ───────────────────────────────────────────────────────
function PostureTab() {
  const [posture, setPosture] = useState(null)
  const [loading, setLoading] = useState(true)
  const [echec, setEchec] = useState(false)
  const load = () => identityApi.posture().then((r) => { setPosture(r.data); setEchec(false) })
    .catch(() => setEchec(true)).finally(() => setLoading(false))
  useEffect(() => { load() }, [])
  if (loading) return <Spinner />
  if (echec && !posture) return <LectureEchouee quoi="Posture de sécurité" onRetry={() => { setLoading(true); load() }} />
  if (!posture) return <EmptyState title="Posture indisponible" />
  const faibles = posture.items_faibles ?? []
  return (
    <Card>
      <CardHeader><CardTitle>Posture de sécurité</CardTitle></CardHeader>
      <CardContent className="space-y-3" data-testid="posture">
        <div className="flex items-baseline gap-2">
          <span className="text-3xl font-semibold">{posture.score ?? '—'}</span>
          <span className="text-muted-foreground">/ 100</span>
        </div>
        <div className="grid grid-cols-2 gap-2 text-sm">
          <div>Couverture MFA : <strong>{posture.mfa_pct ?? 0}%</strong></div>
          <div>SSO : <strong>{posture.sso ? 'configuré' : 'non configuré'}</strong></div>
          <div>Comptes dormants : <strong>{posture.dormant ?? 0}</strong></div>
          <div>Violations SoD ouvertes : <strong>{posture.sod_open ?? 0}</strong></div>
        </div>
        {faibles.length > 0 && (
          <div>
            <div className="mb-1 text-sm font-medium">À corriger</div>
            <ul className="list-disc pl-5 text-sm text-muted-foreground">
              {faibles.map((f, i) => <li key={i}>{f}</li>)}
            </ul>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

// ── Break-glass ───────────────────────────────────────────────────────────────
function BreakGlassTab() {
  const monId = useSelector((s) => s.auth?.user?.id)
  const [grants, setGrants] = useState([])
  const [userId, setUserId] = useState('')
  const [motif, setMotif] = useState('')
  const [duree, setDuree] = useState('60')
  const [loading, setLoading] = useState(true)
  const [echec, setEchec] = useState(false)
  // Liste NON paginée côté serveur (BreakGlassView : 100 derniers octrois, sans `next`).
  const load = () => identityApi.breakGlass.list()
    .then((r) => { setGrants(asList(r.data)); setEchec(false) }).catch(() => setEchec(true)).finally(() => setLoading(false))
  useEffect(() => { load() }, [])

  // D-CHL5-73 — règle serveur : `apps/identity/breakglass.py` (403 `acces_urgence_soi_meme`).
  const pourSoi = monId != null && Number(userId) === Number(monId)

  const grant = async () => {
    if (pourSoi) return
    if (!userId || !motif.trim()) { toast.error('Utilisateur et motif requis.'); return }
    try {
      await identityApi.breakGlass.grant({ user_id: userId, motif: motif.trim(), duree_minutes: Number(duree) || 60 })
      setUserId(''); setMotif(''); load()
      toast.success('Accès break-glass accordé.')
    } catch (e) { signaler404(e, 'Octroi impossible.') }
  }
  if (loading) return <Spinner />
  if (echec && grants.length === 0) return <LectureEchouee quoi="Octrois d'urgence" onRetry={() => { setLoading(true); load() }} />
  return (
    <Card>
      <CardHeader><CardTitle>Accès break-glass</CardTitle></CardHeader>
      <CardContent className="space-y-3" data-testid="break-glass">
        <p className="text-sm text-muted-foreground">
          Élévation temporaire d'un compte (urgence). Une MFA active du Directeur
          est exigée côté serveur ; chaque octroi est tracé.
        </p>
        <div className="flex flex-col gap-2">
          {grants.length === 0 && <EmptyState title="Aucun octroi" className="py-4" />}
          {grants.map((g) => (
            <div key={g.id} className="flex items-center gap-2 rounded-md border px-3 py-2 text-sm">
              <span>Compte #{g.user}</span>
              <span className="text-muted-foreground">{g.motif}</span>
              <Badge tone={g.actif ? 'warning' : 'neutral'} className="ml-auto">
                {g.actif ? 'Actif' : 'Expiré'}
              </Badge>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap items-end gap-2 pt-1">
          <Input placeholder="ID utilisateur" value={userId} aria-label="ID utilisateur cible"
            onChange={(e) => setUserId(e.target.value)} className="max-w-[130px]" />
          <Input placeholder="Motif" value={motif} aria-label="Motif"
            onChange={(e) => setMotif(e.target.value)} className="max-w-[220px]" />
          <Input placeholder="Durée (min)" value={duree} aria-label="Durée minutes"
            onChange={(e) => setDuree(e.target.value)} className="max-w-[110px]" />
          <Button onClick={grant} disabled={pourSoi} aria-describedby={pourSoi ? 'octroi-soi-meme' : undefined}>Octroyer</Button>
        </div>
        {pourSoi && (
          <p id="octroi-soi-meme" role="status" className="text-sm text-foreground">
            Personne ne s&apos;accorde l&apos;accès d&apos;urgence à soi-même : demandez à un autre Directeur ou Administrateur de vous l&apos;accorder.
          </p>
        )}
      </CardContent>
    </Card>
  )
}

// ── Comptes de service ────────────────────────────────────────────────────────
function ServiceAccountsTab() {
  const [accounts, setAccounts] = useState([])
  const [nom, setNom] = useState('')
  const [loading, setLoading] = useState(true)
  const [echec, setEchec] = useState(false)
  const { confirmDelete } = useConfirmDialog()
  const load = () => fetchAllPages((page, o) => identityApi.serviceAccounts.list({ page, ...o })
    .then((r) => r?.data))
    .then((data) => { setAccounts(asList(data)); setEchec(false) }).catch(() => setEchec(true)).finally(() => setLoading(false))
  useEffect(() => { load() }, [])
  const create = async () => {
    if (!nom.trim()) { toast.error('Nom requis.'); return }
    try { await identityApi.serviceAccounts.create({ nom: nom.trim() }); setNom(''); load() }
    catch (e) { signaler404(e, 'Création impossible.') }
  }
  const remove = async (a) => {
    if (!await confirmDelete({
      title: `Supprimer le compte de service « ${a.nom} » ?`,
      description: 'Les intégrations qui l’utilisent cesseront de fonctionner.',
    })) return
    try { await identityApi.serviceAccounts.remove(a.id); load() }
    catch (e) { signaler404(e, 'Suppression impossible.') }
  }
  if (loading) return <Spinner />
  if (echec && accounts.length === 0) return <LectureEchouee quoi="Comptes de service" onRetry={() => { setLoading(true); load() }} />
  return (
    <Card>
      <CardHeader><CardTitle>Comptes de service</CardTitle></CardHeader>
      <CardContent className="space-y-2" data-testid="service-accounts">
        {accounts.length === 0 && <EmptyState title="Aucun compte de service" className="py-4" />}
        {accounts.map((a) => (
          <div key={a.id} className="flex items-center gap-2 rounded-md border px-3 py-2 text-sm">
            <ServerCog size={15} className="text-muted-foreground" />
            <span className="font-medium">{a.nom || a.name || `#${a.id}`}</span>
            <Button size="sm" variant="ghost" className="ml-auto"
              onClick={() => remove(a)} aria-label="Supprimer le compte de service">
              <Trash2 size={14} />
            </Button>
          </div>
        ))}
        <div className="flex items-end gap-2 pt-1">
          <Input placeholder="Nom du compte de service" value={nom} aria-label="Nom du compte de service"
            onChange={(e) => setNom(e.target.value)} className="max-w-[260px]" />
          <Button onClick={create}><Plus size={16} /> Créer</Button>
        </div>
      </CardContent>
    </Card>
  )
}

// ── Bannière légale + seuil de verrouillage ──────────────────────────────────
function BanniereTab() {
  const [banner, setBanner] = useState('')
  const [lockout, setLockout] = useState('')
  const [dormant, setDormant] = useState('') // ACEL13 (D-ACEL-2) — 0 = jamais
  const [loading, setLoading] = useState(true)
  // AERR57 — lecture échouée : champs vides ⇒ enregistrer poserait un seuil 0
  // (verrouillage DÉSACTIVÉ) et effacerait la bannière. Rien ne part.
  const [lectureEchouee, setLectureEchouee] = useState(false)
  const lire = () => parametresApi.getProfile()
    .then((r) => {
      setBanner(r.data?.login_banner_text ?? '')
      setLockout(String(r.data?.lockout_max_attempts ?? ''))
      setDormant(String(r.data?.dormant_days ?? ''))
    })
    .catch(() => setLectureEchouee(true)).finally(() => setLoading(false))
  const charger = () => {
    setLoading(true)
    setLectureEchouee(false)
    lire()
  }
  useEffect(() => { lire() }, [])
  const save = async () => {
    if (lectureEchouee) return
    try {
      await parametresApi.updateProfile({
        login_banner_text: banner,
        lockout_max_attempts: Number(lockout) || 0,
        dormant_days: Number(dormant) || 0,
      })
      toast.success('Enregistré.')
    } catch (e) { signaler404(e, 'Enregistrement impossible.') }
  }
  if (loading) return <Spinner />
  return (
    <Card>
      <CardHeader><CardTitle>Bannière de connexion & verrouillage</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <div>
          <Label htmlFor="banner">Mention légale affichée à la connexion</Label>
          <Textarea id="banner" value={banner} rows={4}
            onChange={(e) => setBanner(e.target.value)}
            placeholder="Accès réservé au personnel autorisé…" />
          <p className="mt-1 text-xs text-muted-foreground">
            Vide = aucun bandeau (écran de connexion inchangé).
          </p>
        </div>
        <div className="max-w-[220px]">
          <Label htmlFor="lockout">Seuil de verrouillage (tentatives)</Label>
          <Input id="lockout" value={lockout} type="number"
            onChange={(e) => setLockout(e.target.value)} placeholder="0 = désactivé" />
        </div>
        <div className="max-w-[320px]">
          <Label htmlFor="dormant">Désactivation des comptes dormants (jours)</Label>
          <Input id="dormant" value={dormant} type="number" min="0"
            onChange={(e) => setDormant(e.target.value)} placeholder="0 = jamais" />
          <p className="mt-1 text-xs text-muted-foreground">
            0 = jamais : un compte sans connexion depuis ce nombre de jours est désactivé chaque matin.
          </p>
        </div>
        {lectureEchouee && (
          <div role="alert" className="flex items-center gap-3 text-sm text-destructive">
            Les réglages actuels n&apos;ont pas pu être lus : rien ne peut être enregistré.
            <Button variant="outline" size="sm" onClick={charger}>Réessayer</Button>
          </div>
        )}
        <Button onClick={save} disabled={lectureEchouee}>Enregistrer</Button>
      </CardContent>
    </Card>
  )
}

export default function SecuriteIdentitePage() {
  return (
    <div className="space-y-4 p-4">
      <div className="flex items-center gap-2">
        <Shield className="text-primary" aria-hidden="true" />
        <h1 className="text-lg font-semibold">Sécurité & Identité</h1>
      </div>
      <Tabs defaultValue="reseau">
        <TabsList className="flex-wrap">
          <TabsTrigger value="reseau"><Network size={14} /> Réseau</TabsTrigger>
          <TabsTrigger value="appareils"><Smartphone size={14} /> Appareils</TabsTrigger>
          <TabsTrigger value="posture"><Activity size={14} /> Posture</TabsTrigger>
          <TabsTrigger value="breakglass"><KeyRound size={14} /> Break-glass</TabsTrigger>
          <TabsTrigger value="comptes"><ServerCog size={14} /> Comptes de service</TabsTrigger>
          <TabsTrigger value="banniere"><FileText size={14} /> Bannière</TabsTrigger>
        </TabsList>
        <TabsContent value="reseau"><ReseauTab /></TabsContent>
        <TabsContent value="appareils"><AppareilsTab /></TabsContent>
        <TabsContent value="posture"><PostureTab /></TabsContent>
        <TabsContent value="breakglass"><BreakGlassTab /></TabsContent>
        <TabsContent value="comptes"><ServiceAccountsTab /></TabsContent>
        <TabsContent value="banniere"><BanniereTab /></TabsContent>
      </Tabs>
    </div>
  )
}
