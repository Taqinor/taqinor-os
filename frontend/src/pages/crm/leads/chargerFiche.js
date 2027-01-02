// L5F-247 — la fiche embarque le générateur de devis, les graphiques, la carte et l'atelier de
// calepinage (plus d'un Mo) : la liste s'affiche sans l'attendre. Elle est chargée juste après la
// première ligne, ou tout de suite quand l'adresse l'ouvre (`?lead=`, `?new=`).
export const chargerFiche = () => import('../../../features/crm/workspace/LeadWorkspace')
if (/[?&](lead|new)=/.test(window.location.search)) chargerFiche().catch(() => {})
