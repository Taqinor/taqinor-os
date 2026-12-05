// AVIS70 — état de la file hors ligne des visites, en tête des écrans terrain.
// Langage d'action (web.dev) : ce qui attend et ce que l'appli fait ; texte +
// icône, jamais la couleur seule ; bouton ≥ 48 px. « Hors ligne » seulement
// après l'échec d'une VRAIE requête (`useFileVisites` → `sondeReseau`).
import { AlertTriangle, CloudOff, UploadCloud } from 'lucide-react'
import { phraseFileVisites, useFileVisites } from './visitesOffline'

const ICONES = { echec: AlertTriangle, hors_ligne: CloudOff, attente: UploadCloud }

export default function EtatFileVisites({ className = '', sonde }) {
  const file = useFileVisites(sonde ? { sonde } : undefined)
  const phrase = phraseFileVisites(file)
  if (!phrase) return null
  const Icone = ICONES[phrase.cle] || UploadCloud
  return (
    <div
      role="status"
      data-testid="etat-file-visites"
      data-etat={phrase.cle}
      className={`flex flex-wrap items-center gap-2 rounded-md border border-border px-3 py-2 text-sm ${
        phrase.cle === 'echec' ? 'text-destructive' : 'text-foreground'} ${className}`}
    >
      <Icone size={16} strokeWidth={1.75} aria-hidden="true" className="shrink-0" />
      <span className="flex-1">{phrase.texte}</span>
      {phrase.action && (
        <button
          type="button"
          onClick={() => { file.envoyer() }}
          disabled={file.envoi}
          className="min-h-12 rounded-md border border-border px-3 text-sm font-medium text-foreground disabled:opacity-60"
        >
          {file.envoi ? 'Envoi…' : phrase.action}
        </button>
      )}
    </div>
  )
}
