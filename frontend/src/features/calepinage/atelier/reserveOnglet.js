/* ACAL437 — LA HAUTEUR RÉSERVÉE PAR LE PANNEAU D'UN ONGLET LOURD, du repli de chargement au contenu : ce qui suit le
   panneau ne bouge pas sous l'œil à l'arrivée du contenu. Valeurs prises sur les rendus relevés à l'écran (px) :
   Production 1 103 à 2 520, Pertes 2 671, Schéma 1 391, Dossiers 144 — sous le squelette lui-même (192). Un onglet
   absent d'ici ne réserve rien. */
const HAUTEURS = { production: 1100, pertes: 2600, schema: 1390, dossiers: 192 }

export function styleReserve(cle) {
  return HAUTEURS[cle] ? { minHeight: `${HAUTEURS[cle]}px` } : undefined
}
