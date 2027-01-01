// NT-20 — sous une ligne « À faire » : Terminé, et Reporter avec ses heures.
// Les heures viennent du serveur (heures ouvrées de la société), lues à l'ouverture.
import { useState } from 'react'
import { Check, Clock } from 'lucide-react'
import notificationsApi from '../../api/notificationsApi'
import { retourCourt } from '../../lib/format'

export default function GestesNotification({ n, principale, onTerminer, onReporter }) {
  // null = fermé ; [] = en lecture ; 'echec' = heures illisibles.
  const [choix, setChoix] = useState(null)
  const basculer = () => {
    if (choix !== null) { setChoix(null); return }
    setChoix([])
    notificationsApi.choixDeReport()
      .then((r) => setChoix(r.data ?? []))
      .catch(() => setChoix('echec'))
  }
  return (
    <div className="nb-gestes">
      <button type="button" className={`nb-geste${principale ? ' nb-geste-principal' : ''}`}
              onClick={() => onTerminer(n)}>
        <Check size={16} aria-hidden="true" /> Terminé
      </button>
      <button type="button" className="nb-geste" aria-expanded={choix !== null} onClick={basculer}>
        <Clock size={16} aria-hidden="true" /> Reporter
      </button>
      {choix === 'echec' && (
        <p className="nb-reports" role="alert">Heures indisponibles. Rouvrez « Reporter » pour réessayer.</p>
      )}
      {Array.isArray(choix) && choix.length > 0 && (
        <div className="nb-reports" role="group" aria-label="Reporter à">
          {choix.map((c) => (
            <button key={c.choix} type="button" onClick={() => onReporter(n, c)}>
              <span>{c.libelle}</span><span>{retourCourt(c.quand)}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
