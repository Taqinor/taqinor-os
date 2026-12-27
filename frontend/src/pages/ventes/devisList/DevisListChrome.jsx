import {
  Download, Plus, FileText, Search, AlertTriangle, Printer, LayoutList, LayoutGrid,
} from 'lucide-react'
import {
  Button, StatusPill, Spinner,
  // APX12 — le langage UNIQUE des KPI d'argent.
  Stat,
  Input, Segmented,
} from '../../../ui/index.js'
import { BasculeAffichage } from '../ElementsListeVentes'
import { formatMAD } from '../../../lib/format.js'
import { downloadBlobInGesture } from '../../../utils/downloadBlob.js'
import ViewsManagerPopover from '../../../features/uxviews/ViewsManagerPopover'
import importApi from '../../../api/importApi.js'
// APX11 — l'en-tête UNIQUE de l'app (VX28) remplace l'idiome legacy.
// APX11 — identité Ventes : accent brass posé sur l'en-tête des écrans de flux.
import { STATUT_DEVIS_FILTRES } from '../../../features/ventes/devisStatuts.js'
import { STATUT_DISPLAY, DL_ECRAN } from './devisListConstants.js'
import EnteteVentes from '../../../features/ventes/EnteteVentes'

// SPL206 — en-tête de page de la liste des devis (titre + actions, synthèse
// KPI T6, T16, T15, filtres T5, barre de lot T7), déplacé VERBATIM de
// DevisList.jsx (move only). L'état (statutFilter, query, showSuperseded,
// viewMode, selectedIds) RESTE dans DevisList.jsx et arrive en props NOMMÉES.

// Filtres segmentés (statut) : « Tous » + les 5 statuts visibles.
const STATUT_FILTERS = STATUT_DEVIS_FILTRES

export function DevisPageHeader({
  devis,
  // T4-X4-005 — le nombre de devis de la portée (servi par la synthèse) :
  // l'écran ne tient plus qu'une page de `devis`.
  nombreTotal,
  // T4-X9-015 — UN compte de devis à l'écran : `nombreTotal` (synthèse)
  // compte aussi les versions remplacées ; masquées, l'en-tête dit le nombre
  // de la pagination (les devis en jeu) et NOMME le reste.
  versionsRemplacees = 0,
  remplaceesVisibles = false,
  // Recherche, statut ou équipe posés : la pagination compte la page filtrée,
  // la synthèse toute la portée — l'en-tête le DIT au lieu d'un second compte.
  filtreActif = false,
  expiringSoon,
  loading,
  error,
  xlsxBusy,
  setXlsxBusy,
  openNew,
  peutExporter = true,
  peutCreer = true,
}) {
  const total = nombreTotal ?? devis.length
  const versions = `${versionsRemplacees} version${versionsRemplacees > 1 ? 's' : ''} remplacée${versionsRemplacees > 1 ? 's' : ''}`
  const compte = versionsRemplacees <= 0
    ? `${total} devis`
    : remplaceesVisibles
      ? `${total} devis dont ${versions}`
      : `${total - versionsRemplacees} devis · ${versions}`
  // A4-19 — le devis d'exemple est à l'écran sans entrer dans aucun compte : on le dit.
  const exemples = devis.filter(d => d.reference?.startsWith('EXEMPLE-')).length
  const nonComptes = exemples ? ` · ${exemples} devis d’exemple, non compté${exemples > 1 ? 's' : ''}` : ''
  const portee = `${filtreActif ? `${compte}, sur l’ensemble de vos devis` : compte}${nonComptes}`
  return (
    <EnteteVentes
      icon={FileText}
      title="Devis"
      subtitle={
        // Première page en cours de chargement : aucun compte connu — jamais « 0 devis ».
        loading && total === 0 && devis.length === 0
          ? 'Chargement des devis…'
          : expiringSoon.length > 0
          ? `${portee} · ${expiringSoon.length} à relancer (validité ≤ 7 jours)`
          : portee
      }
      actions={(
        <>
          {peutExporter && <Button size="sm" variant="outline" disabled={loading || !!error || xlsxBusy}
                  onClick={() => {
                    const pending = downloadBlobInGesture()
                    setXlsxBusy(true)
                    importApi.exportList('devis', devis.map(d => d.id))
                      .then(r => pending.deliver(r.data, 'devis.xlsx'))
                      .catch(() => {})
                      .finally(() => setXlsxBusy(false))
                  }}>
            {xlsxBusy ? <Spinner /> : <Download />} Exporter Excel
          </Button>}
          {/* VX80 — impression navigateur (feuille print.css : chrome masqué,
              noir-sur-blanc, table complète). Distinct des PDF WeasyPrint. */}
          <Button size="sm" variant="outline" onClick={() => window.print()}>
            <Printer /> Imprimer
          </Button>
          {peutCreer && <Button onClick={openNew}><Plus /> Nouveau devis</Button>}
        </>
      )}
    />
  )
}

export default function DevisListChrome({
  devis,
  nombreTotal,
  summary,
  syntheseChargement = false,
  totauxEnAttente = 0,
  batteryInsight,
  expiringSoon,
  statutFilter,
  setStatutFilter,
  query,
  setQuery,
  saveCurrentDevisView,
  applyDevisView,
  supersededCount,
  showSuperseded,
  setShowSuperseded,
  viewMode,
  setViewMode,
  selectedIds,
  setSelectedIds,
  openBatchPdfModal,
}) {
  // T4-X4-005 — une page vide (filtre sans résultat) garde la barre de filtres.
  const aDesDevis = (nombreTotal ?? devis.length) > 0
  return (
    <>
    {/* ── T6 — Résumé par statut (nombre + total TTC des devis chargés) ──
        APX12 — les 5 cartes étaient des `<div>` nus : elles passent au
        langage UNIQUE des KPI d'argent (`<Stat>`, chiffres `.num`
        tabulaires), comme le cockpit trésorerie et le rail du générateur. */}
    {aDesDevis && !summary && syntheseChargement && (
      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5" data-testid="devis-synthese-calcul">
        {Object.keys(STATUT_DISPLAY).map(key => (
          <Stat
            key={key}
            className="p-3 sm:p-3"
            label={<StatusPill status={key} label={STATUT_DISPLAY[key]} className="normal-case tracking-normal" />}
            value="…"
            hint="Calcul des totaux…"
          />
        ))}
      </div>
    )}
    {aDesDevis && summary && (
      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {Object.keys(STATUT_DISPLAY).map(key => (
          <Stat
            key={key}
            className="p-3 sm:p-3"
            label={(
              // `normal-case` : le libellé de Stat est en majuscules, la
              // pastille de statut garde sa casse d'origine (« Brouillon »).
              <StatusPill status={key} label={STATUT_DISPLAY[key]} className="normal-case tracking-normal" />
            )}
            value={summary[key]?.count ?? 0}
            hint={formatMAD(summary[key]?.total ?? 0)}
          />
        ))}
      </div>
    )}

    {/* Lot 42 (ACAL2085) — la lecture ne recalcule plus rien : les montants rangés sont servis
        tout de suite ; l'écran dit combien de devis attendent leur recalcul en tâche de fond. */}
    {aDesDevis && summary && totauxEnAttente > 0 && (
      <p className="mt-2 text-xs text-muted-foreground" data-testid="devis-synthese-en-attente">
        Totaux en cours de mise à jour : {totauxEnAttente} devis à recalculer. Les montants affichés
        se complètent d’eux-mêmes, rechargez la page dans quelques minutes.
      </p>
    )}

    {/* ── T16 — Répartition batterie sur les devis acceptés ── */}
    {(batteryInsight.avec > 0 || batteryInsight.sans > 0) && (
      <p className="mt-2 text-xs text-muted-foreground">
        Devis acceptés — option choisie :{' '}
        <span className="font-medium text-success">{batteryInsight.avec} avec batterie</span>
        {' · '}
        <span className="font-medium text-foreground">{batteryInsight.sans} sans batterie</span>
      </p>
    )}

    {/* ── T15 — Rappel : devis envoyés expirant dans ≤ 7 jours ── */}
    {expiringSoon.length > 0 && (
      <div className="mt-3 flex items-start gap-2 rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm text-warning">
        <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <div>
          <strong>{expiringSoon.length} devis expirant bientôt</strong> (validité ≤ 7 jours) :{' '}
          {expiringSoon.map(d => d.reference).join(', ')}.
        </div>
      </div>
    )}

    {/* ── T5 — Filtre statut + recherche (référence / client) ── */}
    {aDesDevis && (
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Segmented
          options={STATUT_FILTERS}
          value={statutFilter}
          onChange={setStatutFilter}
          size="sm"
        />
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input
            type="search"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Rechercher (référence ou client)…"
            className="pl-8 sm:w-64"
            aria-label="Rechercher un devis"
          />
        </div>
        <div className="flex items-center gap-1.5">
          <Button type="button" variant="link" size="sm" onClick={saveCurrentDevisView}>
            ⭐ Enregistrer cette vue
          </Button>
          <ViewsManagerPopover ecran={DL_ECRAN} onApply={applyDevisView} />
        </div>
        {/* U7 — bascule pour réafficher les révisions remplacées (masquées
            par défaut). N'apparaît que s'il y en a au moins une. */}
        {supersededCount > 0 && (
          <Button type="button" variant="link" size="sm"
                  onClick={() => setShowSuperseded(s => !s)}>
            {showSuperseded
              ? `Masquer les versions remplacées (${supersededCount})`
              : `Voir les versions remplacées (${supersededCount})`}
          </Button>
        )}
        {/* APX15(b) — bascule Liste/Board, parité exacte avec celle des
            factures (ZFAC9). Le board consomme `filteredDevis`, déjà en
            mémoire : aucune donnée nouvelle, aucun appel réseau. */}
        <BasculeAffichage viewMode={viewMode} setViewMode={setViewMode}
          autreMode="board" autreLabel="Board" />
      </div>
    )}

    {/* ── T7 — Barre d'action du lot sélectionné ── */}
    {selectedIds.length > 0 && (
      <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-primary/30 bg-primary/5 p-2 text-sm">
        <span className="font-medium">{selectedIds.length} devis sélectionné(s)</span>
        <Button size="sm" onClick={openBatchPdfModal}>
          <FileText /> Générer les PDF
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setSelectedIds([])}>
          Effacer la sélection
        </Button>
      </div>
    )}
    </>
  )
}
