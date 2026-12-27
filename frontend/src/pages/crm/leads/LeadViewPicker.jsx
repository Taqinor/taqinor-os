import { ChevronDown, Link2 } from 'lucide-react'
import {
  Button,
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuSeparator,
} from '../../../ui'
import { toastSuccess, toastError } from '../../../lib/toast'

// LB50 — LE TITRE EST LE SÉLECTEUR DE VUES (patron Twenty/Attio/Folk,
// docs/design/leads-cockpit-blueprint.md) : `[Pipeline · 143 ▾]`. Le trigger
// porte le nom de la vue ACTIVE (« Pipeline » par défaut, sinon le nom de la
// SavedView appliquée) + le compteur filtré ; le menu porte les vues du
// compte (★ rang 1 = défaut de connexion, ▲▼ réordonner, 🔗 copier le lien,
// ✕ supprimer) + « ⭐ Enregistrer la vue actuelle… ». Il remplace le <h2>,
// les chips SavedViewsBar inline ET l'item ⋯ « Enregistrer » — desktop ET
// mobile. Pure re-présentation : tout l'état vit dans LeadsPage
// (useAccountViews + applySavedView/saveCurrentView/moveSavedView/
// deleteSavedView/buildShareUrl).
export default function LeadViewPicker({
  activeName, count, savedViews,
  onApply, onSave, onMove, onDelete, buildShareUrl, onOpenChange, erreurLecture,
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

  // L5F-108 — liste jamais lue : le nombre n'est pas connu (`null`), on n'en affiche aucun.
  const compteConnu = count != null

  return (
    <DropdownMenu onOpenChange={onOpenChange}>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          className="lvp-trigger"
          // le nom lu porte aussi le compteur affiché ; l'espace en tête du compteur sépare les deux textes pour le
          // lecteur (sinon « Pipeline143 », un seul mot pour axe-core 4.14) et n'est pas rendu (début de ligne)
          aria-label={`Vues — vue active : ${activeName}${compteConnu ? ` ${count}` : ''}`}
        >
          <span className="lvp-name">{activeName}</span>
          {compteConnu && <span className="count-badge">{` ${count}`}</span>}
          <ChevronDown aria-hidden="true" className="lvp-chevron" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="lvp-menu">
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
