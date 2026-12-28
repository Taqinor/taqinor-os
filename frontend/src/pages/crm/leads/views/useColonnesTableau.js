// Colonnes du tableau des leads : choix gardé dans le navigateur et listes rendues.
import { useEffect, useMemo, useReducer } from 'react'
// LB19 — choix de colonnes persisté : import DIRECT de deux pièces du
// moteur ui/datatable (blueprint D4, zéro fork) — `useColumnPrefs`
// (persistance localStorage) + `ColumnManager`/`columnStateReducer`/
// `initColumnState` (UI + réducteur pur d'état des colonnes). Explicitement
// PAS `DataTable`/`FilterBuilder`/`urlState` : un seul état de filtres pour
// toute la page (D5), cette liste n'en emprunte rien d'autre.
import { useColumnPrefs } from '../../../../ui/datatable/useColumnPrefs'
import { columnStateReducer, initColumnState } from '../../../../ui/datatable'
import { LIST_COLUMNS } from './colonnesLeads'

// Nouvelle clé : les colonnes de la maquette et « Actions ». L'ancienne n'est que lue,
// jamais réécrite.
const CLE = 'leads.columns.v2'
const ANCIENNE_CLE = 'leads.columns'

const parDefaut = (colonnes) => ({
  ...initColumnState(colonnes),
  hidden: Object.fromEntries(
    colonnes.filter((c) => c.masqueeParDefaut).map((c) => [c.id, true]),
  ),
})

// « Réinitialiser les colonnes » revient au premier affichage, pas à tout.
const reducteur = (etat, action) => (
  action.type === 'reset' ? parDefaut(LIST_COLUMNS) : columnStateReducer(etat, action)
)

export default function useColonnesTableau() {
  // LB19 — état des colonnes : préférences localStorage lues UNE FOIS au
  // montage (`useColumnPrefs`, clé `taqinor.leads.columns…`) puis pilotées
  // par le réducteur PUR du moteur (`columnStateReducer` — show/hide,
  // inchangé, zéro fork) ; toute mutation est notifiée en retour pour la
  // persistance (même contrat que `useDataTable`, NTUX16). Colonnes
  // core (hideable:false) ne peuvent jamais entrer dans `.hidden`
  // (ColumnManager les exclut déjà du menu de choix).
  const { initialColumnState, onColumnStateChange } = useColumnPrefs(CLE)
  // Un ancien choix qui masque quelque chose est repris tel quel ; « rien de
  // masqué » était écrit d'office à chaque visite : ce n'est pas un choix.
  const { initialColumnState: ancien } = useColumnPrefs(ANCIENNE_CLE)
  const [columnState, dispatchColumns] = useReducer(reducteur, LIST_COLUMNS, (cols) => (
    initialColumnState
    || (Object.keys(ancien?.hidden ?? {}).length ? ancien : parDefaut(cols))
  ))
  useEffect(() => {
    onColumnStateChange(columnState)
  }, [columnState, onColumnStateChange])
  const hiddenCols = columnState.hidden
  // LB19 — colonnes réellement rendues (modèle moins celles masquées par
  // l'utilisateur) : réutilisé par le <colgroup> ET le colSpan de l'état
  // vide, pour qu'ils restent TOUJOURS en phase.
  const visibleColumns = useMemo(
    () => LIST_COLUMNS.filter((c) => !hiddenCols[c.id]),
    [hiddenCols],
  )
  // Cellules et en-têtes : les colonnes cœur (hideable: false) restent toujours.
  const colonnesRendues = useMemo(
    () => LIST_COLUMNS.filter((c) => c.hideable === false || !hiddenCols[c.id]),
    [hiddenCols],
  )
  return { columnState, dispatchColumns, visibleColumns, colonnesRendues }
}
