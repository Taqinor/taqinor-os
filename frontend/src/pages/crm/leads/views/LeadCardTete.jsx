// L1 de la carte lead : rond (la case de sélection le recouvre), nom, menu ⋯ et
// popover « Marquer perdu ». L'état d'ouverture vit dans LeadCard.
// VX45 — icônes lucide (rendu stable multi-OS, contrairement à un emoji brut).
import { useState } from 'react'
import { ChevronDown, Zap, MoreHorizontal } from 'lucide-react'
import RondPersonne from '../../../../features/crm/signes/RondPersonne'
import { COLD_STAGE, CONVERSION_STAGE, isFroidRefuse, libelleEtapeProposee, PIPELINE_STAGES, STAGE_LABELS } from '../../../../features/crm/stages'
import {
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuGroup, DropdownMenuSub, DropdownMenuSubTrigger, DropdownMenuSubContent,
} from '../../../../ui'
import { useIsMobile } from '../../../../ui/ResponsiveDialog'
// LB15 — flux « Marquer perdu » partagé (fin de la triplication carte/liste).
import PerduPopover from '../PerduPopover'

// « Déplacer vers… » : l'étape d'aujourd'hui est dite « en cours » ; les points
// de suspension annoncent les étapes qui ouvrent d'abord une fenêtre.
const libelleDeplacement = (etape, courante) => {
  if (etape === courante) return `${STAGE_LABELS[etape]} (en cours)`
  const fenetre = etape === CONVERSION_STAGE
    || (etape === COLD_STAGE && !isFroidRefuse(courante, etape))
  return `${libelleEtapeProposee(courante, etape)}${fenetre ? '…' : ''}`
}

// L5F-121 — au téléphone, un sous-menu n'a pas la place de s'ouvrir à côté : il
// sortait de l'écran. Les étapes s'y déplient sous l'entrée, dans le même menu.
function MenuDeplacer({ lead, busy, onDeplacer }) {
  const isMobile = useIsMobile('(max-width: 768px)')
  const [deplie, setDeplie] = useState(false)
  const etapes = PIPELINE_STAGES.map((etape) => (
    <DropdownMenuItem
      key={etape}
      className={isMobile ? 'ps-5' : undefined}
      disabled={etape === lead.stage || isFroidRefuse(lead.stage, etape)}
      // Différé d'un frame, comme « Marquer perdu » : le menu
      // se referme avant que la question s'ouvre.
      onSelect={() => requestAnimationFrame(() => onDeplacer(lead, etape))}
    >
      {libelleDeplacement(etape, lead.stage)}
    </DropdownMenuItem>
  ))
  if (isMobile) {
    return (
      <>
        <DropdownMenuItem
          disabled={busy}
          aria-expanded={deplie}
          onSelect={(e) => { e.preventDefault(); setDeplie((v) => !v) }}
        >
          Déplacer vers… <ChevronDown size={14} aria-hidden="true" className="ms-auto" />
        </DropdownMenuItem>
        {deplie && <DropdownMenuGroup aria-label="Déplacer vers">{etapes}</DropdownMenuGroup>}
      </>
    )
  }
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger disabled={busy}>Déplacer vers…</DropdownMenuSubTrigger>
      <DropdownMenuSubContent
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
      >
        {etapes}
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  )
}

export default function LeadCardTete({
  lead, nomComplet, busy, perdu, selected, onToggleSelect,
  onOpen, onPlanifierRelance, onDeplacer, onAutoQuote, devisAutoOk,
  onMarkPerdu, perduOpen, setPerduOpen, relanceChoisieRef,
}) {
  return (
        <div className="kb-card-head">
          <RondPersonne nom={nomComplet} taille={24} muet />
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
          {/* Le nom est un vrai lien vers la fiche : Ctrl + clic l'ouvre dans un
              onglet ; un clic simple ouvre la fiche par-dessus le board. */}
          <a
            className="kb-card-name"
            href={`/crm/leads/${lead.id}`}
            draggable={false}
            title={nomComplet}
            onClick={(e) => {
              e.stopPropagation()
              if (e.ctrlKey || e.metaKey || e.shiftKey || !onOpen) return
              e.preventDefault()
              onOpen(lead)
            }}
          >
            {nomComplet}
          </a>
          {/* LB15 — menu ••• toujours visible : toutes les actions du lead,
              atteignables au clavier. */}
          <div className="kb-card-menu" onClick={(e) => e.stopPropagation()}>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="kb-card-menu-btn"
                  aria-label={`Actions du lead ${nomComplet}`}
                  title={onDeplacer ? 'Déplacer vers…' : 'Actions du lead'}
                  onClick={(e) => e.stopPropagation()}
                  onPointerDown={(e) => e.stopPropagation()}
                  onTouchStart={(e) => e.stopPropagation()}
                >
                  <MoreHorizontal size={16} aria-hidden="true" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                className="max-h-[var(--radix-dropdown-menu-content-available-height)] overflow-y-auto"
                onClick={(e) => e.stopPropagation()}
                onPointerDown={(e) => e.stopPropagation()}
                onCloseAutoFocus={(e) => {
                  if (relanceChoisieRef.current) { relanceChoisieRef.current = false; e.preventDefault() }
                }}
              >
                {onOpen && (
                  <DropdownMenuItem onSelect={() => onOpen(lead)}>Ouvrir</DropdownMenuItem>
                )}
                {onPlanifierRelance && (
                  <DropdownMenuItem onSelect={() => { relanceChoisieRef.current = true; onPlanifierRelance(lead) }}>
                    Planifier une relance
                  </DropdownMenuItem>
                )}
                {onDeplacer && <MenuDeplacer lead={lead} busy={busy} onDeplacer={onDeplacer} />}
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
  )
}
