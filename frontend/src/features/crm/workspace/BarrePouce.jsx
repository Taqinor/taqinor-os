import { MessageCircle, Pencil, Phone } from 'lucide-react'
import { RAISON_WHATSAPP_OPPOSE } from '../stages'

/* LW34 / L5F-241 — la barre du pouce du téléphone : Note, WhatsApp, puis Appeler (le seul or).
   « Appeler » ouvre la MÊME fenêtre d'appel que le rail (`lw:open-appel`, jamais un `tel:` nu),
   WhatsApp le même chemin que le bouton du rail, « Note » la feuille `NoteFeuille`.
   Props : leadId, callPhone, waPhone, oppose, exemple (gestes guidés), boutonNoteRef. */
export default function BarrePouce({ leadId, callPhone, waPhone, oppose, exemple, boutonNoteRef }) {
  return (
    <div className="lw-thumbbar" role="toolbar" aria-label="Actions rapides">
      <button
        ref={boutonNoteRef} type="button" className="lw-thumbbar-btn"
        onClick={() => window.dispatchEvent(new Event('lw:open-note-composer'))}
      >
        <Pencil size={20} strokeWidth={1.8} aria-hidden="true" />
        <span>Note</span>
      </button>
      {oppose ? (
        <p className="gen-hint flex-1 self-center px-2 text-center">{RAISON_WHATSAPP_OPPOSE}</p>
      ) : (
        <button
          type="button" className="lw-thumbbar-btn lw-pouce--whatsapp" disabled={!waPhone}
          data-aide={exemple ? 'geste-envoyer-whatsapp' : undefined}
          onClick={() => window.dispatchEvent(new Event('lw:open-whatsapp'))}
        >
          <MessageCircle size={20} strokeWidth={1.8} aria-hidden="true" />
          <span>WhatsApp</span>
        </button>
      )}
      <button
        type="button" className="lw-thumbbar-btn lw-pouce--appeler" disabled={!callPhone}
        data-aide={exemple ? 'geste-noter-appel' : undefined}
        onClick={() => window.dispatchEvent(new CustomEvent('lw:open-appel', { detail: { leadId } }))}
      >
        <Phone size={20} strokeWidth={1.8} aria-hidden="true" />
        <span>Appeler</span>
      </button>
    </div>
  )
}
