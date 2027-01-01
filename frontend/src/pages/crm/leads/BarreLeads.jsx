/* La barre du haut de la page des leads, sa rangée de facettes et la barre de masse flottante. */
// VX45 — ⚡/🔀 (emoji fonctionnels, rendu variable selon l'OS) remplacés par
// Zap/GitMerge (GitMerge = même icône que la section « Doublons » de
// LeadForm.jsx, features/crm/stages : un seul vocabulaire visuel).
import { useMemo, useState } from 'react'
import { useSelector } from 'react-redux'
import { createPortal } from 'react-dom'
import { Upload, Download, MoreHorizontal, Zap, GitMerge, Move } from 'lucide-react'
import { EMPTY_FILTERS } from '../../../features/crm/stages'
import { formatNumber } from '../../../lib/format'
import {
  Button, DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, Spinner,
} from '../../../ui'
// LB47 — le menu ⋯ porte le changement de vue sur mobile (une seule ligne
// de chrome) : même liste VIEWS que le sélecteur desktop, jamais une 2e.
import ViewSwitcher, { VIEWS } from './ViewSwitcher'
// « Autres listes » porte les vues enregistrées ; la barre SavedViewsBar reste
// le composant des AUTRES écrans (ClientList).
import LeadViewPicker from './LeadViewPicker'
import QuickFilterChips, { RangeeVues } from './QuickFilterChips'
import {
  LISTES, compterVues, fichesMasquees, garderComptes, filtresDeListe, filtresDeVue, filtresEffaces, listeActive,
  rienAEffacer,
} from './vuesLeads'
import useVuesEnTrop from './useVuesEnTrop'
import useCompteursLeads from './useCompteursLeads'
import { dateDuJourMaroc } from '../../../lib/dateLocale'
import PipelineTotal from './PipelineTotal'
import FilterBar, { TriLeads } from './FilterBar'
import FacetteFiltre from './FacetteFiltre'
import BulkActionBar from './BulkActionBar'

// « Mercredi 30 décembre » : le jour du Maroc (celui des groupes d'urgence).
function dateDuJour() {
  const texte = dateDuJourMaroc().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
  return texte.charAt(0).toUpperCase() + texte.slice(1)
}

// Vues dont l'ordre suit le tri choisi : seules à porter un pied.
const VUES_TRIEES = ['liste', 'kanban', 'prevision']

/** L5F-165 — « N fiches masquées : … », « Tout montrer », et le retour. */
// Au téléphone (`court`), la mention se réduit au nombre et se pose à côté du
// premier titre du tableau (`hote`) : sans les raisons, faute de place.
function FichesMasquees({
  view, filters, setFilters, leads, myUsername, complet, court, hote, lienOwner, lienEquipe,
}) {
  // Les filtres d'avant et ceux de « Tout montrer » : le retour ne s'offre que
  // tant que rien d'autre n'a bougé.
  const [retour, setRetour] = useState(null)
  // La prévision n'est pas réduite à la vue d'urgence : sa mention non plus.
  // « En retard », « Plus tard »… : la mention est celle de « À traiter », leur somme.
  const enListe = filters.vue ? filtresDeVue(filters, 'a_traiter') : filters
  const appliques = view === 'prevision' ? { ...filters, vue: '' } : enListe
  const local = useMemo(
    () => fichesMasquees(leads, view === 'prevision' ? { ...filters, vue: '' } : filters, { myUsername, complet }),
    [leads, filters, view, myUsername, complet],
  )
  // L5F-299 — le nombre servi l'emporte ; sans lui, celui de l'écran.
  const servi = useCompteursLeads({
    filters: appliques, actif: VUES_TRIEES.includes(view), leads, myUsername, lienOwner, lienEquipe,
  })
  const { tout } = local
  const { raisons } = servi ?? local
  // Sans la vue « À traiter » (adresse `?view=…`), le serveur ne sait pas ôter
  // les fiches à la fois perdues et opposées : la liste lue, l'écran compte les
  // actives lui-même et le serveur donne les archivées.
  const nombre = (servi ? servi.nombre : null) ?? local.nombre
    ?? (servi && local.actives != null ? local.actives + servi.archives : null)
  if (!VUES_TRIEES.includes(view)) return null
  const montre = retour != null && JSON.stringify(retour.tout) === JSON.stringify(filters)
  if (!montre && raisons.length === 0) return null
  const total = nombre == null
    ? 'Fiches masquées'
    : `${formatNumber(nombre)} ${nombre > 1 ? 'fiches masquées' : 'fiche masquée'}`
  const phrase = court ? `${total} ·` : `${total} : ${raisons.join(', ')}`
  const mention = (
    <div className="lp-masquees">
      <span title={montre ? undefined : phrase}>{montre ? 'Fiches masquées affichées' : phrase}</span>
      <Button
        type="button"
        variant="link"
        size="sm"
        onClick={() => {
          if (montre) { setFilters(retour.avant); setRetour(null); return }
          setRetour({ avant: filters, tout })
          setFilters(tout)
        }}
      >
        {montre ? 'Revenir à ma vue' : 'Tout montrer'}
      </Button>
    </div>
  )
  return hote ? createPortal(mention, hote) : mention
}

export { FichesMasquees }

/** Pied de la liste (bureau) : le tri, les fiches masquées, puis les réglages du
    tableau (`hoteRef`). */
export function PiedLeads({ view, filters, setFilters, hoteRef, masquees, colonne, onTri }) {
  if (!VUES_TRIEES.includes(view)) return null
  return (
    <div className="lp-pied">
      <span className="lp-pied-tri">
        Tri : <TriLeads filters={filters} setFilters={setFilters} colonne={colonne} onChoisir={onTri} />
      </span>
      {masquees}
      <div className="lp-pied-liste" ref={hoteRef} />
    </div>
  )
}

export default function BarreLeads({
  activeViewName, error, choisirFiltres, menuListes, listeComplete, lecture, savedViews, applySavedView, saveCurrentView, moveSavedView,
  deleteSavedView, buildShareUrl, verifierVues, erreurVues, filters, setFilters, leads, isMobile,
  voletFiltres, kpiPool, currentUser, menuPlus, setMenuPlus, doublonsCount, setShowExpressModal,
  setShowDoublons, setShowImport, canExport, exportFiltered, boardFullscreen, toggleBoardFullscreen,
  view, setView, dragModeOffert,
  dragMode, setDragMode, openNew, facets, selection,
}) {
  // La recherche se pose dans le bandeau : FilterBar garde sa saisie différée.
  const [rechercheHote, setRechercheHote] = useState(null)

  const exacts = useMemo(
    () => compterVues(kpiPool, filters, {
      myUsername: currentUser?.username, complet: !error && listeComplete,
    }),
    [kpiPool, filters, currentUser?.username, error, listeComplete],
  )
  const gestes = useSelector((s) => s.crm?.leadsGestes)
  const [memoire, setMemoire] = useState(null)
  const gardes = garderComptes(memoire, exacts, filters, { gestes, myUsername: currentUser?.username })
  if (gardes !== memoire) setMemoire(gardes)
  const comptes = error ? exacts : gardes.comptes
  // La liste arrive page après page : tant qu'elle n'est pas entière, l'en-tête
  // le dit, là où rien ne se touche et sans rien déplacer.
  const mentionLecture = lecture && (
    <span className="lp-lecture" role="status"><Spinner /><span>Lecture des leads en cours…</span></span>
  )
  const choisirVue = (cle) => choisirFiltres((f) => filtresDeVue(f, cle))
  const basculerMesLeads = () => setFilters((f) => ({ ...f, mesLeads: !f.mesLeads }))
  const rangee = (props) => (
    <RangeeVues
      filters={filters}
      comptes={comptes}
      onVue={choisirVue}
      onMesLeads={basculerMesLeads}
      {...props}
    />
  )

  // Faute de place, seul le bouton « Archivés » quitte la rangée : les vues,
  // « Plus tard » et « Mes leads » comprises, y restent (L5F-163).
  const { refBarre, enTrop } = useVuesEnTrop()

  const liste = listeActive(filters)
  const [menuOuvert, setMenuOuvert] = menuListes
  const autresListes = (
    <LeadViewPicker
      activeName={liste?.libelle ?? (activeViewName === 'Pipeline' ? null : activeViewName)}
      savedViews={savedViews}
      listes={LISTES.map((l) => ({ ...l, compte: comptes[l.cle], active: liste?.cle === l.cle }))}
      onListe={(cle) => choisirFiltres((f) => filtresDeListe(f, cle))}
      open={menuOuvert}
      onOpenChange={(ouvert) => { setMenuOuvert(ouvert); verifierVues(ouvert) }}
      onApply={applySavedView}
      onSave={saveCurrentView}
      onMove={moveSavedView}
      onDelete={deleteSavedView}
      buildShareUrl={buildShareUrl}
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
      archivesHors={enTrop.has('bouton_archives')}
      rechercheHote={isMobile ? undefined : rechercheHote}
      panelPlus={error ? null : (
        <QuickFilterChips
          leads={kpiPool}
          filters={filters}
          setFilters={setFilters}
          myUsername={currentUser?.username}
        />
      )}
      panelTop={(
        <>
          {/* Au téléphone, le même bouton porte les autres vues et listes. */}
          {isMobile && rangee({ cles: ['rien', 'plus'] })}
          {isMobile && autresListes}
        </>
      )}
    />
  )

  const menuSecondaire = (
    <DropdownMenu open={menuPlus} onOpenChange={setMenuPlus}>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline" title="Autres actions de la liste"
          // LB34 / WCAG 2.5.3 — le nombre affiché dans le bouton fait partie de son nom.
          aria-label={doublonsCount > 0
            ? `Autres actions de la liste — groupes de doublons détectés : ${doublonsCount}`
            : 'Autres actions de la liste'}
        >
          <MoreHorizontal />
          {doublonsCount > 0 && (
            <span className="count-badge" title="Groupes de doublons détectés">{doublonsCount}</span>
          )}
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
        /* Au téléphone : [Leads|⋯, puis recherche|Filtres], puis les trois vues les plus
           urgentes ; la création est dans le FAB. */
        <>
          <div className="page-header lp-header lp-controlbar">
            <h1 className="lp-bandeau-titre">Leads</h1>
            {mentionLecture}
            {barreFiltres}
            <div className="page-header-actions lp-header-actions">{menuSecondaire}</div>
          </div>
          <div className="lp-vues-tel" hidden={selection}>
            {rangee({ cles: ['a_traiter', 'retard', 'jour'], mesLeads: false })}
          </div>
        </>
      ) : (
        <>
          {/* Au bureau, deux rangées : le bandeau (titre, date, recherche,
              ⋯, création), puis les vues et filtres de la liste. */}
          <div className="lp-bandeau">
            <h1 className="lp-bandeau-titre">Leads</h1>
            <span className="lp-bandeau-date">
              <span>{dateDuJour()}</span>
              {mentionLecture}
            </span>
            <div className="lp-bandeau-recherche" ref={setRechercheHote} />
            <div className="page-header-actions lp-header-actions">
              {menuSecondaire}
              <Button onClick={openNew}>+ Nouveau lead</Button>
            </div>
          </div>
          <div className="lp-controlbar lp-vues" ref={refBarre} hidden={selection}>
            {rangee({})}
            {autresListes}
            {/* Total du pipeline, discret (masqué sous 1600px). */}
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
        <div className="lp-facet-row" hidden={selection}>
          {facets.map((f) => (
            <FacetteFiltre key={f.key} facette={f}
              onRetirer={() => setFilters((prev) => ({ ...prev, [f.key]: EMPTY_FILTERS[f.key] }))} />
          ))}
          {!rienAEffacer(filters) && (
            <Button
              type="button"
              variant="link"
              size="sm"
              className="fb-clear"
              onClick={() => setFilters(filtresEffaces)}
            >
              Effacer les filtres
            </Button>
          )}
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
      {/* La barre de sélection prend la place des filtres (BarreLeads les
          masque) : dans le flux, elle ne recouvre aucune ligne. */}
      {visibleSelected.size > 0 && (
        <div className="lp-selection">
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
