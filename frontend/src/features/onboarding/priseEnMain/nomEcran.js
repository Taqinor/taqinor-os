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
// Les noms des onglets du chantier (`PANNEAUX_DETAIL`, InterventionFieldExecution).
const ONGLET = {
  prep: 'Préparation', trajet: 'Trajet', safety: 'Sécurité', fiche: 'Fiche', photos: 'Photos',
  serials: 'N° de série', conso: 'Consommation', reserves: 'Réserves',
}
// Maquette `TelCommercial` — la visite s'enregistre sur la fiche du client (onglet Visite) : jamais
// « Ma journée », que la commerciale ne peut pas ouvrir (FB-03).
const OU = { terminer_visite: 'la fiche du client, pendant le rendez-vous' }
export const ouFaire = (g) => {
  if (OU[g.cle]) return `Où : ${OU[g.cle]}.`
  // Maquette `TelJournee` — « Sur le chantier, onglet N° de série. » (le matériel reste sur « Ma journée »).
  const lieu = g.cle === 'cocher_materiel' ? null : LIEUX[g.cle]
  return lieu && !lieu.fin ? `Sur le chantier, onglet ${ONGLET[lieu.partie]}.` : `Dans ${nomEcran(g)}.`
}
