import { useCallback, useContext, useMemo } from 'react'
import { Button } from '../../../ui'
import { filtrerLeads, VUES_URGENCE } from './vuesLeads'
import { NombresExacts } from './nombresExacts'

// L5F-163 — LA rangée des vues : les vues d'urgence puis « Mes leads ». Une
// vue ne porte un nombre que s'il est exact (`comptes`, voir vuesLeads.js).
export function RangeeVues({ filters, comptes, onVue, onMesLeads, cles, mesLeads = true, enTrop }) {
  const puce = (cle, libelle, pressee, onClick) => (
    <Button
      key={cle}
      type="button"
      variant={pressee ? 'default' : 'outline'}
      size="sm"
      className={`lp-puce lp-puce-${cle}`}
      aria-pressed={pressee}
      data-vue-cle={cle}
      data-hors-rangee={enTrop?.has(cle) || undefined}
      onClick={onClick}
    >
      {libelle}
      {comptes[cle] != null && ' '}
      {comptes[cle] != null && <span className="lp-puce-n">{comptes[cle]}</span>}
    </Button>
  )
  return (
    <div className="lp-quick-chips lp-rangee-vues" role="group" aria-label="Vues de la liste">
      {VUES_URGENCE.filter((v) => !cles || cles.includes(v.cle))
        .map((v) => puce(v.cle, v.libelle, filters.vue === v.cle, () => onVue(v.cle)))}
      {mesLeads && puce('mesLeads', 'Mes leads', !!filters.mesLeads, onMesLeads)}
    </div>
  )
}

// Les filtres rapides qui ne sont pas des vues : rangés en tête du panneau
// « Filtres ». Chacun lit et écrit le même état `filters` que le reste.
export default function QuickFilterChips({ leads, filters, setFilters, myUsername }) {
  const exact = useContext(NombresExacts)
  const countWith = useCallback((overrides) => filtrerLeads(
    leads, { ...filters, ...overrides }, { myUsername },
  ).length, [leads, filters, myUsername])

  const chaudsCount = useMemo(
    () => countWith({ score: 'chaud' }),
    [countWith],
  )
  // MRY16 — moteur de relances (crm.RelanceEtape) : distinct des chips
  // « Dû aujourd'hui »/« En retard » ci-dessus (qui lisent `relance_date`,
  // le rappel manuel unique) — ceux-ci lisent la cadence structurée.
  const toucheDueCount = useMemo(
    () => countWith({ touche: 'due' }),
    [countWith],
  )
  const tentatives7PlusCount = useMemo(
    () => countWith({ tentatives: '7plus' }),
    [countWith],
  )

  const toggleChauds = () => setFilters((f) => ({
    ...f, score: f.score === 'chaud' ? '' : 'chaud',
  }))
  const rappelsActifs = filters.contact_preference === 'phone_ok'
  const toggleRappels = () => setFilters((f) => ({
    ...f, contact_preference: rappelsActifs ? '' : 'phone_ok',
  }))
  const toggleToucheDue = () => setFilters((f) => ({
    ...f, touche: f.touche === 'due' ? '' : 'due',
  }))
  const toggleTentatives7Plus = () => setFilters((f) => ({
    ...f, tentatives: f.tentatives === '7plus' ? '' : '7plus',
  }))

  const chips = [
    { key: 'rappels', label: '☎ Rappels', pressed: rappelsActifs, onClick: toggleRappels, className: 'fb-chip-rappels' },
    { key: 'chauds', label: 'Chauds', pressed: filters.score === 'chaud', onClick: toggleChauds, count: chaudsCount },
    { key: 'touche-due', label: 'Touche due', pressed: filters.touche === 'due', onClick: toggleToucheDue, count: toucheDueCount },
    { key: 'tentatives-7plus', label: '≥ 7 tentatives', pressed: filters.tentatives === '7plus', onClick: toggleTentatives7Plus, count: tentatives7PlusCount },
  ]

  return (
    <div className="lp-quick-chips" role="group" aria-label="Filtres rapides du pipeline">
      {chips.map((c) => (
        <Button
          key={c.key}
          type="button"
          variant={c.pressed ? 'default' : 'outline'}
          size="sm"
          className={c.className}
          aria-pressed={c.pressed}
          onClick={c.onClick}
        >
          {c.label}
          {exact && c.count > 0 && <span className="count-badge">{c.count}</span>}
        </Button>
      ))}
    </div>
  )
}
