// Carte lead réutilisable (colonne kanban + aperçu DragOverlay).
// LB13 — anatomie à 4 zones (blueprint D3) : nom → valeur → UNE ligne d'action
// → pied. Contrat DOM conservé (`article.kb-card`, `.kb-card-name`, e2e). Plus
// aucun style présentationnel inline sur la face de la carte : tout passe par
// des classes `.kb-card*` (index.css). Ce qui QUITTE la face : liens tel/WA
// permanents (→ actions rapides révélées au survol, permanentes sur
// `(hover:none)`), chips readiness (→ micro-icônes 12px tooltipées au pied),
// étoiles de priorité, « Inactif N j »+horloge (→ pill d'âge), tags plafonnés
// à 2 + « +N ».
//
// Présentation pure : aucune mutation directe — la mini-popover « ✗ Perdu »
// (VX223) passe par le callback stable `onMarkPerdu` (LB5, blueprint I2)
// plutôt que d'appeler crmApi en direct (bug recon2-03 #3).
// VX187/LB6 — memo() : chaque frappe dans la recherche/un filtre re-rendait
// TOUTES les cartes visibles. Ne tient que si les callbacks parents sont
// stables (useCallback sur onOpenLead/onAutoQuote/changeStage/… dans LeadsPage).
import { useState, useRef, memo } from 'react'
// VX45 — icônes lucide (rendu stable multi-OS, contrairement à un emoji brut).
import { Zap, MapPin, Pentagon, FileText, MoreHorizontal, Lock, MessageCircleOff } from 'lucide-react'
import BadgeParcage from '../../../../features/crm/workspace/BadgeParcage'
import { catalogueCiBloque, raisonCatalogueCi } from '../../../../features/crm/workspace/devisTabLogique'
import { releveEauRequis } from '../../../../features/crm/workspace/missingFields'
import {
  COLD_STAGE,
  CONTACTED_STAGE,
  CONVERSION_STAGE,
  FOLLOW_UP_STAGE,
  NEW_STAGE,
  PIPELINE_STAGES,
  QUOTE_SENT_STAGE,
  RAISON_WHATSAPP_OPPOSE,
  STAGE_LABELS,
  TYPE_INSTALLATION_LABELS,
  estOppose,
  formatMAD,
  isPerdu,
  latestDevisTotal,
  tagColor,
  tagList,
} from '../../../../features/crm/stages'
// LB14 — rampe « rotting » réutilisée TELLE QUELLE (module pur, testable node).
// Les seuils sont indexés sur l'ORDRE de PIPELINE_STAGES (jamais une clé
// d'étape en dur) — renommer une étape reste impossible sans passer par stages.js.
import { rottingLevel, thresholdsForIndex } from '../../../../features/crm/workspace/rotting'
import AssigneePicker from '../../../../components/AssigneePicker'
import { telHref, waHref } from '../../../../lib/contactLinks'
// VX122 — finesse française : espace fine insécable devant « : » du tooltip.
import { nbsp } from '../../../../lib/format'
import { fuseauMaroc } from '../../../../lib/dateLocale'
import ExternalLink from '../../../../ui/ExternalLink'
// VX24 — score de qualité visible sur la carte (ex Liste seule).
// VX221 — tooltip top-3 facteurs.
import ScoreBadge from '../../../../features/crm/ScoreBadge'
// VX87 — nudge post-appel « Appel terminé — noter le résultat ? ».
import CallLogPopover, { useCallEndedNudge } from '../../../../features/crm/CallLogPopover'
import {
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuSub, DropdownMenuSubTrigger, DropdownMenuSubContent,
} from '../../../../ui'
// LB15 — flux « Marquer perdu » partagé (fin de la triplication carte/liste).
import PerduPopover from '../PerduPopover'
import useCanaux from '../../../../features/crm/useCanaux'
import { ecrireStockage } from '../../../../lib/stockageBestEffort.js'

// GESTES PURS (retour fondateur 2026-08-01, « make the sweep the most pleasant
// possible ») — le swipe-to-action VX43/LB17 est RETIRÉ : sa bande ☎/💬 était
// devenue redondante (la rangée .kb-quick de la carte porte déjà ces boutons
// en 44px, APX7) et son gestionnaire touchmove disputait le geste horizontal
// au PAGER de colonnes — la cause du « leads collants ». La grammaire tactile
// du board est désormais : vertical = scroll de colonne, horizontal = changer
// de colonne, appui long en mode déplacement = drag. Aucun handler tactile ne
// vit sur la carte.

// VX223 — canal léger « focus au prochain ouvert », posé par le lien
// « → Renseigner la facture » ci-dessous SANS ajouter de prop de navigation
// à travers LeadsPage.jsx/KanbanView.jsx : LeadForm.jsx consomme cette clé une
// fois puis la retire — jamais un focus fantôme sur un futur lead sans rapport.
const PENDING_FOCUS_KEY = 'taqinor.leadform.pendingFocus'
function requestFocusSection(leadId, section) {
  ecrireStockage('session', PENDING_FOCUS_KEY, JSON.stringify({ leadId, section }))
}

const formatDateFr = (iso) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString('fr-FR')

// F5/MRY16 — vrai si `iso` tombe le même JOUR qu'aujourd'hui, en Casablanca
// (jamais le fuseau du navigateur — même motif que heureToucheFr ci-dessous).
// `en-CA` formate nativement en AAAA-MM-JJ : deux jours se comparent alors
// par simple égalité de chaîne (même patron que isEnRetard plus bas).
const estAujourdhuiCasa = (iso) => {
  const t = new Date(iso)
  if (Number.isNaN(t.getTime())) return false
  const jour = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: fuseauMaroc(d) }).format(d)
  return jour(t) === jour(new Date())
}

// MRY16 — heure Casablanca de la prochaine touche de cadence (comme
// `RelancesDuJourWidget.jsx heureDue`, fuseau EXPLICITE — jamais l'heure
// locale du navigateur). `null` si absente/invalide (aucune touche program-
// mée pour ce lead, le badge ne rend alors rien). F5 — une touche qui n'est
// PAS aujourd'hui ajoute le jour de semaine court devant l'heure (« lun.
// 08:30 »), sinon un badge affichant seulement une heure passée pouvait se
// lire comme « en retard aujourd'hui » alors qu'elle vise un autre jour ;
// une touche du jour garde l'heure seule (le cas le plus fréquent).
const heureToucheFr = (iso) => {
  if (!iso) return null
  const t = new Date(iso).getTime()
  if (Number.isNaN(t)) return null
  const heure = new Intl.DateTimeFormat('fr-FR', {
    hour: '2-digit', minute: '2-digit', timeZone: fuseauMaroc(t),
  }).format(t)
  if (estAujourdhuiCasa(iso)) return heure
  const jourCourt = new Intl.DateTimeFormat('fr-FR', {
    weekday: 'short', timeZone: fuseauMaroc(t),
  }).format(t)
  return `${jourCourt} ${heure}`
}

// Date locale du jour au format YYYY-MM-DD (comparaison de chaînes fiable).
const isEnRetard = (iso) => {
  const t = new Date()
  const aujourdhui = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`
  return iso < aujourdhui
}

// QX31 — Speed-to-lead : minutes écoulées depuis `date_creation` (timestamp
// ISO), ou null si absente/invalide. Composant présentation pure (pas de
// setInterval) : le libellé se recalcule à chaque rendu naturel de la carte
// (filtre, recherche, mise à jour du store après une action) — le board n'a
// AUCUN rafraîchissement périodique, le libellé peut donc rester figé tant
// que rien ne re-rend la carte. C'est assumé : une précision à la minute ne
// vaut pas un timer par carte.
const minutesDepuis = (iso) => {
  if (!iso) return null
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return null
  const minutes = Math.floor((Date.now() - d.getTime()) / 60000)
  return minutes >= 0 ? minutes : null
}

// Libellé FR compact : « il y a 12 min », « il y a 2 h », « il y a 3 j ».
const formatDepuis = (minutes) => {
  if (minutes < 60) return `il y a ${minutes} min`
  const heures = Math.floor(minutes / 60)
  if (heures < 24) return `il y a ${heures} h`
  const jours = Math.floor(heures / 24)
  return `il y a ${jours} j`
}

// Action suggérée selon l'étape du lead (libellé + indice « cliquable »).
// QUOTE_SENT/FOLLOW_UP sans relance → invite à planifier une relance.
const prochaineAction = (lead) => {
  const stage = lead?.stage
  if (stage === NEW_STAGE) return { label: 'À contacter', planifier: false }
  if (stage === CONTACTED_STAGE) return { label: 'Envoyer un devis', planifier: false }
  if ((stage === QUOTE_SENT_STAGE || stage === FOLLOW_UP_STAGE) && !lead?.relance_date) {
    return { label: 'Planifier une relance', planifier: true }
  }
  return null
}

// « Déplacer vers… » : l'étape d'aujourd'hui est dite « en cours » ; les points
// de suspension annoncent les étapes qui ouvrent d'abord une fenêtre.
const libelleDeplacement = (etape, courante) => {
  if (etape === courante) return `${STAGE_LABELS[etape]} (en cours)`
  const fenetre = etape === CONVERSION_STAGE || etape === COLD_STAGE
  return fenetre ? `${STAGE_LABELS[etape]}…` : STAGE_LABELS[etape]
}

// Nombre de tags rendus « en clair » avant le repli « +N » (blueprint D3).
const TAGS_VISIBLE = 2

// APX2 — nombre de POINTS de tag rendus au repos avant le « +N » (les
// libellés en clair restent, révélés). 3 points tiennent en 3rem sur L3.
const TAG_DOTS_VISIBLE = 3

/* APX2 — LE BUDGET DE SIGNAUX (fondateur 2026-08-01, « we see a lot of leads
   at once »).
   ---------------------------------------------------------------------------
   La carte au repos tient en TROIS lignes ≤76 px. Le contrat LB13 « 4 zones »
   est explicitement REMPLACÉ : rien ne disparaît, tout se CONDENSE.

   La règle dure : la ligne d'action (précédence D3, inchangée) doit rester
   DISTINGUABLE SANS SURVOL. On ne peut donc pas simplement la cacher — son
   TEXTE part dans la zone révélée, mais son ÉTAT reste au repos sous forme
   d'une icône colorée sur L2, jamais supprimée. `signalFor` est la fonction
   pure qui traduit la ligne d'action en {tone, glyph, label} : une seule
   source pour le texte révélé ET l'icône au repos — impossible qu'ils
   divergent. */
const SIGNAL_TONES = {
  perdu: 'perdu',
  danger: 'danger',
  warning: 'warning',
  info: 'info',
  success: 'success',
  muted: 'muted',
}

/** signalFor — état condensé de la ligne d'action (même précédence que le
    rendu ci-dessous). Retourne null quand il n'y a RIEN à signaler. */
function signalFor({ perdu, relanceEnRetard, rappelDemande, dernierDevisExpire, nextActivityState, slaMinutes, slaEnRetard, factureManquante, action }) {
  if (perdu) return { tone: SIGNAL_TONES.perdu, glyph: '✗', label: 'Perdu' }
  if (relanceEnRetard) return { tone: SIGNAL_TONES.danger, glyph: '⚠', label: 'Relance en retard' }
  if (rappelDemande) return { tone: SIGNAL_TONES.info, glyph: '☎', label: 'Rappel demandé' }
  if (dernierDevisExpire) return { tone: SIGNAL_TONES.warning, glyph: '⌛', label: 'Devis expiré' }
  if (nextActivityState) {
    const tone = nextActivityState === 'overdue'
      ? SIGNAL_TONES.danger
      : nextActivityState === 'today' ? SIGNAL_TONES.warning : SIGNAL_TONES.success
    return { tone, glyph: '⏰', label: 'Activité planifiée' }
  }
  if (slaMinutes != null) {
    return {
      tone: slaEnRetard ? SIGNAL_TONES.danger : SIGNAL_TONES.warning,
      glyph: '⏱',
      label: 'À contacter — premier contact en attente',
    }
  }
  if (factureManquante) return { tone: SIGNAL_TONES.warning, glyph: '↯', label: 'Facture à renseigner' }
  if (action) return { tone: SIGNAL_TONES.muted, glyph: '→', label: action.label }
  return null
}

function LeadCard({
  lead, busy = false, onOpen, onAutoQuote, users = [], onReassign,
  selected = false, onToggleSelect, onPlanifierRelance,
  // ACVI73 — valeurs servies par `sla-breach` (primitives : memo intact) :
  // 0 = suivi désactivé ; en retard = le lead est dans ses `results`.
  slaHours = 0, slaEnRetard = false,
  // LB5 — callback stable de LeadsPage (dispatch updateLead, store seul
  // source de vérité — jamais de refetch ni de crmApi direct depuis la carte).
  onMarkPerdu,
  // LB15 — action « Archiver » du menu ••• (optionnelle : masquée si non
  // câblée, ce qui est le cas du kanban/prévision aujourd'hui). Primitive/
  // callback stable — n'affecte pas la sonde mémo LB6.
  onArchive,
  // « Déplacer vers… » (câblé par le kanban seul, droit de modifier requis).
  onDeplacer,
  // LB13 — quand une sélection est active ailleurs sur le board, la checkbox
  // reste visible sur TOUTES les cartes (comportement D3 : on ne cherche pas
  // la case au survol pendant qu'on constitue une sélection).
  // LB38 — la prop est enfin CÂBLÉE (KanbanView passe `selected.size > 0`) :
  // déclarée depuis LB13, elle valait toujours `false`, donc la règle
  // `.kb-card-selection-active .kb-card-check` d'index.css était morte et les
  // cartes non survolées cachaient encore leur case au desktop. Primitive
  // booléenne (jamais le `Set` entier) : memo(DraggableCard)/memo(LeadCard)
  // ne comparent qu'un booléen, la sonde LB6 reste verte.
  selectionActive = false,
}) {
  const perdu = isPerdu(lead)
  const tags = tagList(lead)
  const nomComplet =
    [lead.nom, lead.prenom].filter(Boolean).join(' ') || lead.societe || '—'
  // APX2 — L1 = « nom · société », les DEUX tronqués sur une seule ligne. La
  // société n'est rendue que si elle n'est pas déjà le nom affiché (cas d'un
  // lead sans nom de contact : `nomComplet` vaut alors déjà la société).
  const societeLabel = lead.societe && lead.societe !== nomComplet ? lead.societe : null
  const canal = useCanaux().noms[lead.canal]
  const typeLabel = TYPE_INSTALLATION_LABELS[lead.type_installation] || null
  // Devis le plus récent (le serializer trie du plus récent au plus ancien).
  const dernierDevisExpire = lead.devis?.[0]?.statut === 'expire'

  // ── Zone VALEUR — total du dernier devis, sinon montant estimé (préfixe
  //    « est. ») ; rien si aucun des deux. XSAL7 : le devis prime l'estimation.
  const devisTotal = latestDevisTotal(lead)
  const estimeRaw =
    lead.montant_estime != null && lead.montant_estime !== ''
      ? parseFloat(lead.montant_estime)
      : null
  const valeur = devisTotal > 0
    ? { montant: formatMAD(devisTotal), estime: false }
    : (estimeRaw != null && Number.isFinite(estimeRaw))
      ? { montant: formatMAD(estimeRaw), estime: true }
      : null

  const tel = telHref(lead.telephone)
  const wa = waHref(lead.whatsapp)
  // QX31 — minuteur premier contact : uniquement en colonne NEW (dès que le
  // lead est contacté, son étape change et le minuteur disparaît de lui-même).
  // ACVI73 — et seulement sans premier contact, réglage `lead_sla_hours` actif.
  const minutesNouveau = lead.stage === NEW_STAGE && !lead.first_contacted_at && slaHours > 0
    ? minutesDepuis(lead.date_creation)
    : null
  // ⚡ indisponible : on explique pourquoi (devis_auto.message).
  const factureManquante =
    lead.devis_auto && !lead.devis_auto.pret ? lead.devis_auto.message : null

  // QX28 — signaux de « préparation » captés par le site, désormais des
  // micro-icônes 12px tooltipées dans le pied (jamais un chip « manquant » —
  // seule l'absence du signal positif).
  // L-TRACE (25/08) — trois états : contour tracé par le client (≥3 sommets)
  // > simple repère GPS > rien. Même règle que le rail (IdentityRail.jsx).
  const roofOutlineReady = Array.isArray(lead.roof_outline)
    && lead.roof_outline.length >= 3
  const roofReady = roofOutlineReady || !!lead.roof_point
  const factureReady = lead.facture_hiver != null && lead.facture_hiver !== ''
  const releveEau = releveEauRequis(lead.devis_auto) // R11-30 — le moteur refuserait : pas « prêt »
  const devisReady = !!lead.devis_auto?.pret && !releveEau
  // ALEA63 — « Devis auto » : prêt ET catalogue C&I prêt (motif nommé sinon).
  const devisAutoOk = devisReady && !catalogueCiBloque(lead.devis_auto)

  // ── LB13/LB14 — pill d'âge (rotting) : ancienneté dans l'étape courante.
  //    Absorbe l'ancien « Inactif N j » + l'horloge. LB14 la teintera via
  //    data-rot (workspace/rotting.js) ; ici, valeur brute neutre.
  const ageJours =
    typeof lead.stage_since_days === 'number' && lead.stage_since_days >= 0
      ? lead.stage_since_days
      : null
  // LB14 — niveau de « rotting » (ok|warning|danger) selon l'ancienneté dans
  // l'étape courante. Jamais de rot sur un lead perdu, ni sur SIGNED/COLD
  // (thresholdsForIndex renvoie null → rottingLevel = 'ok').
  const rot = perdu
    ? 'ok'
    : rottingLevel(lead.stage_since_days, thresholdsForIndex(PIPELINE_STAGES.indexOf(lead.stage)))

  const relanceEnRetard = !perdu && !!lead.relance_date && isEnRetard(lead.relance_date)
  const rappelDemande = !perdu && lead.contact_preference === 'phone_ok'
  const action = prochaineAction(lead)

  // APX2 — l'icône colorée qui reste au repos, dérivée de la MÊME précédence
  // que la ligne d'action révélée (une seule source de vérité).
  const signal = signalFor({
    perdu,
    relanceEnRetard,
    rappelDemande,
    dernierDevisExpire,
    nextActivityState: lead.next_activity?.state ?? null,
    slaMinutes: minutesNouveau,
    slaEnRetard,
    factureManquante,
    action,
  })

  const classes = [
    'kb-card',
    // APX2 — modifieur de DENSITÉ propre à la carte LEAD. `.kb-card` est
    // partagé avec le kanban Installations et `ui/StatusAccentCard` : toutes
    // les règles de densité APX2 sont scopées ici pour ne JAMAIS bouger d'un
    // pixel une surface qui appartient à une autre lane.
    'kb-card--lead',
    perdu ? 'kb-card-perdu' : '',
    busy ? 'kb-card-busy' : '',
    selected ? 'kb-card-selected' : '',
    selectionActive ? 'kb-card-selection-active' : '',
  ]
    .filter(Boolean)
    .join(' ')

  // VX43 — le geste ne s'active que si au moins une action est disponible
  // (sinon rien à révéler derrière la carte).

  // VX87 — nudge post-appel : armé juste avant d'ouvrir tel:, proposé au
  // retour dans l'onglet (visibilitychange).
  const { nudgeVisible, armCallNudge, dismissNudge } = useCallEndedNudge()

  // LB15 — le flux « ✗ Marquer perdu » (motif + datalist, chargement paresseux
  // des motifs, PATCH via le store) vit désormais dans PerduPopover.jsx
  // (partagé LeadCard/ListView). La carte n'en garde QUE l'état d'ouverture,
  // piloté par l'item « ✗ Marquer perdu » du menu •••.
  const [perduOpen, setPerduOpen] = useState(false)
  // AERR189 — « Planifier une relance » ouvre une fenêtre HORS du menu : à sa
  // fermeture, le menu ne rend PAS le focus à son bouton (la fenêtre le lirait
  // comme un focus dehors et se refermerait). Les autres items gardent le retour.
  const relanceChoisie = useRef(false)

  return (
    <>
      <article
        className={classes}
        data-rot={rot}
        onClick={onOpen ? () => onOpen(lead) : undefined}
      >
        {/* ── L1 / TÊTE : checkbox (révélée) · nom · société · menu (révélé) ──
            APX2 : le ScoreBadge a quitté la tête pour le micro-badge de L2 (le
            budget de signaux de la carte au repos vit sur UNE ligne). ── */}
        <div className="kb-card-head">
          {onToggleSelect && (
            // LB17 — cible tactile ≥44×44 via le label enveloppant (stylesheet,
            // jamais une taille inline) : tue le sliver 16px horizontal
            // (recon-05 touch) sans agrandir la case visuelle en pointeur fin.
            <label
              className="kb-check-hit"
              onClick={(e) => e.stopPropagation()}
              onPointerDown={(e) => e.stopPropagation()}
              onTouchStart={(e) => e.stopPropagation()}
            >
              <input
                type="checkbox"
                className="kb-card-check"
                aria-label={`Sélectionner ${nomComplet}`}
                checked={selected}
                onChange={() => onToggleSelect(lead.id)}
              />
            </label>
          )}
          <span className="kb-card-name">{nomComplet}</span>
          {societeLabel && <span className="kb-card-societe">{societeLabel}</span>}
          <BadgeParcage lead={lead} />
          {/* LB15 — menu ••• (révélé au survol/focus, permanent au toucher) :
              toutes les actions du lead, atteignables au clavier. Le bouton ✗
              20×20 a quitté la face (blueprint D3). */}
          <div className="kb-card-menu" onClick={(e) => e.stopPropagation()}>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="kb-card-menu-btn"
                  aria-label={`Actions du lead ${nomComplet}`}
                  onClick={(e) => e.stopPropagation()}
                  onPointerDown={(e) => e.stopPropagation()}
                  onTouchStart={(e) => e.stopPropagation()}
                >
                  <MoreHorizontal size={16} aria-hidden="true" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                onClick={(e) => e.stopPropagation()}
                onPointerDown={(e) => e.stopPropagation()}
                onCloseAutoFocus={(e) => {
                  if (relanceChoisie.current) { relanceChoisie.current = false; e.preventDefault() }
                }}
              >
                {onOpen && (
                  <DropdownMenuItem onSelect={() => onOpen(lead)}>Ouvrir</DropdownMenuItem>
                )}
                {onPlanifierRelance && (
                  <DropdownMenuItem onSelect={() => { relanceChoisie.current = true; onPlanifierRelance(lead) }}>
                    Planifier une relance
                  </DropdownMenuItem>
                )}
                {onDeplacer && (
                  <DropdownMenuSub>
                    <DropdownMenuSubTrigger disabled={busy}>Déplacer vers…</DropdownMenuSubTrigger>
                    <DropdownMenuSubContent
                      onClick={(e) => e.stopPropagation()}
                      onPointerDown={(e) => e.stopPropagation()}
                    >
                      {PIPELINE_STAGES.map((etape) => (
                        <DropdownMenuItem
                          key={etape}
                          disabled={etape === lead.stage}
                          // Différé d'un frame, comme « Marquer perdu » : le menu
                          // se referme avant que la question s'ouvre.
                          onSelect={() => requestAnimationFrame(() => onDeplacer(lead, etape))}
                        >
                          {libelleDeplacement(etape, lead.stage)}
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuSubContent>
                  </DropdownMenuSub>
                )}
                {onAutoQuote && devisAutoOk && (
                  <DropdownMenuItem onSelect={() => onAutoQuote(lead)}>
                    <Zap size={14} aria-hidden="true" /> Devis auto
                  </DropdownMenuItem>
                )}
                {!perdu && onMarkPerdu && (
                  <DropdownMenuItem
                    destructive
                    onSelect={() => {
                      // Ouverture différée d'un frame : la fermeture du menu ne
                      // referme pas aussitôt la popover contrôlée (LB15).
                      requestAnimationFrame(() => setPerduOpen(true))
                    }}
                  >
                    ✗ Marquer perdu
                  </DropdownMenuItem>
                )}
                {onArchive && (
                  <DropdownMenuItem onSelect={() => onArchive(lead)}>Archiver</DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
          {/* LB15 — popover « Marquer perdu » PARTAGÉE (contrôlée par le menu),
              ancrée au coin de la carte. Un seul composant perdu dans le code. */}
          {!perdu && onMarkPerdu && (
            <PerduPopover
              lead={lead}
              onMarkPerdu={onMarkPerdu}
              open={perduOpen}
              onOpenChange={setPerduOpen}
              anchor={<span className="kb-perdu-anchor" aria-hidden="true" />}
              idPrefix="kb-motifs"
            />
          )}
        </div>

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
            {/* ⚡ Devis auto : révélé au survol en pointeur fin, mais MASQUÉ au
                toucher — il double l'item « Devis auto » du menu •••, et la
                ligne tactile ne garde que ce qui n'existe nulle part ailleurs
                (appeler / WhatsApp). */}
            <button
              type="button"
              className="kb-flash kb-quick-btn"
              disabled={!devisAutoOk}
              title={devisAutoOk
                ? (roofReady ? 'Devis auto — repère toit disponible' : 'Devis auto')
                : (devisReady ? raisonCatalogueCi(lead.devis_auto)
                  : (lead.devis_auto?.message ?? releveEau?.message ?? 'Devis auto indisponible'))}
              aria-label="Devis auto"
              onPointerDown={(e) => e.stopPropagation()}
              onTouchStart={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation()
                if (onAutoQuote) onAutoQuote(lead)
              }}
            >
              <Zap size={14} aria-hidden="true" />
            </button>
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

        {/* ── ZONE RÉVÉLÉE (APX2) — dépliée par `@media (hover:hover)` au survol
            ET par `:focus-within` (clavier, à TOUTE largeur, jamais par une
            largeur d'écran : l'iPad `hover:none` hérite de l'anatomie tactile
            APX7). Posée APRÈS les trois lignes de repos, donc la carte grandit
            vers le BAS et aucun contrôle révélé n'apparaît sous la position de
            repos du curseur. `:focus-within` DÉPLIE réellement le conteneur
            (max-height + opacity, JAMAIS `visibility: hidden` qui empêcherait
            le focus d'y entrer) : chaque contrôle révélé a une bounding box
            non nulle au moment où il reçoit le focus — l'anti-pattern
            « tabbable invisible » que LB17 a corrigé ne revient pas. ── */}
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
            ⚠ Relance en retard — {formatDateFr(lead.relance_date)}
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

        </div>{/* /kb-card-reveal (APX2) */}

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

export default memo(LeadCard)
