/* DT-23 — une ligne de la liste des documents. Tant que l'arbre et les
   colonnes ne tiennent pas côte à côte : la case, puis le nom avec sa date et ses
   gestes dessous ; rien ne sort de l'écran. */
import { FileText, Lock } from 'lucide-react'
import { Badge } from '../../ui'
import { formatDate } from '../../lib/format'
import DocumentActions from './DocumentActions'

export const LISTE_ETROITE = '(max-width: 1439px)'

export function EnteteDocuments({ etroit, toutCoche, onToutCocher }) {
  return (
    <>
      <th scope="col" className="w-8 py-2 pl-3">
        {/* XGED14 — tout sélectionner. */}
        <input type="checkbox" aria-label="Tout sélectionner" checked={toutCoche} onChange={onToutCocher} />
      </th>
      <th scope="col" className="px-2 text-left">Document</th>
      {!etroit && (
        <>
          <th scope="col" className="px-2 text-left">Versions</th>
          <th scope="col" className="px-2 text-left">Créé par</th>
          <th scope="col" className="px-2 text-left">Mis à jour</th>
          <th scope="col" aria-label="Actions" />
        </>
      )}
    </>
  )
}

function Reserve({ doc: d }) {
  if (!d.is_locked) return null
  return (
    <Badge tone="warning" className="ml-1.5 inline-flex items-center gap-0.5">
      <Lock className="size-3" aria-hidden="true" /> {d.locked_by_nom ? d.locked_by_nom : 'réservé'}
    </Badge>
  )
}

export default function LigneDocument({ doc: d, etroit, coche, onCocher, gestes, peutGerer }) {
  const actions = <DocumentActions doc={d} gestes={gestes} peutGerer={peutGerer} />
  return (
    <tr>
      <td className={`w-8 pl-3${etroit ? ' pt-3 align-top' : ''}`}>
        <input type="checkbox" aria-label={`Sélectionner ${d.nom}`} checked={coche} onChange={() => onCocher(d.id)} />
      </td>
      <td className={`px-2 py-1.5 font-medium${etroit ? '' : ' w-full'}`}>
        {/* GED14 — clic sur le nom → aperçu du document. */}
        <button type="button" className="flex items-center gap-1.5 text-left hover:underline" onClick={() => gestes.apercu(d)}>
          <FileText className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span className="min-w-0 [overflow-wrap:anywhere]">{d.nom}</span>
        </button>
        {etroit && (
          <div className="grid gap-1 pb-2 font-normal">
            <p className="text-xs text-muted-foreground">{[formatDate(d.updated_at), d.derniere_version && `v${d.derniere_version}`, d.created_by_nom].filter(Boolean).join(' · ')}<Reserve doc={d} /></p>
            {actions}
          </div>
        )}
      </td>
      {!etroit && (
        <>
          <td className="whitespace-nowrap px-2">{d.version_count ?? 0}{d.derniere_version ? ` (v${d.derniere_version})` : ''}</td>
          <td className="whitespace-nowrap px-2">{d.created_by_nom || '—'}<Reserve doc={d} /></td>
          <td className="whitespace-nowrap px-2">{formatDate(d.updated_at)}</td>
          <td className="pr-2 text-right">{actions}</td>
        </>
      )}
    </tr>
  )
}
