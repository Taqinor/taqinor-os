// L5F-262 — le rond de 28 px d'une entrée du fil : un signe par canal, et son mot lu. La forme (signe, contour)
// change avec le canal, jamais la couleur seule. Le canal vient de `canalDeEntree` (timelineFiltres.js).
import {
  Check, CircleDashed, Eye, Mail, MessageCircle, Pencil, Phone, PhoneMissed, Pin, Plus, RefreshCw, Send, X,
} from 'lucide-react'

const CANAUX = {
  'appel-repondu': [Phone, 'Appel répondu'],
  'appel-sans-reponse': [PhoneMissed, 'Appel sans réponse'],
  appel: [Phone, 'Appel'],
  whatsapp: [MessageCircle, 'WhatsApp'],
  email: [Mail, 'E-mail'],
  note: [Pencil, 'Note'],
  epinglee: [Pin, 'Note épinglée'],
  auto: [RefreshCw, 'Événement automatique'],
  creation: [Plus, 'Création du lead'],
  'devis-envoye': [Send, 'Devis envoyé'],
  'devis-ouvert': [Eye, 'Proposition ouverte'],
  'devis-signe': [Check, 'Devis signé'],
  'devis-refuse': [X, 'Devis refusé'],
  inconnu: [CircleDashed, 'Autre événement'],
}

/** @param {string} canal  clé de `CANAUX` ; une clé inconnue rend le repli neutre. */
export default function RondCanal({ canal }) {
  const cle = Object.hasOwn(CANAUX, canal) ? canal : 'inconnu'
  const [Signe, mot] = CANAUX[cle]
  return (
    <span className={`lw-rond lw-rond--${cle}`} role="img" aria-label={mot} title={mot}>
      <Signe size={14} strokeWidth={1.8} aria-hidden="true" />
    </span>
  )
}
