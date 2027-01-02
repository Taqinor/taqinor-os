// NT-19 — les échéances calculées de la cloche : la table des groupes, ce qu'en voit
// cette personne, leur ordre et leur nombre. Rendu : EcheancesCloche.jsx.
import { Banknote, CalendarClock, Clock, RefreshCw, ShieldCheck } from 'lucide-react'

// Un groupe = une entrée. `chemin` décide aussi de sa visibilité (ODY27 : app
// installée et permise) ; la pastille (VX249) dit « pour moi » ou « société ».
export const GROUPES = [
  {
    id: 'activites_en_retard', titre: 'Activités en retard (pour moi)', Icone: Clock,
    pastille: 'vx-pastille-mine', chemin: '/crm/leads',
    lien: (a) => (a.lead_id ? `/crm/leads?lead=${a.lead_id}` : '/crm/leads'),
    retard: () => true, detail: (a) => a.date,
  },
  {
    id: 'visites_dues', titre: 'Visites dues', Icone: CalendarClock,
    pastille: 'vx-pastille-company', chemin: '/sav/contrats',
    retard: () => true, detail: (v) => v.date,
  },
  {
    id: 'factures_impayees', titre: 'Factures impayées', Icone: Banknote,
    pastille: 'vx-pastille-company', chemin: '/ventes/factures',
    retard: (f) => f.overdue, detail: (f) => f.sublabel,
  },
  {
    id: 'contrats_a_renouveler', titre: 'Contrats à renouveler (≤ 90 j)', Icone: RefreshCw,
    pastille: 'vx-pastille-company', chemin: '/sav/contrats',
    retard: (c) => c.overdue, detail: (c) => c.date,
  },
  {
    id: 'garanties_expirantes', titre: 'Garanties (≤ 90 j)', Icone: ShieldCheck,
    pastille: 'vx-pastille-company', chemin: '/equipements',
    retard: () => false, detail: (g) => g.date,
  },
]

// L13 — le plus en retard d'abord ; les éléments sans date en fin de liste.
export function parUrgence(items) {
  return [...items].sort((a, b) => {
    if (!a.date) return 1
    if (!b.date) return -1
    return a.date < b.date ? -1 : a.date > b.date ? 1 : 0
  })
}

export const visibles = (data, isPathVisible) => GROUPES
  .filter((g) => isPathVisible(g.chemin) && (data?.[g.id]?.length ?? 0) > 0)

/** Nombre de lignes calculées que cette personne voit (jamais celles d'une app masquée). */
export function compterEcheances(data, approbations, isPathVisible) {
  return (isPathVisible('/approbations') ? approbations : 0)
    + visibles(data, isPathVisible).reduce((n, g) => n + data[g.id].length, 0)
}
