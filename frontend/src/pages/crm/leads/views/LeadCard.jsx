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
import { catalogueCiBloque } from '../../../../features/crm/workspace/devisTabLogique'
import { releveEauRequis } from '../../../../features/crm/workspace/missingFields'
import {
  NEW_STAGE,
  TYPE_INSTALLATION_LABELS,
  formatMAD,
  isPerdu,
  latestDevisTotal,
  tagList,
} from '../../../../features/crm/stages'
import { telHref, waHref } from '../../../../lib/contactLinks'
// VX87 — nudge post-appel « Appel terminé — noter le résultat ? ».
import { useCallEndedNudge } from '../../../../features/crm/CallLogPopover'
// Hook média CANONIQUE (le même que le kanban).
import { useIsMobile } from '../../../../ui/ResponsiveDialog'
import useCanaux from '../../../../features/crm/useCanaux'
import {
  ancienneteEtape, isEnRetard, minutesDepuis, prochaineAction, signalFor,
} from './carteLead'
import LeadCardSouris from './LeadCardSouris'
import LeadCardDoigt from './LeadCardDoigt'

// GESTES PURS (retour fondateur 2026-08-01, « make the sweep the most pleasant
// possible ») — le swipe-to-action VX43/LB17 est RETIRÉ : sa bande ☎/💬 était
// devenue redondante (la rangée .kb-quick de la carte porte déjà ces boutons
// en 44px, APX7) et son gestionnaire touchmove disputait le geste horizontal
// au PAGER de colonnes — la cause du « leads collants ». La grammaire tactile
// du board est désormais : vertical = scroll de colonne, horizontal = changer
// de colonne, appui long en mode déplacement = drag. Aucun handler tactile ne
// vit sur la carte.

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

  const { ageJours, rot } = ancienneteEtape(lead, perdu)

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

  // Au DOIGT ou à la SOURIS : `hover: none`, le critère même de la feuille de
  // style (jamais une largeur). L'état reste ici : il survit à un changement.
  const Carte = useIsMobile('(hover: none)') ? LeadCardDoigt : LeadCardSouris

  return (
    <Carte
      lead={lead} busy={busy} users={users} selected={selected}
      onOpen={onOpen} onAutoQuote={onAutoQuote} onReassign={onReassign}
      onToggleSelect={onToggleSelect} onPlanifierRelance={onPlanifierRelance}
      onMarkPerdu={onMarkPerdu} onArchive={onArchive} onDeplacer={onDeplacer}
      slaEnRetard={slaEnRetard} classes={classes} rot={rot} ageJours={ageJours}
      nomComplet={nomComplet} societeLabel={societeLabel} typeLabel={typeLabel}
      canal={canal} valeur={valeur} tel={tel} wa={wa} tags={tags} signal={signal}
      action={action} perdu={perdu} relanceEnRetard={relanceEnRetard}
      rappelDemande={rappelDemande} dernierDevisExpire={dernierDevisExpire}
      minutesNouveau={minutesNouveau} factureManquante={factureManquante}
      roofOutlineReady={roofOutlineReady} roofReady={roofReady}
      factureReady={factureReady} devisReady={devisReady} devisAutoOk={devisAutoOk}
      releveEau={releveEau} nudgeVisible={nudgeVisible} armCallNudge={armCallNudge}
      dismissNudge={dismissNudge} perduOpen={perduOpen} setPerduOpen={setPerduOpen}
      relanceChoisieRef={relanceChoisie}
    />
  )
}

export default memo(LeadCard)
