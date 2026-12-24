import useRestaurerDossier from '../../commun/useRestaurerDossier'
import { fermetureAtelier, motifFermeture } from '../../conflitEcriture'

/* Un dossier ARCHIVÉ s'ouvre en lecture seule (`contexte.archive`, servi par le design-context) : l'écran le dit dès
   l'ouverture et porte le geste qui le rend modifiable. L'écran est relu après la restauration (`onRecharger`). */
export default function BandeauArchive({ contexte, calepinageId, onRecharger = null }) {
  const { restaurer, enCours, refus } = useRestaurerDossier(calepinageId, onRecharger)
  if (contexte?.archive !== true) return null
  const peutRestaurer = calepinageId != null && contexte.permissions?.peut_modifier !== false

  return (
    <div className="cal-alerte-entiere" data-testid="cal-dossier-archive" data-ton="info" role="status">
      <p><strong>Dossier archivé</strong></p>
      <p>{motifFermeture(fermetureAtelier(contexte))}</p>
      {refus && <p role="alert" data-testid="cal-dossier-archive-refus">{refus}</p>}
      {peutRestaurer && (
        <div>
          <button type="button" data-testid="cal-dossier-restaurer" onClick={restaurer} disabled={enCours}>
            {enCours ? 'Restauration…' : 'Restaurer le dossier'}
          </button>
        </div>
      )}
    </div>
  )
}
