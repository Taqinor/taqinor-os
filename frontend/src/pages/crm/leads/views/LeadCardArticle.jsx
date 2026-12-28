// Corps commun de la carte lead, à la souris comme au doigt : `article.kb-card`,
// ses zones et le nudge post-appel. `actionEnPlus` = ce que la variante ajoute à
// la rangée d'actions rapides.
import { Lock, MessageCircleOff } from 'lucide-react'
import { RAISON_WHATSAPP_OPPOSE, estOppose, tagColor } from '../../../../features/crm/stages'
import AssigneePicker from '../../../../components/AssigneePicker'
import { nbsp } from '../../../../lib/format'
import ExternalLink from '../../../../ui/ExternalLink'
// VX24 — score de qualité visible sur la carte (ex Liste seule).
// VX221 — tooltip top-3 facteurs.
import ScoreBadge from '../../../../features/crm/ScoreBadge'
// VX87 — nudge post-appel « Appel terminé — noter le résultat ? ».
import CallLogPopover from '../../../../features/crm/CallLogPopover'
import { heureToucheFr } from './carteLead'
import LeadCardTete from './LeadCardTete'
import LeadCardRevele from './LeadCardRevele'

// APX2 — nombre de POINTS de tag rendus au repos avant le « +N » (les
// libellés en clair restent, révélés). 3 points tiennent en 3rem sur L3.
const TAG_DOTS_VISIBLE = 3

export default function LeadCardArticle({ actionEnPlus, ...vue }) {
  const {
    lead, onOpen, classes, rot, valeur, signal, tel, wa, nomComplet, armCallNudge,
    tags, ageJours, users, onReassign, nudgeVisible, dismissNudge,
  } = vue
  return (
    <>
      <article
        className={classes}
        data-rot={rot}
        onClick={onOpen ? () => onOpen(lead) : undefined}
      >
        <LeadCardTete {...vue} />

        {/* ── L2 / VALEUR + BUDGET DE SIGNAUX (APX2) : montant `.num`, puis les
            trois signaux qui NE DISPARAISSENT JAMAIS au repos —
            (1) l'icône colorée de la ligne d'action (relance en retard / devis
                expiré / SLA… restent distinguables SANS survol),
            (2) le micro-badge de score (VX221, tooltip conservé),
            (3) la pastille « rotting » (rampe LB14, teintée par [data-rot]).
            La ligne est TOUJOURS rendue : c'est le socle du budget, même sans
            montant. Le chip « type d'installation » est passé dans la zone
            révélée (il condense, il ne disparaît pas). ── */}
        <div className="kb-card-value">
          {valeur && (
            <span
              className="kb-card-montant num"
              title={valeur.estime ? nbsp('Montant estimé (avant devis)') : nbsp('Total TTC du dernier devis')}
            >
              {valeur.estime ? 'est. ' : ''}{valeur.montant}
            </span>
          )}
          <span className="kb-card-signals">
            {signal && (
              <span
                className={`kb-card-signal kb-signal-${signal.tone}`}
                title={nbsp(signal.label)}
                aria-label={signal.label}
                role="img"
              >
                {signal.glyph}
              </span>
            )}
            {/* VX24 — ScoreBadge partagé (features/crm) ; VX221 — tooltip top-3 facteurs.
                APX2 : rendu en micro-badge (classe de taille sur l'enveloppe,
                le composant partagé reste intact — la sonde VX221 aussi). */}
            <span className="kb-card-score-micro">
              <ScoreBadge lead={lead} />
            </span>
            {/* MRY16 — badge de la prochaine touche de cadence (crm.RelanceEtape,
                MRY5) : heure Casablanca, rouge si `touche_en_retard`. Distinct
                de la ligne d'action « Relance en retard » ci-dessous (qui lit
                `relance_date`, le rappel manuel unique) — condition à sa
                présence (`prochaine_touche_at`), donc silencieux pour un lead
                sans cadence active. */}
            {lead.prochaine_touche_at && (
              <span
                className={`kb-card-touche-micro${lead.touche_en_retard ? ' kb-card-touche-micro--retard' : ''}`}
                title={nbsp(lead.touche_en_retard
                  ? 'Touche de relance en retard'
                  : 'Prochaine touche de relance')}
                aria-label={nbsp(
                  `${lead.touche_en_retard ? 'Touche en retard' : 'Prochaine touche'} — ${heureToucheFr(lead.prochaine_touche_at)}`,
                )}
              >
                {heureToucheFr(lead.prochaine_touche_at)}
              </span>
            )}
            {/* LB14 — pastille de rotting : le liseré `[data-rot='danger']` et
                la pill d'âge existent déjà ; cette pastille rend le niveau
                lisible au repos même quand la pill d'âge est absente. */}
            {rot !== 'ok' && (
              <span
                className="kb-rot-dot"
                aria-label={rot === 'danger' ? 'Lead qui stagne' : 'Lead qui commence à traîner'}
                title={nbsp(rot === 'danger' ? 'Stagne dans cette étape' : 'Commence à traîner dans cette étape')}
                role="img"
              />
            )}
          </span>

          {/* ── APX7 — ACTIONS RAPIDES, SUR LA LIGNE DU MONTANT.
              Elles vivaient dans la zone révélée : au TOUCHER (`hover:none`)
              cette zone est permanente, ce qui ajoutait ~36 px par carte et ne
              laissait que ~3 cartes sur un 390×844. Elles remontent ici, sur
              L2 : au toucher la ligne du montant DEVIENT la rangée d'actions
              44×44 (téléphone ET tablette — jamais un seuil de largeur : c'est
              `hover:none` qui décide, donc l'iPad WebKit hérite exactement de
              l'anatomie du téléphone, VX68) ; en pointeur fin elles restent
              révélées au survol / au focus. UN SEUL exemplaire des liens
              tel/WhatsApp dans le DOM (contrat) — jamais un doublon tactile.
              Le RESTE (texte d'action, type, canal/ville, readiness, tags en
              clair) reste derrière le menu ••• et la fiche. ── */}
          <div className="kb-quick" aria-label="Actions rapides">
            {/* LB17 — PII masquée (le serializer nullifie tel/whatsapp sans la
                permission client_pii_voir, `lead.pii_masked`) : à la place des
                actions d'appel, un cadenas tooltipé — plus jamais un blanc muet. */}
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

        {/* ── L3 / PIED (APX2) : tags en POINTS (3 + n) · pill d'âge · avatar 16.
            Les libellés de tags en clair, le canal/la ville et les micro-icônes
            de readiness ont rejoint la zone révélée — condensés, jamais
            supprimés. ── */}
        <div className="kb-card-foot">
          {tags.length > 0 && (
            <span className="kb-tag-dots" title={nbsp(tags.join(' · '))} aria-label={`Étiquettes : ${tags.join(', ')}`}>
              {tags.slice(0, TAG_DOTS_VISIBLE).map((tag) => (
                <span
                  key={tag}
                  className="kb-tag-dot"
                  style={{ background: tagColor(tag).bg }}
                  aria-hidden="true"
                />
              ))}
              {tags.length > TAG_DOTS_VISIBLE && (
                <span className="kb-tag-dots-more" aria-hidden="true">+{tags.length - TAG_DOTS_VISIBLE}</span>
              )}
            </span>
          )}
          {ageJours != null && (
            <span
              className="kb-age-pill"
              title={nbsp(
                rot === 'danger'
                  ? `Stagne dans cette étape depuis ${ageJours} jours — à relancer`
                  : rot === 'warning'
                    ? `Dans cette étape depuis ${ageJours} jours — commence à traîner`
                    : `Dans cette étape depuis ${ageJours} jour${ageJours > 1 ? 's' : ''}`,
              )}
            >
              {ageJours} j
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
              onChange={(id) => onReassign?.(lead, id)}
              size={16}
              compact
              disabled={!onReassign}
            />
          </span>
        </div>

        <LeadCardRevele {...vue} />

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
