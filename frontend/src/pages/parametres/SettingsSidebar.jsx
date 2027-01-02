// VX35 — Sidebar verticale des Paramètres (remplace le TabsList plat scrollable).
// Architecture d'information ≤ 2 niveaux (façon Stripe/Linear) : familles
// (SETTINGS_GROUPS) → onglets. La recherche existante est rendue EN TÊTE de la
// sidebar via le slot `searchSlot` (aucune logique de recherche ici : elle reste
// dans ParametresEntreprise / searchSettings, inchangée).
//
// Contrat : les clés d'onglets ne changent pas ; `onSelect(key)` reçoit la même
// clé que celle passée jusqu'ici à setTab, donc le rendu du formulaire est
// identique. `groupTabs()` garantit qu'aucun onglet ne disparaît (fallback
// « Société »).
//
// TP-02 — sous `md` (téléphone) la liste est derrière un bouton : le contenu
// passe d'abord, le choix (onglet ou résultat de recherche) la referme et rend
// le focus au bouton. À partir de `md`, le choix remonte la page (TP-21).
import { useId, useRef, useState } from 'react'
import { Menu } from 'lucide-react'
import { Link } from 'react-router-dom'
import { cn } from '../../lib/cn'

export default function SettingsSidebar({ groups, activeTab, onSelect, onRemonter, searchSlot }) {
  const [ouvert, setOuvert] = useState(false)
  const boutonRef = useRef(null)
  const panneauId = useId()
  const courante = groups.flatMap(g => g.tabs).find(t => t.key === activeTab)?.label
    // Un écran ouvert d'ailleurs que de ce menu (l'export, par exemple).
    ?? 'Menu des réglages'
  // Fermée = bureau ou rien à faire : ni focus ni défilement.
  const refermer = () => {
    if (!ouvert) return
    setOuvert(false)
    boutonRef.current?.focus({ preventScroll: true })
    boutonRef.current?.scrollIntoView?.({ block: 'start' })
  }

  const liste = (
    <div className="flex flex-col gap-4">
      {groups.map(group => (
        <div key={group.key} data-famille={group.key}>
          {group.label && (
            <h3 className="mb-1 px-3 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              {group.label}
            </h3>
          )}
          <ul className="flex flex-col gap-0.5">
            {group.tabs.map(t => {
              const active = t.key === activeTab
              const classes = cn(
                'flex w-full items-center rounded-md px-3 py-1.5 max-md:min-h-11 text-left text-sm transition-colors',
                active
                  ? 'bg-accent font-medium text-foreground'
                  : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground',
              )
              // TP-25 — `to` : une page à route propre, ouverte par son adresse.
              if (t.to) {
                return (
                  <li key={t.key}><Link to={t.to} aria-current={active ? 'page' : undefined} className={classes}>{t.label}</Link></li>
                )
              }
              return (
                <li key={t.key}>
                  <button
                    type="button"
                    onClick={() => onSelect(t.key)}
                    aria-current={active ? 'page' : undefined}
                    className={classes}
                  >
                    {t.label}
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </div>
  )

  return (
    <nav aria-label="Sections des paramètres" className="pe-settings-sidebar w-full shrink-0 md:w-64"
      onKeyDown={e => { if (e.key === 'Escape') refermer() }}
    >
      <button
        ref={boutonRef}
        type="button"
        aria-expanded={ouvert}
        aria-controls={panneauId}
        onClick={() => setOuvert(o => !o)}
        className="flex min-h-11 w-full items-center gap-3 rounded-md border border-border bg-card px-3 text-left text-sm font-medium text-foreground md:hidden"
      >
        <Menu className="size-5 shrink-0" aria-hidden="true" />
        <span className="sr-only">Menu des sections, section affichée : </span>
        <span className="min-w-0 truncate">{courante}</span>
      </button>
      <div
        id={panneauId}
        className={cn('max-md:mt-3', !ouvert && 'max-md:hidden')}
        onClick={e => {
          if (!e.target.closest('li button, li a, [data-resultat-reglage]')) return
          // Panneau cliquable alors qu'il n'est pas « ouvert » : c'est le bureau.
          if (ouvert) refermer()
          else onRemonter?.()
        }}
      >
        {searchSlot && <div className="mb-3">{searchSlot}</div>}
        {liste}
      </div>
    </nav>
  )
}
