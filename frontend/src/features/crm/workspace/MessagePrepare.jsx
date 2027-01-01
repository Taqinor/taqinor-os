import { useEffect, useState } from 'react'
import crmApi from '../../../api/crmApi'
import { Dialog, DialogContent, DialogTitle } from '../../../ui'

// L5F-259 — « Message préparé » : les modèles des Paramètres, tels quels.

export default function MessagePrepare({ open, onOpenChange }) {
  const [modeles, setModeles] = useState(null)

  useEffect(() => {
    let actif = true
    Promise.resolve()
      .then(() => crmApi.getMessageTemplates())
      .then((r) => { if (actif) setModeles((r.data?.results ?? r.data ?? []).filter((m) => !m.archived)) })
      .catch(() => { if (actif) setModeles([]) })
    return () => { actif = false }
  }, [])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="crm-jetons lw-message" aria-describedby={undefined}>
        <DialogTitle>Message préparé, relu avant l’ouverture</DialogTitle>
        <ul className="lw-message__liste">
          {(modeles ?? []).map((m) => (
            <li key={m.id}><button type="button" className="lw-message__modele">{m.nom}</button></li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  )
}
