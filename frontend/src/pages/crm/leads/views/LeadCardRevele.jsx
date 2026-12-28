// Zone RÉVÉLÉE de la carte lead : type, ligne d'action, tags en clair, méta.
import { Zap, MapPin, Pentagon, FileText } from 'lucide-react'
import { tagColor } from '../../../../features/crm/stages'
// VX122 — finesse française : espace fine insécable devant « : » du tooltip.
import { nbsp } from '../../../../lib/format'
import { ecrireStockage } from '../../../../lib/stockageBestEffort.js'
import { formatDateFr, formatDepuis, jourPasse } from './carteLead'

// VX223 — canal léger « focus au prochain ouvert », posé par le lien
// « → Renseigner la facture » ci-dessous SANS ajouter de prop de navigation
// à travers LeadsPage.jsx/KanbanView.jsx : LeadForm.jsx consomme cette clé une
// fois puis la retire — jamais un focus fantôme sur un futur lead sans rapport.
const PENDING_FOCUS_KEY = 'taqinor.leadform.pendingFocus'
function requestFocusSection(leadId, section) {
  ecrireStockage('session', PENDING_FOCUS_KEY, JSON.stringify({ leadId, section }))
}

// Nombre de tags rendus « en clair » avant le repli « +N » (blueprint D3).
const TAGS_VISIBLE = 2

export default function LeadCardRevele({
  lead, typeLabel, perdu, relanceEnRetard, rappelDemande, dernierDevisExpire,
  minutesNouveau, slaEnRetard, factureManquante, action, tags, canal,
  roofOutlineReady, roofReady, factureReady, devisReady, onOpen, onPlanifierRelance,
}) {
  return (
        /* ── ZONE RÉVÉLÉE (APX2) — dépliée par `@media (hover:hover)` au survol
            ET par `:focus-within` (clavier, à TOUTE largeur, jamais par une
            largeur d'écran : l'iPad `hover:none` hérite de l'anatomie tactile
            APX7). Posée APRÈS les trois lignes de repos, donc la carte grandit
            vers le BAS et aucun contrôle révélé n'apparaît sous la position de
            repos du curseur. `:focus-within` DÉPLIE réellement le conteneur
            (max-height + opacity, JAMAIS `visibility: hidden` qui empêcherait
            le focus d'y entrer) : chaque contrôle révélé a une bounding box
            non nulle au moment où il reçoit le focus — l'anti-pattern
            « tabbable invisible » que LB17 a corrigé ne revient pas. ── */
        <div className="kb-card-reveal">
          {typeLabel && <span className="kb-card-type">{typeLabel}</span>}

        {/* ── UNE ligne d'action — précédence D3 : perdu > relance en retard >
            ☎ rappel > devis expiré > next_activity > SLA premier-contact (NEW)
            > facture manquante > suggestion d'étape. Son ÉTAT est déjà sur L2
            (icône colorée) ; ici vit son TEXTE. ── */}
        {perdu ? (
          <div className="kb-card-actionline kb-actionline-perdu">Perdu</div>
        ) : relanceEnRetard ? (
          <div className="kb-card-actionline kb-actionline-danger" title={nbsp('Relance en retard')}>
            ⚠ Relance en retard
            {lead.relance_date && jourPasse(lead.relance_date) && ` — ${formatDateFr(lead.relance_date)}`}
          </div>
        ) : rappelDemande ? (
          <div
            className="kb-card-actionline kb-actionline-info"
            title="Le client a demandé à être rappelé par téléphone"
          >
            ☎ Rappel demandé
          </div>
        ) : dernierDevisExpire ? (
          <div className="kb-card-actionline kb-actionline-warning" title="Le dernier devis du lead est expiré">
            Devis expiré
          </div>
        ) : lead.next_activity ? (
          <div
            className={`kb-card-actionline kb-actionline-activity kb-act-${lead.next_activity.state}`}
            title={nbsp(`Activité ${lead.next_activity.summary} — ${lead.next_activity.due_date}`)}
          >
            ⏰ {lead.next_activity.summary}
          </div>
        ) : minutesNouveau != null ? (
          // QX31 — sur une carte NEW non contactée, la ligne d'action EST le
          // badge SLA premier-contact (rouge = hors délai servi, ACVI73).
          <div
            className={`kb-card-actionline kb-sla ${slaEnRetard ? 'kb-actionline-danger' : 'kb-actionline-warning'}`}
            title="Temps écoulé depuis la création du lead — non encore contacté"
          >
            ⏱ À contacter — {formatDepuis(minutesNouveau)}, non contacté
          </div>
        ) : factureManquante ? (
          // VX223 — texte inerte → bouton : ouvre la fiche ET défile jusqu'à
          // « Profil énergétique » (champ bloquant du devis auto).
          <button
            type="button"
            className="kb-card-actionline kb-actionline-link kb-card-facture-manquante"
            title={nbsp(factureManquante)}
            onPointerDown={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation()
              requestFocusSection(lead.id, 'energie')
              onOpen?.(lead)
            }}
          >
            → Renseigner la facture
          </button>
        ) : action ? (
          action.planifier && onPlanifierRelance ? (
            <button
              type="button"
              className="kb-card-actionline kb-actionline-link"
              onClick={(e) => { e.stopPropagation(); onPlanifierRelance(lead) }}
              onPointerDown={(e) => e.stopPropagation()}
              onTouchStart={(e) => e.stopPropagation()}
            >
              → {action.label}
            </button>
          ) : (
            <div className="kb-card-actionline kb-actionline-muted">→ {action.label}</div>
          )
        ) : null}

        {/* ── Tags EN CLAIR plafonnés à 2 + « +N » (révélés — les points de L3
            en sont la forme condensée). ── */}
        {tags.length > 0 && (
          <div className="kb-tags">
            {tags.slice(0, TAGS_VISIBLE).map((tag) => {
              const { bg, color } = tagColor(tag)
              return (
                <span key={tag} className="kb-tag" style={{ background: bg, color }}>
                  {tag}
                </span>
              )
            })}
            {tags.length > TAGS_VISIBLE && (
              <span className="kb-tag-more" title={tags.slice(TAGS_VISIBLE).join(', ')}>
                +{tags.length - TAGS_VISIBLE}
              </span>
            )}
          </div>
        )}

        {/* ── MÉTA révélée : canal · ville · readiness ── */}
        <div className="kb-card-meta">
          {(canal || lead.ville) && (
            <span className="kb-foot-meta">
              {[canal, lead.ville].filter(Boolean).join(' · ')}
            </span>
          )}
          {/* QX28 — readiness en micro-icônes 12px tooltipées (jamais un signal
              « manquant » — seule l'absence de l'icône positive).
              CAD177 — `role="img"` : un `aria-label` sur un <span> SANS rôle
              est interdit (axe aria-prohibited-attr, serious — LB34 en
              e2e-full) ; même patron que les signaux ci-dessus. */}
          {(roofReady || factureReady || devisReady) && (
            <span className="kb-readi">
              {roofReady && (
                <span
                  className="kb-readi-icon"
                  role="img"
                  title={roofOutlineReady
                    ? 'Le client a tracé le contour de son toit (chargé dans l’écran 3D)'
                    : 'Un repère GPS de toiture a été capturé (site ou 3D)'}
                  aria-label={roofOutlineReady ? 'Contour de toit tracé' : 'Toit épinglé (GPS)'}
                >
                  {roofOutlineReady
                    ? <Pentagon size={12} aria-hidden="true" />
                    : <MapPin size={12} aria-hidden="true" />}
                </span>
              )}
              {factureReady && (
                <span className="kb-readi-icon" role="img" title="Une facture d'électricité a été saisie" aria-label="Facture saisie">
                  <FileText size={12} aria-hidden="true" />
                </span>
              )}
              {devisReady && (
                <span className="kb-readi-icon kb-readi-devis" role="img" title="Toutes les données sont réunies pour générer un devis en un clic" aria-label="Prêt à deviser en 1 clic">
                  <Zap size={12} aria-hidden="true" />
                </span>
              )}
            </span>
          )}
        </div>

        </div> /* /kb-card-reveal (APX2) */
  )
}
