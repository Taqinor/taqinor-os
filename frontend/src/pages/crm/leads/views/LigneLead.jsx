// Ligne du tableau des leads et ses cellules (colonnes : colonnesLeads.js).
import { Fragment, memo, useState } from 'react'
import {
  Archive, ArchiveRestore, MoreHorizontal, Phone, PhoneCall, MessageCircle, MessageCircleOff, Zap,
} from 'lucide-react'
import {
  STAGE_LABELS,
  PRIORITE_LABELS,
  PRIORITE_STARS,
  estOppose,
  RAISON_WHATSAPP_OPPOSE,
  isStageMoveBackward,
  isPerdu,
  isSortieSigne,
  tagList,
  tagColor,
  COLD_STAGE,
  relanceEnRetard,
} from '../../../../features/crm/stages'
import { formatDate, formatNumber, formatPhoneMA } from '../../../../lib/format'
import { fuseauMaroc, jourCourtMaroc, todayLocalIso } from '../../../../lib/dateLocale'
import { telHref, waHref } from '../../../../lib/contactLinks'
import MarqueOppose from '../../../../features/crm/signesListe/MarqueOppose'
import MarqueRappel from '../../../../features/crm/signesListe/MarqueRappel'
import RondPersonne, { Responsable } from '../../../../features/crm/signes/RondPersonne'
import TraitsEtape from '../../../../features/crm/signesListe/TraitsEtape'
import PastilleRetard from '../../../../features/crm/signes/PastilleRetard'
import DateQuoi from './DateQuoi'
import TexteLibre from './TexteLibre'
import { prochaineActionListe } from './prochaineActionListe'
import AssigneePicker from '../../../../components/AssigneePicker'
import InlineEdit from '../../../../components/InlineEdit'
import ExternalLink from '../../../../ui/ExternalLink'
import ScoreBadge from '../../../../features/crm/ScoreBadge'
import PerduPopover from '../PerduPopover'
import { isSigneIntercept } from '../signeIntercept'
import { catalogueCiBloque, raisonCatalogueCi } from '../../../../features/crm/workspace/devisTabLogique'
import useRegleReglages from '../../../../features/crm/workspace/useRegleReglages'
import { releveEauRequis } from '../../../../features/crm/workspace/missingFields'
// ORDRE FONDATEUR 2026-08-01 — la MÊME question qu'au board avant un recul.
import { useConfirmerRecul } from '../../../../features/crm/confirmRecul'
import { useRaisonFroid } from '../../../../features/crm/useRaisonFroid'
import { refusEtape } from '../../../../features/crm/raisonsFroid'
import {
  Button, Checkbox, HelpTip, IconButton,
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent,
  DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator,
} from '../../../../ui'
import { fullName, stageOptionsFor, PRIORITE_OPTIONS } from './outilsLigneLead'

// Appeler et WhatsApp : un lead « ne plus contacter » garde l'appel, son
// WhatsApp est remplacé par la raison. Tableau et ligne du téléphone.
function LiensContact({ lead, armCallNudgeFor, taille = 'size-3.5', iconeAppel = PhoneCall }) {
  const IconeAppel = iconeAppel
  if (!telHref(lead.telephone) && !waHref(lead.whatsapp)) return null
  return (
    <span className="lv-lead-contact" onClick={(e) => e.stopPropagation()}>
      {telHref(lead.telephone) && (
        <a href={telHref(lead.telephone)} title="Appeler"
           aria-label={`Appeler ${fullName(lead) || 'ce lead'}`}
           className="lv-appel text-muted-foreground hover:text-foreground"
           onClick={() => armCallNudgeFor(lead)}>
          <IconeAppel className={taille} aria-hidden="true" />
        </a>
      )}
      {estOppose(lead) && (
        <span role="img" className="lv-message text-muted-foreground"
              title={RAISON_WHATSAPP_OPPOSE} aria-label={RAISON_WHATSAPP_OPPOSE}>
          <MessageCircleOff className={taille} aria-hidden="true" />
        </span>
      )}
      {!estOppose(lead) && waHref(lead.whatsapp) && (
        <ExternalLink href={waHref(lead.whatsapp)}
           title="Ouvrir WhatsApp" aria-label={`WhatsApp ${fullName(lead) || 'ce lead'}`}
           className="lv-message text-muted-foreground hover:text-foreground">
          <MessageCircle className={taille} aria-hidden="true" />
        </ExternalLink>
      )}
    </span>
  )
}

// Le nom est un vrai lien vers la fiche : clic du milieu ou Ctrl + clic
// l'ouvrent dans un onglet ; un clic simple l'ouvre par-dessus la liste.
function NomLead({ lead, onOpenLead, titre, children }) {
  return (
    <a
      className="lv-lead-name"
      title={titre || undefined}
      href={`/crm/leads/${lead.id}`}
      draggable={false}
      onClick={(e) => {
        e.stopPropagation()
        if (e.ctrlKey || e.metaKey || e.shiftKey) return
        e.preventDefault()
        onOpenLead(lead)
      }}
    >
      {children}
    </a>
  )
}

// APX5 — LA VUE LA PLUS DENSE : UNE ligne par lead. La cellule Lead
// empilait jusqu'à 3 lignes (nom / société / icônes de contact, +1 si
// archivé) → 33-65 px par ligne. Elle devient une rangée : nom · société
// en clair, icônes tel/WhatsApp poussées à droite, « Archivé » condensé
// en pastille (le détail « par X le Y » vit dans son infobulle, il n'est
// pas perdu). La hauteur de ligne, elle, est pilotée par le MÊME système
// de densité que le reste de l'ERP (`--row-py`, index.css).
// QX25 — la colonne Téléphone est masquée sur mobile (`m-hide`, ≤768px) sans
// aucun repli tap-to-call : on pose des icônes compactes tel:/wa.me dans la
// cellule « Lead » (jamais masquée) pour que le mobile reste appelable.
export function CelluleLead({ lead, perdu, onOpenLead, armCallNudgeFor }) {
  return (
    <td data-label="Nom" className="lv-sticky-name">
      <div className="lv-nom">
      <RondPersonne nom={fullName(lead)} taille={26} muet />
      <div className="lv-lead-cell">
        <NomLead lead={lead} onOpenLead={onOpenLead} titre={fullName(lead)}>
          <span className="lv-nom-texte">{fullName(lead) || '—'}</span>
          {perdu && <span className="lv-badge-perdu">Perdu</span>}
        </NomLead>
        <MarqueOppose lead={lead} />
        <MarqueRappel lead={lead} perdu={perdu} />
        {lead.societe && lead.societe !== fullName(lead) ? (
          <span className="lv-lead-societe" title={lead.societe}>{lead.societe}</span>
        ) : null}
        {/* VX243(a) — confiance au niveau du DOSSIER : QUI a archivé et QUAND
            (archived_by/at étaient capturés serveur mais jamais rendus).
            APX5 : condensé en pastille, le détail passe dans l'infobulle —
            l'information reste, elle ne prend plus une ligne entière. */}
        {lead.is_archived && (lead.archived_by_nom || lead.archived_at) && (
          <span
            className="lv-lead-archived-by"
            title={`Archivé${lead.archived_by_nom ? ` par ${lead.archived_by_nom}` : ''}${lead.archived_at ? ` le ${formatDate(lead.archived_at)}` : ''}`}
          >
            Archivé
          </span>
        )}
        {/* QX25 — repli tap-to-call mobile : la colonne Téléphone
            (m-hide) disparaît sous 768px, ces icônes compactes
            restent visibles dans la cellule Lead (jamais masquée).
            APX5 : poussées à DROITE de la cellule (marge auto par la
            feuille de style), plus empilées sous le nom. */}
        <LiensContact lead={lead} armCallNudgeFor={armCallNudgeFor} />
      </div>
      </div>
    </td>
  )
}

function StadeEnPlace({
  lead, onInlineSave, confirmerRecul, demanderRaisonFroid, dialogueRaisonFroid, display,
}) {
  return (
    <>
      <InlineEdit
        value={lead.stage}
        options={stageOptionsFor(lead.stage)}
        disabled={!onInlineSave}
        display={display}
        // Critique Fable LB #2 : « Signé » ouvre SigneDialog via la
        // sentinelle rejetée (LB3) — l'avaler ICI, sinon InlineEdit peint
        // un faux « Échec de l'enregistrement » rouge PERSISTANT sur un
        // chemin de succès (l'affichage suit déjà la prop, rien à annuler).
        // ORDRE FONDATEUR 2026-08-01 — un recul demande d'abord confirmation
        // (même question que le board : elle nomme le lead et les deux
        // étapes), puis emprunte le MÊME chemin d'enregistrement avec le
        // marqueur. Annulé, aucun PATCH n'est émis et InlineEdit repose la
        // valeur affichée (elle suit la prop `value`, rien à annuler).
        onSave={async (v) => {
          const enArriere = isStageMoveBackward(lead.stage, v)
          if (enArriere && !(await confirmerRecul(lead, v))) return
          // Décision fondateur 08/10/2026 — Signé → Froid dés-accepte aussi.
          if (!enArriere && isSortieSigne(lead.stage, v)
              && !(await confirmerRecul(lead, v))) return
          // ACVI9 — le Froid exige une raison : demandée avant le PATCH.
          // L5F-308 — et l'écriture part du dialogue : le refus reste sous la raison.
          if (v === COLD_STAGE) {
            await demanderRaisonFroid(lead, async (parcRaison) => {
              try {
                await onInlineSave(lead, 'stage', v, {
                  confirmeRecul: enArriere, parcRaison, refusSousChamp: true,
                })
              } catch (e) {
                if (!refusEtape(e)) throw e
                return refusEtape(e)
              }
              return ''
            })
            return
          }
          await onInlineSave(lead, 'stage', v, { confirmeRecul: enArriere })
            .catch((e) => { if (!isSigneIntercept(e)) throw e })
        }}
      />
      {dialogueRaisonFroid}
    </>
  )
}

export function CelluleStade(ligne) {
  return (
    <td data-label="Étape" onClick={(e) => e.stopPropagation()}>
      <StadeEnPlace {...ligne} display={<TraitsEtape etape={ligne.lead.stage} />} />
    </td>
  )
}

// VX24 — ScoreBadge (+ SCORE_COLORS) vit dans features/crm/ScoreBadge.jsx ;
// VX221 — le tooltip « pourquoi ce score » (score_reasons) y est intégré.
export function CelluleScore({ lead }) {
  return (
    <td className="m-hide" data-label="Score">
      <ScoreBadge lead={lead} />
    </td>
  )
}

export function AideScore() {
  return (
    <HelpTip label="Aide — score de lead">
      Le score (0-100) combine des signaux automatiques : complétude
      du profil, montant de facture (budget), canal d'acquisition,
      type d'installation, ancienneté du lead et maturité d'achat
      déclarée (propriétaire, délai, financement…).
      <strong> Chaud</strong> (≥70), <strong>Tiède</strong> (45-69),
      <strong> Froid</strong> (&lt;45) — recalculé à chaque mise à
      jour du lead.
    </HelpTip>
  )
}

export function CelluleTelephone({ lead, armCallNudgeFor }) {
  return (
    <td className="m-hide" onClick={(e) => e.stopPropagation()}>
      {lead.telephone ? (
        <span className="lv-tel">
          <a href={`tel:${lead.telephone}`} onClick={() => armCallNudgeFor(lead)}>
            <bdi dir="ltr">{formatPhoneMA(lead.telephone)}</bdi>
          </a>
          <a className="lv-tel-bouton" href={`tel:${lead.telephone}`}
             aria-label={`Appeler ${fullName(lead) || 'ce lead'}`}
             onClick={() => armCallNudgeFor(lead)}>
            <Phone size={14} aria-hidden="true" />
          </a>
        </span>
      ) : '—'}
    </td>
  )
}

// Cellule de texte simple : la colonne fournit `texte` (colonnesLeads.js).
export function CelluleTexte({ texte, ...ligne }) {
  return <td className="m-hide lv-texte">{texte(ligne)}</td>
}

export function CelluleFacture({ lead, onInlineSave }) {
  return (
    <td className="m-hide lv-dte" onClick={(e) => e.stopPropagation()}>
      <InlineEdit
        value={lead.facture_hiver ?? ''}
        type="number"
        disabled={!onInlineSave}
        placeholder="Ajouter"
        display={lead.facture_hiver != null && lead.facture_hiver !== '' ? (
          <span>{formatNumber(lead.facture_hiver, { decimals: 0 })}</span>
        ) : null}
        onSave={(v) => onInlineSave(lead, 'facture_hiver', v === '' ? null : v)}
      />
    </td>
  )
}

export function CelluleResponsable({ lead, users, moi, onReassign }) {
  return (
    <td className="m-hide" data-label="Suivi par" onClick={(e) => e.stopPropagation()}>
      <AssigneePicker
        users={users}
        value={lead.owner ?? ''}
        onChange={(id) => onReassign?.(lead, id)}
        nomServi={lead.owner_nom}
        disabled={!onReassign}
        declencheur={<Responsable nom={lead.owner_nom} moi={moi} />}
      />
    </td>
  )
}

// L5F-298 — « 18 déc. », l'année ajoutée si ce n'est pas celle en cours (jours du Maroc).
function jourDeContact(instant) {
  const jour = jourCourtMaroc(instant)
  const an = todayLocalIso(new Date(instant), fuseauMaroc(instant)).slice(0, 4)
  return an === todayLocalIso().slice(0, 4) ? jour : `${jour} ${an}`
}

// `dernier_contact_le` est servi par la liste : `null` = jamais contacté. Champ absent
// (fiche relue seule, ancienne réponse) : un tiret, jamais « Jamais » ni une date devinée.
export function CelluleDernierContact({ lead }) {
  const le = lead.dernier_contact_le
  return (
    <td className="m-hide lv-dte" data-label="Dernier contact">
      {le === null && 'Jamais'}
      {le === undefined && <span className="lv-muted" title="Date non fournie">—</span>}
      {le && jourDeContact(le)}
    </td>
  )
}

export function CellulePriorite({ lead, onInlineSave }) {
  const stars = PRIORITE_STARS[lead.priorite] ?? 1
  return (
    <td className="m-hide" onClick={(e) => e.stopPropagation()}>
      <InlineEdit
        value={lead.priorite ?? 'normale'}
        options={PRIORITE_OPTIONS}
        disabled={!onInlineSave}
        display={(
          <span
            className="lv-stars"
            title={PRIORITE_LABELS[lead.priorite] ?? PRIORITE_LABELS.normale}
          >
            <span className={stars >= 1 ? 'lv-star lv-star-on' : 'lv-star'}>★</span>
            <span className={stars >= 2 ? 'lv-star lv-star-on' : 'lv-star'}>★</span>
          </span>
        )}
        onSave={(v) => onInlineSave(lead, 'priorite', v)}
      />
    </td>
  )
}

export function CelluleRelance({ lead, onInlineSave }) {
  return (
    <td data-label="Relance" onClick={(e) => e.stopPropagation()}>
      <InlineEdit
        value={lead.relance_date ?? ''}
        type="date"
        disabled={!onInlineSave}
        display={lead.relance_date ? (
          <span className={relanceEnRetard(lead) ? 'lv-relance-late' : undefined}>
            {formatDate(lead.relance_date)}
          </span>
        ) : null}
        onSave={(v) => onInlineSave(lead, 'relance_date', v)}
      />
    </td>
  )
}

function Quoi({ lead }) {
  const { etat, date, action, jours, rappel } = prochaineActionListe(lead)
  const quand = (!jours || rappel) && (
    <span className={`lv-etat lv-etat-${etat}`}><DateQuoi date={date} rappel={rappel} /></span>
  )
  // Rappel dépassé : l'action d'abord, en entier, puis sa date (à la ligne s'il le faut).
  return (
    <span className={`lv-quoi${rappel ? ' lv-quoi-rappel' : ''}`} title={lead.next_activity?.summary || undefined}>
      {jours && <PastilleRetard jours={jours} />}
      {!rappel && quand}
      {action && (
        <span className="lv-quoi-action">{!jours && !rappel && '· '}<TexteLibre texte={action} /></span>
      )}
      {rappel && quand}
    </span>
  )
}

export function CelluleProchaineActivite({ lead }) {
  return (
    <td data-label="Prochaine action">
      <Quoi lead={lead} />
    </td>
  )
}

export function CelluleTags({ lead, onInlineSave }) {
  const tags = tagList(lead)
  return (
    <td className="m-hide" onClick={(e) => e.stopPropagation()}>
      <InlineEdit
        value={lead.tags ?? ''}
        type="text"
        disabled={!onInlineSave}
        placeholder="+ tags"
        display={tags.length ? (
          <span className="lv-tags">
            {tags.map((t) => {
              const c = tagColor(t)
              return (
                <span
                  key={t}
                  className="lv-tag"
                  style={{ background: c.bg, color: c.color }}
                >
                  {t}
                </span>
              )
            })}
          </span>
        ) : null}
        onSave={(v) => onInlineSave(lead, 'tags', v)}
      />
    </td>
  )
}

function MenuLead({
  lead, perdu, onMarkPerdu, onOpenLead, onOpenInsights, onAutoQuote, onRestore,
  onArchive, onDelete, canDelete, busy, isMobile,
}) {
  // Au téléphone la croix vit dans « ⋯ » : la popover s'ouvre alors de là.
  const [perduOuvert, setPerduOuvert] = useState(false)
  const perdable = !perdu && Boolean(onMarkPerdu)
  const regle = useRegleReglages()
  return (
      <div style={{ display: 'flex', alignItems: 'center', gap: isMobile ? '6px' : '2px' }}>
      {/* VX223 — « ✗ Perdu » : action à 2 clics sur la ligne à
          l'ordinateur ; au téléphone elle est dans « ⋯ » (décision du
          fondateur, une seule ligne de gestes). Absente si déjà perdu. */}
      {/* LB21(fold) — le mini-flux « Marquer perdu » vit dans le composant
          PARTAGÉ PerduPopover (LB15) : une seule implémentation carte+liste,
          état interne (motifs lazy, busy, rejet garde la popover ouverte). */}
      {perdable && !isMobile && (
        <PerduPopover
          lead={lead}
          onMarkPerdu={onMarkPerdu}
          idPrefix="lv"
          align="start"
          trigger={(
            <IconButton label="Marquer perdu" variant="ghost" size="icon" className="size-6">
              ✗
            </IconButton>
          )}
        />
      )}
      {(() => {
        // Actions de ligne dans l'ordre. Au téléphone elles sont toutes dans
        // « ⋯ » ; à l'ordinateur « Devis auto » et « Archiver » sont en icônes
        // sur la ligne, le reste dans « ⋯ » (cinq boutons en toutes lettres ne
        // tiennent pas dans la colonne).
        const releveEau = releveEauRequis(lead.devis_auto) // R11-30 — le moteur refuserait
        const actions = [
          {
            id: 'edit', label: 'Éditer',
            onClick: () => onOpenLead(lead),
          },
          {
            id: 'parcours', label: 'Parcours',
            title: 'Points de contact & correspondance client',
            onClick: () => onOpenInsights(lead),
          },
          {
            id: 'devis', label: '⚡ Devis auto', Icone: Zap,
            // ALEA63 — prêt ET catalogue C&I prêt ; motif nommé sinon.
            disabled: !lead.devis_auto?.pret || Boolean(releveEau) || catalogueCiBloque(lead.devis_auto),
            title: lead.devis_auto?.pret && !releveEau
              ? (catalogueCiBloque(lead.devis_auto)
                ? raisonCatalogueCi(lead.devis_auto, regle) : 'Devis auto')
              : (lead.devis_auto?.message ?? releveEau?.message ?? 'Devis auto indisponible'),
            onClick: () => onAutoQuote(lead),
          },
          lead.is_archived
            ? {
              id: 'restore', label: 'Restaurer', Icone: ArchiveRestore,
              disabled: busy,
              onClick: () => onRestore(lead),
            }
            : {
              id: 'archive', label: 'Archiver', Icone: Archive,
              disabled: busy,
              onClick: () => onArchive(lead),
            },
        ]
        if (canDelete) {
          actions.push({
            id: 'delete', label: 'Supprimer', destructive: true,
            disabled: busy,
            onClick: () => onDelete(lead),
          })
        }
        const enIcones = isMobile ? [] : actions.filter((a) => a.Icone)
        const auMenu = isMobile ? actions : actions.filter((a) => !a.Icone)
        const menu = (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <IconButton
                label="Actions du lead"
                variant="ghost"
                size="icon"
                className={isMobile ? 'size-8' : 'size-6'}
              >
                <MoreHorizontal />
              </IconButton>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>Actions</DropdownMenuLabel>
              {auMenu.map((a) => (
                <Fragment key={a.id}>
                  {a.destructive && <DropdownMenuSeparator />}
                  <DropdownMenuItem
                    destructive={a.destructive}
                    disabled={a.disabled}
                    onSelect={() => a.onClick()}
                  >
                    {a.label}
                  </DropdownMenuItem>
                </Fragment>
              ))}
              {isMobile && perdable && (
                // Ouverture différée d'un frame : la fermeture du menu ne
                // referme pas aussitôt la popover.
                <DropdownMenuItem
                  destructive
                  onSelect={() => requestAnimationFrame(() => setPerduOuvert(true))}
                >
                  ✗ Marquer perdu
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )
        if (isMobile) {
          return (
            <>
              {menu}
              {perdable && (
                <PerduPopover
                  lead={lead}
                  onMarkPerdu={onMarkPerdu}
                  idPrefix="lv"
                  align="end"
                  open={perduOuvert}
                  onOpenChange={setPerduOuvert}
                  anchor={<span aria-hidden="true" />}
                />
              )}
            </>
          )
        }
        return (
          <div className="actions-cell">
            {enIcones.map((a) => (
              <IconButton
                key={a.id}
                label={a.label}
                title={a.title}
                disabled={a.disabled}
                variant="ghost"
                size="icon"
                className="size-6"
                onClick={() => a.onClick()}
              >
                <a.Icone aria-hidden="true" />
              </IconButton>
            ))}
            {menu}
          </div>
        )
      })()}
      </div>
  )
}

export function CelluleActions(ligne) {
  return (
    <td data-label="Actions" onClick={(e) => e.stopPropagation()}>
      <MenuLead {...ligne} />
    </td>
  )
}

// L5F-179 — au téléphone, une ligne = rond, nom, prochaine action,
// « ville · étape », puis WhatsApp, Appeler et « ⋯ » côte à côte. Le rond coche le lead ; le menu « ⋯ »
// suit la colonne « Actions » choisie.
function ContenuTelephone({ ligne, checked, onToggleSelect, menu }) {
  const { lead, perdu, onOpenLead, armCallNudgeFor } = ligne
  const nom = fullName(lead)
  const contacts = (
    <LiensContact lead={lead} armCallNudgeFor={armCallNudgeFor} taille="size-5" iconeAppel={Phone} />
  )
  return (
    <div className="lv-tl">
      <span className="lv-tl-rond" onClick={onToggleSelect && ((e) => e.stopPropagation())}>
        <RondPersonne nom={nom} taille={28} muet />
        {onToggleSelect && (
          <Checkbox
            aria-label={`Sélectionner ${fullName(lead) || 'ce lead'}`}
            checked={checked}
            onCheckedChange={() => onToggleSelect(lead.id)}
          />
        )}
      </span>
      <div className="lv-tl-texte">
        <NomLead lead={lead} onOpenLead={onOpenLead} titre={nom}>
          <span className="lv-nom-texte">{nom || '—'}</span>
          {perdu && <span className="lv-badge-perdu">Perdu</span>}
          {lead.is_archived && <span className="lv-lead-archived-by">Archivé</span>}
        </NomLead>
        <Quoi lead={lead} />
        <div className="lv-tl-ou">
          {lead.ville && <span className="lv-tl-ville">{lead.ville}</span>}
          {lead.ville && <span aria-hidden="true">·</span>}
          <span className="lv-tl-etape" onClick={(e) => e.stopPropagation()}>
            <StadeEnPlace {...ligne} display={STAGE_LABELS[lead.stage] ?? lead.stage} />
          </span>
          <MarqueOppose lead={lead} />
          <MarqueRappel lead={lead} perdu={perdu} />
        </div>
      </div>
      {menu ? (
        <div className="lv-tl-gestes">
          {contacts}
          <span onClick={(e) => e.stopPropagation()}><MenuLead {...ligne} /></span>
        </div>
      ) : contacts}
    </div>
  )
}

// VX187 — ligne extraite + memo() : `ListView` porte de l'état LOCAL sans
// rapport avec le contenu des lignes (busyId, insightsLead, nudgeLead, sort…)
// — chaque changement (ex. après un clic Archiver) re-rendait TOUTES les
// lignes de la table, pas seulement celle concernée. `checked` est un
// booléen dédié (pas le `Set` `selected` entier) pour que memo() compare une
// primitive, pas une référence qui change de forme à chaque sélection.
// LB6/LB21 — la ligne ne porte plus AUCUNE plomberie « ✗ Perdu » : tout l'état
// (lead ciblé, motif saisi, envoi en cours) vit dans le `PerduPopover` partagé,
// et la ligne ne reçoit que le callback stable `onMarkPerdu`. Taper un motif ne
// re-rend donc plus une seule ligne de la table (blueprint I4, bug #4).
export const LigneLead = memo(function LigneLead({
  lead, checked, onToggleSelect, onOpenLead, armCallNudgeFor, onInlineSave,
  users, moi, onReassign, onAutoQuote, canDelete, busy, onRestore, onArchive,
  onDelete, isMobile, onOpenInsights, colonnes,
  onMarkPerdu, repere, canalLibelle,
}) {
  const perdu = isPerdu(lead)
  // Ordre fondateur 2026-08-01 — question partagée avec le board avant tout
  // recul d'étape (cellule Stade).
  const confirmerRecul = useConfirmerRecul()
  const { demanderRaisonFroid, dialogueRaisonFroid } = useRaisonFroid()
  const ligne = {
    lead, perdu, onOpenLead, armCallNudgeFor, onInlineSave, users, moi, onReassign, onAutoQuote,
    canDelete, busy, onRestore, onArchive, onDelete, isMobile, onOpenInsights,
    onMarkPerdu, canalLibelle, confirmerRecul, demanderRaisonFroid, dialogueRaisonFroid,
  }
  // LB21 — ligne ouvrable au clavier (recon-05 a11y #5 : onClick sur <tr>,
  // aucun tabIndex/role/onKeyDown). Enter/Espace ouvrent la fiche SEULEMENT
  // quand la touche vient de la ligne elle-même — JAMAIS d'un contrôle
  // interne (checkbox, select d'édition en place, lien tel:/wa, bouton
  // d'action…) : ces contrôles gèrent DÉJÀ leur propre activation clavier
  // native, un second déclenchement ouvrirait la fiche par-dessus.
  const onRowKeyDown = (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return
    if (e.target.closest('button, a, input, select, textarea, [role="button"]')) return
    e.preventDefault()
    onOpenLead(lead)
  }
  return (
    <tr
      className={`lv-row${perdu ? ' lv-row-perdu' : ''}${lead.is_archived ? ' lv-row-archived' : ''}${checked ? ' lv-row-selected' : ''}${repere ? ' lv-row-repere outline outline-2 -outline-offset-2 outline-primary' : ''}`}
      onClick={() => onOpenLead(lead)}
      tabIndex={0}
      onKeyDown={onRowKeyDown}
      data-lead-id={lead.id}
    >
      {isMobile ? (
        <td className="lv-tl-cellule">
          <ContenuTelephone
            ligne={ligne}
            checked={checked}
            onToggleSelect={onToggleSelect}
            menu={colonnes.some((c) => c.id === 'actions')}
          />
        </td>
      ) : (
      <>
      {onToggleSelect && (
        <td
          className="lv-check-col"
          onClick={(e) => e.stopPropagation()}
        >
          <Checkbox
            aria-label={`Sélectionner ${fullName(lead) || 'ce lead'}`}
            checked={checked}
            onCheckedChange={() => onToggleSelect(lead.id)}
          />
        </td>
      )}
      {colonnes.map((c) => {
        const Cellule = c.Cellule ?? CelluleTexte
        return <Cellule key={c.id} {...ligne} texte={c.texte} />
      })}
      </>
      )}
    </tr>
  )
})
