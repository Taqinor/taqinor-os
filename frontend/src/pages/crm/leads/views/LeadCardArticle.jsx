// Corps commun de la carte lead, à la souris comme au doigt : `article.kb-card`,
// ses trois lignes et le nudge post-appel. `actionEnPlus` = ce que la variante ajoute à
// la rangée d'actions rapides.
import { FileText, Lock, MessageCircleOff, Send } from 'lucide-react'
import { RAISON_WHATSAPP_OPPOSE, estOppose } from '../../../../features/crm/stages'
import MarqueOppose from '../../../../features/crm/signesListe/MarqueOppose'
import MarqueRappel from '../../../../features/crm/signesListe/MarqueRappel'
import AssigneePicker from '../../../../components/AssigneePicker'
import ExternalLink from '../../../../ui/ExternalLink'
import { Responsable } from '../../../../features/crm/signes/RondPersonne'
// VX87 — nudge post-appel « Appel terminé — noter le résultat ? ».
import CallLogPopover from '../../../../features/crm/CallLogPopover'
import LeadCardTete from './LeadCardTete'
import LeadCardQuoi from './LeadCardQuoi'
import { devisExpireAMarquer, etatDevisCarte, rappelDitEnL3 } from './carteLead'
import { nbsp } from '../../../../lib/format'

export default function LeadCardArticle({ actionEnPlus, ...vue }) {
  const {
    lead, onOpen, classes, rot, ageJours, tel, wa, nomComplet, armCallNudge, lieu, users,
    onReassign, moi, nudgeVisible, dismissNudge, perdu, minutesNouveau,
  } = vue
  const responsable = users.find((u) => String(u.id) === String(lead.owner))?.username
    ?? lead.owner_nom
  const devis = etatDevisCarte(lead)
  const stagne = rot === 'danger' ? nbsp(`Stagne depuis ${ageJours} j dans cette étape`) : null
  return (
    <>
      <article
        className={classes}
        data-rot={rot}
        onClick={onOpen ? () => onOpen(lead) : undefined}
      >
        <LeadCardTete {...vue} />

        {/* Posé sur le liseré rouge : il lui donne ses mots. */}
        {stagne && <span className="kb-card-stagne" role="img" title={stagne} aria-label={stagne} />}

        {/* L2 — où et quoi : ville, type, puissance souhaitée. Les liens d'appel
            vivent sur cette ligne : par-dessus au survol (rien ne bouge), en
            cibles de 44 px sans survol. */}
        <div className="kb-card-value">
          <span className="kb-card-lieu" title={lieu || undefined}>{lieu}</span>
          <MarqueOppose lead={lead} />
          <div className="kb-quick" aria-label="Actions rapides">
            {/* LB17 — PII masquée (`lead.pii_masked`) : un cadenas à la place
                des actions d'appel. */}
            {lead.pii_masked ? (
              <span
                className="kb-quick-lock"
                title="Coordonnées masquées (permission PII)"
                aria-label="Coordonnées masquées (permission PII)"
              >
                <Lock size={12} aria-hidden="true" />
              </span>
            ) : (
              <>
                {tel && (
                  <a
                    className="kb-quick-btn kb-quick-tel"
                    href={tel}
                    title="Appeler"
                    aria-label={`Appeler ${nomComplet}`}
                    onClick={(e) => { e.stopPropagation(); armCallNudge() }}
                    onPointerDown={(e) => e.stopPropagation()}
                    onTouchStart={(e) => e.stopPropagation()}
                  >
                    ☎
                  </a>
                )}
                {estOppose(lead) && (
                  <span
                    role="img"
                    className="kb-quick-lock"
                    title={RAISON_WHATSAPP_OPPOSE}
                    aria-label={RAISON_WHATSAPP_OPPOSE}
                  >
                    <MessageCircleOff size={12} aria-hidden="true" />
                  </span>
                )}
                {!estOppose(lead) && wa && (
                  <ExternalLink
                    className="kb-quick-btn kb-quick-wa"
                    href={wa}
                    title="Ouvrir WhatsApp"
                    aria-label={`Ouvrir WhatsApp pour ${nomComplet}`}
                    onClick={(e) => e.stopPropagation()}
                    onPointerDown={(e) => e.stopPropagation()}
                    onTouchStart={(e) => e.stopPropagation()}
                  >
                    💬
                  </ExternalLink>
                )}
              </>
            )}
            {actionEnPlus}
          </div>
        </div>

        {/* Sur sa propre ligne : elle ne prend la place d'aucun texte. */}
        {devisExpireAMarquer(lead, perdu) && (
          <div className="kb-card-expire">Devis expiré</div>
        )}

        {!rappelDitEnL3(lead, minutesNouveau) && <MarqueRappel lead={lead} perdu={perdu} />}

        {/* L3 — la prochaine action à gauche, le responsable à droite. */}
        <div className="kb-card-foot">
          <LeadCardQuoi {...vue} />
          {devis && (
            <span className="kb-card-devis" title={devis.mots}>
              <span className="sr-only">{devis.mots}</span>
              {devis.statut === 'envoye'
                ? <Send size={16} aria-hidden="true" />
                : <FileText size={16} aria-hidden="true" />}
            </span>
          )}
          <span
            className="kb-card-assignee"
            onClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
          >
            <AssigneePicker
              users={users}
              value={lead.owner ?? ''}
              nomServi={lead.owner_nom}
              onChange={(id) => onReassign?.(lead, id)}
              compact
              disabled={!onReassign}
              declencheur={responsable
                ? <Responsable nom={responsable} moi={moi} />
                : <span aria-hidden="true" className="kb-card-sans-resp">?</span>}
            />
          </span>
        </div>

        {/* VX87 — nudge post-appel : proposé au retour dans l'onglet après un
            tap tel: (armCallNudge), jamais intrusif — dismissable, ne bloque
            rien. */}
        {nudgeVisible && (
          <div
            className="kb-call-nudge"
            role="status"
            onClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <span className="kb-call-nudge-text">Appel terminé — noter le résultat ?</span>
            <CallLogPopover
              leadId={lead.id}
              // EZ1 — la relance déjà posée est TRANSMISE : le popover
              // l'affiche et exige un choix, il ne l'écrase plus en silence.
              relanceActuelle={lead.relance_date ?? null}
              trigger={<button type="button" className="kb-call-nudge-log">Noter</button>}
              onLogged={dismissNudge}
            />
            <button
              type="button"
              className="kb-call-nudge-dismiss"
              aria-label="Ignorer"
              onClick={dismissNudge}
            >
              ✕
            </button>
          </div>
        )}
      </article>
    </>
  )
}
