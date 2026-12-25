import { Send } from 'lucide-react'
import { Button, Input } from '../../../ui'
import { fuseauMaroc } from '../../../lib/dateLocale'
import { grouperSorties, phraseDuChangement } from './phrases'

/* « Historique » du chantier : présentation pure du contenu de la section.
   La liste, la saisie et l'envoi appartiennent à l'appelant. */
function timeAgo(iso) {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000)
  if (mins < 1) return "à l'instant"
  if (mins < 60) return `il y a ${mins} min`
  const h = Math.round(mins / 60)
  if (h < 24) return `il y a ${h} h`
  return new Date(iso).toLocaleDateString('fr-FR', { timeZone: fuseauMaroc(iso) })
}

export default function HistoriqueChantier({ historique = [], note, onNote, onEnvoyer, peutNoter }) {
  const lignes = grouperSorties(historique)
  return (
    <>
      {/* Sans droit de noter, pas de champ : une saisie sans bouton se perd. */}
      {peutNoter ? (
        <div className="flex gap-2">
          <Input aria-label="Écrire une note" placeholder="Écrire une note…"
                 value={note} onChange={(e) => onNote(e.target.value)}
                 onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); onEnvoyer() } }} />
          <Button variant="outline" onClick={() => onEnvoyer()}><Send /> Noter</Button>
        </div>
      ) : null}
      <div className="flex flex-col gap-2">
        {lignes.length === 0 && <p className="text-sm text-muted-foreground">Aucune activité pour le moment.</p>}
        {lignes.map((a) => (
          <div key={a.id} className="border-b border-border pb-2 text-sm last:border-0">
            {a.kind === 'note' && <span>📝 <strong>Note&nbsp;:</strong> {a.body}</span>}
            {a.kind === 'creation' && <span>✨ {a.body}</span>}
            {a.kind === 'modification' && (
              <span>✏️ {phraseDuChangement({ libelle: a.field_label || a.field, avant: a.old_value, apres: a.new_value })}</span>
            )}
            {a.kind === 'sortie' && <span>{a.texte}</span>}
            <span className="ml-1 text-xs text-muted-foreground">
              — {a.user_nom ? `par ${a.user_nom} · ` : ''}{timeAgo(a.created_at)}
            </span>
          </div>
        ))}
      </div>
    </>
  )
}
