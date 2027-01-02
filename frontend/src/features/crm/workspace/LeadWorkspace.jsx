import { createElement, Suspense, useEffect, useState, useCallback, useMemo, useRef } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { useInRouterContext, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { CHEMIN_SUIVI, lireLienSuivi } from '../lienSuivi'
import crmApi from '../../../api/crmApi'
import fetchAllPages from '../../../utils/fetchAllPages'
import { createLead } from '../store/crmSlice'
import {
  Button, FormActions,
  Dialog, DialogContent, DialogTitle,
  Sheet, SheetContent, SheetTitle,
  SkeletonLine, SkeletonText, SkeletonCard, FadeSwap, Spinner,
} from '../../../ui'
import { useIsMobile } from '../../../ui/ResponsiveDialog'
import { useCanListAssignableUsers } from '../../../hooks/useHasPermission'
import useDroitMetier from '../../sav/useDroitMetier'
import { useServerFieldErrors } from '../../../hooks/useServerFieldErrors'
import { useDelayedLoading } from '../../../hooks/useDelayedLoading'
import { isTypingTarget } from '../../../providers/shortcuts'
import { useFocusedRecordShortcuts, dialogueParDessus } from '../../../providers/focusedRecordShortcuts'
import { pushRecentEntity } from '../../../providers/commandActions'
import { useDuplicateCheck } from '../../../hooks/useDuplicateCheck'
import { regleChangementEtape } from './regleEtape'
import { validerCreation } from './validationCreation'
import './refusVersionMuet'
import { useRaisonFroid } from '../useRaisonFroid'
// ORDRE FONDATEUR 2026-08-01 — la MÊME question que sur le board (elle nomme le
// lead et les deux étapes) : une seule formulation pour tous les gestes qui
// font reculer un lead.
import { useConfirmerRecul } from '../confirmRecul'
import { useLeadDraft, rememberVille } from './useLeadDraft'
import useHistoriqueLead from './useHistoriqueLead'
import useUnMessageDePanne from './useUnMessageDePanne'
import { schedulePrefetch } from './leadPrefetch'
import { dirtyKeys, getField, leadOppose, usersAvecResponsable } from './draftCore'
import { contactDuLead, refusWhatsApp } from './contactLead'
import { jumpToField } from './jumpToField'
import fieldLabels, { libelleSection, libelleChamp } from './fieldLabels'
import useActionsFiche from './useActionsFiche'
import { DialogueQuestionsRelance } from './QuestionsRelance'
import IdentityRail from './IdentityRail'
import SectionsPane from './SectionsPane'
import CorpsFiche from './CorpsFiche'
import BandeauChampsFaux from './BandeauChampsFaux'
import { numeroCherchable } from './numeroCherchable'
import BandeauConflit from './BandeauConflit'
import BandeauFiche from './BandeauFiche'
import NoteFeuille from './NoteFeuille'
import BarrePouce from './BarrePouce'
import NonCharge from './NonCharge'
// LANE Q-C — dialogue « Envoyer un questionnaire », satellite comme
// SigneDialog/PlanActiviteDialog/ConvertirClientDialog ci-dessous.
import QuestionnaireDialog from './QuestionnaireDialog'
// Satellites INCHANGÉS de place (blueprint) — importés par le shell.
import { LeadDevisPanelParesseux, prechargerPanneaux } from './panneauxParesseux'
import SigneDialog from '../../../pages/crm/leads/SigneDialog'
import PlanActiviteDialog from './PlanActiviteDialog'
import ConvertirClientDialog from './ConvertirClientDialog'
import { useCreerUnAutre } from '../../../hooks/useCreerUnAutre'
import SwitchCreerUnAutre from '../../../ui/SwitchCreerUnAutre'
import BandeauExemple from '../../onboarding/priseEnMain/BandeauExemple'

// LW10 — Le shell `LeadWorkspace` : UNE fenêtre, deux enveloppes (Dialog quasi
// plein écran depuis la liste/kanban ; pleine page à /crm/leads/:id), le scroll
// JUSTE PAR CONSTRUCTION (grille rows auto/1fr, min-height:0, chaque zone son
// propre overflow). LW12 complète le mode création.

// VX224/VX92 — « Créer un autre » : persisté par utilisateur (localStorage),
// défaut OFF. Une session de qualification en rafale = 20-40 leads/j.
const CREER_UN_AUTRE_KEY = 'taqinor.leadForm.creerUnAutre'

// LW26 — registre MINIMAL « Aller à la section … » de la palette ⌘K : les
// repères STABLES du registre de SectionsPane.jsx (qui possède la STRUCTURE ;
// les sections CONDITIONNELLES — pompage/origine web — n'y figurent pas,
// simplification assumée). `[data-nav-id]`/`.lw-section-head` sont des hooks
// DOM stables (même patron que `.ap-trigger` pour l'AssigneePicker).
const SECTION_JUMP_TARGETS = ['contact', 'pipeline', 'energie', 'toiture', 'visite', 'divers']
  .map((id) => ({ id, label: `Aller à : ${libelleSection(id)}` }))

function goToSection(id) {
  const el = document.querySelector(`.lw-center [data-nav-id="${id}"]`)
  if (!el) return
  // Déplie la section si elle est repliée (même logique que SectionsPane.jumpTo,
  // rejouée depuis l'extérieur via le hook DOM stable — jamais un import de
  // l'état interne de SectionsPane).
  el.querySelector('.lw-section-head[aria-expanded="false"]')?.click()
  el.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

const MOTS_ETAT = { modifie: 'Modifié', enregistrement: 'Enregistrement…', enregistre: '✓ Enregistré' }

// Chip d'état de sauvegarde (autosauvegarde D2). Jamais de spinner bloquant. Les champs refusés sont nommés par
// `BandeauChampsFaux` ; ici, l'état, et « Réessayer » après un échec. En conflit, rien à renvoyer : `BandeauConflit`
// fait choisir, champ par champ.
// L5F-236 — `etat` vient du moteur (`etatEnregistrement`) ; `lue` : la fiche relue au serveur peut se dire enregistrée.
function SaveChip({ etat, saveError, lue, onRetry, renvoyable }) {
  const calme = etat === 'repos' && lue ? 'enregistre' : etat
  if (MOTS_ETAT[calme]) {
    return (
      <span className={`lw-etat lw-etat--${calme}`} role="status" aria-live="polite">{MOTS_ETAT[calme]}</span>
    )
  }
  if (etat !== 'conflit' && etat !== 'erreur') return null
  return (
    <span className="lw-etat lw-etat--alerte" role={etat === 'erreur' ? 'alert' : 'status'}>
      <span title={saveError ?? undefined}>{etat === 'erreur' ? '⚠ Non enregistré' : '⚠ Conflit à choisir'}</span>
      {etat === 'erreur' && renvoyable && <button type="button" className="lw-etat-retry" onClick={onRetry}>Réessayer</button>}
    </span>
  )
}

// Un nom vidé n'est pas parti et n'a rien à renvoyer : « Réessayer » n'y ferait rien.
function seulNomVide(state, errors) {
  const fautifs = Object.keys(errors).filter((c) => errors[c])
  return fautifs.length === 1 && fautifs[0] === 'nom' && !String(getField(state, 'nom') ?? '').trim()
}

// L5F-280 — un champ en conflit est désigné comme les champs refusés (son groupe s'ouvre, il est marqué).
function erreursDesChamps(errors, conflits) {
  const champs = conflits.filter((c) => c.champ !== 'stage').flatMap((c) => c.groupe)
  if (!champs.length) return errors
  return { ...Object.fromEntries(champs.map((c) => [c, 'À choisir en haut de la fiche.'])), ...errors }
}

// Aides de `lireReferentiels`, posées ici (hors du composant) : une liste lue ou non lue tient le bandeau à jour.
function lireListe(nom, charger, poser, setRefNonLus, seulement) {
  if (seulement && !seulement.includes(nom)) return
  charger()
    .then((rows) => { poser(rows); setRefNonLus((l) => l.filter((x) => x !== nom)) })
    .catch(() => setRefNonLus((l) => (l.includes(nom) ? l : [...l, nom])))
}
// ENF15 : référentiels paginés (PAGE_SIZE 50) — lecture COMPLÈTE, pas la seule page 1.
function lireTout(get) {
  return fetchAllPages((page, { page_size: pageSize } = {}) =>
    get({ page, page_size: pageSize }).then((r) => r.data))
    .then((rows) => (Array.isArray(rows) ? rows : (rows?.results ?? [])).filter((x) => !x.archived))
}

function Fiche({
  lead = null, onClose, onSaved,
  leadsQueue = null, onNavigateLead = null,
  // Faux tant que la liste n'est pas lue en entier : le total n'est pas écrit.
  leadsQueueComplete = true,
  initialDevis = null, focusSection = null,
  onOpenDuplicate = null,
  onSigneRefuse = null,
  variant = 'dialog',
  // L5F-142 — la page `/crm/leads/<id>` vient de lire la fiche complète : pas de seconde lecture à l'ouverture.
  ficheLue = false,
}) {
  const dispatch = useDispatch()
  const isMobile = useIsMobile()
  // Au téléphone, la note s'écrit dans une feuille fixée au bas de l'écran (sans le droit de noter : le fil du client).
  const peutNoter = useDroitMetier('crm_modifier')
  const noteEnFeuille = isMobile && peutNoter
  // L5F-240 — la place des chiffres dans la carte « La fiche », au téléphone.
  const [placeChiffres, setPlaceChiffres] = useState(null)
  const boutonNoteRef = useRef(null)
  const mode = lead ? 'edit' : 'create'
  const currentUserId = useSelector((s) => s.auth?.user?.id)

  const { errors, setErrors, setFromResponse, clearField } = useServerFieldErrors()
  // ALEA18 — un autosave réussi efface l'erreur périmée des champs écrits.
  const onFieldsSaved = useCallback((keys) => { keys.forEach(clearField) }, [clearField])
  // D3 — un refus s'ajoute à ceux des champs pas encore corrigés.
  const onFieldErrors = useCallback((data) => setFromResponse(data, { cumul: true }), [setFromResponse])
  const draft = useLeadDraft(lead, {
    mode, currentUserId, onSaved, onFieldErrors, onFieldsSaved, conflitsMontres: true,
  })
  const {
    state, field, setField, saveState, leaveGuard, changeStage, loadFresh,
  } = draft
  useUnMessageDePanne(state.panne, draft.etatEnregistrement)
  // D5 — un champ revenu à la valeur enregistrée (GPS vidé) n'a plus d'erreur, même si un autre reste refusé.
  const salesRef = useRef([])
  useEffect(() => {
    if (mode !== 'edit') return
    const sales = dirtyKeys(state)
    salesRef.current.filter((k) => !sales.includes(k)).forEach(clearField)
    salesRef.current = sales
  }, [mode, state, clearField])
  // L5F-212 — numéros et doublons en direct : une fois pour toute la fiche
  // (rail, section contact, barre-pouce).
  const contact = contactDuLead(state)
  const doublonsEnDirect = useDuplicateCheck(
    numeroCherchable(getField(state, 'telephone')), getField(state, 'email'),
    { exclude: state.leadId ?? undefined },
  )
  // Primitives STABLES hoistées : le compilateur React (lint v7) refuse de
  // préserver un useCallback dont les deps mêlent optional-chaining et objet
  // entier — on ne dépend que de scalaires.
  const leadId = lead?.id ?? null
  const leadArchived = !!lead?.is_archived
  const leadExemple = !!(state.server ?? lead)?.exemple // PEM21 (A-14)
  // Ordre fondateur 2026-08-01 — scalaires du recul confirmé, hoistés pour la
  // même raison que ci-dessus (deps du useCallback = scalaires uniquement).
  // L'étape de RÉFÉRENCE est celle du serveur, jamais celle du draft : `stage`
  // n'entre jamais dans le draft (voir useLeadDraft.changeStage).
  const stageCourant = state.server?.stage ?? null
  const devisLead = state.server?.devis
  const leadNom = state.server?.nom ?? lead?.nom ?? ''

  // ── Données de référence (partagées avec les rails / sections) ────────────
  const [usersCharges, setUsers] = useState([])
  // T4-V1-001 — le responsable SERVI par la fiche complète la liste (un
  // Commercial ne charge pas les utilisateurs assignables : « Non assigné » à tort).
  const users = useMemo(() => usersAvecResponsable(usersCharges, state.server), [usersCharges, state.server])
  const [tagOptions, setTagOptions] = useState([])
  const [motifOptions, setMotifOptions] = useState([])
  const peutAssignables = useCanListAssignableUsers() // ADRG113 — sinon 403 (Viewer)

  // Listes dont la lecture a échoué : nommées dans un bandeau, avec « Réessayer » (qui ne relit qu'elles).
  const [refNonLus, setRefNonLus] = useState([])
  const lireReferentiels = useCallback((seulement) => {
    lireListe('tags', () => lireTout(crmApi.getTags), setTagOptions, setRefNonLus, seulement)
    lireListe('motifs de perte', () => lireTout(crmApi.getMotifsPerte), setMotifOptions, setRefNonLus, seulement)
    if (peutAssignables) {
      // Route non paginée (`@api_view`, liste plate) : lue d'un coup, sans « ?page= » que son schéma ne déclare pas.
      lireListe('responsables', () => crmApi.getAssignableUsers().then((r) => (Array.isArray(r.data) ? r.data : [])), setUsers, setRefNonLus, seulement)
    }
  }, [peutAssignables])
  useEffect(() => { lireReferentiels() }, [lireReferentiels])
  // Racine de la fiche : les raccourcis (d/n/1-4, J/K) se taisent dès qu'une
  // boîte ouverte ne la contient pas (satellite posé par-dessus — incident
  // 02/10/2026, voir dialogueParDessus).
  const rootRef = useRef(null)
  // Historique du lead — relu à l'ouverture (`chatter_recent` n'est que le premier rendu), au retour au premier plan, à
  // intervalle calme et à l'arrivée d'une notification de CE lead (useHistoriqueLead) ; `refreshHistorique` reste le geste
  // des actions de l'utilisateur (note, appel, épingle).
  const { historique, historiqueNonLu, refreshHistorique } = useHistoriqueLead(leadId, mode)
  // L5F-216 — le lead qui a une étape de suivi ouverte (dit par le panneau).
  const [etapeOuverte, setEtapeOuverte] = useState(null)
  const [etapeAuPanneau, setEtapeAuPanneau] = useState(null)
  // L5F-285 — au téléphone, la hauteur du panneau d'action n'est connue qu'une fois les étapes
  // lues : la fiche attend cette lecture (3 s au plus) et s'affiche à sa place définitive.
  const [etapesLuesDe, setEtapesLuesDe] = useState(null)
  const attenteEtapes = isMobile && mode === 'edit' && leadId != null && etapesLuesDe !== leadId
  useEffect(() => {
    if (!attenteEtapes) return undefined
    const plafond = setTimeout(() => setEtapesLuesDe(leadId), 3000)
    return () => clearTimeout(plafond)
  }, [attenteEtapes, leadId])
  const noterEtape = useCallback((id, ouverte, etapeId) => {
    setEtapesLuesDe(id)
    setEtapeOuverte(ouverte ? id : null)
    setEtapeAuPanneau(etapeId)
  }, [])

  // ERR-QAH-CRM-HISTORIQUE-VIDE-RELANCE — un autosave RÉUSSI (« Relance le »,
  // responsable, tout champ suivi) écrit côté serveur une entrée de chatter
  // (ancien → nouveau) que ni la réponse du PATCH ni `chatter_recent` (figé à
  // l'ouverture) ne portent : on relit l'historique pour AJOUTER ces lignes
  // aux anciennes, sans attendre un rechargement de la page.
  useEffect(() => {
    if (mode === 'edit' && saveState === 'saved') refreshHistorique()
  }, [mode, saveState, refreshHistorique])

  /* ORDRE FONDATEUR 2026-08-01 — « les leads doivent pouvoir REVENIR EN
     ARRIÈRE d'étape, avec une confirmation avant ».
     Une AVANCÉE part directement (rien à demander) ; un RECUL pose la question
     partagée (elle nomme le lead et les deux étapes) et n'appelle le moteur
     qu'après un oui — avec le marqueur que le serveur exige. Annulée, on ne
     touche à rien : aucun PATCH, l'étape affichée ne bouge pas. */
  const confirmerRecul = useConfirmerRecul()
  const { demanderRaisonFroid, dialogueRaisonFroid } = useRaisonFroid()
  const changeStageConfirme = useCallback(async (cible) => {
    // Les questions à poser viennent de la règle pure `regleEtape.js`.
    const regle = regleChangementEtape(stageCourant, cible)
    // Un 409 (suite réelle) est affiché par le moteur (texte serveur).
    const fiche = { nom: leadNom, stage: stageCourant, devis: devisLead }
    if (regle.confirmerSortieSigne) {
      if (!(await confirmerRecul(fiche, cible))) return undefined
      if (!regle.demanderRaisonFroid) return changeStage(cible)
    }
    // ACVI9 — le Froid exige une raison : demandée avant le PATCH, annulée rien ne part.
    if (regle.demanderRaisonFroid) {
      // L5F-308 — l'écriture part du dialogue, qui garde le refus sous la raison.
      await demanderRaisonFroid(fiche,
        (parcRaison) => changeStage(cible, { parcRaison, refusSousChamp: true }))
      return undefined
    }
    if (!regle.confirmerRecul) return changeStage(cible)
    const ok = await confirmerRecul(fiche, cible)
    if (!ok) return undefined
    return changeStage(cible, { confirmeRecul: true })
  }, [changeStage, confirmerRecul, demanderRaisonFroid, stageCourant, leadNom, devisLead])

  const {
    onAction, apresGesteRelance, apresSigne, relanceVersion, archiveBusy,
    devisPanel, setDevisPanel, panelDevisId, setPanelDevisId, devisKwc, setDevisKwc,
    panelPdf, setPanelPdf, kwcCible, onKwcCibleChange, kwcRefus, onKwcRefusChange,
    signeOpen, setSigneOpen, planOpen, setPlanOpen, convertOpen, setConvertOpen,
    questionnaireOpen, setQuestionnaireOpen, dialogueSaisie, relanceMenu,
  } = useActionsFiche({
    draft, state, mode, leadId, leadArchived, leadNom, variant, initialDevis,
    refreshHistorique, changeStageConfirme, onClose, onSaved,
  })

  // ── File de rafale (◀▶ + J/K), gardée par leaveGuard (draft flushé) ───────
  const queueIndex = (leadsQueue && mode === 'edit')
    ? leadsQueue.findIndex((l) => l.id === lead.id) : -1
  const prevInQueue = queueIndex > 0 ? leadsQueue[queueIndex - 1] : null
  const nextInQueue = (queueIndex >= 0 && queueIndex < leadsQueue.length - 1)
    ? leadsQueue[queueIndex + 1] : null

  // AERR108 — « Ouvrir le doublon » passe par la garde de sortie : le brouillon
  // part d'abord (édition) ou la question « Quitter sans enregistrer ? » est posée.
  const ouvrirDoublon = useCallback((id) => {
    leaveGuard(() => onOpenDuplicate?.(id))
  }, [leaveGuard, onOpenDuplicate])

  const goToLead = useCallback((target) => {
    if (!target || !onNavigateLead) return
    leaveGuard(() => onNavigateLead(target))
  }, [onNavigateLead, leaveGuard])

  // J/K façon Gmail — effet AVEC dep array (corrige le smell recon 01 §6.4 :
  // ré-abonnement à chaque rendu) + garde isTypingTarget.
  useEffect(() => {
    if (mode !== 'edit' || !leadsQueue || !onNavigateLead) return undefined
    const onKey = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (isTypingTarget(e.target)) return
      // Incident 02/10/2026 — une frappe dans le panneau devis (ou tout
      // satellite posé par-dessus) ne fait jamais changer la fiche de lead
      // sous un éditeur resté ouvert sur l'ancien.
      if (dialogueParDessus(rootRef.current)) return
      if (e.key === 'j' || e.key === 'J') { e.preventDefault(); goToLead(nextInQueue) }
      else if (e.key === 'k' || e.key === 'K') { e.preventDefault(); goToLead(prevInQueue) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [mode, leadsQueue, onNavigateLead, goToLead, nextInQueue, prevInQueue])

  // ── LW24 : pré-chargement en idle des voisins de file (J/K instantané) ────
  // Se contente d'ALIMENTER le cache module-level (leadPrefetch.js) — la
  // CONSOMMATION (premier rendu instantané) vit dans useLeadDraft.js
  // (LOAD_LEAD). Annulé proprement si la file change avant le déclenchement.
  useEffect(() => {
    if (mode !== 'edit' || !leadsQueue) return undefined
    const ids = [prevInQueue?.id, nextInQueue?.id].filter((id) => id != null)
    if (!ids.length) return undefined
    return schedulePrefetch(ids, (id) => crmApi.getLead(id).then((r) => r.data))
  }, [mode, leadsQueue, prevInQueue, nextInQueue])

  // ── LW25 : GET complet systématique à l'ouverture (+ LW24 : rejoué en
  // arrière-plan à CHAQUE navigation J/K, même mécanisme unique — `loadFresh`
  // remplace TOUJOURS le premier rendu, qu'il vienne de la ligne partielle ou
  // du cache voisin, garde `res.id===leadId` déjà dans le réducteur). Piloté
  // par `useDelayedLoading` : rien avant 300ms, squelette au-delà de 500ms —
  // jamais de spinner nu (recon 03 #23).
  const [leadLoading, setLeadLoading] = useState(false)
  useEffect(() => {
    if (mode !== 'edit' || !leadId || ficheLue) return undefined
    let cancelled = false
    // Synchronise le squelette avec le GET en vol (même patron que
    // LeadDevisPanel.jsx setPreviewLoading) : ce n'est pas un dérivé de
    // props/state, c'est le vrai début d'une opération réseau déclenchée PAR
    // cet effet.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- début réel d'une opération réseau déclenchée par l'effet (D-ENF22)
    setLeadLoading(true)
    loadFresh(leadId).finally(() => { if (!cancelled) setLeadLoading(false) })
    return () => { cancelled = true }
  }, [mode, leadId, loadFresh, ficheLue])
  const { showSkeleton } = useDelayedLoading(leadLoading)

  // L5F-246 — préparés après l'affichage, jamais avant l'étape.
  const ficheAffichee = mode === 'edit' && !!state.server
  useEffect(() => (ficheAffichee ? prechargerPanneaux() : undefined), [ficheAffichee])

  // ── LW26 : actions contextuelles ⌘K tant que CE lead est ouvert ───────────
  // `taqinor:lead-workspace-actions` (posé/retiré au mount/unmount, motif de
  // `taqinor:command-palette` déjà en place) — providers/CommandPalette.jsx
  // les fusionne dans sa propre liste. « Envoyer les devis WhatsApp » et
  // « Épingler une note » n'ont pas ENCORE de surface concrète tant que le
  // rail contexte (LW19-LW21, CorpsFiche)
  // n'a pas ses onglets — même patron d'événement `lw:open-*` que le
  // raccourci « n » ci-dessous, DOCUMENTÉ pour cette lane-là (voir rapport).
  const oppose = leadOppose(state)
  const paletteActions = useMemo(() => {
    if (mode !== 'edit' || !leadId) return []
    return [
      !oppose && {
        id: 'lw-wa-devis',
        label: 'Envoyer les devis par WhatsApp',
        run: () => window.dispatchEvent(new CustomEvent('lw:open-whatsapp-composer', { detail: { leadId } })),
      },
      { id: 'lw-devis-auto', label: 'Devis automatique', run: () => onAction('open-devis', 'auto') },
      // QJR599 — un devis MANUEL, même sans devis automatique prêt.
      {
        id: 'lw-devis-edition',
        label: 'Nouveau devis (édition complète)',
        run: () => onAction('open-devis', 'edit'),
      },
      {
        id: 'lw-archive',
        label: leadArchived ? 'Restaurer le lead' : 'Archiver le lead',
        run: () => onAction('archive'),
      },
      { id: 'lw-convert', label: 'Convertir en client', run: () => onAction('convert') },
      {
        id: 'lw-note',
        label: 'Épingler une note',
        run: () => window.dispatchEvent(new CustomEvent('lw:open-note-composer', { detail: { leadId } })),
      },
      ...SECTION_JUMP_TARGETS.map((s) => ({
        id: `lw-goto-${s.id}`, label: s.label, run: () => goToSection(s.id),
      })),
    ].filter((a) => a && !(leadExemple && ['lw-archive', 'lw-convert'].includes(a.id)))
  }, [mode, leadId, leadArchived, leadExemple, onAction, oppose])

  useEffect(() => {
    if (!paletteActions.length) return undefined
    window.dispatchEvent(new CustomEvent('taqinor:lead-workspace-actions', { detail: { actions: paletteActions } }))
    return () => {
      window.dispatchEvent(new CustomEvent('taqinor:lead-workspace-actions', { detail: { actions: [] } }))
    }
  }, [paletteActions])

  // LW44 — `pushRecentEntity` à l'OUVERTURE uniquement (jamais à chaque
  // frappe du nom), avec le VRAI nom du lead OUVERT. L'ancien code dépendait
  // de `[mode, leadId]` (le PROP, synchro immédiate au changement de fiche)
  // mais lisait `nomTitreRef.current`, resynchronisé par un effet séparé plus
  // bas dans CE fichier — les deux effets s'exécutant dans le MÊME commit
  // (celui-ci déclaré en premier), ce push lisait TOUJOURS l'ancienne valeur :
  // libellé vide à la 1re ouverture, nom du lead PRÉCÉDENT en J/K. Fix :
  // dépendre de `state.leadId` (posé par le réducteur seulement APRÈS
  // `LOAD_LEAD`, un commit APRÈS le simple changement du prop `leadId`) et
  // lire le nom directement sur `state`, garanti à jour pour CE lead à ce
  // moment-là — plus besoin de ref du tout.
  useEffect(() => {
    if (mode !== 'edit' || state.leadId == null) return
    const nom = `${getField(state, 'nom') || ''} ${getField(state, 'prenom') || ''}`.trim()
    pushRecentEntity({ type: 'lead', id: state.leadId, label: nom ? `Lead — ${nom}` : 'Lead' })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- ne réagit qu'au VRAI changement de lead (state.leadId après LOAD_LEAD), jamais à chaque frappe du nom (D-ENF22)
  }, [mode, state.leadId])

  // ── LW23 : registre de raccourcis propre (d/n) ────────────────────────
  // (`a` archiver RETIRÉ — incident 02/10/2026, voir doArchive.) `d` focus le
  // picker Responsable de l'IdentityRail (hook DOM stable `.ap-trigger` —
  // fichier d'une autre lane, jamais importé), `n` bascule Historique +
  // focus composer (événement `lw:open-note-composer`, CorpsFiche — LW19-21
  // — DOIT écouter ; au téléphone, `NoteFeuille`). Handlers mémoïsés → `useFocusedRecordShortcuts` reçoit un
  // objet STABLE, donc son propre effet clavier (dep array réparé,
  // providers/focusedRecordShortcuts.jsx) ne se réabonne plus à chaque rendu.
  const focusedHandlers = useMemo(() => ({
    // L5F-216 — le responsable de CETTE fiche : la liste derrière a aussi des `.ap-trigger`.
    d: () => { rootRef.current?.querySelector('#lf-owner .ap-trigger')?.focus() },
    n: () => { window.dispatchEvent(new CustomEvent('lw:open-note-composer', { detail: { leadId } })) },
  }), [leadId])
  // `scopeRef` : les touches se taisent dès qu'un satellite (panneau devis,
  // confirmation, popover…) est ouvert PAR-DESSUS la fiche (incident 02/10).
  useFocusedRecordShortcuts('leadForm', focusedHandlers, mode === 'edit', { scopeRef: rootRef })

  // ── Fermeture (✕/overlay/Escape) via leaveGuard ──────────────────────────
  const requestClose = useCallback(() => { leaveGuard(onClose) }, [leaveGuard, onClose])

  // ── Création : le formulaire rapide (défauts VX93, « créer un autre ») ────
  const [saving, setSaving] = useState(false)
  // Les bandeaux tardifs se posent sous Énergie, colonne de droite (CorpsFiche).
  const [emplacementBandeaux, setEmplacementBandeaux] = useState(null)
  const [creerUnAutre, changerCreerUnAutre] = useCreerUnAutre(CREER_UN_AUTRE_KEY, mode === 'create')
  const [savedConfirm, setSavedConfirm] = useState(false)
  const savedConfirmTimer = useRef(null)
  useEffect(() => () => { if (savedConfirmTimer.current) clearTimeout(savedConfirmTimer.current) }, [])

  const CREATE_FORM_ID = 'lw-create-form'
  const handleCreateSubmit = async (e) => {
    e.preventDefault()
    // Validation client : règle pure `validationCreation.js`.
    const ve = validerCreation(field)
    if (Object.keys(ve).length) { setErrors(ve); return }
    setSaving(true)
    try {
      const cree = await dispatch(createLead(draft.createPayload())).unwrap()
      rememberVille(field('ville')) // VX93 — mémorise la ville pour le prochain lead
      if (creerUnAutre) {
        onSaved?.()
        // Reset COMPLET vers les défauts VX93 frais (owner=moi, ville mémorisée,
        // canal walk_in) — customData INCLUS (parité LW4, purgé par LOAD_LEAD) —
        // puis refocus #lf-nom, au lieu de fermer.
        draft.resetForCreate()
        setErrors({})
        if (savedConfirmTimer.current) clearTimeout(savedConfirmTimer.current)
        setSavedConfirm(true)
        savedConfirmTimer.current = setTimeout(() => setSavedConfirm(false), 2000)
        setTimeout(() => document.getElementById('lf-nom')?.focus(), 0)
      } else {
        // L5F-184 — la page apprend d'abord la création (elle note le lead créé), PUIS le formulaire se ferme :
        // c'est à la fermeture qu'elle ouvre la fiche du lead créé. Le lead créé passe aussi en 3e argument.
        onSaved?.(undefined, undefined, { cree })
        onClose?.()
      }
    } catch (err) {
      setFromResponse(err)
      // T4-U3-001 — un refus du serveur sur un champ d'une AUTRE section :
      // la section est dépliée et le champ amené sous les yeux, focalisé.
      const champ = Object.keys(err?.response?.data || {}).map((k) => fieldLabels[k]).find(Boolean)
      if (champ) setTimeout(() => jumpToField({ section: champ.section, field: champ.inputId }), 0)
    } finally {
      setSaving(false)
    }
  }

  const nomTitre = mode === 'edit'
    ? `Lead — ${getField(state, 'nom') || ''} ${getField(state, 'prenom') || ''}`.trim()
    : 'Nouveau lead'

  // LW34 — barre-pouce mobile (Appeler · WhatsApp · Note), mêmes numéros que le rail.
  const { callPhone, waPhone, raisonNumero } = contact

  const bandeauExemple = leadExemple && (
    <BandeauExemple className="mx-3 mt-2" onRetiree={() => { onSaved?.(undefined, leadId); onClose?.() }} />
  )

  // ── Rendu du contenu (partagé dialog / sheet / page) ──────────────────────
  const renderBody = (TitleComp) => (
    <div className="lw-root crm-jetons" ref={rootRef}>
      {mode === 'edit' ? (
        <BandeauFiche
          state={state} users={users} contact={contact} onAction={onAction} archiveBusy={archiveBusy}
          TitleComp={TitleComp} onFermer={requestClose} pleinePage={variant === 'page'}
          file={leadsQueue?.length && queueIndex >= 0 ? {
            rang: queueIndex + 1, total: leadsQueueComplete ? leadsQueue.length : null,
            precedent: prevInQueue, suivant: nextInQueue, onAller: goToLead,
          } : null}
          etat={(
            <SaveChip
              etat={draft.etatEnregistrement}
              // L5F-198 — le moteur nomme le champ sans lire la case : le même nom qu'à l'écran.
              saveError={state.saveError?.replace(
                fieldLabels.facture_hiver.label, libelleChamp('facture_hiver', getField(state, 'ete_differente')))} lue={!leadLoading && !state.nonRelue}
              onRetry={draft.retry}
              renvoyable={!seulNomVide(state, errors)}
            />
          )}
        />
      ) : (
        <header className="lw-topbar">
          <div className="lw-topbar-left">
            {/* createElement explicite : une balise JSX dynamique passe pour inutilisée au lint. */}
            {createElement(TitleComp, { className: 'modal-title lw-title' }, nomTitre)}
          </div>
          <div className="lw-topbar-right">
            <button type="button" className="modal-close" onClick={requestClose} aria-label="Fermer">✕</button>
          </div>
        </header>
      )}

      {/* A4-06 — au téléphone le bandeau est dans le corps qui défile (plus bas). */}
      {!(isMobile && mode === 'edit') && bandeauExemple}

      {state.restored && (
        <div role="status" className="lw-banner lw-banner--info">
          <span>Brouillon restauré — vos modifications non enregistrées ont été récupérées.</span>
          <Button type="button" size="sm" variant="ghost" onClick={draft.clearRestored}>OK</Button>
        </div>
      )}

      {/* L5F-280 — un champ changé ici et ailleurs : montré, jamais écrasé. */}
      <BandeauConflit
        conflits={draft.conflits} users={users} onPrendre={draft.prendreLaSienne}
        eteDifferente={!!getField(state, 'ete_differente')}
        onGarder={(champ) => {
          // L'étape se rejoue par le même geste que le menu (confirmation de recul comprise).
          const rejouer = draft.garderLaMienne(champ)
          if (rejouer?.stage) changeStageConfirme(rejouer.stage)
        }}
      />

      {/* MAJEUR2 — une fiche qui n'a pas pu être relue ne reste jamais périmée en silence. */}
      {mode === 'edit' && state.nonRelue && (
        <div role="alert" className="lw-banner lw-banner--warning">
          <span>
            La fiche n’a pas pu être relue : certaines informations peuvent manquer ou ne plus être à jour.
          </span>
          <Button type="button" size="sm" variant="outline" onClick={() => loadFresh(leadId)}>Réessayer</Button>
        </div>
      )}

      {mode === 'create' ? (
        <div className="lw-body lw-body--create">
          <SectionsPane
            state={state}
            setField={setField}
            errors={errors}
            mode={mode}
            focusSection={focusSection}
            formId={CREATE_FORM_ID}
            onSubmit={handleCreateSubmit}
            refData={{
              users, tagOptions, motifOptions,
              leadId: lead?.id ?? null, onOpenDuplicate: onOpenDuplicate ? ouvrirDoublon : undefined, suggested: draft.suggested, doublonsEnDirect,
            }}
          />
        </div>
      ) : (
        // LW25 — squelette en forme de la vraie fiche (étapes et action, puis fil et table).
        // Il ne couvre qu'une fiche qui n'a encore RIEN à montrer : dès que l'étape est
        // connue (ligne de la liste), la fiche est lisible et reste à l'écran. Le bandeau
        // est hors de cette zone : il reste visible pendant la lecture. Au téléphone, voir `attenteEtapes`.
        <FadeSwap
          loading={(showSkeleton && !stageCourant) || attenteEtapes}
          className="lw-skeleton-swap"
          skeleton={(
            <div className="lw-body lw-body--edit" aria-hidden="true">
              <div className="lw-haut">
                <div className="lw-piece lw-haut-gauche lw-skeleton-pane">
                  <SkeletonLine /><SkeletonLine /><SkeletonText lines={3} />
                </div>
                <div className="lw-haut-droite lw-skeleton-pane"><SkeletonCard /></div>
              </div>
              <div className="lw-bas">
                <div className="lw-piece lw-bas-gauche lw-skeleton-pane"><SkeletonText lines={8} /></div>
                <div className="lw-zone lw-bas-droite lw-skeleton-pane">
                  <div className="lw-piece"><SkeletonCard /></div>
                  <div className="lw-piece lw-skeleton-pane"><SkeletonText lines={5} /></div>
                </div>
              </div>
            </div>
          )}
        >
          <div className="lw-body lw-body--edit">
            {isMobile && bandeauExemple}
            <IdentityRail
              state={state} onAction={onAction} contact={contact} doublonsEnDirect={doublonsEnDirect}
              historique={historique} compact={isMobile} onEtape={noterEtape}
              placeChiffres={isMobile ? placeChiffres : undefined}
              reloadToken={relanceVersion} onRelanceChanged={apresGesteRelance}
              onFusion={() => { if (variant !== 'page') onSaved?.() }}
              emplacementBandeaux={emplacementBandeaux}
            />
            <CorpsFiche
              state={state} users={users} onAction={onAction}
              historique={historique} historiqueNonLu={historiqueNonLu} refreshHistorique={refreshHistorique}
              // composer / wa vivent dans le réducteur : le miroir anti-perte couvre aussi la note.
              dispatch={draft.dispatch} noteEnFeuille={noteEnFeuille}
              telephone={isMobile} placeChiffres={setPlaceChiffres}
              kwcCible={kwcCible} onKwcCibleChange={onKwcCibleChange}
              kwcRefus={kwcRefus} onKwcRefusChange={onKwcRefusChange}
              poserEmplacementBandeaux={setEmplacementBandeaux}
              sections={{
                setField, errors: erreursDesChamps(errors, draft.conflits), focusSection,
                refData: {
                  users, tagOptions, motifOptions,
                  leadId: lead?.id ?? null, onOpenDuplicate: onOpenDuplicate ? ouvrirDoublon : undefined,
                  suggested: draft.suggested, doublonsEnDirect,
                  // Le même historique que le fil : aucune lecture de plus.
                  historique, historiqueNonLu, onRelireHistorique: refreshHistorique,
                  // F4 — voir la déclaration de relanceVersion plus haut.
                  relanceVersion, onRelanceChanged: apresGesteRelance,
                  // La case « Ne plus contacter » passe par la même règle que le menu.
                  onOpposition: (bloquer) => onAction('opposition', bloquer),
                  // Une seule fois : sous la prochaine action (fiche d'exemple) ou par « Reporter ».
                  sansRelance: !!state.server?.exemple || etapeOuverte === leadId,
                  // N° 9 — la touche montrée par le panneau n'est pas relistée par la frise.
                  etapeAuPanneau: etapeOuverte === leadId ? etapeAuPanneau : null,
                },
              }}
            />
          </div>
        </FadeSwap>
      )}

      {/* SOUS le corps : l'avis arrive pendant la saisie et ne doit pas faire sauter le champ qu'on remplit. */}
      {mode === 'edit' && (
        <BandeauChampsFaux
          errors={errors} type={getField(state, 'type_installation')} rootRef={rootRef}
          eteDifferente={!!getField(state, 'ete_differente')}
        />
      )}

      {/* Arrive après le premier affichage : SOUS le corps, pour ne pousser ni la note ni le reste. */}
      {refNonLus.length > 0 && (
        <div className="lw-banner lw-banner--warning lw-banner--bas">
          <NonCharge quoi={['tags', 'motifs de perte', 'responsables'].filter((n) => refNonLus.includes(n)).join(', ')}
            onReessayer={() => lireReferentiels(refNonLus)} />
        </div>
      )}

      {/* LW34 — barre du pouce du téléphone, sous le corps qui défile. */}
      {mode === 'edit' && isMobile && !leadLoading && raisonNumero && (
        <p className="lw-raison-numero lw-raison-numero--pouce">{raisonNumero}</p>
      )}
      {mode === 'edit' && isMobile && (
        <BarrePouce
          leadId={leadId} callPhone={callPhone} waPhone={waPhone} refus={refusWhatsApp(state)}
          exemple={leadExemple} boutonNoteRef={boutonNoteRef} oppose={oppose}
        />
      )}

      {mode === 'create' && (
        <FormActions className="lw-footer-create">
          {/* VX224/VX92 — « Créer un autre » : création uniquement, persisté. */}
          <SwitchCreerUnAutre checked={creerUnAutre} onChange={changerCreerUnAutre}
                              className="mr-auto flex items-center gap-2 text-sm text-muted-foreground" />
          {savedConfirm && (
            <span className="lw-savechip lw-savechip--saved" role="status" aria-live="polite">
              ✓ Enregistré
            </span>
          )}
          {errors.submit && <span className="lw-footer-error" role="alert">{errors.submit}</span>}
          <Button type="button" variant="outline" onClick={requestClose}>Annuler</Button>
          <Button type="submit" form={CREATE_FORM_ID} loading={saving} disabled={saving}>
            {saving ? 'Enregistrement…' : 'Créer le lead'}
          </Button>
        </FormActions>
      )}
    </div>
  )

  // ── Satellites montés hors flux (édition uniquement) ─────────────────────
  const fermerDevis = () => {
    setDevisPanel(null); setPanelDevisId(null); setDevisKwc(null); setPanelPdf(null)
    draft.refreshServer(leadId)
  }
  const satellites = mode === 'edit' && (
    <>
      {devisPanel && (
        // Son propre Suspense : celui de la route masquerait toute la fiche.
        <Suspense fallback={(
          <Sheet open onOpenChange={(o) => { if (!o) fermerDevis() }}>
            <SheetContent side="right" aria-describedby={undefined}>
              <SheetTitle>Ouverture du devis…</SheetTitle>
              <Spinner />
            </SheetContent>
          </Sheet>
        )}
        >
          <LeadDevisPanelParesseux
            lead={state.server}
            mode={devisPanel}
            existingDevisId={(devisPanel === 'view' || devisPanel === 'edit') ? panelDevisId : null}
            targetKwc={devisKwc}
            pdfInitial={panelPdf}
            onDevisChanged={() => draft.refreshServer(leadId)}
            onClose={fermerDevis}
          />
        </Suspense>
      )}
      {dialogueRaisonFroid}
      {dialogueSaisie}
      <DialogueQuestionsRelance relance={relanceMenu} />
      {noteEnFeuille && (
        <NoteFeuille
          key={leadId}
          boutonRef={boutonNoteRef}
          leadId={state.leadId}
          composer={state.composer}
          dispatch={draft.dispatch}
          refreshHistorique={refreshHistorique}
          onAction={onAction}
        />
      )}
      {/* AERR120 — en pleine page, la fête joue sur la page : « Confirmer »
          ferme le dialogue sans quitter `/crm/leads/<id>` (un refus le rouvre). */}
      {signeOpen && (
        <SigneDialog
          lead={state.server}
          onClose={() => setSigneOpen(false)}
          onConfirmed={() => { setSigneOpen(false); if (variant !== 'page') onClose?.() }}
          onAccepted={apresSigne}
          onFailed={(echec) => { apresSigne(); onSigneRefuse?.(state.server, echec) }}
        />
      )}
      {planOpen && (
        <PlanActiviteDialog
          lead={state.server}
          onClose={() => setPlanOpen(false)}
          onApplied={() => onSaved?.(undefined, leadId)}
        />
      )}
      {convertOpen && (
        <ConvertirClientDialog
          lead={state.server}
          onClose={() => setConvertOpen(false)}
          onConverted={() => draft.refreshServer(leadId)}
        />
      )}
      {/* LANE Q-C — « Envoyer un questionnaire » : même state.server que les
          autres satellites (le lien porte sur les DONNÉES connues du
          serveur, pas sur un brouillon non enregistré). */}
      {questionnaireOpen && (
        <QuestionnaireDialog
          lead={state.server}
          onClose={() => setQuestionnaireOpen(false)}
        />
      )}
    </>
  )

  // ── Enveloppes ────────────────────────────────────────────────────────────
  if (variant === 'page') {
    return (
      <div className="lw-page">
        {renderBody('h1')}
        {satellites}
      </div>
    )
  }

  if (isMobile) {
    return (
      <>
        <Sheet open onOpenChange={(o) => { if (!o) requestClose() }}>
          {/* R2-01 — même garde que le Dialog ci-dessous (bug E4) : une boîte de
              confirmation racine (« Visite faite ») est un portail frère, vu
              comme « extérieur » — sa confirmation fermait la fiche. */}
          <SheetContent
            side="bottom" showClose={false} className="lw-sheet p-0"
            onPointerDownOutside={(e) => e.preventDefault()} onInteractOutside={(e) => e.preventDefault()}
          >
            {renderBody(SheetTitle)}
          </SheetContent>
        </Sheet>
        {satellites}
      </>
    )
  }

  return (
    <>
      <Dialog open onOpenChange={(o) => { if (!o) requestClose() }}>
        <DialogContent
          showClose={false}
          className="lw-dialog p-0 gap-0 overflow-hidden"
          // Le cockpit quasi-plein-écran ne se ferme JAMAIS sur un pointer
          // « extérieur » : la fermeture passe par ✕/Escape → leaveGuard.
          // Corrige aussi le bug E4 : le clic sur le ✕ du panneau devis
          // (Sheet satellite, portail frère) était vu comme une interaction
          // extérieure par la couche du Dialog parent → la fenêtre entière
          // se fermait (reproduit par sonde Playwright, Escape ne le faisait
          // pas — seule la voie pointeur).
          onPointerDownOutside={(e) => e.preventDefault()}
          onInteractOutside={(e) => e.preventDefault()}
        >
          {renderBody(DialogTitle)}
        </DialogContent>
      </Dialog>
      {satellites}
    </>
  )
}

/* L5F-268/269 — ouverte depuis le suivi (`?file=suivi`), la fiche ne suit pas l'ordre d'une autre liste : le suivi ne
   sert pas encore le sien, donc ni flèches ni J/K. Sauf quand le suivi passe SA file (`fileSuivi`, L5F-269).
   Sur la page Leads (adresse recollée), la fermer revient au suivi, comme la fiche en pleine page. */
function FicheAdressee(props) {
  const [params] = useSearchParams()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const recollee = lireLienSuivi(params) && !props.fileSuivi
  const fermer = () => { props.onClose?.(); navigate(CHEMIN_SUIVI) }
  return <Fiche {...props} {...(recollee && { leadsQueue: null })} {...(recollee && pathname === '/crm/leads' && { onClose: fermer })} />
}

export default function LeadWorkspace(props) {
  return useInRouterContext() ? <FicheAdressee {...props} /> : <Fiche {...props} />
}
