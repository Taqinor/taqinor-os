// NT-11 — une ligne de la cloche : le dossier, qui a fait quoi, la valeur et l'heure.
// Le dossier et la phrase viennent du serveur (`gabarit.py`) ; une notification
// plus ancienne n'en a pas : on montre alors son titre et son texte.
import {
  Banknote, Bell, BellRing, Clock, FileText, HardHat, MessageSquare, MoonStar, Package,
  ShieldCheck, UserRound, Wrench,
} from 'lucide-react'
// Import direct, jamais le barrel `ui` : la cloche est chargée sur chaque page.
import { initials } from '../../ui/Avatar'
import { quandCourt, retourCourt } from '../../lib/format'

const ICONES = {
  ventes: FileText, finance: Banknote, chantier: HardHat, sav: Wrench,
  stock: Package, communication: MessageSquare, approbations: ShieldCheck,
}

/** Un guillemet ou un « ? » ne part jamais seul à la ligne. */
const insecable = (texte) => texte.replace(/ ([»?!:;])/g, '\u00a0$1').replace(/« /g, '«\u00a0')

/** Première ligne utile du texte, quand le serveur n'a pas posé de phrase. */
function phraseDe(n) {
  if (n.phrase) return n.phrase
  if (n.objet) return n.title
  return String(n.body || '').split('\n').find((l) => l.trim()) || ''
}

export default function LigneNotification({ n, onOuvrir, onRegler, onLu, onNonLu, children }) {
  const Icone = ICONES[n.category] || (n.auteur_nom ? UserRound : Bell)
  const phrase = insecable(phraseDe(n))
  const fois = Math.max(n.count || 1, n.occurrences || 1)
  return (
    <div className={`nb-ligne${n.read ? '' : ' nb-ligne-non-lue'}${n.severity === 'critique' ? ' nb-ligne-critique' : ''}`}>
      <button type="button" className="nb-ligne-ouvrir" onClick={() => onOuvrir(n)}>
        <span className="nb-ligne-avatar" aria-hidden="true" title={n.auteur_nom || undefined}>
          {n.auteur_nom
            ? <>{initials(n.auteur_nom)}<span className="nb-ligne-type"><Icone size={12} /></span></>
            : <Icone size={18} />}
        </span>
        <span className="nb-ligne-texte">
          <span className="nb-ligne-tete">
            <span className="nb-ligne-objet">
              {!n.read && <span className="nb-dot" role="img" aria-label="Non lue" />}
              {/* `dir` : un nom en arabe garde son sens sans retourner la ligne. */}
              <bdi dir="ltr">{n.objet || n.title}</bdi>
              {fois > 1 && <span className="nb-ligne-compte"> ×{fois}</span>}
            </span>
            {n.created_at && (
              <time className="nb-ligne-heure" dateTime={n.created_at}>{quandCourt(n.created_at)}</time>
            )}
          </span>
          {phrase && <bdi dir="ltr" className="nb-ligne-phrase">{phrase}</bdi>}
          {n.aussi?.length > 0 && (
            <bdi dir="ltr" className="nb-ligne-phrase">Aussi : {n.aussi.join(' ; ')}</bdi>
          )}
          {n.programmee_pour && (
            <span className="nb-ligne-calme">
              <Clock size={13} aria-hidden="true" /> Reportée : retour {retourCourt(n.programmee_pour)}
            </span>
          )}
          {n.rappels > 0 && (
            <span className="nb-ligne-calme">
              <BellRing size={13} aria-hidden="true" /> Rappel : toujours à faire
            </span>
          )}
          {n.retenue_le && (
            <span className="nb-ligne-calme">
              <MoonStar size={13} aria-hidden="true" />
              Reçu pendant vos heures calmes
            </span>
          )}
        </span>
      </button>
      {children}
      <div className="nb-ligne-pied">
        {n.reason_label && <span>{n.reason_label} ·</span>}
        <button type="button" className="nb-ligne-geste" onClick={() => onRegler(n)}>Régler</button>
        {onLu && (n.read ? (
          <button type="button" className="nb-ligne-geste" onClick={() => onNonLu(n)}>
            Marquer non lu
          </button>
        ) : (
          <button type="button" className="nb-ligne-geste" onClick={() => onLu(n)}>
            Marquer comme lu
          </button>
        ))}
      </div>
    </div>
  )
}
