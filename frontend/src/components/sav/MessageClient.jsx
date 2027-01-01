// D1 / D18 — brouillon WhatsApp proposé après un geste sur un ticket. Le texte
// vient des réglages de la société (servi par le serveur) ; rien ne part seul :
// un clic humain ouvre WhatsApp, puis la trace « ouvert » est notée.
import { useEffect, useState } from 'react'
import savApi from '../../api/savApi'
import { Button } from '../../ui'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../ui/Dialog'
import { toast } from '../../ui/confirm'
import { frErrRapide } from '../../lib/frErr'

const LIBELLES = {
  recue: 'demande reçue',
  rouverte: 'demande rouverte',
  rdv_pose: 'rendez-vous posé',
  rdv_deplace: 'rendez-vous déplacé',
  rdv_annule: 'rendez-vous annulé',
}
// Refus dits à l'écran ; texte vide, déjà ouvert ou sans objet : rien du tout.
const REFUS_DITS = ['nuit', 'sans_telephone', 'client_oppose', 'variable_sans_valeur']

function useBrouillon(ticketId, cas, ancienne) {
  const [lu, setLu] = useState(null)
  useEffect(() => {
    let actif = true
    const params = ancienne ? { cas, ancienne_date: ancienne } : { cas }
    Promise.resolve()
      .then(() => savApi.getMessageClient(ticketId, params))
      .then((r) => { if (actif) setLu(r.data) })
      .catch(() => {})
    return () => { actif = false }
  }, [ticketId, cas, ancienne])
  return lu
}

function ouvrirEtNoter(ticketId, cas, ancienne, brouillon) {
  // Ouverture dans le geste du clic (sinon le navigateur bloque la fenêtre).
  window.open(brouillon.lien_wa, '_blank', 'noopener')
  const corps = { cas, texte: brouillon.texte }
  if (ancienne) corps.ancienne_date = ancienne
  Promise.resolve()
    .then(() => savApi.traceMessageClient(ticketId, corps))
    .catch((err) => toast.error(frErrRapide(err, 'La trace du message n’a pas été notée.')))
}

const BOUTON = 'max-sm:min-h-11'

export default function MessageClient({ ticketId, cas, ancienne, onFini }) {
  const brouillon = useBrouillon(ticketId, cas, ancienne)
  const pret = Boolean(brouillon?.texte && brouillon?.lien_wa)
  const refus = REFUS_DITS.includes(brouillon?.code) ? brouillon.raison : null
  if (!pret && !refus) return null
  const envoyer = () => { ouvrirEtNoter(ticketId, cas, ancienne, brouillon); onFini() }
  return (
    <Dialog open onOpenChange={(ouverte) => { if (!ouverte) onFini() }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Message « {LIBELLES[cas]} » {pret ? 'prêt' : 'non proposé'}</DialogTitle>
          <DialogDescription>
            {pret ? 'Rien n’est envoyé sans votre clic.' : refus}
          </DialogDescription>
        </DialogHeader>
        {pret && (
          <p className="whitespace-pre-wrap break-words rounded-lg bg-muted px-3 py-2 text-sm">
            {brouillon.texte}
          </p>
        )}
        <DialogFooter>
          <Button variant="outline" className={BOUTON} onClick={onFini}>
            {pret ? 'Ne pas envoyer' : 'Fermer'}
          </Button>
          {pret && <Button className={BOUTON} onClick={envoyer}>Envoyer sur WhatsApp</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
