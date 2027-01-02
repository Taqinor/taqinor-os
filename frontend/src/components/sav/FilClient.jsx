/* PT-35 — le fil lu par le client sur sa page de suivi : ses messages et ceux que
   le SAV lui adresse, du plus ancien au plus récent. */
import { formatDateTime } from '../../lib/format'
import { useT } from '../../features/lien/langueLien'
import { CARTE } from './pagePublique'

// La mention que le serveur ajoute sous un message envoyé avec une photo.
const PHOTO_JOINTE = /\n\(Photo jointe\)$/

export default function FilClient({ messages }) {
  const t = useT()
  if (!messages?.length) return null
  return (
    <ol aria-live="polite" aria-label={t('Messages')} className="flex flex-col gap-2">
      {messages.map((m) => (
        <li key={`${m.le}|${m.texte}`} className={CARTE}>
          <span className="block text-sm text-muted-foreground">
            {m.du_client ? t('Vous') : m.auteur || t('Notre équipe')} · {formatDateTime(m.le)}
          </span>
          {/* `dir="auto"` : un texte français garde son sens de lecture dans la page en arabe. */}
          <span dir="auto" className="block whitespace-pre-line wrap-anywhere">{m.texte.replace(PHOTO_JOINTE, '').trim()}</span>
          {PHOTO_JOINTE.test(m.texte) && <span className="block">{t('(Photo jointe)')}</span>}
        </li>
      ))}
    </ol>
  )
}
