// TT-49 — au téléphone, une carte par ligne à la place du tableau : mêmes colonnes, mêmes cellules, rien à faire défiler
// de côté. `zone` d'une colonne : 'titre', 'info' ou 'actions' (sans zone : la colonne ne sert qu'au bureau).
export default function CartesTelephone({ columns, rows, getRowKey, 'aria-label': ariaLabel }) {
  const cellules = (ligne, zone) => columns
    .filter((c) => c.zone === zone)
    .map((c) => ({ key: c.key, contenu: c.cell(ligne) }))
    .filter((c) => c.contenu && c.contenu !== '—')
    .map((c) => <span key={c.key}>{c.contenu}</span>)
  return (
    <ul aria-label={ariaLabel}>
      {rows.map((ligne, i) => (
        <li key={getRowKey(ligne, i)} className="flex flex-col gap-2 border-b border-border/60 px-3 py-3 text-sm last:border-b-0">
          <div className="break-words font-medium">{cellules(ligne, 'titre')}</div>
          <div className="flex flex-wrap items-center gap-2 text-muted-foreground">{cellules(ligne, 'info')}</div>
          <div className="flex flex-wrap items-center gap-2">{cellules(ligne, 'actions')}</div>
        </li>
      ))}
    </ul>
  )
}
