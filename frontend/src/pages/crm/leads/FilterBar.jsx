import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { Archive, ChevronDown, ChevronRight, Search, SlidersHorizontal } from 'lucide-react'
import {
  EMPTY_FILTERS,
  PRIORITE_LABELS,
  SANS_RESPONSABLE,
  STAGE_LABELS,
  PIPELINE_STAGES,
  TRI_OPTIONS,
  TYPE_INSTALLATION_LABELS,
  tagList,
  texteNormalise,
} from '../../../features/crm/stages'
import useCanaux from '../../../features/crm/useCanaux'
// LB52 — facettes construites par le helper PUR partagé avec la rangée
// desktop conditionnelle de LeadsPage (jamais deux logiques).
import { buildLeadFacets } from './leadFacets'
import {
  Input, Button, Segmented, Combobox,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
  Popover, PopoverTrigger, PopoverContent,
} from '../../../ui'
import FacetteFiltre from './FacetteFiltre'

// Sentinelle « tous » : Radix Select interdit la valeur chaîne vide, donc on
// mappe "" (= aucun filtre) vers cette clé interne, transparente côté état.
const ALL = '__all'
const toSel = (v) => (v ? v : ALL)
const fromSel = (v) => (v === ALL ? '' : v)

// LB36 — « aucun filtre actif du tout » : source UNIQUE, partagée par la
// détection d'un « Effacer les filtres » (resync/annulation du débounce) et
// par `isDirty` (affichage du bouton) — jamais deux règles de comparaison.
// L5F-166 — les clés rangées sous « Plus de filtres ».
const CLES_PLUS = [
  'contact_preference', 'priorite', 'tag', 'score', 'relance', 'perdus', 'archived',
  'touche', 'tentatives',
]

// La vue d'urgence (`vue`) se choisit dans la rangée et le tri (`tri`) au pied :
// ce ne sont pas des filtres, « Effacer » les garde.
const isAllCleared = (f) => Object.keys(EMPTY_FILTERS)
  .every((k) => k === 'vue' || k === 'tri' || f[k] === EMPTY_FILTERS[k])

/** Tri de l'écran (kanban et liste), rangé au pied de la liste au bureau. */
export function TriLeads({ filters, setFilters, colonne, onChoisir }) {
  const choisir = (v) => { setFilters({ ...filters, tri: v }); onChoisir?.() }
  return (
    // Colonne triée dans le tableau : c'est elle qui est dite, aucun tri coché.
    <Select value={colonne ? '' : filters.tri ?? 'recent'} onValueChange={choisir}>
      <SelectTrigger className="fb-select" aria-label="Trier les leads">
        <SelectValue placeholder={colonne ? `Colonne « ${colonne} »` : undefined} />
      </SelectTrigger>
      <SelectContent>
        {TRI_OPTIONS.map(({ value, label }) => (
          <SelectItem key={value} value={value}>{label}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

// Barre de recherche/filtres partagée par les quatre vues — LB43 (retour
// fondateur) : anatomie Odoo 17 vérifiée à la source (SearchBar +
// SearchBarMenu). UNE ligne : recherche → « facettes » des filtres actifs
// (chip par dimension, ✕ pour la retirer) → chips fréquentes → UN SEUL
// bouton « Filtres ▾ » (Popover) portant TOUTES les dimensions — plus
// jamais 9 selects étalés sur plusieurs rangées.
// `leads` = liste NON filtrée, pour dériver les options disponibles.
// LB47 (fondateur, 2026-07-20) : `mobile` — la barre se réduit à
// [🔍 dépliable][Filtres ▾] (UNE ligne de chrome au téléphone) ; facettes,
// chips Mes leads/Rappels ET `panelTop` (le bandeau KPI passé par LeadsPage)
// déménagent EN TÊTE du panneau « Filtres ». VX223/224 (« chips toujours
// visibles ») SUPPLANTÉS par cette instruction fondateur explicite.
export default function FilterBar({ filters, setFilters, leads, mobile = false, panelTop = null, panelPlus = null, volet = null, rechercheHote, sansTri, archivesHors }) {
  // LB23 — recherche débouncée (blueprint D5/I7) : l'input reste un état
  // LOCAL (frappe instantanée, jamais bloquée) qui ne pousse `setFilters`
  // qu'après 250ms de pause — combiné à LB6 (viewProps mémoïsé), une frappe
  // ne recalcule/re-rend plus aucune carte tant que l'utilisatrice tape.
  // `useDeferredValue` (LeadsPage.jsx, VX187) reste un second étage : lui
  // absorbe le coût du RECALCUL une fois `filters.q` mis à jour.
  const [searchLocal, setSearchLocal] = useState(filters.q)
  // Resynchronise l'input quand `filters.q` change depuis L'EXTÉRIEUR
  // (« Effacer les filtres », vue enregistrée appliquée, URL collée — LB22) :
  // motif « adjust state during render » (lint v7 interdit le setState
  // synchrone en effet) — même pattern que SectionContact/ContextRail.
  const [prevQ, setPrevQ] = useState(filters.q)
  if (prevQ !== filters.q) {
    setPrevQ(filters.q)
    setSearchLocal(filters.q)
  }
  // LB36 — « Effacer les filtres » PENDANT le débounce ressuscitait la
  // recherche : quand l'effacement laisse `filters.q` INCHANGÉ (il était déjà
  // vide, seul un autre filtre était posé), le resync ci-dessus ne se
  // déclenche jamais — et le timer en vol ré-appliquait le texte tapé APRÈS
  // l'effacement. On détecte donc la RÉINITIALISATION COMPLÈTE (tous les
  // filtres ramenés à EMPTY_FILTERS) et on ramène le texte local ; comme
  // `searchLocal` est la SEULE dépendance de l'effet de débounce, React en
  // exécute le cleanup et le `clearTimeout` ANNULE le timer en vol (le
  // nouveau passage sort immédiatement, searchLocal === filters.q). Toujours
  // le motif « adjust state during render », jamais un setState-in-effect.
  // Gardé sur la RÉINITIALISATION seule (et non sur tout changement de
  // `filters`) pour ne jamais effacer une frappe en cours quand un AUTRE
  // filtre bouge, ni sur notre propre commit débouncé (qui pose `q`).
  const [prevFilters, setPrevFilters] = useState(filters)
  if (prevFilters !== filters) {
    setPrevFilters(filters)
    if (isAllCleared(filters) && searchLocal !== filters.q) setSearchLocal(filters.q)
  }
  useEffect(() => {
    if (searchLocal === filters.q) return undefined
    const t = setTimeout(() => setFilters((f) => ({ ...f, q: searchLocal })), 250)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- ne réagit qu'à la frappe locale, `filters`/`setFilters` lus au déclenchement (D-ENF22)
  }, [searchLocal])

  // Libellés de canaux depuis le référentiel géré (Paramètres → CRM) + statiques.
  const { options: canalOptions } = useCanaux()
  const owners = useMemo(() => {
    const set = new Set()
    for (const l of leads ?? []) {
      if (l.owner_nom) set.add(l.owner_nom)
    }
    return [...set].sort((a, b) => a.localeCompare(b, 'fr'))
  }, [leads])

  const tags = useMemo(() => {
    const set = new Set()
    for (const l of leads ?? []) {
      for (const t of tagList(l)) set.add(t)
    }
    return [...set].sort((a, b) => a.localeCompare(b, 'fr'))
  }, [leads])

  const setKey = (key) => (value) => setFilters({ ...filters, [key]: value })
  const setPerdus = (value) => setFilters({ ...filters, perdus: value })
  const setArchived = (value) => setFilters({ ...filters, archived: value })

  const isDirty = !isAllCleared(filters)

  // LB36 — l'effacement local vide AUSSI le texte de recherche tout de suite :
  // quand `filters` est DÉJÀ EMPTY_FILTERS (même référence), React court-circuite
  // le `setFilters` et FilterBar ne re-rend même pas — le resync ci-dessus ne
  // pourrait alors rien annuler. Un seul chemin d'effacement dans la barre.
  const clearAll = () => {
    setSearchLocal(EMPTY_FILTERS.q)
    setFilters({ ...EMPTY_FILTERS, vue: filters.vue, tri: filters.tri })
  }

  // La page pilote l'ouverture du panneau (Retour du téléphone) ; seul, le composant la garde.
  const voletLocal = useState(false)
  const [open, setOpen] = volet ?? voletLocal
  // Mobile : la recherche est une icône qui déplie l'input pleine largeur
  // (patron Odoo SearchBarToggler) — jamais une ligne permanente.
  const [searchOpen, setSearchOpen] = useState(false)
  // La pastille compte les filtres actifs : un par facette, chacune retirable
  // en un clic. La recherche, le tri, la vue et « Mes leads » ne comptent pas.
  const facets = buildLeadFacets(filters, canalOptions)
  const activeCount = facets.length

  // « Plus de filtres » : ouvert d'office quand l'un de ses filtres est actif.
  const [plusChoisi, setPlusChoisi] = useState(null)
  const plusOuvert = plusChoisi
    ?? CLES_PLUS.some((k) => filters[k] !== EMPTY_FILTERS[k])

  // Une ville par écriture, à l'accent et à la majuscule près.
  const villes = useMemo(() => {
    const parCle = new Map()
    for (const l of leads ?? []) {
      const cle = texteNormalise(l.ville)
      if (cle && !parCle.has(cle)) parCle.set(cle, l.ville.trim())
    }
    return [...parCle.values()].sort((a, b) => a.localeCompare(b, 'fr'))
      .map((v) => ({ value: v, label: v }))
  }, [leads])

  const facetChips = facets.map((f) => (
    <FacetteFiltre key={f.key} facette={f} onRetirer={() => setKey(f.key)(EMPTY_FILTERS[f.key])} />
  ))

  const champRecherche = (
    <div className={mobile ? 'fb-search fb-search-expanded' : 'fb-search'}>
      <Input
        type="search"
        leading={<Search />}
        placeholder="Nom, téléphone, ville…"
        aria-label="Chercher"
        value={searchLocal}
        onChange={(e) => setSearchLocal(e.target.value)}
      />
    </div>
  )

  return (
    <div className="fb-bar">
      {mobile && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-label="Rechercher"
          aria-expanded={searchOpen}
          onClick={() => setSearchOpen((v) => !v)}
        ><Search /></Button>
      )}
      {/* Au bureau, le champ se pose dans le bandeau de la page (`rechercheHote`,
          `null` tant que le bandeau n'est pas monté) ; seule, la barre le garde. */}
      {(!mobile || searchOpen) && (rechercheHote === undefined
        ? champRecherche
        : rechercheHote && createPortal(champRecherche, rechercheHote))}

      {/* LB43 — l'unique panneau de dimensions (Odoo SearchBarMenu) : le même
          Popover partout (desktop ET mobile) — plus de gabarit qui étale les
          selects en rangées. */}
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-expanded={open}
          >
            {mobile && <SlidersHorizontal />} Filtres
            {activeCount > 0 && <span className="count-badge">{activeCount}</span>}
            {!mobile && <ChevronDown aria-hidden="true" />}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="fb-panel w-80">
          {panelTop}
          {mobile && facets.length > 0 && (
            <div className="fb-panel-facets">{facetChips}</div>
          )}

      {/* Ordre fondateur 2026-09-01 — TRI de l'écran (kanban ET liste) :
          défaut « Plus récent d'abord » (le dernier lead arrivé en haut) ;
          priorité/score deviennent des choix, plus jamais un ordre imposé. */}
      {/* Au bureau, le tri vit au pied de la liste (`sansTri`). */}
      {!sansTri && <TriLeads filters={filters} setFilters={setFilters} />}

      <p className="fb-titre">Filtrer par</p>

      <Select value={toSel(filters.stage)} onValueChange={(v) => setKey('stage')(fromSel(v))}>
        <SelectTrigger className="fb-select" aria-label="Filtrer par étape">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>Toutes les étapes</SelectItem>
          {PIPELINE_STAGES.map((k) => (
            <SelectItem key={k} value={k}>{STAGE_LABELS[k] ?? k}</SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select value={toSel(filters.owner)} onValueChange={(v) => setKey('owner')(fromSel(v))}>
        <SelectTrigger className="fb-select" aria-label="Filtrer par responsable">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>Tous les responsables</SelectItem>
          <SelectItem value={SANS_RESPONSABLE}>Sans responsable</SelectItem>
          {owners.map(o => (
            <SelectItem key={o} value={o}>{o}</SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select value={toSel(filters.canal)} onValueChange={(v) => setKey('canal')(fromSel(v))}>
        <SelectTrigger className="fb-select" aria-label="Filtrer par canal">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>Tous les canaux</SelectItem>
          {canalOptions.map(({ value, label }) => (
            <SelectItem key={value} value={value}>{label}</SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select
        value={toSel(filters.type_installation)}
        onValueChange={(v) => setKey('type_installation')(fromSel(v))}
      >
        <SelectTrigger className="fb-select" aria-label="Filtrer par type d'installation">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>Tous les marchés</SelectItem>
          {Object.entries(TYPE_INSTALLATION_LABELS).map(([k, v]) => (
            <SelectItem key={k} value={k}>{v}</SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Combobox
        className="fb-ville"
        aria-label="Filtrer par ville"
        placeholder="Toutes les villes"
        searchPlaceholder="Chercher une ville…"
        emptyText="Aucune ville"
        options={villes}
        value={filters.ville || null}
        onChange={(v) => setKey('ville')(v ?? '')}
      />

      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="fb-plus"
        aria-expanded={plusOuvert}
        onClick={() => setPlusChoisi(!plusOuvert)}
      >
        {plusOuvert ? <ChevronDown aria-hidden="true" /> : <ChevronRight aria-hidden="true" />}
        Plus de filtres
      </Button>
      {plusOuvert && (
        <div className="fb-panel-plus">
          {panelPlus}

      <Select
        value={toSel(filters.contact_preference)}
        onValueChange={(v) => setKey('contact_preference')(fromSel(v))}
      >
        <SelectTrigger className="fb-select" aria-label="Filtrer par préférence de contact">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>Toute préférence de contact</SelectItem>
          <SelectItem value="phone_ok">☎ Rappel demandé</SelectItem>
          <SelectItem value="whatsapp_only">WhatsApp uniquement</SelectItem>
        </SelectContent>
      </Select>

      <Select value={toSel(filters.priorite)} onValueChange={(v) => setKey('priorite')(fromSel(v))}>
        <SelectTrigger className="fb-select" aria-label="Filtrer par priorité">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>Toutes priorités</SelectItem>
          {Object.entries(PRIORITE_LABELS).map(([k, v]) => (
            <SelectItem key={k} value={k}>{v}</SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select value={toSel(filters.tag)} onValueChange={(v) => setKey('tag')(fromSel(v))}>
        <SelectTrigger className="fb-select" aria-label="Filtrer par tag">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>Tous les tags</SelectItem>
          {tags.map(t => (
            <SelectItem key={t} value={t}>{t}</SelectItem>
          ))}
        </SelectContent>
      </Select>

      {/* L5F-276 — score : même clé `score` que la puce « Chauds », un seul
          choix ; re-choisir le choix actif l'enlève. */}
      <Segmented
        size="sm"
        aria-label="Filtre score"
        value={filters.score}
        onChange={(v) => setKey('score')(v === filters.score ? EMPTY_FILTERS.score : v)}
        options={[
          { value: 'chaud', label: 'Score chaud' },
          { value: 'froid', label: 'Score froid' },
        ]}
      />

      {/* LB24 — le Segmented relance gagne « Aujourd'hui » (miroir de la
          tuile KPI « Dû aujourd'hui », même clé de filtre — un seul état de
          filtres, KPI et FilterBar restent parfaitement synchronisés). */}
      <Segmented
        size="sm"
        aria-label="Filtre relance"
        value={filters.relance || ''}
        onChange={setKey('relance')}
        options={[
          { value: '', label: 'Toutes relances' },
          { value: 'aujourdhui', label: "Aujourd'hui" },
          { value: 'retard', label: 'En retard' },
          { value: 'semaine', label: 'Cette semaine' },
        ]}
      />

      <Segmented
        size="sm"
        aria-label="Filtre leads perdus"
        value={filters.perdus}
        onChange={setPerdus}
        options={[
          { value: 'avec', label: 'Avec perdus' },
          { value: 'sans', label: 'Sans perdus' },
          { value: 'seuls', label: 'Perdus seuls' },
        ]}
      />

      <Segmented
        size="sm"
        aria-label="Filtre leads archivés"
        value={filters.archived ?? 'actifs'}
        onChange={setArchived}
        options={[
          { value: 'actifs', label: 'Actifs' },
          { value: 'tous', label: 'Tous' },
          { value: 'seuls', label: 'Archivés' },
        ]}
      />
        </div>
      )}

      {isDirty && (
        <Button
          type="button"
          variant="link"
          size="sm"
          className="fb-clear"
          onClick={clearAll}
        >
          Effacer les filtres
        </Button>
      )}
        </PopoverContent>
      </Popover>

      {/* Incident 02/10/2026 — un lead archivé « avait disparu » : le seul
          chemin vers les archivés était la dernière rangée du panneau
          « Filtres ». Accès VISIBLE, à côté de « Filtres », sur la MÊME
          dimension serveur (`archived`) — bascule Archivés ⇄ Actifs. Au
          téléphone : icône seule, la barre reste sur une ligne. */}
      <Button
        type="button"
        variant={filters.archived === 'seuls' ? 'default' : 'outline'}
        size="sm"
        aria-pressed={filters.archived === 'seuls'}
        data-vue-cle="bouton_archives"
        data-hors-rangee={archivesHors || undefined}
        aria-label={filters.archived === 'seuls' ? 'Revenir aux leads actifs' : 'Voir les leads archivés'}
        title={filters.archived === 'seuls'
          ? 'Revenir aux leads actifs'
          : 'Voir les leads archivés (ouvrez-en un puis « ⋯ → Restaurer »)'}
        onClick={() => setArchived(filters.archived === 'seuls' ? 'actifs' : 'seuls')}
      >
        <Archive aria-hidden="true" />{!mobile && ' Archivés'}
      </Button>
    </div>
  )
}
