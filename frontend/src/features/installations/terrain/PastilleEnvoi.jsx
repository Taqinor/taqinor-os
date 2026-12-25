/* La pastille d'envoi du téléphone, la même dans « Ma journée » et « Sur le toit » : un état,
   un pictogramme, une couleur. Seule la taille suit l'écran (`className`). */
import { Check, CloudOff } from 'lucide-react'

const Nuage = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M7 18.5a4.5 4.5 0 01-.6-8.96A6 6 0 0118 9.5a4.5 4.5 0 01-.5 9H7z" /><path d="M12 16v-5M9.5 13.5L12 11l2.5 2.5" />
  </svg>
)
const PICTOS = { tout: Check, 'hors-ligne': CloudOff }

/* Le plus grave d'abord ; « Tout est envoyé » seulement si plus rien n'attend, avec du réseau. */
function etatEnvoi({ echecs, attente, enCours, mot, horsLigne }) {
  if (echecs > 0) return ['echec', `${echecs} en échec`]
  if (attente > 0) return ['attente', `${attente} à envoyer`]
  if (enCours) return ['attente', 'Envoi en cours…']
  if (mot) return ['attente', 'Mot à envoyer']
  return horsLigne ? ['hors-ligne', 'Hors ligne'] : ['tout', 'Tout est envoyé']
}

/** Bouton quand `onClick` est donné (`action` complète alors son nom), constat sinon. */
export default function PastilleEnvoi({
  className, echecs = 0, attente = 0, enCours = false, mot = false, horsLigne = false, action, onClick, ...bouton
}) {
  const [etat, texte] = etatEnvoi({ echecs, attente, enCours, mot, horsLigne })
  const Picto = PICTOS[etat] ?? Nuage
  const commun = { className: `ch-envoi ${className}`, 'data-etat': etat }
  if (!onClick) return <span {...commun} role="status"><Picto aria-hidden="true" />{texte}</span>
  return (
    <button type="button" {...commun} {...bouton} onClick={onClick} aria-label={action ? `${texte}. ${action}` : undefined}>
      <Picto aria-hidden="true" /><span role="status">{texte}</span>
    </button>
  )
}
