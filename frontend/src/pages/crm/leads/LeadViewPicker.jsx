import { ChevronDown, Link2 } from 'lucide-react'
import {
  Button,
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuSeparator, DropdownMenuLabel,
} from '../../../ui'
import { toastSuccess, toastError } from '../../../lib/toast'

// L5F-163 — « Autres listes » : les listes hors de « À traiter », puis les vues
// enregistrées du compte (★ rang 1 = défaut de connexion, ▲▼ réordonner, lien,
// ✕ supprimer) et « Enregistrer la vue actuelle… ». Le bouton prend le nom de
// la liste ou de la vue affichée. Tout l'état vit dans la page.
export default function LeadViewPicker({
  activeName, savedViews, listes, onListe, open, onOpenChange,
  onApply, onSave, onMove, onDelete, buildShareUrl, erreurLecture,
}) {
  const copyLink = async (v) => {
    if (!buildShareUrl) return
    try {
      await navigator.clipboard.writeText(buildShareUrl(v))
      toastSuccess('Lien copié.')
    } catch {
      toastError('Copie du lien impossible.')
    }
  }

  return (
    <DropdownMenu open={open} onOpenChange={onOpenChange}>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant={activeName ? 'default' : 'outline'}
          className="lvp-trigger"
          aria-label={activeName ? `Autres listes : ${activeName}` : 'Autres listes'}
        >
          <span className="lvp-name">{activeName ?? 'Autres listes'}</span>
          <ChevronDown aria-hidden="true" className="lvp-chevron" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="lvp-menu">
        {listes.map((l) => (
          <DropdownMenuItem
            key={l.cle}
            className="lvp-liste"
            aria-current={l.active ? 'true' : undefined}
            onSelect={() => onListe(l.cle)}
          >
            {l.libelle}
            {l.compte != null && ' '}
            {l.compte != null && <span className="lvp-compte">{l.compte}</span>}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuLabel>Mes vues enregistrées</DropdownMenuLabel>
        {/* L5F-110 — « pas lue » n'est pas « aucune vue ». */}
        {erreurLecture && savedViews.length === 0 && (
          <p className="px-2 py-1 text-sm text-destructive" role="status" data-testid="vues-illisibles">
            Vos vues enregistrées n’ont pas pu être lues.
          </p>
        )}
        {savedViews.map((v, i) => (
          <div key={v.name} className="lvp-row">
            <DropdownMenuItem className="lvp-apply" onSelect={() => onApply(v)}>
              {i === 0 && (
                <span className="lp-saved-view-star" title="Vue par défaut à chaque connexion">★</span>
              )}
              {v.name}
            </DropdownMenuItem>
            <div className="lvp-row-actions">
              <button
                type="button" className="lp-saved-view-move"
                disabled={i === 0}
                aria-label={`Monter la vue ${v.name} (le rang 1 est le défaut de connexion)`}
                title="Monter"
                onClick={() => onMove(v, -1)}
              >▲</button>
              <button
                type="button" className="lp-saved-view-move"
                disabled={i === savedViews.length - 1}
                aria-label={`Descendre la vue ${v.name}`}
                title="Descendre"
                onClick={() => onMove(v, 1)}
              >▼</button>
              {buildShareUrl && (
                <button
                  type="button" className="lp-saved-view-share"
                  aria-label={`Copier le lien de la vue ${v.name}`}
                  title="Copier le lien"
                  onClick={() => copyLink(v)}
                ><Link2 aria-hidden="true" size={12} /></button>
              )}
              <button
                type="button" className="lp-saved-view-del"
                aria-label={`Supprimer la vue ${v.name}`}
                onClick={() => onDelete(v.name)}
              >✕</button>
            </div>
          </div>
        ))}
        {savedViews.length > 0 && <DropdownMenuSeparator />}
        <DropdownMenuItem onSelect={onSave}>
          ⭐ Enregistrer la vue actuelle…
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
