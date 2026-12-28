/* La barre du haut de la page des leads, sa rangée de facettes et la barre de masse flottante. */
// VX45 — ⚡/🔀 (emoji fonctionnels, rendu variable selon l'OS) remplacés par
// Zap/GitMerge (GitMerge = même icône que la section « Doublons » de
// LeadForm.jsx, features/crm/stages : un seul vocabulaire visuel).
import { useState } from 'react'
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
import FilterBar, { TriLeads } from './FilterBar'
import FacetteFiltre from './FacetteFiltre'
import BulkActionBar from './BulkActionBar'

// « Mercredi 30 décembre » : la date du jour, écrite dans le bandeau.
function dateDuJour() {
  const texte = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
  return texte.charAt(0).toUpperCase() + texte.slice(1)
}

// Vues dont l'ordre suit le tri choisi : seules à porter un pied.
const VUES_TRIEES = ['liste', 'kanban', 'prevision']

/** Pied de la liste (bureau) : le tri, puis les réglages du tableau (`hoteRef`). */
export function PiedLeads({ view, filters, setFilters, hoteRef }) {
  if (!VUES_TRIEES.includes(view)) return null
  return (
    <div className="lp-pied">
      <span className="lp-pied-tri">
        Tri : <TriLeads filters={filters} setFilters={setFilters} />
      </span>
      <div className="lp-pied-liste" ref={hoteRef} />
    </div>
  )
}

export default function BarreLeads({
  activeViewName, error, filtered, savedViews, applySavedView, saveCurrentView, moveSavedView,
  deleteSavedView, buildShareUrl, verifierVues, erreurVues, filters, setFilters, leads, isMobile,
  voletFiltres, kpiPool, currentUser, menuPlus, setMenuPlus, doublonsCount, setShowExpressModal,
  setShowDoublons, setShowImport, canExport, exportFiltered, boardFullscreen, toggleBoardFullscreen,
  view, setView, dragModeOffert,
  dragMode, setDragMode, openNew, facets,
}) {
  // La recherche se pose dans le bandeau : FilterBar garde sa saisie différée.
  const [rechercheHote, setRechercheHote] = useState(null)

  const selecteurDeVues = (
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
  )

  const barreFiltres = (
    <FilterBar
      filters={filters}
      setFilters={setFilters}
      leads={leads}
      mobile={isMobile}
      volet={voletFiltres}
      sansTri={!isMobile}
      rechercheHote={isMobile ? undefined : rechercheHote}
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
  )

  const menuSecondaire = (
    <DropdownMenu open={menuPlus} onOpenChange={setMenuPlus}>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" title="Autres actions de la liste" aria-label="Autres actions de la liste">
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => setShowExpressModal(true)}>
          <Zap aria-hidden="true" /> Saisie express
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => setShowImport(true)}>
          <Upload aria-hidden="true" /> Importer
        </DropdownMenuItem>
        {canExport && <DropdownMenuItem onSelect={exportFiltered}>
          <Download aria-hidden="true" /> Exporter
        </DropdownMenuItem>}
        <DropdownMenuItem onSelect={() => setShowDoublons(true)}>
          <GitMerge aria-hidden="true" /> Chercher les doublons
          {doublonsCount > 0 && (
            <span className="count-badge">
              {doublonsCount} {doublonsCount > 1 ? 'groupes' : 'groupe'}
            </span>
          )}
        </DropdownMenuItem>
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
  )

  return (
    <>
      {isMobile ? (
        /* LB47 — au téléphone, une ligne [vues enregistrées|loupe|Filtres|⋯] :
           chips et total dans le panneau Filtres, les vues dans ⋯, la
           création dans le FAB. */
        <div className="page-header lp-header lp-controlbar">
          {selecteurDeVues}
          {barreFiltres}
          <div className="page-header-actions lp-header-actions">{menuSecondaire}</div>
        </div>
      ) : (
        <>
          {/* Au bureau, deux rangées : le bandeau (titre, date, recherche,
              ⋯, création), puis les vues et filtres de la liste. */}
          <div className="lp-bandeau">
            <h1 className="lp-bandeau-titre">Leads</h1>
            <span className="lp-bandeau-date">{dateDuJour()}</span>
            <div className="lp-bandeau-recherche" ref={setRechercheHote} />
            <div className="page-header-actions lp-header-actions">
              {menuSecondaire}
              <Button onClick={openNew}>+ Nouveau lead</Button>
            </div>
          </div>
          <div className="lp-controlbar lp-vues">
            {selecteurDeVues}
            {/* LB51 — chips-filtres comptées (pool kpiPool, jamais leads brut)
                et total Pipeline discret (masqué < 1600px). */}
            {!error && (
              <QuickFilterChips
                leads={kpiPool}
                filters={filters}
                setFilters={setFilters}
                myUsername={currentUser?.username}
              />
            )}
            {!error && (
              <PipelineTotal leads={kpiPool} filters={filters} myUsername={currentUser?.username} />
            )}
            {barreFiltres}
            <ViewSwitcher view={view} setView={setView}
          pleinEcran={{ actif: boardFullscreen, basculer: toggleBoardFullscreen }} />
          </div>
        </>
      )}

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
