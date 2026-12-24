/* T5-J4 — UNE règle pour les deux barres du bas au téléphone : `CoqueChantiers` monte celle de
   « Ma journée », `BottomTabBar` (barre de l'ERP) s'efface, sur les mêmes écrans. Lue sur les routes du
   module : `plein: 'bureau'` = écran servi dans la coque, donc jamais un écran sans aucune barre.
   « Ma journée » porte la sienne elle-même. */
export const JOURNEE = '/ma-journee'

export const coquePorteLaBarre = (config, chemin) => chemin !== JOURNEE
  && (config?.routes ?? []).some((r) => r.plein === 'bureau' && r.path === chemin)
