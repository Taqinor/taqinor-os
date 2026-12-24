import { useContext } from 'react'
import { DossierArchiveContext } from './dossierArchive'

/* Des gestes qui ÉCRIVENT : désactivés ensemble sur un dossier archivé (un `fieldset` désactivé, sans boîte). Les
   gestes de lecture (télécharger, aperçu, « Pourquoi ce chiffre ») restent HORS de la zone. */
export default function ZoneEcriture({ children }) {
  const archive = useContext(DossierArchiveContext)
  return archive ? <fieldset disabled className="contents">{children}</fieldset> : children
}

/** Un même bouton qui écrit ou ne fait que lire selon la pièce. */
export function ZoneSelon({ ecrit, children }) {
  return ecrit ? <ZoneEcriture>{children}</ZoneEcriture> : children
}
