// Vue LISTE des chantiers — moteur DataTable du système de design (J43).
// Le tri PAR DÉFAUT suit l'ordre d'entonnoir des statuts (jamais alphabétique) :
// la colonne « Statut » trie sur statusOrder() et la vue par défaut l'applique.
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Eye, GitBranch, UserCog } from 'lucide-react'
import {
  statusLabel,
  STATUS_COLORS,
  statusOrder,
  canMoveStatus,
  canonicalStatus,
  datePoseDe,
  equipeDe,
  INSTALLATION_STATUSES,
} from '../../../features/installations/statuses'
import { CadreTousLesChantiers, EtatCarte, MaterielCarte, TypePuissance, estSituee, niveauDe, NIVEAUX, sansEquipe } from './KanbanView'
import { escapeHtml } from '../../../components/MapView'
import {
  DataTable, StatusPill, Button, Badge,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from '../../../ui'
import { buildCopyTSVAction } from '../../../ui/datatable/BulkActionBar'
import { formatDate } from '../../../lib/format'
import importApi, { downloadXlsx } from '../../../api/importApi'
import OfflinePendingBadge from '../../../components/offline/OfflinePendingBadge'
import { useOfflinePending } from '../../../components/offline/useOfflinePending'
import { ItemsUtilisateurs } from '../../../ui/kanbanAffectation'

const MapView = lazy(() => import('../../../components/MapView'))

const NONE = '__none__'

// L10 — modale d'action groupée : choisir une valeur (statut ou installateur)
// appliquée à toutes les lignes sélectionnées. Chaque changement est journalisé
// côté serveur par updateInstallation. Pour le statut, seules les lignes dont le
// mouvement est autorisé (±1 pas sur l'entonnoir) sont modifiées ; les autres
// sont ignorées avec un décompte FR.
function BulkActionDialog({ kind, rows, users, onApply, onDone, onClose }) {
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState(null)

  const isStatut = kind === 'statut'
  const title = isStatut ? 'Changer le statut' : "Réassigner l'installateur"

  // Aperçu : combien de lignes seront effectivement modifiées (statut : gardes
  // d'adjacence ; installateur : toutes les lignes sélectionnées).
  const { applicables, dejaAuStatut } = useMemo(() => {
    if (!isStatut) return { applicables: rows.length, dejaAuStatut: 0 }
    if (!value) return { applicables: 0, dejaAuStatut: 0 }
    return {
      applicables: rows.filter((r) => canMoveStatus(r.statut, value)).length,
      dejaAuStatut: rows.filter((r) => canonicalStatus(r.statut) === value).length,
    }
  }, [isStatut, rows, value])
  const ignorees = isStatut && value ? rows.length - applicables - dejaAuStatut : 0

  // ACHT64 — chaque ligne est classée : modifiée, refusée (avec la raison du
  // serveur) ou inchangée ; UNE seule relecture de la liste en fin de lot.
  const apply = async () => {
    if (!value && isStatut) return
    setBusy(true)
    const bilan = { modifies: 0, refuses: [], inchanges: 0 }
    for (const r of rows) {
      try {
        if (isStatut) {
          if (!canMoveStatus(r.statut, value)) { bilan.inchanges += 1; continue }
          await onApply(r, { statut: value })
        } else {
          const tech = value === NONE ? null : value
          await onApply(r, { technicien_responsable: tech })
        }
        bilan.modifies += 1
      } catch (err) {
        bilan.refuses.push({
          id: r.id,
          ref: r.reference || ['Chantier sans référence', r.client_nom].filter(Boolean).join(' · '),
          raison: err?.message || 'Refusé par le serveur.',
        })
      }
    }
    onDone?.()
    setBusy(false)
    setResult(bilan)
  }

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose() }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {rows.length} chantier(s) sélectionné(s).
          </DialogDescription>
        </DialogHeader>

        {result == null ? (
          <div className="flex flex-col gap-3">
            {isStatut ? (
              <Select value={value} onValueChange={setValue}>
                <SelectTrigger aria-label="Nouveau statut"><SelectValue placeholder="Choisir un statut…" /></SelectTrigger>
                <SelectContent>
                  {INSTALLATION_STATUSES.map((k) => (
                    <SelectItem key={k} value={k}>{statusLabel(k)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <Select value={value} onValueChange={setValue}>
                <SelectTrigger aria-label="Installateur"><SelectValue placeholder="Choisir un installateur…" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>— Aucun —</SelectItem>
                  <ItemsUtilisateurs users={users} />
                </SelectContent>
              </Select>
            )}
            {isStatut && value && (
              <p className="text-xs text-muted-foreground">
                {applicables} seront modifiés
                {dejaAuStatut > 0 && `, ${dejaAuStatut} déjà à ce statut`}.
                {ignorees > 0 && (
                  <span className="text-warning-foreground">
                    {' '}{ignorees} ignoré(s) (saut d&apos;étape non autorisé).
                  </span>
                )}
              </p>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-2 text-sm text-foreground" data-testid="bulk-result">
            <p>
              {result.modifies} mis à jour
              {result.refuses.length > 0 && `, ${result.refuses.length} refusés`}
              {result.inchanges > 0 && `, ${result.inchanges} inchangés`}.
            </p>
            {result.refuses.length > 0 && (
              <ul className="flex flex-col gap-1 text-xs text-destructive">
                {result.refuses.map((x) => <li key={x.id}>{x.ref} : {x.raison}</li>)}
              </ul>
            )}
          </div>
        )}

        <DialogFooter>
          {result == null ? (
            <>
              <Button variant="ghost" onClick={onClose} disabled={busy}>Annuler</Button>
              <Button
                onClick={apply}
                loading={busy}
                disabled={(isStatut && (!value || applicables === 0)) || (!isStatut && !value)}
              >
                Appliquer
              </Button>
            </>
          ) : (
            <Button onClick={onClose}>Fermer</Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export default function ListView({
  items, onOpen, users, onChangeStatus, onReassign, nouveauxIds,
  onChangeStatusStrict, onReassignStrict, onBatchDone,
}) {
  // L10 — action groupée en cours ('statut' | 'technicien' | null) + lignes ciblées.
  const [bulk, setBulk] = useState(null) // { kind, rows, clear }
  const canBulk = typeof onChangeStatus === 'function'
  // ADRG99 — sans fonction de réaffectation (droit `technicien_assign`), pas d'action « Installateur ».
  const peutReaffecter = typeof (onReassignStrict ?? onReassign) === 'function'

  // NTMOB24 — modifications encore en file pour CE chantier (checklist cochée
  // hors réseau, etc.). Une seule lecture pour toute la liste, jamais un hook
  // par ligne ; l'outbox reste l'unique source (VX105).
  const enAttente = useOfflinePending('installations', { champ: 'chantier' })

  const columns = useMemo(
    () => [
      {
        id: 'reference',
        header: 'Référence',
        width: 160,
        cell: (value, row) => (
          <span className="flex items-center gap-1.5">
            <span className="font-semibold">{value ?? '—'}</span>
            {/* VX218 — badge « Nouveau » : chantier assigné depuis ma dernière visite. */}
            {nouveauxIds?.has(row.id) && <Badge tone="success">Nouveau</Badge>}
            {/* NTMOB24 — modifications posées hors-ligne, pas encore synchro. */}
            <OfflinePendingBadge n={enAttente.get(String(row.id)) || 0} />
          </span>
        ),
        exportValue: (row) => row.reference ?? '',
      },
      { id: 'client_nom', header: 'Client', width: 180, accessor: (r) => r.client_nom ?? '' },
      { id: 'site_ville', header: 'Ville', width: 140, accessor: (r) => r.site_ville ?? '' },
      {
        id: 'statut',
        header: 'Statut',
        width: 190,
        searchable: false,
        // Tri funnel-aware : on trie sur la position d'entonnoir, pas le libellé.
        accessor: (row) => statusOrder(row.statut),
        cell: (value, row) => (
          <span className="flex flex-wrap items-center gap-1.5">
            <StatusPill status={row.statut} label={statusLabel(row.statut)} />
            {row.annule && <StatusPill tone="danger" label="Annulé" />}
            {/* ACHT1301 — retard SERVI (mot + jours), jamais recalculé côté client. */}
            {row.retard?.en_retard === true && (
              <StatusPill tone="danger" label={Number.isInteger(row.retard.jours) && row.retard.jours > 0
                ? `En retard de ${row.retard.jours} jour${row.retard.jours > 1 ? 's' : ''}` : 'En retard'} />
            )}
          </span>
        ),
        exportValue: (row) => statusLabel(row.statut) + (row.annule ? ' (annulé)' : ''),
      },
      {
        id: 'type_installation',
        header: 'Type',
        width: 160,
        accessor: (r) => r.type_installation_display ?? '',
      },
      {
        id: 'technicien_nom',
        header: 'Équipe',
        width: 150,
        // Rejeu 2 N4 — l'équipe de pose servie (comme la fiche), jamais le compte qui a accepté le devis.
        accessor: (r) => equipeDe(r) ?? 'à choisir',
      },
      {
        id: 'date_pose_prevue',
        header: 'Pose prévue',
        width: 130,
        searchable: false,
        // Rejeu 2 R5 — la date de pose servie en lot (`date_de_pose`), la même que la fiche et le planning.
        accessor: (r) => datePoseDe(r) ?? '',
        cell: (value) => formatDate(value),
        exportValue: (row) => formatDate(datePoseDe(row)),
      },
    ],
    [nouveauxIds, enAttente],
  )

  const rowActions = (row) => [
    { id: 'view', label: 'Voir', icon: Eye, onClick: () => onOpen?.(row) },
  ]

  // Vue par défaut : tri par statut dans l'ordre de l'entonnoir.
  const savedViews = [
    { id: 'funnel', label: 'Entonnoir', sorting: [{ id: 'statut', desc: false }], columnFilters: {}, query: '' },
  ]

  // Export Excel serveur (comportement identique à l'ancienne barre d'outils).
  const handleExport = (rows) => {
    importApi
      .exportList('chantiers', rows.map((r) => r.id))
      .then((r) => downloadXlsx(r.data, 'chantiers.xlsx'))
      .catch(() => {})
  }

  // L10 — actions groupées : changement de statut + réassignation en lot.
  const bulkActions = canBulk
    ? (rows, _keys, clear) => {
      // ACHT1426 — seules les lignes dont le serveur sert `peut_modifier` (≠ faux)
      // entrent dans un changement de statut ou de technicien.
      const modifiables = rows.filter((r) => r.peut_modifier !== false)
      return [
        // VX246(c) — « Copier » la sélection en TSV (colle en colonnes dans Excel).
        buildCopyTSVAction({ rows, filteredRows: rows, columns }),
        ...(modifiables.length ? [{
          id: 'statut',
          label: 'Changer le statut',
          icon: GitBranch,
          onClick: () => setBulk({ kind: 'statut', rows: modifiables, clear }),
        }] : []),
        ...(peutReaffecter && modifiables.length ? [{
          id: 'technicien',
          label: "Réassigner l'installateur",
          icon: UserCog,
          onClick: () => setBulk({ kind: 'technicien', rows: modifiables, clear }),
        }] : []),
      ]
    }
    : undefined

  // ACHT64 — variantes strictes (rejettent avec la raison) quand fournies.
  const applyBulk = (row, data) =>
    'statut' in data
      ? (onChangeStatusStrict ?? onChangeStatus)(row, data.statut)
      : (onReassignStrict ?? onReassign)(row, data.technicien_responsable)

  const closeBulk = () => {
    bulk?.clear?.()
    setBulk(null)
  }

  return (
    <>
      <DataTable
        data={items ?? []}
        columns={columns}
        getRowId={(row) => row.id}
        searchable={false}
        savedViews={savedViews}
        selectable={canBulk}
        bulkActions={bulkActions}
        rowActions={rowActions}
        onRowClick={(row) => onOpen?.(row)}
        onExport={handleExport}
        exportName="chantiers"
        codeExport="installation_export"
        pageSize={25}
        emptyTitle="Aucun chantier"
        emptyDescription="Aucun chantier ne correspond aux filtres."
        aria-label="Liste des chantiers"
      />
      {bulk && (
        <BulkActionDialog
          kind={bulk.kind}
          rows={bulk.rows}
          users={users}
          onApply={applyBulk}
          onDone={onBatchDone}
          onClose={closeBulk}
        />
      )}
    </>
  )
}

// ACHT1400 — vue « Liste » de la maquette : mêmes en-tête, filtres et pied que
// « Par étape », une ligne par chantier en ordre d'étape. Clés SERVIES seulement
// (`GET chantiers/`) ; absente ⇒ « à renseigner » ou omise. Le tableau ci-dessus
// (export, actions groupées) reste la vue « Tableau ».
const ENTETES = ['Client', 'Type et puissance', 'Étape', 'État', 'Pose', 'Matériel', 'Équipe']
const jourDePose = (iso) => {
  const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('fr-FR', {
    weekday: 'short', day: 'numeric', month: 'short', ...(y === new Date().getFullYear() ? {} : { year: 'numeric' }),
  })
}

function LigneChantier({ inst, onOpen, nouveau }) {
  const pose = datePoseDe(inst)
  return (
    <button type="button" className="cte-ligne" onClick={() => onOpen?.(inst)}>
      <span className="cte-ligne-client">
        <span className="cte-nom">{inst.client_nom || 'Client à renseigner'}</span>
        <span className="cte-ville">{inst.ville || inst.site_ville || 'Ville à renseigner'}</span>
        <span className="sr-only">{inst.reference}</span>
        {nouveau && <Badge tone="success">Nouveau</Badge>}
      </span>
      <span><TypePuissance inst={inst} /></span>
      <span>{statusLabel(canonicalStatus(inst.statut))}</span>
      <span><EtatCarte inst={inst} sansDate={pose} /></span>
      <span>{pose ? <><span className="cte-cle">Pose </span>{jourDePose(pose)}</> : 'Pose à fixer'}</span>
      <MaterielCarte inst={inst} />
      <span>{equipeDe(inst) || sansEquipe(inst)}</span>
    </button>
  )
}

export function ListeChantiers({ items, synthese, onOpen, mine, onMine, onTous, onVue, restreint, attente, aucun, filtre, onFiltre, nouveauxIds }) {
  return (
    <CadreTousLesChantiers vue="liste" attente={attente} aucun={aucun} items={items} synthese={synthese} mine={mine} onMine={onMine}
      onTous={onTous} onVue={onVue} restreint={restreint} filtre={filtre} onFiltre={onFiltre}>
      {({ colonnes, actif }) => {
        const lignes = INSTALLATION_STATUSES.flatMap((s) => colonnes[s])
        return (
          <div className="cte-liste">
            {lignes.length > 0 && (
              <div className="cte-ligne-tete" aria-hidden="true">{ENTETES.map((t) => <span key={t}>{t}</span>)}</div>
            )}
            {lignes.map((inst) => <LigneChantier key={inst.id} inst={inst} onOpen={onOpen} nouveau={nouveauxIds?.has(inst.id)} />)}
            {lignes.length === 0 && !actif && <p className="cte-vide">Aucun chantier à afficher dans cette liste.</p>}
          </div>
        )
      }}
    </CadreTousLesChantiers>
  )
}

// ACHT1400 écart 2 — vue « Carte » : un marqueur par position SERVIE (jamais une
// position devinée depuis la ville). `colonnes` = chantiers retenus par un filtre
// actif, null sinon. Marqueurs et clic restent stables d'un rendu à l'autre :
// MapView redessine et recadre à chaque prop neuve.
// Verdict 1 (E13) — l'épingle porte la couleur de l'état (à régler, à surveiller, tout va
// bien), comme la carte et la ligne ; le mot est aussi dans le libellé, jamais la couleur seule.
const COULEURS_NIVEAU = { a_regler: 'var(--ch-refus)', a_surveiller: 'var(--ch-or)', tout_va_bien: 'var(--ch-ok)' }

function PlanChantiers({ positions, colonnes, items, onOpen }) {
  const retenues = useMemo(() => {
    const ids = colonnes && new Set(Object.values(colonnes).flat().map((it) => it.id))
    return (positions ?? []).filter((p) => !ids || ids.has(p.installation_id))
  }, [positions, colonnes])
  const niveaux = useMemo(() => new Map((items ?? []).map((it) => [it.id, niveauDe(it)])), [items])
  const marqueurs = useMemo(() => retenues.filter(estSituee).map((p) => {
    const etape = canonicalStatus(p.statut)
    const niveau = niveaux.get(p.installation_id)
    return {
      id: p.installation_id, lat: p.latitude, lng: p.longitude,
      label: [p.client || 'Client à renseigner', NIVEAUX[niveau]].filter(Boolean).join(' · '),
      color: COULEURS_NIVEAU[niveau] ?? STATUS_COLORS[etape],
      popupHtml: `<br>${escapeHtml(p.ville || 'Ville à renseigner')}<br>${escapeHtml(statusLabel(etape))}`,
    }
  }), [retenues, niveaux])
  const courant = useRef({ items, onOpen })
  useEffect(() => { courant.current = { items, onOpen } })
  const ouvrir = useCallback((m) => {
    const inst = (courant.current.items ?? []).find((it) => it.id === m.id)
    if (inst) courant.current.onOpen?.(inst)
  }, [])
  const sans = retenues.length - marqueurs.length
  return (
    <div className="cte-plan">
      <Suspense fallback={<p className="cte-vide" role="status">Chargement de la carte…</p>}>
        <MapView markers={marqueurs} onMarkerClick={ouvrir} fitToMarkers />
      </Suspense>
      {sans > 0 && (
        <p className="cte-vide">{`${sans} chantier${sans > 1 ? 's' : ''} sans position : renseignez la position du site dans la fiche.`}</p>
      )}
    </div>
  )
}

export function CarteChantiers({ items, synthese, onOpen, mine, onMine, onTous, onVue, restreint, attente, aucun, filtre, onFiltre }) {
  return (
    <CadreTousLesChantiers vue="carte" attente={attente} aucun={aucun} items={items} synthese={synthese} mine={mine} onMine={onMine}
      onTous={onTous} onVue={onVue} restreint={restreint} filtre={filtre} onFiltre={onFiltre}>
      {({ colonnes, actif }) => (
        <PlanChantiers positions={synthese?.positions} items={items} onOpen={onOpen}
          colonnes={actif ? colonnes : null} />
      )}
    </CadreTousLesChantiers>
  )
}
