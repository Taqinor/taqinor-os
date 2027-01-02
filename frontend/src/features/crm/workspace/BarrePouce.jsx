import { useEffect } from 'react'
import { MessageCircle, Paperclip, Pencil, Phone } from 'lucide-react'

/* LW34 / L5F-241 — la barre du pouce du téléphone : Note, WhatsApp, Pièces, puis Appeler (le seul or).
   « Appeler » ouvre la MÊME fenêtre d'appel que le rail (`lw:open-appel`, jamais un `tel:` nu),
   WhatsApp le même chemin que celui du panneau, « Note » la feuille `NoteFeuille`.
   Props : leadId, callPhone, waPhone, refus (raison de ne pas écrire), oppose (« ne plus contacter » : l'appel n'est plus en or), exemple (gestes guidés), boutonNoteRef. */

const SAISIE = '.lw-body textarea, .lw-body input:not([type="checkbox"], [type="radio"], [type="file"])'

// L5F-241 — le clavier rétrécit l'écran sans toujours faire suivre le champ : on le ramène en entier.
function useChampVisible() {
  useEffect(() => {
    let image = 0
    const montrer = () => {
      cancelAnimationFrame(image)
      image = requestAnimationFrame(() => {
        const champ = document.activeElement
        if (champ?.matches?.(SAISIE)) champ.scrollIntoView?.({ block: 'nearest' })
      })
    }
    const vue = window.visualViewport
    window.addEventListener('resize', montrer)
    vue?.addEventListener('resize', montrer)
    return () => {
      cancelAnimationFrame(image)
      window.removeEventListener('resize', montrer)
      vue?.removeEventListener('resize', montrer)
    }
  }, [])
}

export default function BarrePouce({ leadId, callPhone, waPhone, refus, exemple, boutonNoteRef, oppose }) {
  useChampVisible()
  return (
    <div className="lw-thumbbar" role="toolbar" aria-label="Actions rapides">
      <button
        ref={boutonNoteRef} type="button" className="lw-thumbbar-btn"
        onClick={() => window.dispatchEvent(new Event('lw:open-note-composer'))}
      >
        <Pencil size={20} strokeWidth={1.8} aria-hidden="true" />
        <span>Note</span>
      </button>
      {refus ? (
        <p className="gen-hint flex-1 self-center px-2 text-center">{refus}</p>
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
      {/* DT-38 — les pièces du lead dès l'ouverture, sans défiler la fiche. */}
      <button
        type="button" className="lw-thumbbar-btn"
        onClick={() => window.dispatchEvent(new CustomEvent('lw:open-onglet', { detail: { onglet: 'pieces', montrer: true } }))}
      >
        <Paperclip size={20} strokeWidth={1.8} aria-hidden="true" />
        <span>Pièces</span>
      </button>
      <button
        type="button" className={oppose ? 'lw-thumbbar-btn' : 'lw-thumbbar-btn lw-pouce--appeler'} disabled={!callPhone}
        data-aide={exemple ? 'geste-noter-appel' : undefined}
        onClick={() => window.dispatchEvent(new CustomEvent('lw:open-appel', { detail: { leadId } }))}
      >
        <Phone size={20} strokeWidth={1.8} aria-hidden="true" />
        <span>Appeler</span>
      </button>
    </div>
  )
}
