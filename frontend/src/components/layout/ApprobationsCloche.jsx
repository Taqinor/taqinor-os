// NT-21 — les approbations que cette personne peut décider, décidées ici même.
// La décision passe par la route de la page Approbations : mêmes droits, même journal.
import { useCallback, useEffect, useState } from 'react'
import { Inbox } from 'lucide-react'
import notificationsApi from '../../api/notificationsApi'
import reportingApi from '../../api/reportingApi'
import { formatMAD } from '../../lib/format'
import { toastError, toastSuccess } from '../../lib/toast'
import SaisieCloche from './SaisieCloche'

export default function ApprobationsCloche({ total, onDecidee, onOuvrir }) {
  const [lignes, setLignes] = useState(null)
  const [refus, setRefus] = useState(null)
  const lire = useCallback(() => notificationsApi.approbationsAMoi()
    .then((r) => setLignes(r.data ?? [])).catch(() => setLignes(null)), [])
  useEffect(() => { lire() }, [lire, total])

  const decider = (a, decision, motif) => reportingApi
    .deciderApprobation(a.source, a.id, decision, motif)
    .then(() => {
      setRefus(null)
      setLignes((l) => l.filter((x) => x !== a))
      toastSuccess(decision === 'approuver' ? 'Approuvé.' : 'Refusé.')
      onDecidee()
    })
  const approuver = (a) => decider(a, 'approuver').catch((err) => {
    toastError(err?.response?.data?.detail || 'La décision n’a pas été enregistrée. Réessayez.')
  })

  return (
    <div className="nb-group">
      <div className="nb-group-title">
        <Inbox size={13} aria-hidden="true" /> Approbations
        <span className="vx-pastille vx-pastille-mine" aria-hidden="true"
              title="Vous attend personnellement" />
      </div>
      {lignes === null ? (
        <button type="button" className="nb-item" onClick={() => onOuvrir('/approbations')}>
          <span className="nb-overdue">{total} approbation{total > 1 ? 's' : ''} en attente</span>
        </button>
      ) : lignes.map((a) => {
        const cle = `${a.source}-${a.id}`
        return (
          <div key={cle} className="nb-approbation">
            <span className="nb-ligne-tete">
              <bdi dir="ltr" className="nb-ligne-objet">{a.libelle}</bdi>
              {a.montant != null && <span className="nb-ligne-heure">{formatMAD(a.montant)}</span>}
            </span>
            {a.demandeur && <span className="nb-ligne-phrase">Demandé par {a.demandeur}</span>}
            {refus === cle ? (
              <SaisieCloche libelle="Motif du refus" bouton="Refuser"
                            onEnvoyer={(motif) => decider(a, 'refuser', motif)}
                            onFermer={() => setRefus(null)} />
            ) : (
              <div className="nb-gestes">
                <button type="button" className="nb-geste" onClick={() => approuver(a)}>Approuver</button>
                <button type="button" className="nb-geste" onClick={() => setRefus(cle)}>Refuser</button>
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
