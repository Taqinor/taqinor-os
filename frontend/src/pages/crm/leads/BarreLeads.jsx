/* La barre du haut de la page des leads, sa rangée de facettes et la barre de masse flottante. */
// VX45 — ⚡/🔀 (emoji fonctionnels, rendu variable selon l'OS) remplacés par
// Zap/GitMerge (GitMerge = même icône que la section « Doublons » de
// LeadForm.jsx, features/crm/stages : un seul vocabulaire visuel).
import { Upload, Download, MoreHorizontal, Zap, GitMerge, Move } from 'lucide-react'
import { EMPTY_FILTERS } from '../../../features/crm/stages'
import {
  Button, DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator,
} from '../../../ui'
// LB47 — le menu ⋯ porte le changement de vue sur mobile (une seule ligne
// de chrome) : même liste VIEWS que le sélecteur desktop, jamais une 2e.
import ViewSwitcher, { VIEWS } from './ViewSwitcher'
// LB50 — le titre EST le sélecteur de vues (blueprint cockpit) ; la barre
// SavedViewsBar reste le composant des AUTRES écrans (ClientList).
import LeadViewPicker from './LeadViewPicker'
import QuickFilterChips from './QuickFilterChips'
import PipelineTotal from './PipelineTotal'
import FilterBar from './FilterBar'
import FacetteFiltre from './FacetteFiltre'
import BulkActionBar from './BulkActionBar'

export default function BarreLeads({
  activeViewName, error, filtered, savedViews, applySavedView, saveCurrentView, moveSavedView,
  deleteSavedView, buildShareUrl, verifierVues, erreurVues, filters, setFilters, leads, isMobile,
  voletFiltres, kpiPool, currentUser, menuPlus, setMenuPlus, doublonsCount, setShowExpressModal,
  setShowDoublons, setShowImport, canExport, exportFiltered, view, setView, dragModeOffert,
  dragMode, setDragMode, openNew, facets,
}) {
  return (
    <>
      {/* LB43 (retour fondateur) — UNE ligne de contrôle façon Odoo (anatomie
          vérifiée à la source : boutons d'action → titre → recherche+facettes
          → navigation) : titre+compteur, la barre recherche/facettes/Filtres
          (FilterBar) au centre, et à droite ⋯ (Express/Doublons/Importer/
          Exporter/Enregistrer la vue — tout ce qui est basse fréquence),
          + Nouveau, et le sélecteur de vues. Plus jamais 3 rangées de chrome. */}
      {/* LB46 (fondateur) — TOUT le cockpit en UNE ligne large : titre →
          recherche+facettes+Filtres → KPI en chips compactes → chips de vues
          enregistrées → ⋯ / Nouveau / sélecteur. Sous ~1450px la ligne se
          replie en 2 lignes MINCES ; au téléphone (LB47) il ne reste que
          [titre|🔍|Filtres|⋯] — KPI et chips vivent dans le panneau Filtres,
          les vues et le changement de vue dans ⋯, la création dans le FAB. */}
      <div className="page-header lp-header lp-controlbar">
        <LeadViewPicker
          activeName={activeViewName}
          count={error ? null : filtered.length}
          savedViews={savedViews}
          onApply={applySavedView}
          onSave={saveCurrentView}
          onMove={moveSavedView}
          onDelete={deleteSavedView}
          buildShareUrl={buildShareUrl}
          onOpenChange={verifierVues}
          erreurLecture={erreurVues}
        />
        <FilterBar
          filters={filters}
          setFilters={setFilters}
          leads={leads}
          mobile={isMobile}
          volet={voletFiltres}
          panelTop={isMobile && !error ? (
            <>
              <QuickFilterChips
                leads={kpiPool}
                filters={filters}
                setFilters={setFilters}
                myUsername={currentUser?.username}
              />
              <PipelineTotal leads={kpiPool} filters={filters} myUsername={currentUser?.username} />
            </>
          ) : null}
        />
        {/* LB51 — chips-filtres comptées (fusion tuiles KPI + chips
            fréquentes ; critique Fable LB #3 : pool kpiPool, jamais leads
            brut) + total Pipeline discret (masqué < 1600px). Sur mobile les
            deux rendent DANS le panneau Filtres (panelTop). */}
        {!isMobile && !error && (
          <QuickFilterChips
            leads={kpiPool}
            filters={filters}
            setFilters={setFilters}
            myUsername={currentUser?.username}
          />
        )}
        {!isMobile && !error && (
          <PipelineTotal leads={kpiPool} filters={filters} myUsername={currentUser?.username} />
        )}
        <div className="page-header-actions lp-header-actions">
          <DropdownMenu open={menuPlus} onOpenChange={setMenuPlus}>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" title="Plus d'actions" aria-label="Plus d'actions">
                <MoreHorizontal />
                {doublonsCount > 0 && (
                  <span className="count-badge" title="Groupes de doublons détectés">
                    {doublonsCount}
                  </span>
                )}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => setShowExpressModal(true)}>
                <Zap aria-hidden="true" /> Express
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setShowDoublons(true)}>
                <GitMerge aria-hidden="true" /> Doublons
                {doublonsCount > 0 && (
                  <span className="count-badge" title="Groupes de doublons détectés">
                    {doublonsCount}
                  </span>
                )}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setShowImport(true)}>
                <Upload /> Importer
              </DropdownMenuItem>
              {canExport && <DropdownMenuItem onSelect={exportFiltered}>
                <Download /> Exporter Excel
              </DropdownMenuItem>}
              {/* LB47 — au téléphone, ⋯ porte AUSSI le changement de vue
                  (items depuis la MÊME liste VIEWS que le sélecteur desktop)
                  et l'application des vues enregistrées du compte. */}
              {isMobile && (
                <>
                  <DropdownMenuSeparator />
                  {VIEWS.map((vw) => {
                    // Classe lint maison #23b : le rename de déstructuration
                    // (`icon: Icon`) n'est pas crédité par no-unused-vars.
                    const Icon = vw.icon
                    return (
                      <DropdownMenuItem
                        key={vw.value}
                        onSelect={() => setView(vw.value)}
                        aria-current={view === vw.value ? 'true' : undefined}
                      >
                        <Icon aria-hidden="true" /> {vw.label}{view === vw.value ? ' ✓' : ''}
                      </DropdownMenuItem>
                    )
                  })}
                  {/* (B1) — le drag tactile du board coûte un écouteur
                      `touchmove` non passif permanent : il s'allume à la
                      demande, et seulement là où il sert. */}
                  {dragModeOffert && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        onSelect={() => setDragMode((v) => !v)}
                        aria-current={dragMode ? 'true' : undefined}
                      >
                        <Move aria-hidden="true" /> Réorganiser par glisser{dragMode ? ' ✓' : ''}
                      </DropdownMenuItem>
                    </>
                  )}
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
          {/* LB47 — au téléphone la création vit dans le FAB (déjà à portée
              de pouce) : le bouton d'en-tête ne rend qu'au desktop. */}
          {!isMobile && <Button onClick={openNew}>+ Nouveau lead</Button>}
          {!isMobile && (
            <div className="lp-header-sep" role="separator" aria-orientation="vertical" />
          )}
          {!isMobile && <ViewSwitcher view={view} setView={setView} />}
        </div>
      </div>

      {/* LB52 — rangée facettes CONDITIONNELLE (Twenty ViewBarDetails /
          Linear) : hors DOM à 0 facette — le chrome au repos = UNE rangée. */}
      {!isMobile && facets.length > 0 && (
        <div className="lp-facet-row">
          {facets.map((f) => (
            <FacetteFiltre key={f.key} facette={f}
              onRetirer={() => setFilters((prev) => ({ ...prev, [f.key]: EMPTY_FILTERS[f.key] }))} />
          ))}
          <Button
            type="button"
            variant="link"
            size="sm"
            className="fb-clear"
            onClick={() => setFilters(EMPTY_FILTERS)}
          >
            Effacer les filtres
          </Button>
        </div>
      )}
    </>
  )
}

export function BarreMasse({
  visibleSelected, view, users, canDelete, hasArchivedSelected, bulkBusy, runBulk, exportSelection,
  clearSelection, messageTemplates, canReassign, canWrite, canExport,
}) {
  return (
    <>
      {/* LB25 — barre bulk FLOTTANTE (blueprint D5) : l'ancienne barre inline
          poussait le layout à chaque sélection (le board sautait de
          hauteur) ; MÊME composant BulkActionBar (toutes les actions +
          BulkDestructiveConfirm conservées), seul le conteneur change. */}
      {visibleSelected.size > 0 && (
        <div className="lp-bulk-float">
          <BulkActionBar
            count={visibleSelected.size}
            ids={['kanban', 'liste', 'prevision'].includes(view) ? visibleSelected : undefined}
            users={users}
            canDelete={canDelete}
            hasArchivedSelected={hasArchivedSelected}
            busy={bulkBusy}
            onAction={runBulk}
            onExport={exportSelection}
            onClear={clearSelection}
            messageTemplates={messageTemplates}
            canReassign={canReassign} canWrite={canWrite} canExport={canExport}
          />
        </div>
      )}
    </>
  )
}
