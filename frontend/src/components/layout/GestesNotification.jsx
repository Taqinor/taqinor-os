// NT-20 — sous une ligne « À faire » : Terminé, et Reporter avec ses heures.
// Les heures viennent du serveur (heures ouvrées de la société), lues à l'ouverture.
import { useEffect, useRef, useState } from 'react'
import { Check, Clock } from 'lucide-react'
import notificationsApi from '../../api/notificationsApi'
import { retourCourt } from '../../lib/format'
import SaisieCloche from './SaisieCloche'

/** Le prospect où l'on est cité : on y répond par une note. Ailleurs, rien à offrir. */
const leadCite = (n) => (n.event_type === 'chat_mention'
  ? /^\/crm\/leads\?lead=(\d+)$/.exec(n.link || '')?.[1] : undefined)

export default function GestesNotification({ n, principale, onTerminer, onReporter, onRepondre }) {
  // null = fermé ; [] = en lecture ; 'echec' = heures illisibles.
  const [choix, setChoix] = useState(null)
  const [reponse, setReponse] = useState(false)
  const lead = leadCite(n)
  // « Reporter » ouvert : Entrée suffit pour la première heure offerte.
  const heures = useRef(null)
  useEffect(() => { if (Array.isArray(choix) && choix.length) heures.current?.querySelector('button')?.focus() }, [choix])
  const basculer = () => {
    setReponse(false)
    if (choix !== null) { setChoix(null); return }
    setChoix([])
    notificationsApi.choixDeReport()
      .then((r) => setChoix(r.data ?? []))
      .catch(() => setChoix('echec'))
  }
  return (
    <div className="nb-gestes">
      {lead && (
        <button type="button" className={`nb-geste${principale ? ' nb-geste-principal' : ''}`} aria-expanded={reponse}
                onClick={() => { setChoix(null); setReponse((v) => !v) }}>
          Répondre
        </button>
      )}
      <button type="button" className={`nb-geste${principale && !lead ? ' nb-geste-principal' : ''}`}
              onClick={() => onTerminer(n)}>
        <Check size={16} aria-hidden="true" /> Terminé
      </button>
      <button type="button" className="nb-geste" data-geste="reporter" aria-expanded={choix !== null} onClick={basculer}>
        <Clock size={16} aria-hidden="true" /> Reporter
      </button>
      {reponse && (
        <SaisieCloche libelle={`Votre réponse${n.auteur_nom ? ` à ${n.auteur_nom}` : ''}, sur la fiche`}
                      bouton="Envoyer" onFermer={() => setReponse(false)}
                      onEnvoyer={(texte) => onRepondre(n, lead, texte)} />
      )}
      {choix === 'echec' && (
        <p className="nb-reports" role="alert">Heures indisponibles. Rouvrez « Reporter » pour réessayer.</p>
      )}
      {Array.isArray(choix) && choix.length > 0 && (
        <div ref={heures} className="nb-reports" role="group" aria-label="Reporter à">
          {choix.map((c) => (
            <button key={c.report} type="button" onClick={() => onReporter(n, c)}>
              <span>{c.libelle}</span><span>{retourCourt(c.quand)}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
