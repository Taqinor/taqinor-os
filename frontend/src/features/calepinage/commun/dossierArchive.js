import { createContext } from 'react'

/* Vrai quand l'atelier sert `contexte.archive` : la MÊME lecture seule que le bandeau du dossier, lue par
   `ZoneEcriture`. */
export const DossierArchiveContext = createContext(false)

export const RAISON_DOSSIER_ARCHIVE = 'Dossier archivé — restaurez-le pour modifier.'
