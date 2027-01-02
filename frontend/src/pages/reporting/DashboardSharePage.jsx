import { useEffect, useMemo, useState } from 'react'
import { Copy, Link2, Plus, Ban, Users } from 'lucide-react'
import coreApi from '../../api/coreApi'
import fetchAllPages, { lireToutesLesPages } from '../../utils/fetchAllPages'
import {
  Badge, Button, DataTable, EmptyState, StatusPill, Select, SelectTrigger, SelectValue,
  SelectContent, SelectItem,
} from '../../ui'
import { toast } from '../../ui/confirm'
import { ChargementPage } from '../../ui/ChargementPage'
import { TableauNu } from '../../ui/TableauDefilant'
import { PageHeader } from '../../ui/PageHeader'

/* ============================================================================
   XPLT10 — Partage de dashboard : lien public tokenisé (créer/révoquer).
   ----------------------------------------------------------------------------
   `core.PartageDashboard` — un lien PUBLIC lecture seule par dashboard, sans
   login (résolu depuis le seul jeton, `GET /core/dashboards-partages/public/
   <token>/`). Révoquer = kill-switch (`actif=False`), jamais de suppression
   physique tant que non explicitement demandée. Le mode TV (rotation plein
   écran) vit dans `DashboardsTvPage` (`/dashboards-tv`).

   PACT120 — DEUXIÈME MÉCANISME, sur le même écran : le partage INTERNE fin
   (`core.DashboardPartageInterne`) donne un accès NOMMÉ — un utilisateur ou un
   rôle — en lecture ou en édition, sans rendre le dashboard visible à toute la
   société (`Dashboard.partage`, inchangé) ni exposer un lien anonyme. Les deux
   cohabitent et ne se remplacent pas : l'un ouvre une URL publique sans login,
   l'autre nomme des destinataires internes. Le bloc ci-dessous est le second,
   qui n'avait aucune interface alors que la table, la vue et la règle de
   visibilité (`user_can_view_dashboard`) existaient déjà côté serveur.
   ========================================================================== */

function publicUrl(token) {
  return `${window.location.origin}/dashboards-partages/public/${token}`
}

// Rôles legacy servis par le serveur (`CustomUser.ROLE_CHOICES`) — le champ
// `role` du partage interne est ce texte-là, jamais une FK.
const ROLES_INTERNES = [
  ['admin', 'Administrateur'],
  ['responsable', 'Utilisateur Responsable'],
  ['normal', 'Utilisateur Normal'],
]
const LIBELLE_ROLE = Object.fromEntries(ROLES_INTERNES)

const NIVEAUX = [['lecture', 'Lecture'], ['edition', 'Édition']]
const LIBELLE_NIVEAU = Object.fromEntries(NIVEAUX)

function nomUtilisateur(membre) {
  const complet = `${membre.first_name || ''} ${membre.last_name || ''}`.trim()
  return complet || membre.username || membre.email || `#${membre.id}`
}

const PARTAGE_INTERNE_VIDE = {
  dashboard: '', cible: 'utilisateur', utilisateur: '', role: '',
  niveau: 'lecture',
}

export default function DashboardSharePage() {
  const [dashboards, setDashboards] = useState([])
  const [partages, setPartages] = useState([])
  const [loading, setLoading] = useState(true)
  const [selectedDashboard, setSelectedDashboard] = useState('')
  const [creating, setCreating] = useState(false)
  // PACT120 — second mécanisme (partage interne nommé), état séparé.
  const [internes, setInternes] = useState([])
  const [membres, setMembres] = useState([])
  const [formInterne, setFormInterne] = useState(PARTAGE_INTERNE_VIDE)
  const [partageInterneEnCours, setPartageInterneEnCours] = useState(false)

  const dashboardTitle = useMemo(() => {
    const map = new Map(dashboards.map((d) => [d.id, d]))
    return (id) => map.get(id)?.titre || `Tableau de bord #${id}`
  }, [dashboards])

  const nomMembre = useMemo(() => {
    const map = new Map(membres.map((m) => [m.id, nomUtilisateur(m)]))
    return (id) => map.get(id) || `#${id}`
  }, [membres])

  // AERR130 — relecture en échec : liens et partages restent, avis + Réessayer.
  const [liensEnEchec, setLiensEnEchec] = useState(false)
  const [internesEnEchec, setInternesEnEchec] = useState(false)
  // « Réessayer » relance les lectures du bloc (pas seulement la liste).
  const [essaiLiens, setEssaiLiens] = useState(0)
  const [essaiInternes, setEssaiInternes] = useState(0)
  const [internesLus, setInternesLus] = useState(false)
  const reload = () => fetchAllPages((page, { page_size: pageSize } = {}) =>
    coreApi.dashboardsPartages.list({ page, page_size: pageSize }).then((r) => r.data))
    .then((rows) => { setPartages(Array.isArray(rows) ? rows : (rows?.results ?? [])); setLiensEnEchec(false) })
    .catch(() => setLiensEnEchec(true))

  useEffect(() => {
    let active = true
    // ENF15 — les liens de partage lisent TOUTES les pages ; la liste des dashboards
    // est non paginée côté serveur (DashboardViewSet.pagination_class = None).
    Promise.all([
      coreApi.dashboards.list(),
      lireToutesLesPages((q) => coreApi.dashboardsPartages.list(q)),
    ])
      .then(([d, p]) => {
        if (!active) return
        setDashboards(d.data?.results ?? d.data ?? [])
        setPartages(p)
        setLiensEnEchec(false)
      })
      .catch(() => { if (active) setLiensEnEchec(true) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [essaiLiens])

  const creerLien = () => {
    if (!selectedDashboard) return
    setCreating(true)
    coreApi.dashboardsPartages.create(selectedDashboard)
      .then(() => {
        toast.success('Lien de partage créé.')
        setSelectedDashboard('')
        reload()
      })
      .catch((err) => toast.error(err?.response?.data?.detail || 'Création du lien impossible.'))
      .finally(() => setCreating(false))
  }

  const revoquer = (partage) => {
    coreApi.dashboardsPartages.revoke(partage.id)
      .then(() => { toast.success('Lien révoqué.'); reload() })
      .catch(() => toast.error('Révocation impossible.'))
  }

  const reloadInternes = () => fetchAllPages((page, { page_size: pageSize } = {}) =>
    coreApi.dashboardsPartagesInternes.list({ page, page_size: pageSize }).then((r) => r.data))
    .then((rows) => { setInternes(Array.isArray(rows) ? rows : (rows?.results ?? [])); setInternesEnEchec(false) })
    .catch(() => setInternesEnEchec(true))

  useEffect(() => {
    let active = true
    Promise.all([
      lireToutesLesPages((q) => coreApi.dashboardsPartagesInternes.list(q)),
      lireToutesLesPages((q) => coreApi.utilisateurs.list(q)),
    ])
      .then(([i, u]) => {
        if (!active) return
        setInternes(i)
        setMembres(u)
        setInternesEnEchec(false)
      })
      .catch(() => { if (active) setInternesEnEchec(true) })
      .finally(() => { if (active) setInternesLus(true) })
    return () => { active = false }
  }, [essaiInternes])

  const partagerEnInterne = (event) => {
    event.preventDefault()
    const { dashboard, cible, utilisateur, role, niveau } = formInterne
    if (!dashboard || (cible === 'utilisateur' ? !utilisateur : !role)) return
    setPartageInterneEnCours(true)
    // Une seule cible par partage : le serveur contraint l'unicité
    // (dashboard, utilisateur) et (dashboard, rôle) séparément.
    const payload = cible === 'utilisateur'
      ? { dashboard, utilisateur, niveau }
      : { dashboard, role, niveau }
    coreApi.dashboardsPartagesInternes.create(payload)
      .then(() => {
        toast.success('Partage interne ajouté.')
        setFormInterne({ ...PARTAGE_INTERNE_VIDE, dashboard })
        reloadInternes()
      })
      .catch((err) => toast.error(
        err?.response?.data?.detail || 'Partage interne impossible.'))
      .finally(() => setPartageInterneEnCours(false))
  }

  const retirerPartageInterne = (partage) => {
    coreApi.dashboardsPartagesInternes.remove(partage.id)
      .then(() => {
        toast.success('Partage interne retiré.')
        setInternes((l) => l.filter((p) => p.id !== partage.id))
        reloadInternes()
      })
      .catch(() => toast.error('Retrait impossible.'))
  }

  const copier = async (token) => {
    try {
      await navigator.clipboard.writeText(publicUrl(token))
      toast.success('Lien copié.')
    } catch {
      toast.error('Copie impossible — copiez le lien manuellement.')
    }
  }

  const columns = [
    {
      id: 'dashboard', header: 'Tableau de bord',
      accessor: (r) => dashboardTitle(r.dashboard),
    },
    {
      id: 'lien', header: 'Lien public',
      accessor: (r) => publicUrl(r.token),
      cell: (v, r) => (
        <div className="flex items-center gap-2">
          <code className="truncate text-xs text-muted-foreground">{publicUrl(r.token)}</code>
          <Button size="sm" variant="ghost" onClick={() => copier(r.token)}>
            <Copy /> Copier
          </Button>
        </div>
      ),
    },
    {
      id: 'statut', header: 'Statut', width: 120,
      accessor: (r) => (r.actif ? 'Actif' : 'Révoqué'),
      cell: (v, r) => (
        <StatusPill tone={r.actif ? 'success' : 'neutral'} label={r.actif ? 'Actif' : 'Révoqué'} />
      ),
    },
    {
      id: 'actions', header: '', width: 120, align: 'right',
      accessor: () => '',
      cell: (v, r) => (
        r.actif ? (
          <Button size="sm" variant="ghost" onClick={() => revoquer(r)} data-testid={`revoke-partage-${r.id}`}>
            <Ban /> Révoquer
          </Button>
        ) : null
      ),
    },
  ]

  return (
    <div className="page">
      <PageHeader
        title="Partage de tableaux de bord"
        subtitle="Liens publics en lecture seule, ouverts sans connexion et révocables à tout moment."
      />

      <div className="mb-4 flex flex-wrap items-end gap-3">
        <div className="flex flex-col gap-1">
          <span className="text-xs font-medium text-muted-foreground">Tableau de bord</span>
          <Select value={selectedDashboard} onValueChange={setSelectedDashboard}>
            <SelectTrigger className="w-64" aria-label="Choisir un tableau de bord"><SelectValue placeholder="Choisir un tableau de bord…" /></SelectTrigger>
            <SelectContent>
              {dashboards.map((d) => <SelectItem key={d.id} value={String(d.id)}>{d.titre}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <Button onClick={creerLien} disabled={!selectedDashboard || creating} loading={creating}>
          <Plus /> Créer un lien de partage
        </Button>
      </div>

      {liensEnEchec && (
        <p role="status" className="mb-3 text-sm text-muted-foreground">
          Liens pas à jour — le serveur n’a pas répondu.{' '}
          <Button size="sm" variant="outline" onClick={() => setEssaiLiens((n) => n + 1)}>Réessayer</Button>
        </p>
      )}
      {loading ? (
        <ChargementPage />
      ) : partages.length === 0 ? (!liensEnEchec && (
        <EmptyState
          icon={Link2}
          title="Aucun lien de partage"
          description="Créez un lien public pour partager un tableau de bord en lecture seule."
          className="my-6"
        />
      )) : (
        <DataTable
          data={partages}
          columns={columns}
          getRowId={(row) => row.id}
          searchable={false}
          pageSize={25}
          aria-label="Liens de partage de tableaux de bord"
        />
      )}

      <section className="mt-10" data-testid="partage-interne">
        <h2 className="text-lg font-semibold">Partage interne</h2>
        <p className="mb-4 text-sm text-muted-foreground">
          Donner l’accès à des personnes ou à des rôles précis, en lecture ou en
          édition — sans lien public et sans rendre le tableau de bord visible à toute
          la société.
        </p>

        <form
          onSubmit={partagerEnInterne}
          className="mb-4 flex flex-wrap items-end gap-3"
        >
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-muted-foreground" htmlFor="interne-dashboard">
              Tableau de bord à partager
            </label>
            <select
              id="interne-dashboard"
              className="h-9 rounded-md border border-border bg-background px-2 text-sm"
              value={formInterne.dashboard}
              onChange={(e) => setFormInterne({ ...formInterne, dashboard: e.target.value })}
            >
              <option value="">Choisir un tableau de bord…</option>
              {dashboards.map((d) => (
                <option key={d.id} value={String(d.id)}>{d.titre}</option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-muted-foreground" htmlFor="interne-cible">
              Partager à
            </label>
            <select
              id="interne-cible"
              className="h-9 rounded-md border border-border bg-background px-2 text-sm"
              value={formInterne.cible}
              onChange={(e) => setFormInterne({
                ...formInterne, cible: e.target.value, utilisateur: '', role: '',
              })}
            >
              <option value="utilisateur">Un utilisateur</option>
              <option value="role">Un rôle</option>
            </select>
          </div>

          {formInterne.cible === 'utilisateur' ? (
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-muted-foreground" htmlFor="interne-utilisateur">
                Utilisateur
              </label>
              <select
                id="interne-utilisateur"
                className="h-9 rounded-md border border-border bg-background px-2 text-sm"
                value={formInterne.utilisateur}
                onChange={(e) => setFormInterne({ ...formInterne, utilisateur: e.target.value })}
              >
                <option value="">Choisir un utilisateur…</option>
                {membres.map((m) => (
                  <option key={m.id} value={String(m.id)}>{nomUtilisateur(m)}</option>
                ))}
              </select>
            </div>
          ) : (
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-muted-foreground" htmlFor="interne-role">
                Rôle
              </label>
              <select
                id="interne-role"
                className="h-9 rounded-md border border-border bg-background px-2 text-sm"
                value={formInterne.role}
                onChange={(e) => setFormInterne({ ...formInterne, role: e.target.value })}
              >
                <option value="">Choisir un rôle…</option>
                {ROLES_INTERNES.map(([valeur, libelle]) => (
                  <option key={valeur} value={valeur}>{libelle}</option>
                ))}
              </select>
            </div>
          )}

          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-muted-foreground" htmlFor="interne-niveau">
              Niveau
            </label>
            <select
              id="interne-niveau"
              className="h-9 rounded-md border border-border bg-background px-2 text-sm"
              value={formInterne.niveau}
              onChange={(e) => setFormInterne({ ...formInterne, niveau: e.target.value })}
            >
              {NIVEAUX.map(([valeur, libelle]) => (
                <option key={valeur} value={valeur}>{libelle}</option>
              ))}
            </select>
          </div>

          <Button type="submit" disabled={partageInterneEnCours} loading={partageInterneEnCours}>
            <Plus /> Partager en interne
          </Button>
        </form>

        {internesEnEchec && (
          <p role="status" className="mb-3 text-sm text-muted-foreground">
            Partages internes pas à jour.{' '}
            <Button size="sm" variant="outline" onClick={() => setEssaiInternes((n) => n + 1)}>Réessayer</Button>
          </p>
        )}
        {!internesLus ? <ChargementPage /> : internes.length === 0 ? (!internesEnEchec && (
          <EmptyState
            icon={Users}
            title="Aucun partage interne"
            description="Personne n’a encore reçu d’accès nommé à un tableau de bord."
            className="my-6"
          />
        )) : (
          <TableauNu className="w-full text-sm" aria-label="Partages internes de tableaux de bord"
            tete={(
              <thead>
                <tr className="text-left text-xs text-muted-foreground">
                  <th className="py-2">Tableau de bord</th>
                  <th className="py-2">Destinataire</th>
                  <th className="py-2">Niveau</th>
                  <th className="py-2" />
                </tr>
              </thead>
            )}>
            {internes.map((p) => (
              <tr key={p.id} className="border-t" data-testid={`partage-interne-${p.id}`}>
                <td className="py-2">{dashboardTitle(p.dashboard)}</td>
                <td className="py-2">
                  {p.utilisateur
                    ? nomMembre(p.utilisateur)
                    : `Rôle : ${LIBELLE_ROLE[p.role] || p.role}`}
                </td>
                <td className="py-2">
                  <Badge tone={p.niveau === 'edition' ? 'warning' : 'neutral'}>
                    {LIBELLE_NIVEAU[p.niveau] || p.niveau}
                  </Badge>
                </td>
                <td className="py-2 text-right">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => retirerPartageInterne(p)}
                    data-testid={`retirer-partage-interne-${p.id}`}
                  >
                    <Ban /> Retirer
                  </Button>
                </td>
              </tr>
            ))}
          </TableauNu>
        )}
      </section>
    </div>
  )
}
