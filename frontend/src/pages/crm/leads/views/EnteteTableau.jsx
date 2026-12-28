// En-tête du tableau des leads : case « tout sélectionner » et titres triables.
import { Checkbox } from '../../../../ui'

function SortableTh({ col, label, sort, onSort, className, help }) {
  const active = sort.key === col
  return (
    <th className={className} aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
      {/* `help` reste HORS du bouton de tri : deux éléments interactifs ne
          s'imbriquent jamais (<button> dans <button> serait invalide). */}
      <span className="inline-flex items-center gap-1">
        <button type="button" className="lv-th-btn" onClick={() => onSort(col)}>
          {label}
          <span className="lv-sort-ind" aria-hidden="true">
            {active ? (sort.dir === 'asc' ? '▲' : '▼') : ''}
          </span>
        </button>
        {help}
      </span>
    </th>
  )
}

export default function EnteteTableau({
  theadRef, colonnes, sort, onSort, avecSelection, toutCoche, onToutCocher,
}) {
  return (
    <thead ref={theadRef}>
      <tr>
        {avecSelection && (
          <th className="lv-check-col">
            <Checkbox
              aria-label="Tout sélectionner"
              checked={toutCoche}
              onCheckedChange={onToutCocher}
            />
          </th>
        )}
        {colonnes.map((c) => (c.tri ? (
          <SortableTh
            key={c.id} col={c.id} label={c.header} sort={sort} onSort={onSort}
            className={c.classeEntete} help={c.Aide ? <c.Aide /> : undefined}
          />
        ) : (
          <th key={c.id} className={c.classeEntete}>{c.header}</th>
        )))}
      </tr>
    </thead>
  )
}
