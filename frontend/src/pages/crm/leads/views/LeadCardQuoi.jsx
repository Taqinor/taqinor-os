// L3 de la carte lead, à gauche : ce qu'il y a à faire, et quand. Une seule
// chose à la fois : perdu > en retard > premier contact en attente > date prévue
// > (rien de prévu) lead parqué, rappel demandé, facture à saisir, relance à
// planifier. Le retard et l'échéance sont ceux de la liste et des vues.
import BadgeParcage from '../../../../features/crm/workspace/BadgeParcage'
import PastilleRetard from '../../../../features/crm/signes/PastilleRetard'
import { nbsp } from '../../../../lib/format'
import { ecrireStockage } from '../../../../lib/stockageBestEffort.js'
import { formatDepuis, prochaineAction } from './carteLead'
import DateQuoi from './DateQuoi'
import TexteLibre from './TexteLibre'
import { prochaineActionListe } from './prochaineActionListe'

// VX223 — « focus au prochain ouvert » : la fiche consomme cette clé une fois.
const PENDING_FOCUS_KEY = 'taqinor.leadform.pendingFocus'
function requestFocusSection(leadId, section) {
  ecrireStockage('session', PENDING_FOCUS_KEY, JSON.stringify({ leadId, section }))
}

// Un bouton dans la carte : il n'ouvre pas la fiche et ne démarre pas un glisser.
const horsCarte = {
  onPointerDown: (e) => e.stopPropagation(),
  onTouchStart: (e) => e.stopPropagation(),
}

export default function LeadCardQuoi({
  lead, perdu, minutesNouveau, slaEnRetard, rappelDemande, factureManquante,
  onOpen, onPlanifierRelance,
}) {
  if (perdu) return <span className="kb-quoi kb-actionline-perdu">Perdu</span>

  const { etat, date, action, jours, rappel } = prochaineActionListe(lead)
  // La classe `kb-card-touche-micro` marque la ligne qui porte la touche prévue.
  const touche = lead.prochaine_touche_at
    ? ` kb-card-touche-micro${etat === 'retard' ? ' kb-card-touche-micro--retard' : ''}`
    : ''

  if (etat !== 'retard' && minutesNouveau != null && !lead.next_activity) {
    return (
      <span
        className={`kb-quoi kb-sla ${slaEnRetard ? 'kb-actionline-danger' : 'kb-actionline-warning'}`}
        title={`À contacter — ${formatDepuis(minutesNouveau)}, non contacté`}
      >
        <span className="kb-quoi-texte">
          À contacter — {formatDepuis(minutesNouveau)}
          <span className="sr-only">, non contacté</span>
        </span>
      </span>
    )
  }

  if (etat !== 'rien') {
    // Rappel dépassé : l'action d'abord, puis sa date.
    const texte = (rappel ? [action, date] : [date, action]).filter(Boolean).join(' · ')
    const quand = (!jours || rappel) && (
      <span className={`kb-quoi-date${rappel ? ' kb-quoi-rappel' : ''}`}>
        <DateQuoi date={date} rappel={rappel} />
      </span>
    )
    return (
      <span className={`kb-quoi kb-quoi-${etat}${touche}`} title={nbsp(texte)}>
        {jours && <PastilleRetard jours={jours} />}
        {!rappel && quand}
        {action && (
          <span className="kb-quoi-texte">{!jours && !rappel && '· '}<TexteLibre texte={action} /></span>
        )}
        {rappel && quand}
      </span>
    )
  }

  if (lead.parc_etat) return <span className="kb-quoi"><BadgeParcage lead={lead} archive="Sans suite" /></span>
  if (rappelDemande) {
    return (
      <span className="kb-quoi kb-actionline-info" title="Le client a demandé à être rappelé par téléphone">
        <span className="kb-quoi-texte">☎ Rappel demandé</span>
      </span>
    )
  }
  if (factureManquante) {
    return (
      <button
        type="button"
        className="kb-quoi kb-actionline-link kb-card-facture-manquante"
        title={nbsp(factureManquante)}
        {...horsCarte}
        onClick={(e) => {
          e.stopPropagation()
          requestFocusSection(lead.id, 'energie')
          onOpen?.(lead)
        }}
      >
        → Renseigner la facture
      </button>
    )
  }
  const suggestion = prochaineAction(lead)
  if (suggestion?.planifier && onPlanifierRelance) {
    return (
      <button
        type="button"
        className="kb-quoi kb-actionline-link"
        {...horsCarte}
        onClick={(e) => { e.stopPropagation(); onPlanifierRelance(lead) }}
      >
        → {suggestion.label}
      </button>
    )
  }
  return <span className="kb-quoi kb-quoi-rien">{date}</span>
}
