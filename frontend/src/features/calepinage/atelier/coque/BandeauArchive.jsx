import { useState } from 'react'
import calepinageApi from '../../../../api/calepinageApi'
import { messageRefus } from '../../commun/refusServeur'

/* Un dossier ARCHIVÉ s'ouvre en lecture seule (`contexte.archive`, servi par le design-context) : l'écran le dit dès
   l'ouverture et porte le geste qui le rend modifiable. L'écran est relu après la restauration (`onRecharger`). */
export default function BandeauArchive({ contexte, calepinageId, onRecharger = null }) {
  const [enCours, setEnCours] = useState(false)
  const [refus, setRefus] = useState('')
  if (contexte?.archive !== true) return null
  const peutRestaurer = calepinageId != null && contexte.permissions?.peut_modifier !== false

  const restaurer = async () => {
    setEnCours(true)
    setRefus('')
    try {
      await calepinageApi.calepinages.restaurerCorbeille(calepinageId)
      await onRecharger?.()
    } catch (erreur) {
      setRefus(messageRefus(erreur, 'Le dossier n’a pas été restauré. Réessayez.'))
    } finally {
      setEnCours(false)
    }
  }

  return (
    <div className="cal-alerte-entiere" data-testid="cal-dossier-archive" data-ton="info" role="status">
      <p><strong>Dossier archivé</strong></p>
      <p>{peutRestaurer
        ? 'Ce dossier est dans la corbeille : il se lit, mais ne se modifie pas. Restaurez-le pour reprendre la conception.'
        : 'Ce dossier est dans la corbeille : il se lit, mais ne se modifie pas. Demandez sa restauration à une personne qui gère les calepinages.'}</p>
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
