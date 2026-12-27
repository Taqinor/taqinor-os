// C-08 — l'écran porte le nom que le menu lui donne, jamais une copie.
import { moduleNavSections } from '../../../router/moduleRoutes'
import { LIEUX, chemin } from './commun'

const duMenu = (g) => moduleNavSections.flatMap((s) => s.items ?? [])
  .find((i) => i.to === chemin(g))?.label ?? g.module
// Un geste du chantier ne se fait pas « dans Ma journée » : on nomme son vrai endroit (le matériel,
// lui, a sa ligne sur « Ma journée »).
export const nomEcran = (g) => {
  const lieu = g.cle === 'cocher_materiel' ? null : LIEUX[g.cle]
  if (!lieu) return duMenu(g)
  return lieu.partie ? 'le chantier du jour' : 'la fin de journée'
}
// Maquette `TelCommercial` — la visite s'enregistre sur la fiche du client (onglet Visite) : jamais
// « Ma journée », que la commerciale ne peut pas ouvrir (FB-03).
const OU = { terminer_visite: 'la fiche du client, pendant le rendez-vous' }
export const ouFaire = (g) => (OU[g.cle] ? `Où : ${OU[g.cle]}.` : `Dans ${nomEcran(g)}.`)
