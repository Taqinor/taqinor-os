import { useState } from 'react'
import { Pencil, Send, Trash2 } from 'lucide-react'
import { Badge, Button, IconButton } from '../../../ui'
import { formatDate } from '../../../lib/format'
import FormulaireAnnonce from './FormulaireAnnonce'
import QuiALu from './QuiALu'

/* Une annonce de la liste ; un brouillon se corrige sur place. */
export default function LigneAnnonce({ annonce: a, estAdmin, onPublier, onSupprimer, onChangee }) {
  const [correction, setCorrection] = useState(false)
  const [etape, setEtape] = useState('')
  const publier = async () => {
    try { await onPublier(a, setEtape) } finally { setEtape('') }
  }
  const classe = 'flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 text-sm'

  if (correction && !a.publiee) {
    return (
      <li className={classe}>
        <FormulaireAnnonce annonce={a} estAdmin={estAdmin} onAnnuler={() => setCorrection(false)}
                           onEnregistree={() => { setCorrection(false); onChangee() }} />
      </li>
    )
  }
  return (
    <li className={classe}>
      <span className="flex min-w-0 flex-wrap items-center gap-2">
        <span className="font-medium">{a.titre}</span>
        <span className="text-muted-foreground">{a.cible_noms?.join(', ') || a.cible_type_label}</span>
        <Badge tone={a.publiee ? 'success' : 'neutral'}>{a.publiee ? 'Publiée' : 'Brouillon'}</Badge>
        {a.lecture_obligatoire && <Badge tone="warning">Lecture obligatoire</Badge>}
        {!a.publiee && a.jour_publication && (
          <span className="text-muted-foreground">{`Partira le ${formatDate(a.jour_publication)} à 8 h`}</span>
        )}
        {a.jour_fin && (
          <span className="text-muted-foreground">
            {a.is_expiree ? 'Terminée le ' : 'Jusqu’au '}{formatDate(a.jour_fin)}
          </span>
        )}
        {a.corps && <span className="w-full whitespace-pre-line text-muted-foreground">{a.corps}</span>}
      </span>
      <span className="ml-auto flex flex-wrap items-center justify-end gap-1.5">
        <span role="status" className="text-muted-foreground">{etape}</span>
        {estAdmin && !a.publiee && (
          <>
            <Button type="button" variant="outline" size="sm" onClick={() => setCorrection(true)} disabled={!!etape}
                    aria-label={`Modifier : ${a.titre}`}>
              <Pencil className="size-3.5" /> Modifier
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={publier} loading={!!etape}
                    aria-label={`Publier : ${a.titre}`}>
              {!etape && <Send className="size-3.5" />} Publier
            </Button>
          </>
        )}
        {estAdmin && (
          <IconButton size="md" variant="ghost" label={`Supprimer : ${a.titre}`}
                      className="text-destructive hover:text-destructive"
                      onClick={() => onSupprimer(a)} disabled={!!etape}>
            <Trash2 className="size-4" />
          </IconButton>
        )}
      </span>
      {estAdmin && a.publiee && a.lecture_obligatoire && <QuiALu annonce={a} />}
    </li>
  )
}
