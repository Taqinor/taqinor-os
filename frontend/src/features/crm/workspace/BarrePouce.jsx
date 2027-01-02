// LW34 — barre-pouce du téléphone (<768) : les gestes de la fiche lead toujours
// sous le pouce, sans défiler le formulaire.
import { RAISON_WHATSAPP_OPPOSE } from '../stages'

export default function BarrePouce({ leadId, callPhone, waPhone, oppose, leadExemple, boutonNoteRef }) {
  return (
    <div className="lw-thumbbar" role="toolbar" aria-label="Actions rapides">
      {/* SUIVI-BLOCAGE (30/09/2026) — plus un `tel:` nu : le bouton ouvre la
          MÊME fenêtre d'appel que le rail (script, questions, issue) via
          l'événement `lw:open-appel` que IdentityRail écoute ; on compose
          depuis la fenêtre. Sans numéro, rien ne s'ouvre (le rail le dit). */}
      <button
        type="button"
        className="lw-thumbbar-btn"
        disabled={!callPhone}
        data-aide={leadExemple ? 'geste-noter-appel' : undefined}
        onClick={() => window.dispatchEvent(new CustomEvent('lw:open-appel', { detail: { leadId } }))}
      >
        <span aria-hidden="true">☎</span>
        <span>Appeler</span>
      </button>
      {oppose ? (
        <p className="gen-hint flex-1 self-center px-2 text-center">{RAISON_WHATSAPP_OPPOSE}</p>
      ) : (
        <button
          type="button"
          className="lw-thumbbar-btn"
          disabled={!waPhone}
          // Z11 A2-07 — même chemin que le bouton du rail (IdentityRail).
          data-aide={leadExemple ? 'geste-envoyer-whatsapp' : undefined}
          onClick={() => window.dispatchEvent(new Event('lw:open-whatsapp'))}
        >
          <span aria-hidden="true">🟢</span>
          <span>WhatsApp</span>
        </button>
      )}
      <button
        ref={boutonNoteRef}
        type="button"
        className="lw-thumbbar-btn"
        onClick={() => window.dispatchEvent(new Event('lw:open-note-composer'))}
      >
        <span aria-hidden="true">📝</span>
        <span>Note</span>
      </button>
      {/* DT-38 — les pièces du lead dès l'ouverture, sans défiler la fiche. */}
      <button
        type="button"
        className="lw-thumbbar-btn"
        onClick={() => window.dispatchEvent(new CustomEvent('lw:open-onglet', { detail: { onglet: 'pieces', montrer: true } }))}
      >
        <span aria-hidden="true">📎</span>
        <span>Pièces</span>
      </button>
    </div>
  )
}
