/* DT-23, DT-44 — une ligne de la liste des documents : la case, la vignette ou
   l'icône, le nom sur une ligne avec son type, son client, son auteur et sa date
   dessous ; les gestes à droite, ou sous le nom quand la place manque. */
import { Lock, ShieldAlert } from 'lucide-react'
import { Badge } from '../../ui'
import { detailsDuDocument } from '../../components/provenancePiece'
import Vignette from '../../components/Vignette'
import NomDeFichier from '../../ui/NomDeFichier'
import DocumentActions from './DocumentActions'

/** DT-48 — une case à cocher dont la cible fait 32 px, 44 au doigt. */
function Case({ libelle, ...props }) {
  return (
    <label className="grid size-8 cursor-pointer max-md:size-11 place-items-center">
      <input type="checkbox" aria-label={libelle} {...props} />
    </label>
  )
}

export function EnteteDocuments({ toutCoche, onToutCocher }) {
  return (
    <>
      {/* XGED14 — tout sélectionner. */}
      <th scope="col" className="w-10 pl-2 max-md:pl-0"><Case libelle="Tout sélectionner" checked={toutCoche} onChange={onToutCocher} /></th>
      <th scope="col" className="px-2 text-left">Document</th>
    </>
  )
}

function Avertissement({ doc: d }) {
  if (!d.est_verrouille_avertissement) return null
  return (
    <Badge tone="warning" className="ml-1.5 inline-flex items-center gap-0.5">
      <ShieldAlert className="size-3" aria-hidden="true" /> Ne pas modifier
    </Badge>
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

export default function LigneDocument({ doc: d, coche, onCocher, gestes, peutGerer, ouvert }) {
  return (
    <tr className={ouvert ? 'bg-muted/60' : undefined}>
      <td className="w-10 pl-2 pt-2 align-top max-md:pl-0">
        <Case libelle={`Sélectionner ${d.nom}`} checked={coche} onChange={() => onCocher(d.id)} />
      </td>
      <td className="px-2 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <Vignette source="document" id={d.id} mime={d.derniere_mime} />
          <div className="grid min-w-0 flex-1 basis-56 gap-0.5">
            {/* GED14 — clic sur le nom → aperçu du document. */}
            <button type="button" aria-label={d.nom} aria-current={ouvert || undefined} data-document={d.id}
              className="flex min-h-6 min-w-0 items-center text-left font-medium max-md:min-h-11 hover:underline" onClick={() => gestes.apercu(d)}>
              <NomDeFichier nom={d.nom} />
            </button>
            <p className="text-xs text-muted-foreground">{detailsDuDocument(d)}<Reserve doc={d} /><Avertissement doc={d} /></p>
          </div>
          <DocumentActions doc={d} gestes={gestes} peutGerer={peutGerer} />
        </div>
      </td>
    </tr>
  )
}
