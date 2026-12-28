// Sélecteur de vue de la barre : « Liste » | « Par étape » en radiogroupe
// (`ui/Segmented` : roving tabindex, flèches/Home/End), puis « Autres vues »
// en menu pour le calendrier, la carte, les graphiques et la prévision, et —
// sur grand écran — le mode « Plein écran » (Échap en sort).
import { LayoutList, Columns3, Calendar, BarChart3, Map, CalendarClock, ChevronDown, Maximize2, Minimize2 } from 'lucide-react'
import {
  Button, Segmented, DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuSeparator,
} from '../../../ui'

// Exportée : le menu ⋯ du téléphone rend ces MÊMES vues en items (jamais une
// 2e liste déclarée ailleurs).
// eslint-disable-next-line react-refresh/only-export-components -- constante co-localisée (même motif que STAGE_PROBABILITY, KanbanView.jsx) (D-ENF22)
export const VIEWS = [
  { value: 'liste', label: 'Liste', icon: LayoutList, hint: 'la vue la plus dense' },
  { value: 'kanban', label: 'Par étape', icon: Columns3 },
  { value: 'calendrier', label: 'Calendrier', icon: Calendar },
  { value: 'carte', label: 'Carte', icon: Map },  // FG37
  { value: 'graphique', label: 'Graphiques', icon: BarChart3 },
  { value: 'prevision', label: 'Prévision', icon: CalendarClock },  // XSAL15
]

const DIRECTES = VIEWS.slice(0, 2)
const AUTRES = VIEWS.slice(2)

export default function ViewSwitcher({ view, setView, pleinEcran }) {
  const autre = AUTRES.find((v) => v.value === view)
  return (
    <div className="vs-group">
      <Segmented
        className="vs-seg"
        size="sm"
        aria-label="Changer de vue"
        value={view}
        onChange={setView}
        options={DIRECTES.map(({ value, label, icon, hint }) => ({
          value,
          icon,
          label,
          title: hint ? `${label} — ${hint}` : undefined,
        }))}
      />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className={`vs-autres${autre ? ' is-on' : ''}`}
            aria-label={autre ? `Autres vues — vue active : ${autre.label}` : undefined}
          >
            Autres vues <ChevronDown aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {AUTRES.map((v) => {
            const Icon = v.icon
            return (
              <DropdownMenuItem
                key={v.value}
                onSelect={() => setView(v.value)}
                aria-current={view === v.value ? 'true' : undefined}
              >
                <Icon aria-hidden="true" /> {v.label}{view === v.value ? ' ✓' : ''}
              </DropdownMenuItem>
            )
          })}
          {pleinEcran && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                title={pleinEcran.actif ? 'Quitter le plein écran (Échap)' : 'Tout le funnel d’un regard'}
                onSelect={pleinEcran.basculer}
              >
                {pleinEcran.actif
                  ? <><Minimize2 aria-hidden="true" /> Quitter le plein écran</>
                  : <><Maximize2 aria-hidden="true" /> Plein écran</>}
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
