import { createElement, useState, useRef, useEffect, useCallback, useMemo } from 'react'
import { ErrorBoundary } from '../../../ui'
import { useKeyboardAwareScroll } from '../../../hooks/useKeyboardAwareScroll'
import { sectionAutoRepliee } from './reglesSections'
// ROUND 5 — « ce qui manque » : une source unique, partagée avec l'onglet Devis.
import { chipsAComplete, sectionsPointees } from './missingFields'
import { jumpToField } from './jumpToField'
import registreSections from './registreSections'
import SectionsFiche from './SectionsFiche'
import { ecrireStockage } from '../../../lib/stockageBestEffort.js'

// LW11 — Le centre : registre de sections + nav-chips sticky (scroll-spy rAF,
// aria-current), repli persisté par section, wrapper `<form>` en création.
// Chaque section est PURE (présentation) et reçoit { state, setField, errors,
// mode, refData } ; SectionsPane possède la STRUCTURE (anchors data-nav-id,
// entête repliable, ErrorBoundary par section — motif VX205).

const COLLAPSE_KEY = 'taqinor.lw.collapsed'
const readCollapsed = () => {
  try { return JSON.parse(localStorage.getItem(COLLAPSE_KEY)) || {} } catch { return {} }
}
const writeCollapsed = (map) => {
  ecrireStockage('local', COLLAPSE_KEY, JSON.stringify(map))
}

// Entête repliable + anchor de scroll-spy autour du contenu pur d'une section.
function WorkspaceSection({ id, title, Icon, collapsed, complete, onToggle, children }) {
  return (
    <section className="lw-section" data-nav-id={id}>
      <button
        type="button"
        className="lw-section-head"
        aria-expanded={!collapsed}
        onClick={onToggle}
      >
        {Icon && <Icon className="lw-section-icon" aria-hidden="true" size={16} />}
        <span className="lw-section-title">{title}</span>
        {/* ROUND 5 — un ✓ DISCRET sur une section repliée parce qu'elle est
            faite : sans lui, « repliée » et « complète » sont visuellement le
            même état, et on rouvre pour vérifier — ce qui annule tout le
            bénéfice. Jamais une boîte, jamais un badge : une coche, ton
            success, et rien du tout dès que la section est ouverte (elle se
            lit alors d'elle-même). */}
        {collapsed && complete && (
          <span className="lw-section-done" title="Section complète" aria-label="Section complète">✓</span>
        )}
        <span className="lw-section-chevron" aria-hidden="true">{collapsed ? '▸' : '▾'}</span>
      </button>
      {!collapsed && (
        <div className="lw-section-body">
          <ErrorBoundary>{children}</ErrorBoundary>
        </div>
      )}
    </section>
  )
}

// Jeu toléré sous les bandeaux collants. Plus large (90 px), une section repliée (~45 px) cédait le repère à sa voisine.
const MARGE_REPERE = 8

/* Les sections du lead. En création : le formulaire, sections dépliées et rail de sections.
   Fiche ouverte : `SectionsFiche` (énergie, puis les groupes). */
export default function SectionsPane(props) {
  const scrollRef = useRef(null)
  // LW34 — clavier virtuel iOS : sans ce recentrage, un champ bas de formulaire reste
  // caché sous le clavier. No-op ailleurs.
  useKeyboardAwareScroll({ containerRef: scrollRef })
  return props.mode === 'create'
    ? <SectionsCreation {...props} scrollRef={scrollRef} />
    : <SectionsFiche {...props} scrollRef={scrollRef} />
}

function SectionsCreation({
  state, setField, errors, mode, formId, onSubmit, refData = {}, scrollRef,
}) {
  const rafRef = useRef(null)
  const registry = registreSections(state)

  const [active, setActive] = useState(registry[0]?.id ?? 'contact')
  // Tête de registre, tenue à jour à chaque rendu : le scroll-spy la lit sans
  // en dépendre (voir `onScroll`).
  const premiereSectionRef = useRef(registry[0]?.id ?? 'contact')
  const premiereSection = registry[0]?.id ?? 'contact'
  useEffect(() => { premiereSectionRef.current = premiereSection })

  const chips = useMemo(() => chipsAComplete(state), [state])
  const pointees = useMemo(() => sectionsPointees(chips), [chips])

  // « Origine web » et « Réponses du questionnaire web » repliées par défaut : de la
  // consultation pure. Le choix enregistré de l'utilisatrice prime toujours.
  const [collapsed, setCollapsed] = useState(
    () => ({ origine: true, questionnaire: true, ...readCollapsed() }),
  )

  const toggle = useCallback((id) => {
    setCollapsed((prev) => {
      const next = { ...prev, [id]: !prev[id] }
      writeCollapsed(next)
      return next
    })
  }, [])

  // ROUND 5 — un SEUL saut, celui que partage l'onglet Devis : il déplie
  // toujours la section cible (via son en-tête, l'affordance publique) avant
  // de scroller. `jumpTo(target)` reste le geste, à l'identique.
  // La section demandée reste surlignée tant qu'aucun geste ne reprend la main : une
  // section courte ou la dernière ne peut pas toujours atteindre le haut de la zone.
  const cibleRef = useRef(null)
  const jumpTo = useCallback((id, field = null) => {
    const box = scrollRef.current
    if (!box) return
    cibleRef.current = id
    setActive(id)
    jumpToField({ section: id, field, root: box })
  }, [scrollRef])

  // Scroll-spy throttlé rAF (corrige le smell recon 01 §6.11 : itération non
  // throttlée à chaque tick de scroll). Ligne de référence = le BAS de la
  // nav sticky (.lw-secnav) : elle colle en haut de la zone visible dans LES
  // DEUX gabarits (desktop : .lw-center scrolle ; <768px : .lw-body--edit
  // scrolle et .lw-center glisse avec le contenu — comparer au top de
  // .lw-center donnait alors un offset CONSTANT, le spy était mort).
  const onScroll = useCallback(() => {
    if (rafRef.current) return
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null
      const box = scrollRef.current
      if (!box) return
      if (cibleRef.current) { setActive(cibleRef.current); return }
      // La zone visible commence sous les bandeaux collants : le rail, puis « À compléter ».
      const haut = box.querySelector('.lw-todo') ?? box.querySelector('.lw-secnav')
      const ref = (haut ? haut.getBoundingClientRect().bottom : box.getBoundingClientRect().top)
      // Arrivé au bout du défilement, la dernière section est là même si elle n'atteint pas le haut.
      const auBout = [box, box.closest('.lw-body')].some((el) => el && el.scrollTop > 0
        && el.scrollTop + el.clientHeight >= el.scrollHeight - 2)
      // ROUND 5 (hygiène) — le repli valait 'contact' EN DUR : une deuxième
      // vérité sur « quelle est la première section », qui mentirait le jour
      // où le registre changerait de tête. On lit le registre, via une ref
      // pour garder ce callback sans dépendance (le spy ne doit pas se
      // ré-attacher à chaque rendu).
      let current = premiereSectionRef.current
      for (const el of box.querySelectorAll('[data-nav-id]')) {
        if (auBout || el.getBoundingClientRect().top - ref <= MARGE_REPERE) current = el.dataset.navId
      }
      setActive(current)
    })
  }, [scrollRef])

  // <768px, le scrolleur est .lw-body--edit (un ANCÊTRE — l'événement scroll
  // ne bulle pas, le onScroll React de .lw-center ne tire jamais) : écouteur
  // natif en phase CAPTURE sur cet ancêtre — il reçoit aussi les scrolls de
  // .lw-center, donc UN écouteur couvre les deux gabarits sans ré-attache au
  // resize. Le onScroll React reste en place (idempotent, rAF dédupliqué).
  useEffect(() => {
    const body = scrollRef.current?.closest('.lw-body')
    if (!body) return undefined
    body.addEventListener('scroll', onScroll, true)
    return () => body.removeEventListener('scroll', onScroll, true)
  }, [onScroll, scrollRef])

  useEffect(() => () => { if (rafRef.current) cancelAnimationFrame(rafRef.current) }, [])

  // Molette, doigt, souris ou clavier : le surlignage repart de ce qui est à l'écran. Et une autre
  // fiche ne garde pas la cible de la précédente.
  useEffect(() => {
    cibleRef.current = null
    const liberer = () => { cibleRef.current = null }
    const gestes = ['wheel', 'touchstart', 'pointerdown', 'keydown']
    gestes.forEach((g) => window.addEventListener(g, liberer, true))
    return () => gestes.forEach((g) => window.removeEventListener(g, liberer, true))
  }, [state.leadId])

  const sectionProps = { state, setField, errors, mode, refData }

  const content = (
    <div className="lw-zone lw-center" ref={scrollRef} onScroll={onScroll}>
      <nav className="lw-secnav" aria-label="Sections du lead">
        {registry.map((s) => (
          <button
            key={s.id}
            type="button"
            className="lw-secnav-chip"
            aria-current={active === s.id ? 'true' : undefined}
            onClick={() => jumpTo(s.id)}
          >
            {s.Icon && <s.Icon className="lw-secnav-icon" aria-hidden="true" size={14} />}
            <span>{s.label}</span>
          </button>
        ))}
      </nav>
      <div className="lw-sections">
        {registry.map(({ id, label, Icon, Comp }) => (
          <WorkspaceSection
            key={id}
            id={id}
            title={label}
            Icon={Icon}
            collapsed={!!collapsed[id]}
            complete={!pointees.has(id) && sectionAutoRepliee(state, id, {})}
            onToggle={() => toggle(id)}
          >
            {/* createElement explicite — même faux positif compilateur que
                LeadWorkspace (balise JSX dynamique « jamais utilisée »). */}
            {createElement(Comp, sectionProps)}
          </WorkspaceSection>
        ))}
      </div>
    </div>
  )

  // `display:contents` — jamais entre la grille et le corps scrollable (cause racine P0).
  return (
    <form id={formId} className="lw-form" noValidate onSubmit={onSubmit}>
      {content}
    </form>
  )
}
