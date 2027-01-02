import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { toastError, toastSuccess } from '../../lib/toast'
import { lireCanaux, pushSupported } from '../pwa/pushSubscribe'
import { activerPush } from './reglages/activerPush'

const TEXTES = {
  inactif: ['Être prévenu sur cet appareil', 'Activer'],
  perdu: ['Cet appareil ne reçoit plus rien', 'Réactiver'],
}
// Masquée une fois, elle ne revient pas avant le prochain chargement.
let masquee = false

/* NT-29 — dans la cloche ouverte : abonner vraiment cet appareil. */
export default function InvitePush() {
  const [etat, setEtat] = useState('')
  useEffect(() => {
    if (masquee || !pushSupported()) return undefined
    let ici = true
    lireCanaux().then(({ push }) => { if (ici) setEtat(push) })
      .catch((err) => console.warn('InvitePush : état illisible', err))
    return () => { ici = false }
  }, [])
  if (!TEXTES[etat]) return null
  const [titre, geste] = TEXTES[etat]
  const activer = async () => {
    const res = await activerPush()
    if (res.ok) toastSuccess(res.message)
    else toastError(res.message)
    setEtat('')
  }
  return (
    <div className="nb-push-prompt">
      <button type="button" className="nb-push-close" aria-label="Masquer l’invite"
              onClick={() => { masquee = true; setEtat('') }}>
        <X size={13} aria-hidden="true" />
      </button>
      <div className="nb-push-title">{titre}</div>
      <div className="nb-push-text">
        Recevez ce qui vous attend même quand l’application est fermée.
      </div>
      <button type="button" className="nb-push-btn" onClick={activer}>{geste}</button>
    </div>
  )
}
