// Vue kanban des leads CRM : une colonne par étape active et une bande étroite
// pour « Signé » et « Froid » (étapes lues dans stages.js), glisser-déposer
// via @dnd-kit/core. Le parent gère l'optimistic update : on ne mute rien.
import { memo, useCallback, useEffect, useMemo, useRef, useState, useContext } from 'react'
// VX45 — icônes lucide (rendu stable multi-OS, contrairement à un emoji brut).
import { ChevronDown, ChevronRight, LayoutGrid, X } from 'lucide-react'
import { DndContext, DragOverlay, KeyboardSensor, MouseSensor, TouchSensor, useDraggable, useDroppable, useSensor, useSensors } from '@dnd-kit/core'
import {
  COLD_STAGE, groupLeadsByStage, SIGNED_STAGE, STAGE_LABELS,
} from '../../../../features/crm/stages'
import {
  buildKanbanAnnouncements,
  leadKeyboardOptions,
  leadScreenReaderInstructions,
  toucheCarteLead,
} from '../../../../features/kanban/kanbanA11y'
import { readCollapsedStages, writeCollapsedStages } from '../../../../features/kanban/collapsedColumns'
import { usePanScroll } from '../../../../features/kanban/usePanScroll'
import { usePrefersReducedMotion } from '../../../../hooks/usePrefersReducedMotion'
// EZ14 — undo universel : appliquer tout de suite, inverser à l'annulation.
// Un board se démonte au moindre changement de vue : aucun commit différé ici.
import { mutateWithUndo } from '../../../../lib/mutateWithUndo'
import { Button } from '../../../../ui'
// Hook média CANONIQUE (le même que LeadsPage) : ici interrogé sur
// `(pointer: coarse)` — c'est le POINTEUR qui décide, jamais une largeur.
import { useIsMobile } from '../../../../ui/ResponsiveDialog'
import LeadCard from './LeadCard'
import EtatVideVueLeads from './EtatVideVueLeads'
import { useDeplacementKanban } from './useDeplacementKanban'
import { avecLesCrees } from './sectionsUrgence'
import { groupeUrgence } from './groupesUrgence'
import { ComptesServis, NombresExacts } from '../nombresExacts'
import { comparerProchaineAction } from './prochaineActionListe'
import { filtrerLeads } from '../vuesLeads'

// Ces deux étapes n'ont pas de retard, et une vue d'urgence (`filtres.vue`) les
// laisse hors de la liste : elles sont alors une bande étroite.
const HORS_URGENCE = [SIGNED_STAGE, COLD_STAGE]

// VX135 — dropAnimation dnd-kit par défaut désalignée des tokens de
// mouvement de l'app ; alignée --motion-*/--ease-out (tokens.css). Sous
// reduced-motion, quasi instantanée (dnd-kit exige une durée > 0).
const DROP_ANIMATION = { duration: 180, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' }
const DROP_ANIMATION_REDUCED = { duration: 1, easing: 'linear' }

/* ORDRE FONDATEUR 2026-08-02 — le sélecteur d'étape par carte
   (J140/L151/LB3/LB4) est SUPPRIMÉ, pas caché : « ne la cache pas, supprime-la
   complètement ». Les deux chemins restants pour changer d'étape : le
   glisser-déposer (souris/clavier via KeyboardSensor, garde LB4 + recul
   confirmé round 4) et la pilule d'étape de la fenêtre du lead. Le contrat
   d'absence vit dans KanbanView.test.jsx. */

// Enveloppe draggable d'une carte ; l'original reste en place (style fantôme)
// pendant que le DragOverlay suit le pointeur.
// LB6 — memo() (blueprint I4, bug #4) : sans lui, KanbanView re-rendait
// TOUTES les instances de DraggableCard (donc ré-exécutait useDraggable +
// recréait la sous-arborescence) à chaque rendu du parent, même quand seule
// UNE carte avait réellement changé — LeadCard(memo) protège son PROPRE
// re-rendu mais pas le travail de DraggableCard lui-même en amont.
const DraggableCard = memo(function DraggableCard({
  lead, busy, onOpen, onAutoQuote, users, onReassign,
  selected, onToggleSelect, onPlanifierRelance, onMarkPerdu, onDeplacer,
  // LB38 — booléen « une sélection est en cours quelque part sur le board »
  // (jamais le `Set` entier) : révèle la case de TOUTES les cartes pendant
  // qu'on constitue une sélection (blueprint D3). Primitive → memo intact.
  selectionActive,
  // ACVI73 — primitives issues de `sla-breach` → memo intact.
  slaHours, slaEnRetard, moi,
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, isDragging } = useDraggable({
    id: lead.id,
    data: { lead },
    disabled: busy,
    // CAD177 — dnd-kit pose `role="button"` par défaut sur l'enveloppe ; or
    // elle CONTIENT des contrôles focalisables (case de sélection, menu •••,
    // responsable, devis auto) : un bouton ne peut pas en contenir d'autres
    // (axe nested-interactive, serious — LB34 en e2e-full, 41 cartes). Rôle
    // `group` : l'enveloppe reste focalisable et déplaçable au clavier
    // (tabIndex, aria-roledescription « draggable », consignes dnd-kit).
    attributes: { role: 'group' },
  })
  return (
    <div
      ref={setNodeRef}
      className={isDragging ? 'kb-drag-wrap kb-drag-source' : 'kb-drag-wrap'}
    >
      {/* LB12 — `data-lead-id` sur ce MÊME nœud (celui qui porte réellement
          `tabIndex`/`role` via `attributes` dnd-kit) : c'est lui que
          `handleDragEnd` refocalise après un déplacement réussi. */}
      <div ref={setActivatorNodeRef} data-lead-id={lead.id} {...listeners} {...attributes}
        onKeyDown={toucheCarteLead(listeners, { enGlisser: isDragging, ouvrir: onOpen && (() => onOpen(lead)) })}>
        <LeadCard lead={lead} busy={busy} onOpen={onOpen} onAutoQuote={onAutoQuote}
                  users={users} onReassign={onReassign}
                  selected={selected} onToggleSelect={onToggleSelect}
                  selectionActive={selectionActive}
                  slaHours={slaHours} slaEnRetard={slaEnRetard} moi={moi}
                  onPlanifierRelance={onPlanifierRelance} onMarkPerdu={onMarkPerdu}
                  onDeplacer={onDeplacer} />
      </div>
    </div>
  )
})

/* APX6 — RETIRÉ sur ordre fondateur (2026-08-01, « enlève ça ») : la barre
   segmentée d'activité des en-têtes de colonne (la « case grise, parfois
   grise/rouge ») encombrait chaque étape sur téléphone. La somme `.num` de
   l'en-tête (LB9) reste ; le contrat d'absence vit dans
   KanbanActivityBar.apx6.test.mjs. */

/* CARTES MONTRÉES AU REPOS, à la souris : cinq par colonne, quatre quand la
   fenêtre est basse ; « Voir les N suivantes » montre le reste, déjà en mémoire
   (aucune relecture). Les compteurs et sommes d'en-tête restent les totaux de
   l'étape.

   ORDRE FONDATEUR 2026-08-01 : « pourquoi Charger plus ? mets-les TOUS —
   l'utilisateur balaie vers le bas de toute façon ». AU DOIGT, DONC AUCUN
   BOUTON : toutes les fiches s'atteignent en défilant. L5F-310 — elles ne sont
   plus montées d'un coup (1 579 sur l'essai) mais par paquets, le suivant quand
   la personne a défilé jusqu'à la fin de la colonne. */
const CARTES_AU_REPOS = 5
const CARTES_AU_REPOS_FENETRE_BASSE = 4
const CARTES_PAR_PAQUET_AU_DOIGT = 20
const AUCUN = []

// Fin de colonne au doigt : le paquet suivant n'arrive que sur un DÉFILEMENT qui
// amène cette fin en bas de la zone défilée (la colonne au téléphone, le tableau
// à la tablette). Rien ne se monte de lui-même : un IntersectionObserver pris sur
// une colonne aussi haute que ses cartes voyait la fin « en vue » sans arrêt.
function SuiteDeColonne({ cle, montees, onSuite }) {
  const ref = useRef(null)
  useEffect(() => {
    const auDefilement = ({ target: zone }) => {
      if (!(zone.scrollTop > 0) || !zone.contains(ref.current)) return
      if (ref.current.getBoundingClientRect().top > zone.getBoundingClientRect().bottom + 1) return
      onSuite(cle, montees + CARTES_PAR_PAQUET_AU_DOIGT)
    }
    // `scroll` ne remonte pas : on l'écoute en capture.
    document.addEventListener('scroll', auDefilement, true)
    return () => document.removeEventListener('scroll', auDefilement, true)
  }, [cle, montees, onSuite])
  return <div ref={ref} className="kb-col-suite h-px shrink-0" aria-hidden="true" />
}

const libelleSuivantes = (restants, exact) => {
  if (!exact) return 'Voir les suivantes'
  return restants === 1 ? 'Voir la suivante' : `Voir les ${restants} suivantes`
}

// Une fiche reçue deux fois (pages relues pendant une écriture) n'a qu'une carte.
const sansDoublon = (leads) => [...new Map((leads ?? []).map((l) => [l.id, l])).values()]

// Les retards d'abord ; avec le tri « la plus urgente d'abord », tout l'ordre
// d'urgence. Le tri est stable : à rang égal l'ordre choisi est gardé.
const ordonnerColonne = (leads, tri) => [...leads].sort(tri === 'urgence'
  ? comparerProchaineAction
  : (a, b) => (groupeUrgence(b) === 'retard') - (groupeUrgence(a) === 'retard'))

// Colonne d'étape : zone droppable, compteur, retards, total devis. Une bande
// (`bande`) repliée reste une zone de dépôt, comme toute colonne repliée.
// LB9 — région nommée (axe/lecteur d'écran atteignent chaque colonne par son
// libellé + compteur) ; en-têtes déjà épinglés hors du corps scrollant depuis
// LB2 (P0 fondateur), aucune retouche nécessaire pour ça ici.
// LB10 — `collapsed`/`onToggleCollapse` (état + persistance possédés par
// KanbanView, `features/kanban/collapsedColumns.js`) : une colonne repliée
// REND SEULEMENT le rail 44px (chevron + compteur + libellé pivoté), les
// cartes (`children`) ne sont même pas montées — mais le `<section>` garde
// EXACTEMENT le même `ref={setNodeRef}`/`id: col.key` qu'en dépliée : elle
// reste une zone droppable à part entière (surbrillance `kb-over` incluse).
function StageColumn({ col, servi, bande, collapsed, onToggleCollapse, children }) {
  const { setNodeRef, isOver } = useDroppable({ id: col.key })
  const exact = useContext(NombresExacts)
  // L5F-126 — liste lue en partie : le nombre du serveur, sinon aucun.
  const nombre = exact ? col.count : servi ?? null
  const nom = nombre == null
    ? `Étape ${col.label}` : `Étape ${col.label} — ${nombre} lead${nombre === 1 ? '' : 's'}`
  const chevronLabel = collapsed
    ? `Déplier la colonne ${col.label}`
    : `Replier la colonne ${col.label}`
  const sectionClassName = [
    'kb-col',
    isOver && 'kb-over',
    collapsed && !bande && 'kb-col-collapsed',
    collapsed && bande && 'kb-col-bande',
  ].filter(Boolean).join(' ')
  // « N en retard » : la règle de la vue « En retard », comptée sur la colonne.
  const enRetard = !exact || HORS_URGENCE.includes(col.key)
    ? null : col.leads.filter((l) => groupeUrgence(l) === 'retard').length
  // L5F-175 — une bande qu'on ouvre, au bord droit, se montre en entier.
  const colonneRef = useRef(null)
  const poser = useCallback((noeud) => { colonneRef.current = noeud; setNodeRef(noeud) }, [setNodeRef])
  const ouverte = Boolean(bande) && !collapsed
  useEffect(() => {
    if (ouverte) colonneRef.current?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
  }, [ouverte])
  if (collapsed && bande) {
    // Le nom accessible commence par le texte écrit sur le bouton (libellé, puis nombre s'il est montré).
    const libelle = `${col.label}${nombre == null ? '' : ` ${nombre}`}, hors de cette liste, ouvrir`
    return (
      <section
        ref={setNodeRef}
        aria-label={nom}
        className={sectionClassName}
      >
        <button
          type="button"
          className="kb-col-bande-btn"
          aria-expanded="false"
          aria-label={libelle}
          title={libelle}
          onClick={onToggleCollapse}
        >
          <span className="kb-col-title">{col.label}</span>
          {nombre != null && ' '}
          {nombre != null && <span className="kb-col-count" id={`kb-bande-${col.key}`}>{nombre}</span>}
          <span className="kb-col-bande-fleche" aria-hidden="true"><ChevronRight size={16} /></span>
        </button>
      </section>
    )
  }
  return (
    <section
      ref={poser}
      aria-label={nom}
      className={sectionClassName}
      style={{ '--kb-accent': col.color }}
    >
      <header className="kb-col-header">
        <div className="kb-col-title-row">
          <button
            type="button"
            className="kb-col-collapse-btn"
            aria-expanded={!collapsed}
            aria-label={chevronLabel}
            title={chevronLabel}
            onClick={onToggleCollapse}
          >
            <ChevronDown
              className={collapsed ? 'kb-col-chevron kb-col-chevron-collapsed' : 'kb-col-chevron'}
              aria-hidden="true"
            />
          </button>
          {!collapsed && <span className="kb-col-title">{col.label}</span>}
          {nombre != null && <span className="kb-col-count">{nombre}</span>}
        </div>
        {!collapsed && enRetard != null && <span className="kb-col-retard">{enRetard} en retard</span>}
        {/* Sa ligne est gardée pendant la lecture : les cartes ne bougent pas à la fin. */}
        {!collapsed && !exact && !HORS_URGENCE.includes(col.key) && (
          <span className="kb-col-retard-place" aria-hidden="true">&nbsp;</span>
        )}
      </header>
      {collapsed ? (
        <div className="kb-col-rail-label">{col.label}</div>
      ) : (
        /* LB41 — le corps ne scrolle plus au desktop (board = scrolleur
           unique) : le tabindex clavier a déménagé sur .kb-board. */
        <div className="kb-col-body">
          {col.count === 0 ? (
            /* Liste lue en partie : une colonne sans carte ne se dit pas vide. */
            <div className="kb-col-empty">{exact ? 'Déposer un lead ici' : 'Lecture en cours…'}</div>
          ) : (
            children
          )}
        </div>
      )}
    </section>
  )
}

export default function KanbanView({
  leads,
  // Ordre fondateur 2026-09-01 — clé de tri LEAD_SORTERS (défaut : dernier
  // lead arrivé en haut), choisie dans FilterBar et portée par LeadsPage.
  tri = 'recent',
  onOpenLead,
  onChangeStage,
  onAutoQuote,
  busyLeadId,
  users,
  onReassign,
  selected = new Set(),
  onToggleSelect,
  onPlanifierRelance,
  onMarkPerdu,
  // Les leads créés depuis l'ouverture (identifiants), le dernier en queue.
  crees = AUCUN,
  // ACVI73 — résumé `sla-breach` ({ sla_hours, ids, … }), porté par LeadsPage.
  sla,
  // LB9 — coach d'état vide à DEUX paliers, même idiome que ChartsView
  // (totalLeads/onClearFilters déjà câblés là-bas sur `leads.length`/
  // `setFilters(EMPTY_FILTERS)`) : `totalLeads` (non filtré) distingue
  // « aucun lead du tout » de « aucun résultat pour CES filtres ». Tous
  // optionnels — tant que `<KanbanView {...viewProps} />` (LeadsPage.jsx) ne
  // les câble pas encore, on dégrade proprement sur le message filtré
  // générique, jamais un crash ni un CTA mort.
  totalLeads = null,
  onClearFilters,
  onNewLead,
  onImportLeads,
  // (B1) — « mode déplacement » possédé par LeadsPage (entrée du menu ⋯
  // mobile). NON persisté : il retombe OFF à la navigation. Absent = OFF,
  // donc un consommateur qui ne le câble pas garde exactement l'ancien
  // comportement au desktop et perd seulement le drag tactile.
  dragMode = false,
  onExitDragMode,
  // Les bandes comptent les fiches que la vue courante masque : tous les leads
  // chargés, les filtres (sans la vue) et le compte connecté. Absents, les
  // bandes lisent `leads`.
  poolHorsListe,
  filtres,
  moi,
}) {
  // VX135 — préférence reduced-motion lue en JS : le tilt (transform statique
  // posé par dnd-kit/CSS) et le dropAnimation (JS pur) échappent tous deux au
  // garde global CSS.
  const prefersReducedMotion = usePrefersReducedMotion()
  // LB11 — drag-to-pan sur l'espace vide du board (features/kanban/
  // usePanScroll.js) : ref à poser sur `.kb-board`, aucun autre câblage —
  // le hook attache lui-même ses écouteurs natifs pointerdown/move/up/cancel.
  const boardRef = usePanScroll()
  const nombresExacts = useContext(NombresExacts)
  // « En retard », « Plus tard »… : le serveur ne compte pas ces vues par étape.
  const servis = useContext(ComptesServis)
  const parEtape = ['', 'a_traiter'].includes(filtres?.vue ?? '') ? servis?.parEtape : null
  /* PHYSIQUE TACTILE (B1/B2) — deux défauts du TouchSensor, corrigés ensemble.
     B2 : `{ delay: 150, tolerance: 8 }` armait un drag pendant un scroll LENT
     (150 ms de contact, 8 px de tolérance : un pouce qui démarre doucement
     reste dedans). → `{ delay: 300, tolerance: 5 }`, l'appui long devient une
     intention, plus un accident.
     B1 : `TouchSensor.setup()` (dnd-kit) installe un `touchmove` NON PASSIF
     permanent sur `window` dès que le sensor est MONTÉ — donc même sans le
     moindre drag, tout le scroll au doigt de la page passe par un écouteur
     qui peut appeler preventDefault, et le navigateur perd son scroll natif.
     Sur pointeur GROSSIER on ne monte donc le sensor QUE si le « mode
     déplacement » est actif (entrée « Réorganiser par glisser » du menu ⋯
     mobile, LeadsPage). Le desktop (souris, MouseSensor) est STRICTEMENT
     inchangé, et « Déplacer vers… » du menu de la carte reste le chemin sans-drag —
     réordonner reste possible au doigt sans jamais activer le mode. */
  const pointerCoarse = useIsMobile('(pointer: coarse)')
  const touchDragMonte = !pointerCoarse || dragMode
  /* GESTES PURS — MouseSensor, PAS PointerSensor : les pointer events unifient
     souris ET doigt, donc PointerSensor (distance 6px) saisissait la carte au
     tout début d'un balayage tactile — la carte se soulevait une frame puis
     retombait au pointercancel : le « leads collants » résiduel du retour
     fondateur. MouseSensor n'écoute que la souris ; au doigt, seul le
     TouchSensor (monté uniquement en mode déplacement) peut saisir. */
  const pointerSensor = useSensor(MouseSensor, { activationConstraint: { distance: 6 } })
  const touchSensor = useSensor(TouchSensor, {
    activationConstraint: { delay: 300, tolerance: 5 },
  })
  // VX192 — sensor clavier natif (@dnd-kit/core), 0 dépendance.
  const keyboardSensor = useSensor(KeyboardSensor, leadKeyboardOptions)
  // `useSensors` filtre les entrées nulles : l'arité de l'appel (donc ses
  // dépendances) reste constante, seul le tableau produit rétrécit.
  const sensors = useSensors(
    pointerSensor,
    touchDragMonte ? touchSensor : null,
    keyboardSensor,
  )
  /* Le NOMBRE de sensors change quand le mode bascule ; dnd-kit dérive de ce
     tableau les dépendances de `useSensorSetup`, qui doivent rester de taille
     constante. On remonte donc proprement le contexte — ce qui garantit aussi
     le teardown de l'écouteur non passif. La clé est CONSTANTE au desktop :
     jamais de remontage là où rien ne change. */
  const dndKey = touchDragMonte ? 'dnd-tactile' : 'dnd-sans-tactile'
  /* Le plaisir du balayage (VX42 haptique) : un souffle de 5 ms quand le pager
     se POSE sur une colonne — le « clic » physique des pagers natifs. Écouteur
     passif, au doigt seulement ; `scrollend` absent (vieux iOS) = silence
     propre, `vibrate` absent (iOS) = no-op défensif, jamais une erreur. */
  useEffect(() => {
    // `boardRef` est la FONCTION callback-ref d'usePanScroll — le nœud vit
    // sur `boardRef.node` (lire `.current` sur la fonction = undefined muet :
    // le haptique était mort-né au round 2, attrapé par l'audit).
    const el = boardRef.node?.current
    if (!el || !pointerCoarse || !('onscrollend' in el)) return undefined
    const onSettle = () => navigator.vibrate?.(5)
    el.addEventListener('scrollend', onSettle, { passive: true })
    return () => el.removeEventListener('scrollend', onSettle)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- boardRef est un ref stable (D-ENF22)
  }, [pointerCoarse])
  const enUrgence = Boolean(filtres?.vue)
  const columns = useMemo(() => {
    let colonnes = groupLeadsByStage(sansDoublon(leads), tri)
    if (enUrgence && poolHorsListe) {
      const sansVue = filtrerLeads(sansDoublon(poolHorsListe), { ...filtres, vue: '' }, { myUsername: moi })
      const horsVue = groupLeadsByStage(sansVue, tri)
      colonnes = colonnes.map((col, i) => (HORS_URGENCE.includes(col.key) ? horsVue[i] : col))
    }
    return colonnes.map((col) => ({ ...col, leads: ordonnerColonne(col.leads, tri) }))
  }, [leads, tri, enUrgence, poolHorsListe, filtres, moi])
  const estBande = (cle) => enUrgence && HORS_URGENCE.includes(cle)
  const dansLaListe = useMemo(() => new Set((leads ?? []).map((l) => l.id)), [leads])
  // Une bande est fermée à chaque visite : son ouverture n'est pas gardée.
  const [bandes, setBandes] = useState({})
  const slaHours = sla?.sla_hours ?? 0
  // Un serveur ancien (pendant un déploiement) ne sert pas `ids` : ses `results` portent tous les leads.
  const slaIds = useMemo(() => new Set(sla?.ids ?? (sla?.results ?? []).map((r) => r.id)), [sla])

  // LB10 — repli de colonne PERSISTÉ (localStorage, features/kanban/
  // collapsedColumns.js) : lu UNE FOIS au montage (lazy useState — jamais de
  // repli par défaut, `readCollapsedStages()` renvoie `[]` tant que
  // l'utilisatrice n'a jamais replié une colonne), écrit à chaque bascule.
  // Les colonnes dont « Voir les N suivantes » a été cliqué (à la souris).
  const [colonnesEntieres, setColonnesEntieres] = useState(() => new Set())
  const voirSuivantes = useCallback((stageKey) => {
    setColonnesEntieres((prev) => new Set(prev).add(stageKey))
  }, [])
  // L5F-310 — au doigt, le nombre de cartes montées par colonne ; il ne fait que
  // croître : une carte montée (donc cochable) le reste.
  const [monteesAuDoigt, setMonteesAuDoigt] = useState({})
  const monterSuite = useCallback((stageKey, nombre) => {
    setMonteesAuDoigt((prev) => ({ ...prev, [stageKey]: nombre }))
  }, [])
  // Un lead qu'on vient de créer est toujours monté ; le board défile une fois jusqu'à lui.
  const creeVu = useRef(crees.at(-1))
  useEffect(() => {
    const id = crees.at(-1)
    if (id === creeVu.current) return
    const carte = boardRef.node?.current?.querySelector(`[data-lead-id="${id}"]`)
    if (!carte) return
    creeVu.current = id
    carte.scrollIntoView?.({ block: 'center', inline: 'nearest' })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- boardRef est un ref stable (D-ENF22)
  }, [crees, leads])
  const parPaquets = pointerCoarse
  const fenetreBasse = useIsMobile('(max-height: 800px)')
  const cartesAuRepos = fenetreBasse ? CARTES_AU_REPOS_FENETRE_BASSE : CARTES_AU_REPOS

  /* EZ14 — adoption n°7 : sur le board, la RÉASSIGNATION gagne l'undo.
     L'étape se change par drag, menu de la carte ou fenêtre du lead. Un board se démonte au moindre changement de
     vue : `mutateWithUndo` applique tout de suite, jamais rien en attente. */
  const reassignAvecUndo = useCallback(async (lead, nouvelId) => {
    if (!onReassign) return
    const precedent = lead?.owner ?? ''
    if (String(precedent) === String(nouvelId)) return
    await mutateWithUndo({
      kind: 'lead_owner',
      message: 'Responsable modifié.',
      apply: () => onReassign(lead, nouvelId, { relancer: true }),
      revert: () => onReassign(lead, precedent, { relancer: true }),
    })
  }, [onReassign])


  const [collapsedStages, setCollapsedStages] = useState(() => new Set(readCollapsedStages()))
  const toggleCollapsed = useCallback((stageKey) => {
    setCollapsedStages((prev) => {
      const next = new Set(prev)
      if (next.has(stageKey)) next.delete(stageKey)
      else next.add(stageKey)
      writeCollapsedStages([...next])
      return next
    })
  }, [])

  const {
    activeLead, handleDragStart, handleDragEnd, handleDragCancel,
    deplacerDepuisMenu, dialogueRaisonFroid,
  } = useDeplacementKanban(onChangeStage)

  // VX192 — annonces FR : id de lead → nom, id de colonne → libellé d'étape.
  const announcements = useMemo(() => {
    const byId = new Map(columns.flatMap((c) => c.leads).map((l) => [l.id, l]))
    const labelFor = (id) => {
      if (STAGE_LABELS[id]) return STAGE_LABELS[id]
      const l = byId.get(id)
      return l?.nom || `#${id}`
    }
    return buildKanbanAnnouncements(labelFor)
  }, [columns])

  // VX147 — « 0 lead » unifié sur `EmptyState` (calqué sur ChartsView, la
  // seule vue déjà correcte) au lieu de 6 colonnes vides en texte brut.
  // LB9 — désormais à DEUX paliers : `totalLeads === 0` (vraiment aucun lead)
  // reçoit le coach illustré (VX40 — leads est un des 4-5 écrans les plus vus)
  // + CTA création/import ; « filtré à 0 » garde le message générique + un
  // CTA « Effacer les filtres » réel quand le parent le fournit.
  if (!leads || leads.length === 0) {
    return (
      <EtatVideVueLeads
        totalLeads={totalLeads} onClearFilters={onClearFilters} icon={LayoutGrid}
        descriptionAucun="Créez votre premier lead ou importez votre liste pour démarrer le pipeline."
        actionAucun={(onNewLead || onImportLeads) ? (
          <div className="flex flex-wrap items-center justify-center gap-2">
            {onNewLead && (
              <Button type="button" size="sm" onClick={onNewLead}>+ Nouveau lead</Button>
            )}
            {onImportLeads && (
              <Button type="button" variant="outline" size="sm" onClick={onImportLeads}>
                Importer
              </Button>
            )}
          </div>
        ) : null} />
    )
  }

  return (
    <DndContext
      key={dndKey} // (B1) — remontage propre quand le jeu de sensors change
      sensors={sensors}
      accessibility={{
        announcements,
        screenReaderInstructions: leadScreenReaderInstructions,
      }}
      // LB11 — autoScroll intégré à DndContext (blueprint D2) : était inerte
      // tant qu'aucun conteneur ne scrollait réellement (LB2 l'a réveillé).
      // Seuils réglés sur les deux axes imbriqués (board horizontal, colonne
      // verticale) — config, jamais de scroll maison pendant un drag.
      autoScroll={{ thresholds: { x: 0.18, y: 0.22 } }}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={handleDragCancel}
    >
      {/* (B1) — sortie du mode déplacement, à portée de pouce. Rendue
          UNIQUEMENT en pointeur grossier : au desktop le drag souris n'a
          jamais été conditionné, il n'y a donc rien à désactiver. */}
      {pointerCoarse && dragMode && (
        <div
          className="kb-dragmode-chip mb-2 flex w-fit items-center gap-1 rounded-lg border border-border bg-muted pl-3 text-[13px] font-semibold"
          role="status"
        >
          <span>Déplacement activé</span>
          <button
            type="button"
            className="kb-dragmode-exit inline-flex min-h-[44px] min-w-[44px] items-center justify-center"
            aria-label="Désactiver le mode déplacement"
            title="Désactiver le mode déplacement"
            onClick={onExitDragMode}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      )}
      {/* LB41 — le board est LE scrolleur (2 axes) : focalisable pour le
          défilement clavier (l'ancien tabindex des corps de colonne l'a
          rejoint — ils ne scrollent plus). */}
      <div className="kb-board" ref={boardRef} tabIndex={0} aria-label="Board du pipeline">
        {columns.map((col) => (
          <StageColumn
            key={col.key}
            col={col}
            servi={parEtape?.[col.key]}
            bande={estBande(col.key)}
            collapsed={estBande(col.key) ? !bandes[col.key] : collapsedStages.has(col.key)}
            onToggleCollapse={() => (estBande(col.key)
              ? setBandes((prev) => ({ ...prev, [col.key]: !prev[col.key] }))
              : toggleCollapsed(col.key))}
          >
            {(() => {
              const visibles = col.leads
              let limite = pointerCoarse || colonnesEntieres.has(col.key)
                ? visibles.length : cartesAuRepos
              if (parPaquets) limite = monteesAuDoigt[col.key] ?? CARTES_PAR_PAQUET_AU_DOIGT
              const montees = avecLesCrees(visibles, limite, crees)
              const restants = visibles.length - montees.length
              return (
                <>
                  {montees.map((lead) => (
                    <DraggableCard
                      key={lead.id}
                      lead={lead}
                      moi={moi}
                      slaHours={slaHours}
                      slaEnRetard={slaIds.has(lead.id)}
                      busy={lead.id === busyLeadId}
                      onOpen={onOpenLead}
                      onAutoQuote={onAutoQuote}
                      users={users}
                      // EZ14 — réassignation et étape passent par l'undo.
                      onReassign={onReassign ? reassignAvecUndo : undefined}
                      selected={selected.has(lead.id)}
                      selectionActive={selected.size > 0}
                      // Une fiche hors de la liste ne se coche pas : la barre
                      // en masse n'agit que sur ce que la liste montre.
                      onToggleSelect={dansLaListe.has(lead.id) ? onToggleSelect : undefined}
                      onPlanifierRelance={onPlanifierRelance}
                      onMarkPerdu={onMarkPerdu}
                      onDeplacer={onChangeStage ? deplacerDepuisMenu : undefined}
                    />
                  ))}
                  {restants > 0 && parPaquets && (
                    <SuiteDeColonne cle={col.key} montees={limite} onSuite={monterSuite} />
                  )}
                  {restants > 0 && !parPaquets && (
                    <button type="button" className="kb-voir-suivantes" onClick={() => voirSuivantes(col.key)}>
                      {libelleSuivantes(restants, nombresExacts)}
                    </button>
                  )}
                </>
              )
            })()}
          </StageColumn>
        ))}
      </div>
      {/* LB40 — `zIndex` explicite : dnd-kit pose 999 par défaut sur son
          calque de glisser, DESSOUS la barre bulk flottante (`--z-sticky`,
          1100) — la carte glissée passait sous la barre pendant une
          sélection. Prop native dnd-kit (jamais un z-index en dur sur notre
          `.kb-drag-overlay` : le calque parent est celui qui empile). */}
      <DragOverlay
        zIndex={1200}
        dropAnimation={prefersReducedMotion ? DROP_ANIMATION_REDUCED : DROP_ANIMATION}
      >
        {activeLead ? (
          <div className={prefersReducedMotion ? 'kb-drag-overlay kb-drag-overlay--flat' : 'kb-drag-overlay'}>
            <LeadCard lead={activeLead} slaHours={slaHours} slaEnRetard={slaIds.has(activeLead.id)} />
          </div>
        ) : null}
      </DragOverlay>
      {dialogueRaisonFroid}
    </DndContext>
  )
}
