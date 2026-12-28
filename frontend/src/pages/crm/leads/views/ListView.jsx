// Vue LISTE des leads CRM — table dense et triable, façon Odoo.
// Les étapes viennent EXCLUSIVEMENT de features/crm/stages (miroir de
// STAGES.py) : aucune liste d'étapes n'est déclarée ici.
import { Fragment, useCallback, useEffect, useMemo, useReducer, useRef, useState, memo } from 'react'
import { List } from 'lucide-react'
import { useDispatch } from 'react-redux'
import { EmptyState } from '../../../../ui'
import { useIsAdmin } from '../../../../hooks/useHasPermission'
import { archiveLead, restoreLead, deleteLead } from '../../../../features/crm/store/crmSlice'
import crmApi from '../../../../api/crmApi'
import { toastWithUndo, toastError } from '../../../../lib/toast'
import { useConfirmDialog } from '../../../../ui/confirm'
// EZ14 — undo universel : « appliquer tout de suite + inverse à l'annulation »,
// jamais le commit différé qui perd l'écriture au démontage d'un board.
import { mutateWithUndo } from '../../../../lib/mutateWithUndo'
import {
  isPerdu,
  // LB20 — option « Par étape » : MÊME agrégation que le kanban (count +
  // totalDevis par étape) pour que les deux vues affichent toujours les
  // mêmes nombres.
  groupLeadsByStage,
  // Ordre fondateur 2026-09-01 — tri global partagé kanban/liste.
  LEAD_SORTERS,
  CONVERSION_STAGE,
} from '../../../../features/crm/stages'
import useCanaux from '../../../../features/crm/useCanaux'
// ORDRE FONDATEUR 2026-08-01 — la MÊME question qu'au board avant un recul.
import { useConfirmerRecul } from '../../../../features/crm/confirmRecul'
import { useRaisonFroid } from '../../../../features/crm/useRaisonFroid'
import LeadInsightsDialog from '../LeadInsightsDialog'
// VX87 — nudge post-appel « Appel terminé — noter le résultat ? ».
import CallLogPopover, { useCallEndedNudge } from '../../../../features/crm/CallLogPopover'
import { allVisibleSelected } from '../../../../features/crm/bulk'
import { Checkbox, StatusPill, Segmented } from '../../../../ui'
import { formatMAD } from '../../../../lib/format'
// LB19 — choix de colonnes persisté : import DIRECT de deux pièces du
// moteur ui/datatable (blueprint D4, zéro fork) — `useColumnPrefs`
// (persistance localStorage) + `ColumnManager`/`columnStateReducer`/
// `initColumnState` (UI + réducteur pur d'état des colonnes). Explicitement
// PAS `DataTable`/`FilterBuilder`/`urlState` : un seul état de filtres pour
// toute la page (D5), cette liste n'en emprunte rien d'autre.
import { useColumnPrefs } from '../../../../ui/datatable/useColumnPrefs'
import { ColumnManager, columnStateReducer, initColumnState } from '../../../../ui/datatable'
import { useIsMobile } from '../../../../ui/ResponsiveDialog'
import { ecrireStockage, retirerStockage } from '../../../../lib/stockageBestEffort.js'
import { LIST_COLUMNS, SORTERS } from './colonnesLeads'
import { CelluleTexte } from './LigneLead'
import { fullName } from './outilsLigneLead'

// LB32 — dédup : hook CANONIQUE `useIsMobile` (ui/ResponsiveDialog, déjà
// adopté par LeadsPage.jsx/LeadWorkspace) au lieu d'une copie locale
// verbatim (identique à celles de FilterBar.jsx/ChartsView.jsx). Même
// breakpoint qu'avant (768px, passé en paramètre) — comportement inchangé.
const MOBILE_QUERY = '(max-width: 768px)'

/* APX9 — palier de RENDU de la liste (le pendant de RENDER_CAP=40 du kanban).
   Une ligne de tableau coûte bien moins qu'une carte, et la Liste EST la vue
   dense (APX5) : la faire cliquer tous les 40 leads irait contre sa raison
   d'être. 200 monte tout jusqu'à 200 leads — la très grande majorité des
   pipelines — et borne le pire cas. */
const LIST_RENDER_CAP = 200

/* EZ14 — champs éditables en place qui gagnent l'undo, et leur genre au
   REGISTRE FERMÉ (lib/mutateWithUndo.js). Un champ absent d'ici s'enregistre
   exactement comme avant : c'est le cas voulu pour `facture_hiver` (un montant)
   et pour tout champ d'argent — jamais d'« Annuler » sur l'argent. */
const CHAMPS_UNDO = {
  stage: { kind: 'lead_stage', message: 'Étape modifiée.' },
  priorite: { kind: 'lead_priorite', message: 'Priorité modifiée.' },
  tags: { kind: 'lead_tags', message: 'Étiquettes modifiées.' },
  relance_date: { kind: 'lead_relance', message: 'Relance modifiée.' },
}
// LB20 — option d'affichage « Plat / Par étape » + repli des groupes :
// persistés en localStorage, MÊME patron try/catch que VX240(e)
// (LeadExpressModal.jsx lireLastCanal/ecrireLastCanal) — jamais bloquant si
// localStorage est indisponible (navigation privée, quota).
const LIST_GROUP_KEY = 'taqinor.leads.listGroup'
const lireListGroup = () => {
  try { return localStorage.getItem(LIST_GROUP_KEY) === 'stage' ? 'stage' : 'plat' }
  catch { return 'plat' }
}
const ecrireListGroup = (v) => {
  ecrireStockage('local', LIST_GROUP_KEY, v)
}
const LIST_GROUP_COLLAPSED_KEY = 'taqinor.leads.listGroupCollapsed'
const lireGroupesReplies = () => {
  try {
    const parsed = JSON.parse(localStorage.getItem(LIST_GROUP_COLLAPSED_KEY) || '[]')
    return new Set(Array.isArray(parsed) ? parsed : [])
  } catch { return new Set() }
}
const ecrireGroupesReplies = (setValue) => {
  ecrireStockage('local', LIST_GROUP_COLLAPSED_KEY, JSON.stringify([...setValue]))
}

// Retour d'une fiche : le tri de colonne et la ligne de départ, pour la session.
const LIST_SORT_KEY = 'taqinor.leads.listSort'
const LIST_RETOUR_KEY = 'taqinor.leads.listRetour'
const REPERE_MS = 2000
const lireSession = (cle) => {
  try { return JSON.parse(sessionStorage.getItem(cle)) }
  catch { return null }
}
// Le milieu de la ligne se voit : dans le tableau, sous son en-tête collé, et dans la fenêtre.
const ligneVisible = (ligne, tableau, entete) => {
  const { top, bottom } = ligne.getBoundingClientRect()
  const cadre = tableau.getBoundingClientRect()
  const milieu = (top + bottom) / 2
  return milieu >= Math.max(0, cadre.top + entete.getBoundingClientRect().height)
    && milieu <= Math.min(window.innerHeight, cadre.bottom)
}
const lireTri = () => {
  const tri = lireSession(LIST_SORT_KEY)
  return tri && (tri.key === null || tri.key in SORTERS) ? tri : { key: null, dir: 'asc' }
}


const todayISO = () => {
  const d = new Date()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const j = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${j}`
}

function SortableTh({ col, label, sort, onSort, className, help }) {
  const active = sort.key === col
  return (
    <th className={className} aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
      {/* `help` reste HORS du bouton de tri : deux éléments interactifs ne
          s'imbriquent jamais (<button> dans <button> serait invalide). */}
      <span className="inline-flex items-center gap-1">
        <button type="button" className="lv-th-btn" onClick={() => onSort(col)}>
          {label}
          <span className="lv-sort-ind" aria-hidden="true">
            {active ? (sort.dir === 'asc' ? '▲' : '▼') : ''}
          </span>
        </button>
        {help}
      </span>
    </th>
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
const ListRow = memo(function ListRow({
  lead, checked, onToggleSelect, onOpenLead, armCallNudgeFor, onInlineSave,
  users, onReassign, onAutoQuote, canDelete, busy, onRestore, onArchive,
  onDelete, isMobile, onOpenInsights, today, colonnes,
  onMarkPerdu, repere, canalLibelle,
}) {
  const perdu = isPerdu(lead)
  // Ordre fondateur 2026-08-01 — question partagée avec le board avant tout
  // recul d'étape (cellule Stade).
  const confirmerRecul = useConfirmerRecul()
  const { demanderRaisonFroid, dialogueRaisonFroid } = useRaisonFroid()
  const ligne = {
    lead, perdu, onOpenLead, armCallNudgeFor, onInlineSave, users, onReassign, onAutoQuote,
    canDelete, busy, onRestore, onArchive, onDelete, isMobile, onOpenInsights, today,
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
    </tr>
  )
})

// AERR113 — « prénom nom » du lead, pour nommer les confirmations.
const nomLead = (lead) => `${lead.prenom ?? ''} ${lead.nom ?? ''}`.trim() || 'ce lead'

// Passe-outre du directeur : « Annuler » dans le dialogue commun est un choix,
// pas un échec — le refus marqué est rendu comme un refus serveur déjà dit
// (pas de second toast par `mutateWithUndo`) ; tout autre rejet passe tel quel.
function refusDejaDit(err) {
  throw err?.passe_outre ? { response: { status: 409, data: err } } : err
}

export default function ListView({
  leads, onOpenLead, onAutoQuote, onRefetch, users = [], onReassign,
  selected = new Set(), onToggleSelect, onToggleAll, onInlineSave, onMarkPerdu,
  // Ordre fondateur 2026-09-01 — tri global (FilterBar) ; défaut : récent.
  tri = 'recent',
  // Filtres de la page : avec le tri et le groupe, eux seuls remettent le plafond.
  filtres,
  // La fiche est ouverte par-dessus la liste : le repère attend sa fermeture.
  ficheOuverte = false,
  // Toutes les pages sont arrivées : un lead absent n'est plus attendu.
  listeComplete = true,
}) {
  const dispatch = useDispatch()
  const { confirm } = useConfirmDialog()
  const canDelete = useIsAdmin() // règle existante : destroy = admin
  const isMobile = useIsMobile(MOBILE_QUERY)
  // LB18 — `.lv-wrap` est LE scrolleur deux axes (D1) : un listener de
  // scroll PASSIF (jamais de re-rendu React — classList directe sur le DOM)
  // bascule `.lv-scrolled-x` dès que le scroll horizontal démarre, pour
  // l'ombre de bord de la colonne nom épinglée (.lv-sticky-name, index.css).
  const wrapRef = useRef(null)
  useEffect(() => {
    const el = wrapRef.current
    if (!el) return
    const onScroll = () => {
      el.classList.toggle('lv-scrolled-x', el.scrollLeft > 0)
    }
    el.addEventListener('scroll', onScroll, { passive: true })
    onScroll()
    return () => el.removeEventListener('scroll', onScroll)
  }, [])
  // LB20 — hauteur RÉELLE du thead (mesurée, jamais devinée) : les rangées
  // de groupe (« Par étape ») restent collées SOUS le thead sticky, pas
  // dessus — `--lv-thead-h` posée sur .lv-wrap, consommée par .lv-group
  // (index.css). ResizeObserver (pas juste un effet au montage) : le thead
  // change de hauteur si le contenu de l'aide Score se déplie, etc.
  const theadRef = useRef(null)
  useEffect(() => {
    const theadEl = theadRef.current
    const wrapEl = wrapRef.current
    if (!theadEl || !wrapEl || typeof ResizeObserver === 'undefined') return
    const setH = () => wrapEl.style.setProperty('--lv-thead-h', `${theadEl.offsetHeight}px`)
    setH()
    const ro = new ResizeObserver(setH)
    ro.observe(theadEl)
    return () => ro.disconnect()
  }, [])
  // LB20 — « Plat / Par étape » : lu UNE FOIS au montage (localStorage),
  // toute bascule est aussitôt persistée.
  const [listGroup, setListGroup] = useState(lireListGroup)
  useEffect(() => { ecrireListGroup(listGroup) }, [listGroup])
  const [collapsedGroups, setCollapsedGroups] = useState(lireGroupesReplies)
  const toggleGroupCollapsed = useCallback((stageKey) => {
    setCollapsedGroups((prev) => {
      const next = new Set(prev)
      if (next.has(stageKey)) next.delete(stageKey)
      else next.add(stageKey)
      ecrireGroupesReplies(next)
      return next
    })
  }, [])
  // LB19 — état des colonnes : préférences localStorage lues UNE FOIS au
  // montage (`useColumnPrefs`, clé `taqinor.leads.columns…`) puis pilotées
  // par le réducteur PUR du moteur (`columnStateReducer` — show/hide,
  // inchangé, zéro fork) ; toute mutation est notifiée en retour pour la
  // persistance (même contrat que `useDataTable`, NTUX16). Colonnes
  // core (hideable:false) ne peuvent jamais entrer dans `.hidden`
  // (ColumnManager les exclut déjà du menu de choix).
  const { initialColumnState, onColumnStateChange } = useColumnPrefs('leads.columns')
  const [columnState, dispatchColumns] = useReducer(
    columnStateReducer,
    LIST_COLUMNS,
    (cols) => initialColumnState || initColumnState(cols),
  )
  useEffect(() => {
    onColumnStateChange(columnState)
  }, [columnState, onColumnStateChange])
  const hiddenCols = columnState.hidden
  // Par défaut : plus récents d'abord (date_creation desc), aucune colonne active.
  const [sort, setSort] = useState(lireTri)
  // Noms des canaux réglés dans Paramètres (cellule et tri « Canal »).
  const { noms: canaux } = useCanaux()
  useEffect(() => { ecrireStockage('session', LIST_SORT_KEY, JSON.stringify(sort)) }, [sort])
  // Toute ouverture depuis la liste (fiche ou devis auto) note la ligne de départ.
  const noterDepart = (lead) => ecrireStockage('session', LIST_RETOUR_KEY, JSON.stringify(lead.id))
  const ouvrirDepuisLaListe = useCallback((lead) => {
    noterDepart(lead)
    onOpenLead?.(lead)
  }, [onOpenLead])
  const devisDepuisLaListe = useCallback((lead) => {
    noterDepart(lead)
    onAutoQuote?.(lead)
  }, [onAutoQuote])
  const [busyId, setBusyId] = useState(null)
  // WR9 — fiche « Parcours » (timeline multi-touch + correspondance client).
  const [insightsLead, setInsightsLead] = useState(null)
  const today = todayISO()

  // VX223 — « ✗ Perdu » en 2 clics depuis une ligne : (1) ouvrir la
  // mini-popover, (2) choisir un motif → confirmer, UNE seule requête PATCH
  // `perdu`+`motif_perte`. Une seule popover à la fois dans la table (comme le
  // nudge post-appel ci-dessous) — `perduTarget` porte le lead ciblé.
  // LB21(fold) — l'état « Marquer perdu » (cible/motif/busy/motifs lazy) vit
  // désormais DANS le composant partagé PerduPopover (LB15) : plus aucune
  // plomberie parent, chaque ligne reste memo-stable (props primitives).

  // VX87 — nudge post-appel : armé au tap tel: (mémorise QUEL lead a été
  // appelé, une table n'a qu'un seul nudge visible à la fois — comme un
  // vendeur ne passe qu'un appel à la fois), proposé au retour dans l'onglet.
  // EZ2 — au BUREAU, un tap `tel:` ne masque jamais l'onglet : le hook arme
  // désormais AUSSI un retour de focus fenêtre et une temporisation, le premier
  // déclencheur gagnant. Rien à câbler ici — le comportement mobile est
  // strictement inchangé.
  const { nudgeVisible, armCallNudge, dismissNudge } = useCallEndedNudge()
  const [nudgeLead, setNudgeLead] = useState(null)
  // LB6 — `armCallNudge` (renvoyé par useCallEndedNudge, features/crm/
  // CallLogPopover.jsx) est une closure FRAÎCHE à chaque rendu — un ref
  // toujours à jour (synchronisé en effet, JAMAIS écrit pendant le rendu)
  // laisse `armCallNudgeFor` rester stable (`[]`) sans modifier ce hook
  // partagé (hors périmètre de cette lane). L'effet s'exécute après le
  // commit, donc AVANT que l'utilisateur ne clique réellement sur tel:.
  const armCallNudgeRef = useRef(armCallNudge)
  useEffect(() => { armCallNudgeRef.current = armCallNudge })
  const armCallNudgeFor = useCallback((lead) => {
    setNudgeLead(lead)
    armCallNudgeRef.current()
  }, [])

  // LB6 — useCallback : passées à CHAQUE ligne, une référence fraîche à
  // chaque rendu de ListView (ex. après un simple changement de `busyId`)
  // cassait memo(ListRow) pour TOUTES les lignes (bug #4).
  // LB7 — bugs recon2-03 #5/#11 : archiveLead.fulfilled/restoreLead.fulfilled
  // (crmSlice.js) remplacent déjà le lead au complet dans le store (is_archived
  // inclus — la ligne se re-rend grisée/« Restaurer » SEULE, sans refetch) ;
  // plus de refetch intégral après ce PATCH mono-lead (I1). Catch externe
  // silencieux → toastError (I8) ; les catches internes (undo) toastaient déjà.
  /* EZ14 — adoptions n°3 à 6 : l'édition en place des champs RÉVERSIBLES gagne
     l'undo, d'un seul endroit. `onInlineSave(lead, champ, valeur)` est déjà le
     point de passage unique ; on l'enveloppe ici, donc AUCUNE cellule n'a à
     connaître l'undo, et une nouvelle colonne éditable ne peut pas l'oublier.

     Le registre est FERMÉ (lib/mutateWithUndo.js) : un champ absent de
     `CHAMPS_UNDO` (module, plus haut) s'enregistre EXACTEMENT comme avant, sans
     toast d'annulation. C'est volontaire — `facture_hiver` (un montant) et tout
     champ d'argent n'ont JAMAIS d'undo. */
  const inlineSaveAvecUndo = useCallback(async (lead, champ, valeur, opts = {}) => {
    if (!onInlineSave) return undefined
    const conf = CHAMPS_UNDO[champ]
    if (!conf) return onInlineSave(lead, champ, valeur, opts)
    const precedent = lead?.[champ] ?? null
    // Enregistrer la MÊME valeur n'est pas une modification : pas de toast.
    if (precedent === valeur) return onInlineSave(lead, champ, valeur, opts)
    // ERR-W33-INLINE-STAGE — les marqueurs de la cellule Stade (`confirmeRecul`,
    // `parcRaison`) vont jusqu'au PATCH, et l'annulation porte `undo` : sans lui
    // le serveur refuse le mouvement inverse. Mêmes exclusions que le glisser du
    // kanban (LeadsPage `changeStage`) : un parcage et une entrée ou sortie de
    // « Signé » ne s'annulent pas par un simple PATCH d'étape.
    if (champ === 'stage' && (opts.parcRaison
        || valeur === CONVERSION_STAGE || precedent === CONVERSION_STAGE)) {
      return onInlineSave(lead, champ, valeur, opts)
    }
    await mutateWithUndo({
      kind: conf.kind,
      message: conf.message,
      apply: () => onInlineSave(lead, champ, valeur, opts),
      revert: () => onInlineSave(lead, champ, precedent, champ === 'stage' ? { undo: true } : {}),
    })
    return undefined
  }, [onInlineSave])

  // EZ14 — adoption n°1/2 : archivage et restauration passent par l'util
  // unique. Le comportement VX95 est conservé À L'IDENTIQUE (appliqué tout de
  // suite, « Annuler » = l'action inverse) ; ce qui change, c'est qu'il n'y a
  // plus une variante locale du motif par site d'appel.
  const onArchive = useCallback(async (lead) => {
    // AERR113 — la confirmation NOMME le lead (comme `LeadWorkspace::doArchive`).
    const nom = nomLead(lead)
    const ok = await confirm({
      title: `Archiver « ${nom} » ?`,
      confirmLabel: 'Archiver',
      cancelLabel: 'Annuler',
      destructive: false,
    })
    if (!ok) return
    setBusyId(lead.id)
    try {
      await mutateWithUndo({
        kind: 'lead_archive',
        message: 'Lead archivé.',
        description: nom,
        apply: () => dispatch(archiveLead(lead.id)).unwrap().catch(refusDejaDit),
        revert: () => dispatch(restoreLead(lead.id)).unwrap(),
        errorMessage: "L'archivage a échoué — réessayez.",
      })
    } finally { setBusyId(null) }
  }, [dispatch, confirm])

  const onRestore = useCallback(async (lead) => {
    setBusyId(lead.id)
    try {
      await mutateWithUndo({
        kind: 'lead_archive',
        message: 'Lead restauré.',
        apply: () => dispatch(restoreLead(lead.id)).unwrap(),
        revert: () => dispatch(archiveLead(lead.id)).unwrap(),
        errorMessage: 'La restauration a échoué — réessayez.',
      })
    } finally { setBusyId(null) }
  }, [dispatch])

  const onDelete = useCallback(async (lead) => {
    // VX96 — suppression RÉVERSIBLE (corbeille 30 min, toast « Annuler »).
    const ok = await confirm({
      title: `Supprimer ce lead « ${nomLead(lead)} » ?`,
      description: 'Il ira à la corbeille (restaurable 30 min).',
      confirmLabel: 'Supprimer',
      cancelLabel: 'Annuler',
      destructive: true,
    })
    if (!ok) return
    setBusyId(lead.id)
    try {
      const { corbeille_id: corbeilleId } = await dispatch(deleteLead(lead.id)).unwrap()
      toastWithUndo({
        message: 'Lead supprimé.',
        description: 'Restaurable pendant 30 minutes depuis la corbeille.',
        onUndo: async () => {
          if (!corbeilleId) return
          try {
            await crmApi.restaurerCorbeille(corbeilleId)
            onRefetch?.()
          } catch { toastError('Restauration impossible.') }
        },
      })
      onRefetch?.()
    } catch (err) {
      // 409 : lead lié à un devis → on archive plutôt que de supprimer.
      toastError(err?.detail ?? 'Suppression impossible.')
    } finally { setBusyId(null) }
  }, [dispatch, onRefetch, confirm])

  const onSort = (key) =>
    setSort((s) =>
      s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' },
    )

  const sorted = useMemo(() => {
    const arr = [...(leads ?? [])]
    if (!sort.key) {
      // Ordre fondateur 2026-09-01 : sans colonne active, la liste suit le
      // TRI global choisi dans FilterBar (défaut : dernier lead en haut) —
      // même comparateur que le kanban (LEAD_SORTERS), jamais deux règles.
      return arr.sort(LEAD_SORTERS[tri] ?? LEAD_SORTERS.recent)
    }
    const dir = sort.dir === 'desc' ? -1 : 1
    const cmp = SORTERS[sort.key]
    return arr.sort((a, b) => {
      // Relance : les dates vides restent TOUJOURS en fin de liste.
      if (sort.key === 'relance') {
        if (!a.relance_date && !b.relance_date) return 0
        if (!a.relance_date) return 1
        if (!b.relance_date) return -1
      }
      return dir * cmp(a, b, canaux)
    })
  }, [leads, sort, tri, canaux])

  /* APX9 — PLAFOND DE RENDU (même principe que le kanban, taille adaptée).
     -------------------------------------------------------------------------
     `fetchLeads` charge toutes les pages en mémoire et cette vue montait
     CHAQUE ligne. Le plafond ne touche que le RENDU : « Charger plus » découpe
     plus loin dans le tableau DÉJÀ chargé — zéro appel réseau, zéro dépendance.
     Palier de 200 (contre 40 pour le kanban) : une ligne de tableau coûte bien
     moins qu'une carte, et la Liste EST la vue dense — la faire cliquer tous
     les 40 leads irait contre sa raison d'être. */
  const [limiteRendu, setLimiteRendu] = useState(LIST_RENDER_CAP)
  // Un retour commence au montage ou à la fermeture de la fiche, et ne sert qu'une fois.
  const retourAttendu = useRef(true)
  const finirRetour = () => {
    retourAttendu.current = false
    retirerStockage('session', LIST_RETOUR_KEY)
  }
  const chargerPlus = () => {
    finirRetour()
    setLimiteRendu((n) => n + LIST_RENDER_CAP)
  }
  // Un changement de tri/filtre/groupe repart du premier palier (sinon on
  // garderait « 400 lignes montées » sur une liste qui n'en a plus que 12).
  // Un lead modifié (nouveau tableau `leads`) garde les lignes déjà montées.
  // Remise au 1er palier quand le tri/filtre/groupe change : reinitialisation
  // ponctuelle d'un plafond d'affichage, jamais une cascade (la valeur posee
  // est une constante, elle ne peut pas re-declencher l'effet).
  // eslint-disable-next-line react-hooks/set-state-in-effect -- remise du plafond d'affichage au 1er palier (constante, pas de cascade) (D-ENF22)
  useEffect(() => { setLimiteRendu(LIST_RENDER_CAP) }, [sort, tri, listGroup, filtres])
  const rendus = useMemo(() => sorted.slice(0, limiteRendu), [sorted, limiteRendu])
  const restants = Math.max(0, sorted.length - limiteRendu)

  // Au retour (fiche fermée, ou liste remontée après une autre page), la ligne
  // de départ est montée si le palier l'exclut et repérée ; la page ne défile
  // que si elle ne se voit pas. Lead sorti de la liste, groupe replié, ou liste
  // changée entre-temps (filtre, tri, groupe, « Charger plus ») : le retour est
  // abandonné, il ne ferait que déplacer la page plus tard.
  const [repereId, setRepereId] = useState(null)
  const affichage = JSON.stringify([sort, tri, listGroup, filtres])
  const affichageVu = useRef(affichage)
  useEffect(() => {
    if (affichageVu.current !== affichage) {
      affichageVu.current = affichage
      finirRetour()
    }
    if (ficheOuverte) retourAttendu.current = true
    if (ficheOuverte || !retourAttendu.current) return
    const id = lireSession(LIST_RETOUR_KEY)
    const ligne = wrapRef.current?.querySelector(`tr.lv-row[data-lead-id="${id}"]`)
    if (ligne) {
      finirRetour()
      if (!ligneVisible(ligne, wrapRef.current, theadRef.current)) ligne.scrollIntoView?.({ block: 'center' })
      setRepereId(id)
      return
    }
    const lead = sorted.find((l) => l.id === id)
    if (!lead) {
      if (id == null || listeComplete) finirRetour()
      return
    }
    const groupe = listGroup === 'stage' ? sorted.filter((l) => l.stage === lead.stage) : sorted
    const palier = Math.ceil((groupe.indexOf(lead) + 1) / LIST_RENDER_CAP) * LIST_RENDER_CAP
    // eslint-disable-next-line react-hooks/set-state-in-effect -- palier élargi une fois, au retour
    if (palier > limiteRendu) setLimiteRendu(palier)
    else finirRetour()
  }, [ficheOuverte, sorted, affichage, listGroup, limiteRendu, listeComplete])
  useEffect(() => {
    if (repereId == null) return undefined
    const t = setTimeout(() => setRepereId(null), REPERE_MS)
    return () => clearTimeout(t)
  }, [repereId])

  // LB19 — colonnes réellement rendues (modèle moins celles masquées par
  // l'utilisateur) : réutilisé par le <colgroup> ET le colSpan de l'état
  // vide, pour qu'ils restent TOUJOURS en phase.
  const visibleColumns = useMemo(
    () => LIST_COLUMNS.filter((c) => !hiddenCols[c.id]),
    [hiddenCols],
  )
  // Cellules et en-têtes : les colonnes cœur (hideable: false) restent toujours.
  const colonnesRendues = useMemo(
    () => LIST_COLUMNS.filter((c) => c.hideable === false || !hiddenCols[c.id]),
    [hiddenCols],
  )
  const emptyColSpan = (onToggleSelect ? 1 : 0) + visibleColumns.length

  // LB20 — mode « Par étape » : compteur + total MAD via groupLeadsByStage
  // (MÊME fonction que le kanban — les nombres ne divergent jamais entre
  // les deux vues), mais les LIGNES viennent d'un filtre sur `sorted` : le
  // tri actif de la liste s'applique DANS chaque groupe (groupLeadsByStage
  // re-trie par priorité/date en interne — bon pour ses propres `.leads`,
  // pas pour les nôtres).
  const groupedRows = useMemo(() => {
    if (listGroup !== 'stage') return null
    // APX9 — les COMPTEURS/TOTAUX de groupe restent ceux de `sorted` (totaux
    // RÉELS de l'étape) ; seules les LIGNES sont bornées par le plafond.
    return groupLeadsByStage(sorted).map((g) => ({
      ...g,
      leads: sorted.filter((l) => l.stage === g.key).slice(0, limiteRendu),
      restants: Math.max(0, sorted.filter((l) => l.stage === g.key).length - limiteRendu),
    }))
  }, [sorted, listGroup, limiteRendu])

  // La sélection « tout » porte sur les lignes RENDUES : on ne coche jamais ce
  // qui n'est pas à l'écran, ni au-delà du palier ni dans un groupe replié.
  const visibleIds = (groupedRows
    ? groupedRows.filter((g) => !collapsedGroups.has(g.key)).flatMap((g) => g.leads)
    : rendus
  ).map((l) => l.id)
  const allChecked = allVisibleSelected(selected, visibleIds)

  // LB20 — extrait pour être partagé entre le mode Plat (sorted.map) et le
  // mode Par étape (groupedRows[i].leads.map) : AUCUNE duplication du JSX
  // de ligne, `tr.lv-row` reste le même sélecteur dans les deux modes.
  const renderRow = (lead) => {
    // LB6/LB21 — toutes les props de la ligne sont des primitives ou des
    // callbacks stables : memo(ListRow) bail out pour les lignes que rien ne
    // concerne (aucun état « ✗ Perdu » ne transite plus par ici, bug #4).
    return (
      <ListRow
        key={lead.id}
        lead={lead}
        checked={selected.has(lead.id)}
        onToggleSelect={onToggleSelect}
        onOpenLead={ouvrirDepuisLaListe}
        repere={repereId === lead.id}
        armCallNudgeFor={armCallNudgeFor}
        onInlineSave={onInlineSave ? inlineSaveAvecUndo : undefined}
        users={users}
        onReassign={onReassign}
        onAutoQuote={devisDepuisLaListe}
        canDelete={canDelete}
        busy={busyId === lead.id}
        onRestore={onRestore}
        onArchive={onArchive}
        onDelete={onDelete}
        isMobile={isMobile}
        onOpenInsights={setInsightsLead}
        today={today}
        onMarkPerdu={onMarkPerdu}
        colonnes={colonnesRendues}
        canalLibelle={canaux[lead.canal]}
      />
    )
  }

  return (
    <div className="lv-view">
      {/* LB19/LB20 — barre d'outils locale (Plat/Par étape + choix de
          colonnes) : HORS du scrolleur .lv-wrap pour rester visible
          pendant le défilement vertical de la table. */}
      <div className="lv-toolbar">
        <Segmented
          size="sm"
          options={[
            { value: 'plat', label: 'Plat' },
            { value: 'stage', label: 'Par étape' },
          ]}
          value={listGroup}
          onChange={setListGroup}
        />
        <ColumnManager columns={LIST_COLUMNS} columnState={columnState} dispatch={dispatchColumns} />
      </div>
      <div className="lv-wrap" ref={wrapRef}>
        {/* VX7 — calm color : séparateurs adoucis + actions révélées au survol. */}
        <table className="data-table lv-table calm-list">
        {/* LB18 — largeurs fixes (table-layout:fixed, index.css) : ouvrir un
            <select> d'édition en place ne fait plus danser les colonnes
            voisines (P3 #14). LB19 — filtré par colonne CACHÉE : le nombre
            de <col> doit toujours correspondre au nombre de <td>/<th> réels
            rendus (le navigateur aligne colgroup positionnellement). */}
        <colgroup>
          {onToggleSelect && <col style={{ width: 36 }} />}
          {visibleColumns.map((c) => <col key={c.id} style={{ width: c.width }} />)}
        </colgroup>
        <thead ref={theadRef}>
          <tr>
            {onToggleSelect && (
              <th className="lv-check-col">
                <Checkbox
                  aria-label="Tout sélectionner"
                  checked={allChecked}
                  onCheckedChange={() => onToggleAll?.(visibleIds)}
                />
              </th>
            )}
            {colonnesRendues.map((c) => (c.tri ? (
              <SortableTh
                key={c.id} col={c.id} label={c.header} sort={sort} onSort={onSort}
                className={c.classeEntete} help={c.Aide ? <c.Aide /> : undefined}
              />
            ) : (
              <th key={c.id} className={c.classeEntete}>{c.header}</th>
            )))}
          </tr>
        </thead>
        <tbody>
          {!sorted.length && (
            <tr>
              <td colSpan={emptyColSpan} className="lv-empty">
                {/* VX147 — « 0 lead » unifié sur `EmptyState` (calqué sur
                    ChartsView) au lieu du texte brut précédent. */}
                <EmptyState
                  icon={List}
                  title="Aucun lead"
                  description="Aucun lead ne correspond à ces filtres."
                />
              </td>
            </tr>
          )}
          {/* Mode Plat (défaut) : les 100 % des tests/e2e existants passent
              par ce chemin — tr.lv-row/.ie-cell/select.ie-input inchangés. */}
          {!!sorted.length && listGroup !== 'stage' && rendus.map(renderRow)}
          {/* LB20 — mode « Par étape » : rangées de groupe collantes
              (tr.lv-group, sous le thead) au-dessus des lignes de CE
              groupe — repliables, ordre = l'ordre du funnel
              (groupLeadsByStage itère déjà PIPELINE_STAGES dans l'ordre). */}
          {!!sorted.length && listGroup === 'stage' && groupedRows.map((g) => (
            <Fragment key={g.key}>
              <tr className="lv-group">
                <td colSpan={emptyColSpan}>
                  <button
                    type="button"
                    className="lv-group-toggle"
                    aria-expanded={!collapsedGroups.has(g.key)}
                    onClick={() => toggleGroupCollapsed(g.key)}
                  >
                    <span className="lv-group-chevron" aria-hidden="true">
                      {collapsedGroups.has(g.key) ? '▸' : '▾'}
                    </span>
                    <StatusPill status={g.key} label={g.label} />
                    <span className="lv-group-count">{g.count}</span>
                    <span className="lv-group-total">{formatMAD(g.totalDevis)}</span>
                  </button>
                </td>
              </tr>
              {!collapsedGroups.has(g.key) && g.leads.map(renderRow)}
              {!collapsedGroups.has(g.key) && g.restants > 0 && (
                <tr className="lv-charger-plus-row">
                  <td colSpan={emptyColSpan}>
                    <button type="button" className="lv-charger-plus" onClick={chargerPlus}>
                      Charger plus ({g.restants} restant{g.restants > 1 ? 's' : ''})
                    </button>
                  </td>
                </tr>
              )}
            </Fragment>
          ))}
          {/* APX9 — mode Plat : le même palier, en pied de tableau. Le tableau
              est DÉJÀ chargé en mémoire — ce bouton ne déclenche aucun appel. */}
          {!!sorted.length && listGroup !== 'stage' && restants > 0 && (
            <tr className="lv-charger-plus-row">
              <td colSpan={emptyColSpan}>
                <button type="button" className="lv-charger-plus" onClick={chargerPlus}>
                  Charger plus ({restants} restant{restants > 1 ? 's' : ''})
                </button>
              </td>
            </tr>
          )}
        </tbody>
        </table>
        {insightsLead && (
          <LeadInsightsDialog
            lead={insightsLead}
            onClose={() => setInsightsLead(null)}
          />
        )}
        {/* VX87 — nudge post-appel : proposé au retour dans l'onglet après un
            tap tel: sur une ligne, jamais intrusif — dismissable. */}
        {nudgeVisible && nudgeLead && (
          <div className="lv-call-nudge" role="status">
            <span className="lv-call-nudge-text">
              Appel terminé avec {fullName(nudgeLead) || 'ce lead'} — noter le résultat ?
            </span>
            <CallLogPopover
              leadId={nudgeLead.id}
              // EZ1 — relance déjà posée transmise : affichée, jamais écrasée
              // en silence.
              relanceActuelle={nudgeLead.relance_date ?? null}
              trigger={<button type="button" className="lv-call-nudge-log">Noter</button>}
              onLogged={dismissNudge}
            />
            <button
              type="button"
              className="lv-call-nudge-dismiss"
              aria-label="Ignorer"
              onClick={dismissNudge}
            >
              ✕
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
