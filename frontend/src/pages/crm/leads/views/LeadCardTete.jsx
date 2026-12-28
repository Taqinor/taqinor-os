// L1 de la carte lead : case de sélection, nom · société, menu ••• et popover
// « Marquer perdu ». L'état d'ouverture vit dans LeadCard.
// VX45 — icônes lucide (rendu stable multi-OS, contrairement à un emoji brut).
import { Zap, MoreHorizontal } from 'lucide-react'
import BadgeParcage from '../../../../features/crm/workspace/BadgeParcage'
import { COLD_STAGE, CONVERSION_STAGE, PIPELINE_STAGES, STAGE_LABELS } from '../../../../features/crm/stages'
import {
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuSub, DropdownMenuSubTrigger, DropdownMenuSubContent,
} from '../../../../ui'
// LB15 — flux « Marquer perdu » partagé (fin de la triplication carte/liste).
import PerduPopover from '../PerduPopover'

// « Déplacer vers… » : l'étape d'aujourd'hui est dite « en cours » ; les points
// de suspension annoncent les étapes qui ouvrent d'abord une fenêtre.
const libelleDeplacement = (etape, courante) => {
  if (etape === courante) return `${STAGE_LABELS[etape]} (en cours)`
  const fenetre = etape === CONVERSION_STAGE || etape === COLD_STAGE
  return fenetre ? `${STAGE_LABELS[etape]}…` : STAGE_LABELS[etape]
}

export default function LeadCardTete({
  lead, nomComplet, societeLabel, busy, perdu, selected, onToggleSelect,
  onOpen, onPlanifierRelance, onDeplacer, onAutoQuote, devisAutoOk,
  onMarkPerdu, onArchive, perduOpen, setPerduOpen, relanceChoisieRef,
}) {
  return (
        /* ── L1 / TÊTE : checkbox (révélée) · nom · société · menu (révélé) ──
            APX2 : le ScoreBadge a quitté la tête pour le micro-badge de L2 (le
            budget de signaux de la carte au repos vit sur UNE ligne). ── */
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
  )
}
