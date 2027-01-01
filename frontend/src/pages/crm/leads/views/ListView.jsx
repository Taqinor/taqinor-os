// Vue LISTE des leads CRM — table dense et triable, façon Odoo.
// Les étapes viennent EXCLUSIVEMENT de features/crm/stages (miroir de
// STAGES.py) : aucune liste d'étapes n'est déclarée ici.
import { Fragment, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { List } from 'lucide-react'
import { useSelector } from 'react-redux'
import { EmptyState } from '../../../../ui'
import { useIsAdmin } from '../../../../hooks/useHasPermission'
import {
  // LB20 — option « Par étape » : MÊME agrégation que le kanban (count +
  // totalDevis par étape) pour que les deux vues affichent toujours les
  // mêmes nombres.
  groupLeadsByStage,
  // Ordre fondateur 2026-09-01 — tri global partagé kanban/liste.
  LEAD_SORTERS,
} from '../../../../features/crm/stages'
import useCanaux from '../../../../features/crm/useCanaux'
import LeadInsightsDialog from '../LeadInsightsDialog'
// VX87 — nudge post-appel « Appel terminé — noter le résultat ? ».
import { useCallEndedNudge } from '../../../../features/crm/CallLogPopover'
import { allVisibleSelected } from '../../../../features/crm/bulk'
import { StatusPill, Segmented } from '../../../../ui'
import { formatMAD } from '../../../../lib/format'
import { ColumnManager } from '../../../../ui/datatable'
import { useIsMobile } from '../../../../ui/ResponsiveDialog'
import { ecrireStockage, retirerStockage } from '../../../../lib/stockageBestEffort.js'
import { LIST_COLUMNS, SORTERS } from './colonnesLeads'
import LignesUrgence from './LignesUrgence'
import { NombresExacts } from '../nombresExacts'
import { VideIncomplet } from './AvisListeIncomplete'
import { TRIS_PAR_URGENCE, avecLesCrees, sectionsUrgence, monterSections } from './sectionsUrgence'
import useGestesTableau from './useGestesTableau'
import useColonnesTableau from './useColonnesTableau'
import EnteteTableau from './EnteteTableau'
import RappelAppelTableau from './RappelAppelTableau'
import {
  lireListGroup, ecrireListGroup, lireGroupesReplies, ecrireGroupesReplies,
  LIST_SORT_KEY, LIST_RETOUR_KEY, REPERE_MS, lireSession, ligneVisible, lireTri,
} from './memoireTableau'
import { LigneLead } from './LigneLead'

// LB32 — dédup : hook CANONIQUE `useIsMobile` (ui/ResponsiveDialog, déjà
// adopté par LeadsPage.jsx/LeadWorkspace) au lieu d'une copie locale
// verbatim (identique à celles de FilterBar.jsx/ChartsView.jsx). Même
// breakpoint qu'avant (768px, passé en paramètre) — comportement inchangé.
const MOBILE_QUERY = '(max-width: 768px)'

/* APX9 — palier de RENDU de la liste (le pendant de RENDER_CAP=40 du kanban).
   Une ligne de tableau coûte bien moins qu'une carte, et la Liste EST la vue
   dense (APX5) : la faire cliquer tous les 40 leads irait contre sa raison
   d'être. 200 monte tout jusqu'à 200 leads — la très grande majorité des
   pipelines — et borne le pire cas. */
const LIST_RENDER_CAP = 200
const AUCUN = []

export default function ListView({
  leads, onOpenLead, onAutoQuote, onRefetch, users = [], onReassign,
  selected = new Set(), onToggleSelect, onToggleAll, onInlineSave, onMarkPerdu,
  // Ordre fondateur 2026-09-01 — tri global (pied de page) ; défaut : urgence.
  tri = 'urgence',
  // Compteur des tris choisis au pied : chacun retire la colonne triée ; la
  // page apprend en retour quelle colonne range le tableau.
  razTri = 0, onTriColonne,
  // Filtres de la page : avec le tri et le groupe, eux seuls remettent le plafond.
  filtres,
  // La fiche est ouverte par-dessus la liste : le repère attend sa fermeture.
  ficheOuverte = false,
  // Toutes les pages sont arrivées : un lead absent n'est plus attendu.
  listeComplete = true, piedHote, hoteMention,
  // Les leads créés depuis l'ouverture (identifiants), le dernier en queue.
  crees = AUCUN,
}) {
  const canDelete = useIsAdmin() // règle existante : destroy = admin
  const moi = useSelector((s) => s.auth?.user?.username)
  const isMobile = useIsMobile(MOBILE_QUERY)
  // LB18 — `.lv-wrap` est LE scrolleur deux axes (D1) : un listener de
  // scroll PASSIF (jamais de re-rendu React — classList directe sur le DOM)
  // bascule `.lv-scrolled-x` dès que le scroll horizontal démarre, pour
  // l'ombre de bord de la colonne nom épinglée (.lv-sticky-name, index.css).
  const wrapRef = useRef(null)
  useEffect(() => {
    const el = wrapRef.current
    if (!el) return
    const onScroll = () => {
      el.classList.toggle('lv-scrolled-x', el.scrollLeft > 0)
    }
    el.addEventListener('scroll', onScroll, { passive: true })
    onScroll()
    return () => el.removeEventListener('scroll', onScroll)
  }, [])
  // LB20 — hauteur RÉELLE du thead (mesurée, jamais devinée) : les rangées
  // de groupe (« Par étape ») restent collées SOUS le thead sticky, pas
  // dessus — `--lv-thead-h` posée sur .lv-wrap, consommée par .lv-group
  // (index.css). ResizeObserver (pas juste un effet au montage) : le thead
  // change de hauteur si le contenu de l'aide Score se déplie, etc.
  const theadRef = useRef(null)
  useEffect(() => {
    const theadEl = theadRef.current
    const wrapEl = wrapRef.current
    if (!theadEl || !wrapEl || typeof ResizeObserver === 'undefined') return
    const setH = () => wrapEl.style.setProperty('--lv-thead-h', `${theadEl.offsetHeight}px`)
    setH()
    const ro = new ResizeObserver(setH)
    ro.observe(theadEl)
    return () => ro.disconnect()
  }, [])
  // LB20 — « Plat / Par étape » : lu UNE FOIS au montage (localStorage),
  // toute bascule est aussitôt persistée.
  const [listGroup, setListGroup] = useState(lireListGroup)
  useEffect(() => { ecrireListGroup(listGroup) }, [listGroup])
  const [collapsedGroups, setCollapsedGroups] = useState(lireGroupesReplies)
  const toggleGroupCollapsed = useCallback((stageKey) => {
    setCollapsedGroups((prev) => {
      const next = new Set(prev)
      if (next.has(stageKey)) next.delete(stageKey)
      else next.add(stageKey)
      ecrireGroupesReplies(next)
      return next
    })
  }, [])
  const {
    columnState, dispatchColumns, visibleColumns, colonnesRendues,
  } = useColonnesTableau()
  // Par défaut : plus récents d'abord (date_creation desc), aucune colonne active.
  const [sort, setSort] = useState(lireTri)
  // Un tri choisi au pied ou une vue d'urgence reprend la main sur la colonne.
  const vueUrgence = filtres?.vue
  const [repere, setRepere] = useState({ razTri, vue: vueUrgence })
  if (repere.razTri !== razTri || repere.vue !== vueUrgence) {
    setRepere({ razTri, vue: vueUrgence })
    if (repere.razTri !== razTri || vueUrgence) setSort({ key: null, dir: 'asc' })
  }
  const enteteTriee = LIST_COLUMNS.find((c) => c.id === sort.key)?.header ?? null
  useEffect(() => {
    onTriColonne?.(enteteTriee)
    return () => onTriColonne?.(null)
  }, [enteteTriee, onTriColonne])
  // Noms des canaux réglés dans Paramètres (cellule et tri « Canal »).
  const { noms: canaux } = useCanaux()
  useEffect(() => { ecrireStockage('session', LIST_SORT_KEY, JSON.stringify(sort)) }, [sort])
  // Toute ouverture depuis la liste (fiche ou devis auto) note la ligne de départ.
  const noterDepart = (lead) => ecrireStockage('session', LIST_RETOUR_KEY, JSON.stringify(lead.id))
  const ouvrirDepuisLaListe = useCallback((lead) => {
    noterDepart(lead)
    onOpenLead?.(lead)
  }, [onOpenLead])
  const devisDepuisLaListe = useCallback((lead) => {
    noterDepart(lead)
    onAutoQuote?.(lead)
  }, [onAutoQuote])
  // WR9 — fiche « Parcours » (timeline multi-touch + correspondance client).
  const [insightsLead, setInsightsLead] = useState(null)

  // VX223 — « ✗ Perdu » en 2 clics depuis une ligne : (1) ouvrir la
  // mini-popover, (2) choisir un motif → confirmer, UNE seule requête PATCH
  // `perdu`+`motif_perte`. Une seule popover à la fois dans la table (comme le
  // nudge post-appel ci-dessous) — `perduTarget` porte le lead ciblé.
  // LB21(fold) — l'état « Marquer perdu » (cible/motif/busy/motifs lazy) vit
  // désormais DANS le composant partagé PerduPopover (LB15) : plus aucune
  // plomberie parent, chaque ligne reste memo-stable (props primitives).

  // VX87 — nudge post-appel : armé au tap tel: (mémorise QUEL lead a été
  // appelé, une table n'a qu'un seul nudge visible à la fois — comme un
  // vendeur ne passe qu'un appel à la fois), proposé au retour dans l'onglet.
  // EZ2 — au BUREAU, un tap `tel:` ne masque jamais l'onglet : le hook arme
  // désormais AUSSI un retour de focus fenêtre et une temporisation, le premier
  // déclencheur gagnant. Rien à câbler ici — le comportement mobile est
  // strictement inchangé.
  const { nudgeVisible, armCallNudge, dismissNudge } = useCallEndedNudge()
  const [nudgeLead, setNudgeLead] = useState(null)
  // LB6 — `armCallNudge` (renvoyé par useCallEndedNudge, features/crm/
  // CallLogPopover.jsx) est une closure FRAÎCHE à chaque rendu — un ref
  // toujours à jour (synchronisé en effet, JAMAIS écrit pendant le rendu)
  // laisse `armCallNudgeFor` rester stable (`[]`) sans modifier ce hook
  // partagé (hors périmètre de cette lane). L'effet s'exécute après le
  // commit, donc AVANT que l'utilisateur ne clique réellement sur tel:.
  const armCallNudgeRef = useRef(armCallNudge)
  useEffect(() => { armCallNudgeRef.current = armCallNudge })
  const armCallNudgeFor = useCallback((lead) => {
    setNudgeLead(lead)
    armCallNudgeRef.current()
  }, [])

  // EZ14 — archivage, restauration, suppression et édition en place annulables.
  const { busyId, inlineSaveAvecUndo, onArchive, onRestore, onDelete } =
    useGestesTableau({ onInlineSave, onRefetch })

  const onSort = (key, premierSens = 'asc') =>
    setSort((s) =>
      s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: premierSens },
    )

  const sorted = useMemo(() => {
    const arr = [...(leads ?? [])]
    if (!sort.key) {
      // Ordre fondateur 2026-09-01 : sans colonne active, la liste suit le
      // TRI global choisi dans FilterBar (défaut : dernier lead en haut) —
      // même comparateur que le kanban (LEAD_SORTERS), jamais deux règles.
      return arr.sort(LEAD_SORTERS[tri] ?? LEAD_SORTERS.recent)
    }
    const dir = sort.dir === 'desc' ? -1 : 1
    const cmp = SORTERS[sort.key]
    return arr.sort((a, b) => {
      // Relance : les dates vides restent TOUJOURS en fin de liste.
      if (sort.key === 'relance') {
        if (!a.relance_date && !b.relance_date) return 0
        if (!a.relance_date) return 1
        if (!b.relance_date) return -1
      }
      return dir * cmp(a, b, canaux)
    })
  }, [leads, sort, tri, canaux])

  // L5F-255 — sous le tri d'urgence, le tableau se range en groupes ; une
  // colonne triée, un autre tri ou « Par étape » retirent les titres.
  const parUrgence = !sort.key && listGroup !== 'stage' && TRIS_PAR_URGENCE.includes(tri)
  const sections = useMemo(
    () => (parUrgence ? sectionsUrgence(sorted) : null), [parUrgence, sorted],
  )
  // Les lignes dans l'ordre affiché.
  const ordonnes = useMemo(
    () => (sections ? sections.flatMap((s) => s.leads) : sorted), [sections, sorted],
  )

  /* APX9 — PLAFOND DE RENDU (même principe que le kanban, taille adaptée).
     -------------------------------------------------------------------------
     `fetchLeads` charge toutes les pages en mémoire et cette vue montait
     CHAQUE ligne. Le plafond ne touche que le RENDU : « Charger plus » découpe
     plus loin dans le tableau DÉJÀ chargé — zéro appel réseau, zéro dépendance.
     Palier de 200 (contre 40 pour le kanban) : une ligne de tableau coûte bien
     moins qu'une carte, et la Liste EST la vue dense — la faire cliquer tous
     les 40 leads irait contre sa raison d'être. */
  const [limiteRendu, setLimiteRendu] = useState(LIST_RENDER_CAP)
  // Un retour commence au montage ou à la fermeture de la fiche, et ne sert qu'une fois.
  const retourAttendu = useRef(true)
  const finirRetour = () => {
    retourAttendu.current = false
    retirerStockage('session', LIST_RETOUR_KEY)
  }
  const chargerPlus = () => {
    finirRetour()
    setLimiteRendu((n) => n + LIST_RENDER_CAP)
  }
  // « Voir les N autres » : le palier suivant d'une seule section.
  const [ajouts, setAjouts] = useState({})
  const voirPlus = (cle) => {
    finirRetour()
    setAjouts((a) => ({ ...a, [cle]: (a[cle] ?? 0) + LIST_RENDER_CAP }))
  }
  // Un changement de tri/filtre/groupe repart du premier palier (sinon on
  // garderait « 400 lignes montées » sur une liste qui n'en a plus que 12).
  // Un lead modifié (nouveau tableau `leads`) garde les lignes déjà montées.
  // Remise au 1er palier quand le tri/filtre/groupe change : reinitialisation
  // ponctuelle d'un plafond d'affichage, jamais une cascade (la valeur posee
  // est une constante, elle ne peut pas re-declencher l'effet).
  // eslint-disable-next-line react-hooks/set-state-in-effect -- remise du plafond d'affichage au 1er palier (constante, pas de cascade) (D-ENF22)
  useEffect(() => { setLimiteRendu(LIST_RENDER_CAP); setAjouts({}) }, [sort, tri, listGroup, filtres])
  const exact = useContext(NombresExacts)
  const rendus = useMemo(() => avecLesCrees(sorted, limiteRendu, crees), [sorted, limiteRendu, crees])
  const restants = sorted.length - rendus.length
  const montees = useMemo(
    () => (sections ? monterSections(sections, limiteRendu, ajouts, crees) : null),
    [sections, limiteRendu, ajouts, crees],
  )

  // Au retour (fiche fermée, ou liste remontée après une autre page), la ligne
  // de départ est montée si le palier l'exclut et repérée ; la page ne défile
  // que si elle ne se voit pas. Lead sorti de la liste, groupe replié, ou liste
  // changée entre-temps (filtre, tri, groupe, « Charger plus ») : le retour est
  // abandonné, il ne ferait que déplacer la page plus tard.
  const [repereId, setRepereId] = useState(null)
  // Un lead qu'on vient de créer est repéré de la même façon, où que le tri le range.
  const creeVu = useRef(crees.at(-1))
  useEffect(() => {
    const id = crees.at(-1)
    if (id === creeVu.current) return
    creeVu.current = id
    ecrireStockage('session', LIST_RETOUR_KEY, JSON.stringify(id))
    retourAttendu.current = true
  }, [crees])
  const affichage = JSON.stringify([sort, tri, listGroup, filtres])
  const affichageVu = useRef(affichage)
  useEffect(() => {
    if (affichageVu.current !== affichage) {
      affichageVu.current = affichage
      finirRetour()
    }
    if (ficheOuverte) retourAttendu.current = true
    if (ficheOuverte || !retourAttendu.current) return
    const id = lireSession(LIST_RETOUR_KEY)
    const ligne = wrapRef.current?.querySelector(`tr.lv-row[data-lead-id="${id}"]`)
    if (ligne) {
      finirRetour()
      if (!ligneVisible(ligne, wrapRef.current, theadRef.current)) ligne.scrollIntoView?.({ block: 'center' })
      setRepereId(id)
      return
    }
    const lead = sorted.find((l) => l.id === id)
    if (!lead) {
      if (id == null || listeComplete) finirRetour()
      return
    }
    const groupe = listGroup === 'stage' ? ordonnes.filter((l) => l.stage === lead.stage) : ordonnes
    const palier = Math.ceil((groupe.indexOf(lead) + 1) / LIST_RENDER_CAP) * LIST_RENDER_CAP
    // eslint-disable-next-line react-hooks/set-state-in-effect -- palier élargi une fois, au retour
    if (palier > limiteRendu) setLimiteRendu(palier)
    else finirRetour()
  }, [ficheOuverte, sorted, ordonnes, affichage, listGroup, limiteRendu, listeComplete])
  useEffect(() => {
    if (repereId == null) return undefined
    const t = setTimeout(() => setRepereId(null), REPERE_MS)
    return () => clearTimeout(t)
  }, [repereId])

  const emptyColSpan = (onToggleSelect ? 1 : 0) + visibleColumns.length

  // LB20 — mode « Par étape » : compteur + total MAD via groupLeadsByStage
  // (MÊME fonction que le kanban — les nombres ne divergent jamais entre
  // les deux vues), mais les LIGNES viennent d'un filtre sur `sorted` : le
  // tri actif de la liste s'applique DANS chaque groupe (groupLeadsByStage
  // re-trie par priorité/date en interne — bon pour ses propres `.leads`,
  // pas pour les nôtres).
  const groupedRows = useMemo(() => {
    if (listGroup !== 'stage') return null
    // APX9 — les COMPTEURS/TOTAUX de groupe restent ceux de `sorted` (totaux
    // RÉELS de l'étape) ; seules les LIGNES sont bornées par le plafond.
    return groupLeadsByStage(sorted).map((g) => {
      const duGroupe = sorted.filter((l) => l.stage === g.key)
      const montes = avecLesCrees(duGroupe, limiteRendu, crees)
      return { ...g, leads: montes, restants: duGroupe.length - montes.length }
    })
  }, [sorted, listGroup, limiteRendu, crees])

  // La sélection « tout » porte sur les lignes RENDUES : on ne coche jamais ce
  // qui n'est pas à l'écran, ni au-delà du palier ni dans un groupe replié.
  const visibleIds = (groupedRows
    ? groupedRows.filter((g) => !collapsedGroups.has(g.key)).flatMap((g) => g.leads)
    : montees?.flatMap((s) => s.rendus) ?? rendus
  ).map((l) => l.id)
  const allChecked = allVisibleSelected(selected, visibleIds)

  // LB20 — extrait pour être partagé entre le mode Plat (sorted.map) et le
  // mode Par étape (groupedRows[i].leads.map) : AUCUNE duplication du JSX
  // de ligne, `tr.lv-row` reste le même sélecteur dans les deux modes.
  const renderRow = (lead) => {
    // LB6/LB21 — toutes les props de la ligne sont des primitives ou des
    // callbacks stables : memo(LigneLead) bail out pour les lignes que rien ne
    // concerne (aucun état « ✗ Perdu » ne transite plus par ici, bug #4).
    return (
      <LigneLead
        key={lead.id}
        lead={lead}
        checked={selected.has(lead.id)}
        onToggleSelect={onToggleSelect}
        onOpenLead={ouvrirDepuisLaListe}
        repere={repereId === lead.id}
        armCallNudgeFor={armCallNudgeFor}
        onInlineSave={onInlineSave ? inlineSaveAvecUndo : undefined}
        users={users}
        moi={moi}
        onReassign={onReassign}
        onAutoQuote={devisDepuisLaListe}
        canDelete={canDelete}
        busy={busyId === lead.id}
        onRestore={onRestore}
        onArchive={onArchive}
        onDelete={onDelete}
        isMobile={isMobile}
        onOpenInsights={setInsightsLead}
        onMarkPerdu={onMarkPerdu}
        colonnes={colonnesRendues}
        canalLibelle={canaux[lead.canal]}
      />
    )
  }

  // Regroupement et choix de colonnes : au pied de la page (`piedHote`) au
  // bureau, sinon au-dessus du tableau, HORS du scrolleur .lv-wrap (LB19/LB20) ;
  // au téléphone, au bout de la liste.
  const outils = (
    <div className="lv-toolbar">
      {piedHote && <span>Grouper :</span>}
      <Segmented
        size="sm"
        aria-label="Regrouper la liste"
        options={[
          { value: 'plat', label: 'Plat' },
          { value: 'stage', label: 'Par étape' },
        ]}
        value={listGroup}
        onChange={setListGroup}
      />
      {/* Au téléphone, la ligne ne dépend que de « Actions » : les autres
          choix n'y changeraient rien, ils ne sont pas proposés. */}
      <ColumnManager
        columns={isMobile ? LIST_COLUMNS.filter((c) => c.hideable === false || c.id === 'actions') : LIST_COLUMNS}
        columnState={columnState}
        dispatch={dispatchColumns}
      />
    </div>
  )

  const enCartes = isMobile && Boolean(montees)
  const lignesUrgence = montees && (
    <LignesUrgence
      sections={montees}
      avecSelection={Boolean(onToggleSelect)}
      colonnes={visibleColumns.length}
      renderRow={renderRow}
      onVoirPlus={voirPlus}
      hoteMention={isMobile ? hoteMention : undefined}
      enCartes={enCartes}
    />
  )

  // La place libre va au nom tant qu'aucune colonne ajoutée ne la lui dispute
  // et que « Actions » est là.
  const avecActions = visibleColumns.some((c) => c.id === 'actions')
  const nomElastique = avecActions
    && !visibleColumns.some((c) => c.masqueeParDefaut)

  return (
    <div className="lv-view">
      {piedHote ? createPortal(outils, piedHote) : !isMobile && outils}
      <div className="lv-wrap" ref={wrapRef}>
        {/* VX7 — calm color : séparateurs adoucis + actions révélées au survol. */}
        <table className={`data-table lv-table calm-list${avecActions ? ' lv-avec-actions' : ''}${nomElastique ? ' lv-nom-elastique' : ''}`}>
        {/* LB18 — largeurs fixes (table-layout:fixed, index.css) : ouvrir un
            <select> d'édition en place ne fait plus danser les colonnes
            voisines (P3 #14). LB19 — filtré par colonne CACHÉE : le nombre
            de <col> doit toujours correspondre au nombre de <td>/<th> réels
            rendus (le navigateur aligne colgroup positionnellement). */}
        <colgroup>
          {onToggleSelect && <col style={{ width: 36 }} />}
          {visibleColumns.map((c) => <col key={c.id} data-col={c.id} style={{ width: c.width }} />)}
        </colgroup>
        <EnteteTableau
          theadRef={theadRef}
          colonnes={colonnesRendues}
          sort={sort}
          onSort={onSort}
          avecSelection={Boolean(onToggleSelect)}
          toutCoche={allChecked}
          onToutCocher={() => onToggleAll?.(visibleIds)}
        />
        {/* L5F-256 — au téléphone, chaque groupe d'urgence est sa propre carte. */}
        {enCartes && lignesUrgence}
        {!enCartes && (
        <tbody className={isMobile ? 'lv-carte' : undefined}>
          {!sorted.length && (
            <tr>
              <td colSpan={emptyColSpan} className="lv-empty">
                {/* VX147 — « 0 lead » unifié sur `EmptyState` (calqué sur
                    ChartsView) au lieu du texte brut précédent. */}
                {exact ? (
                  <EmptyState
                    icon={List}
                    title="Aucun lead"
                    description="Aucun lead ne correspond à ces filtres."
                  />
                ) : <VideIncomplet />}
              </td>
            </tr>
          )}
          {/* Mode Plat (défaut) : les 100 % des tests/e2e existants passent
              par ce chemin — tr.lv-row/.ie-cell/select.ie-input inchangés. */}
          {!!sorted.length && listGroup !== 'stage' && !montees && rendus.map(renderRow)}
          {!enCartes && lignesUrgence}
          {/* LB20 — mode « Par étape » : rangées de groupe collantes
              (tr.lv-group, sous le thead) au-dessus des lignes de CE
              groupe — repliables, ordre = l'ordre du funnel
              (groupLeadsByStage itère déjà PIPELINE_STAGES dans l'ordre). */}
          {!!sorted.length && listGroup === 'stage' && groupedRows.map((g) => (
            <Fragment key={g.key}>
              <tr className="lv-group">
                <td colSpan={emptyColSpan}>
                  <button
                    type="button"
                    className="lv-group-toggle"
                    aria-expanded={!collapsedGroups.has(g.key)}
                    onClick={() => toggleGroupCollapsed(g.key)}
                  >
                    <span className="lv-group-chevron" aria-hidden="true">
                      {collapsedGroups.has(g.key) ? '▸' : '▾'}
                    </span>
                    <StatusPill status={g.key} label={g.label} />
                    {/* Liste lue en partie : ni nombre ni montant. */}
                    {exact && <span className="lv-group-count">{g.count}</span>}
                    {exact && <span className="lv-group-total">{formatMAD(g.totalDevis)}</span>}
                  </button>
                </td>
              </tr>
              {!collapsedGroups.has(g.key) && g.leads.map(renderRow)}
              {!collapsedGroups.has(g.key) && g.restants > 0 && (
                <tr className="lv-charger-plus-row">
                  <td colSpan={emptyColSpan}>
                    <button type="button" className="lv-charger-plus" onClick={chargerPlus}>
                      Charger plus{exact && ` (${g.restants} restant${g.restants > 1 ? 's' : ''})`}
                    </button>
                  </td>
                </tr>
              )}
            </Fragment>
          ))}
          {/* APX9 — mode Plat : le même palier, en pied de tableau. Le tableau
              est DÉJÀ chargé en mémoire — ce bouton ne déclenche aucun appel. */}
          {!!sorted.length && listGroup !== 'stage' && !montees && restants > 0 && (
            <tr className="lv-charger-plus-row">
              <td colSpan={emptyColSpan}>
                <button type="button" className="lv-charger-plus" onClick={chargerPlus}>
                  Charger plus{exact && ` (${restants} restant${restants > 1 ? 's' : ''})`}
                </button>
              </td>
            </tr>
          )}
        </tbody>
        )}
        </table>
        {/* Au téléphone, sous les lignes : le premier écran est aux leads. */}
        {isMobile && !piedHote && outils}
        {insightsLead && (
          <LeadInsightsDialog
            lead={insightsLead}
            onClose={() => setInsightsLead(null)}
          />
        )}
        {nudgeVisible && nudgeLead && (
          <RappelAppelTableau lead={nudgeLead} onFerme={dismissNudge} />
        )}
      </div>
    </div>
  )
}
