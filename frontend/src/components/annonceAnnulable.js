import { toast } from '../ui'

/* Un geste qui se défait : le message reste dix secondes, et « Annuler » fait
   44 px de haut et de large, la taille d'un doigt. */
export const DUREE_ANNULER_MS = 10000

export const annonceAnnulable = (message, annuler) => toast.success(message, {
  duration: DUREE_ANNULER_MS,
  action: { label: 'Annuler', onClick: annuler },
  classNames: { actionButton: 'min-h-11 min-w-11 px-4' },
})

/* Les cartes d'une liste au téléphone : chaque bouton fait 44 px au moins. */
export const CARTES_AU_DOIGT = 'max-md:[&_[data-dt-cards]_button]:min-h-11 max-md:[&_[data-dt-cards]_button]:min-w-11'
