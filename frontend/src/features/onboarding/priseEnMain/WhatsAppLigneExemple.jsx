/* K20 (maquettes `Main`, `Geste`) — « Appel noté » ne retire pas à la ligne d'EXEMPLE son WhatsApp :
   tant que ce geste reste à faire, la ligne faite le garde. Même texte préparé que la fiche ; rien
   n'est envoyé, seule l'ouverture est notée. Jamais sur un vrai client. */
import { MessageCircle } from 'lucide-react'
import { Button } from '../../../ui'
import { waHref } from '../../../lib/contactLinks'
import { signalerWhatsAppExemple } from './priseEnMainApi'
import useWhatsAppExemple from './useWhatsAppExemple'

export default function WhatsAppLigneExemple({ leadId, telephone, ancre }) {
  const prepare = useWhatsAppExemple(leadId, true)
  const url = prepare || waHref(telephone)
  const ouvrir = () => {
    window.open(url, '_blank', 'noopener')
    signalerWhatsAppExemple(leadId)
  }
  return (
    <div className="mt-2 flex justify-end">
      <Button size="sm" variant="outline" disabled={!url} onClick={ouvrir} data-aide={ancre}>
        <MessageCircle className="size-3.5" /> WhatsApp
      </Button>
    </div>
  )
}
