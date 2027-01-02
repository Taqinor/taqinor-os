import { useContext } from 'react'
import { Button, EmptyState } from '../../../../ui'
import { NombresExacts } from '../nombresExacts'
import { VideIncomplet } from './AvisListeIncomplete'

/* État vide d'une vue de leads à DEUX paliers : `totalLeads === 0` (vraiment
   aucun lead) dit « Aucun lead encore » avec le coach illustré (VX40) ; « filtré à 0 » garde l'icône
   et un CTA « Effacer les filtres » réel quand le parent le fournit.
   `actionAucun` : CTA du palier « aucun lead du tout » (création/import). */
export default function EtatVideVueLeads({
  totalLeads, onClearFilters, icon, title = 'Aucun lead', descriptionAucun = 'Créez votre premier lead ou importez votre liste.',
  descriptionFiltre = 'Aucun lead ne correspond à ces filtres.',
  actionAucun = null, titreAucun = 'Aucun lead encore',
}) {
  if (!useContext(NombresExacts)) return <VideIncomplet />
  const aucunDuTout = totalLeads != null && totalLeads === 0
  if (aucunDuTout) {
    return (
      <EmptyState illustrated title={titreAucun} description={descriptionAucun} action={actionAucun} />
    )
  }
  return (
    <EmptyState
      icon={icon}
      title={title}
      description={descriptionFiltre}
      action={onClearFilters ? (
        <Button type="button" variant="outline" size="sm" onClick={onClearFilters}>
          Effacer les filtres
        </Button>
      ) : null}
    />
  )
}
