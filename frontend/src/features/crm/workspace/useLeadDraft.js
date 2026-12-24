import { useReducer, useRef, useEffect, useCallback } from 'react'
import crmApi from '../../../api/crmApi'
import { toast } from '../../../ui'
import { useConfirmDialog } from '../../../ui/confirm'
import { useDirtyGuard, confirmLeaveIfDirty } from '../../../ui/useDirtyGuard'
import {
  reducer, initState, getField, isDirty, dirtyKeys, isSuggested, signatureCharge,
  toPayload, currentFields,
  CLES_DETAIL_CALCULEES,
} from './draftCore'
import { refusEtape } from '../raisonsFroid'
import { STAGE_LABELS, CONVERSION_STAGE } from '../stages'
import { toastWithUndo } from '../../../lib/toast'
import { getPrefetched } from './leadPrefetch'
import { relireConceptionLead } from './useConceptionLead'
import fieldLabels from './fieldLabels'
import { ecrireStockage, retirerStockage } from '../../../lib/stockageBestEffort.js'

// LW9/LW12 — Hook moteur d'état du Lead Workspace : branche les effets (PATCH
// réseau, debounce d'autosauvegarde, miroir sessionStorage, garde stale,
// leaveGuard) AU-DESSUS du réducteur pur `draftCore.js`. Tout l'état mutable
// vit dans le store keyé par `leadId` — la navigation J/K/◀▶ remplace l'état
// ENTIER atomiquement (LOAD_LEAD), donc aucun satellite ne fuit d'un lead à
// l'autre (bugs recon 05 tués par construction).

// Debounce d'autosauvegarde : ~1 PATCH par champ QUITTÉ, jamais par frappe
// (blueprint D2#9). Le flush-au-blur borne encore la fréquence.
const AUTOSAVE_DEBOUNCE_MS = 1500

// VX93 — dernière ville saisie (création). Miroir de LeadForm.jsx.
const LAST_VILLE_KEY = 'vx93.lead.ville'
const readLastVille = () => {
  try { return localStorage.getItem(LAST_VILLE_KEY) || '' } catch { return '' }
}
export const rememberVille = (v) => {
  if (v && v.trim()) ecrireStockage('local', LAST_VILLE_KEY, v.trim())
}

// Miroir sessionStorage `taqinor.lead.draft.<id>` (blueprint D2#6) : le draft
// (+ note du composer) y est recopié à chaque changement, purgé au flush
// réussi. Même un crash d'onglet ne perd plus une frappe.
const MIRROR_PREFIX = 'taqinor.lead.draft.'
function readMirror(id) {
  try {
    const raw = window.sessionStorage.getItem(MIRROR_PREFIX + id)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (parsed && parsed.draft && Object.keys(parsed.draft).length) return parsed
    return null
  } catch { return null }
}
function writeMirror(id, data) {
  ecrireStockage('session', MIRROR_PREFIX + id, JSON.stringify(data))
}
function clearMirror(id) {
  retirerStockage('session', MIRROR_PREFIX + id)
}

// LW24 — voisin déjà pré-chargé en idle (cf. leadPrefetch.js) : premier rendu
// INSTANTANÉ avec la donnée COMPLÈTE en cache, superposée à la ligne partielle
// reçue (le cache gagne sur les clés qu'il connaît). Le GET frais repart
// TOUJOURS en arrière-plan et remplace via SET_SERVER — ce cache n'est jamais
// la source de vérité.
function withPrefetched(lead, mode) {
  const id = lead && lead.id != null ? lead.id : null
  if (mode !== 'edit' || id == null) return lead
  const cached = getPrefetched(id)
  return cached ? { ...lead, ...cached } : lead
}

// RÈGLE FONDATEUR 08/09/2026 — « all the errors should point at the field
// creating this error and even say what is exactly the error ». Un 400 DRF
// ({ champ: ['message'] }) est traduit en un message qui NOMME le champ
// fautif (fieldLabels.js) au lieu du générique « Non enregistré — Réessayer »
// (incident du 08/09 : equip_clim_kw refusait « plus de 3 chiffres avant la
// virgule » sans jamais dire lequel champ). `null` si la réponse ne porte
// aucun champ exploitable (detail/non_field_errors seuls, ou pas un 400) —
// l'appelant retombe alors sur le message générique historique.
function messageChampErreur(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null
  const entries = Object.entries(data).filter(([k]) => k !== 'detail' && k !== 'non_field_errors')
  if (!entries.length) return null
  const [firstKey, firstVal] = entries[0]
  const msg = Array.isArray(firstVal) ? firstVal.find((v) => typeof v === 'string') : firstVal
  if (!msg || typeof msg !== 'string') return null
  const label = fieldLabels[firstKey]?.label || firstKey
  const reste = entries.length - 1
  const suffixe = reste > 0 ? ` (+ ${reste} autre${reste > 1 ? 's' : ''})` : ''
  return `Non enregistré — « ${label} » : ${msg}${suffixe}`
}

export function useLeadDraft(lead, { mode = lead ? 'edit' : 'create', currentUserId = null, onSaved, onFieldErrors, onFieldsSaved } = {}) {
  const [state, dispatch] = useReducer(reducer, undefined, () => {
    const effectiveLead = withPrefetched(lead, mode)
    const id = effectiveLead && effectiveLead.id != null ? effectiveLead.id : null
    const restoredDraft = (mode === 'edit' && id != null) ? readMirror(id) : null
    return initState({ lead: effectiveLead, mode, currentUserId, lastVille: readLastVille(), restoredDraft })
  })

  // Refs pour des callbacks STABLES (jamais de closure périmée ni de timer de
  // debounce réarmé à chaque rendu du parent).
  const stateRef = useRef(state)
  const leadRef = useRef(lead)
  const onSavedRef = useRef(onSaved)
  const onFieldErrorsRef = useRef(onFieldErrors)
  const onFieldsSavedRef = useRef(onFieldsSaved)
  const { confirm: confirmerAbandon } = useConfirmDialog()
  const confirmRef = useRef(confirmerAbandon)
  // Rafraîchis en EFFET (jamais pendant le rendu — react-hooks/refs, lint CI).
  // Les lecteurs (debounce, leaveGuard, timers) tournent tous APRÈS commit,
  // donc voient toujours la dernière valeur committée.
  useEffect(() => {
    stateRef.current = state
    leadRef.current = lead
    onSavedRef.current = onSaved
    onFieldErrorsRef.current = onFieldErrors
    onFieldsSavedRef.current = onFieldsSaved
    confirmRef.current = confirmerAbandon
  })
  // Fraîcheur VX243c : `date_modification` connu à l'ouverture (ou après notre
  // dernière écriture réussie).
  // Fraîcheur keyée par LEAD (critique Fable #3-bis) : {id, at} — une réponse
  // tardive du lead A ne peut plus écraser la baseline de fraîcheur du lead B.
  const openedAtRef = useRef({ id: lead && lead.id, at: lead && lead.date_modification })
  const setOpenedAt = (id, at) => {
    if (openedAtRef.current.id === id && at) openedAtRef.current = { id, at }
  }
  // Suivi du lead/mode chargé, pour ne LOAD_LEAD qu'à un vrai changement.
  const loadedRef = useRef(lead && lead.id != null ? lead.id : null)
  const loadedModeRef = useRef(mode)

  // Filet navigateur (beforeunload) — même contrat que les 7 adoptants VX166.
  useDirtyGuard(isDirty(state))

  const abandonneRef = useRef(false)  // AERR166 — « Abandonner » : rien ne repart au démontage
  const setField = useCallback((key, value) => {
    abandonneRef.current = false  // AERR166 — une nouvelle frappe re-part au démontage
    dispatch({ type: 'SET_FIELD', key, value })
  }, [])

  // MAJEUR2 — aucune relecture périmée n'écrase un état plus récent : toute écriture locale est comptée (départ ET
  // retour), et une lecture croisée par une écriture est rejouée ; plus ancienne qu'une lecture déjà posée, elle est jetée.
  const ecrituresRef = useRef(0)
  const lecturesRef = useRef(0)    // numéro de la dernière relecture partie
  const poseeRef = useRef(0)       // numéro de la dernière relecture posée
  const ecrire = useCallback(async (id, corps) => {
    ecrituresRef.current += 1
    try { return (await crmApi.updateLead(id, corps)).data } finally { ecrituresRef.current += 1 }
  }, [])
  const relire = useCallback(async (id, ...options) => {
    const numero = ++lecturesRef.current
    for (let essai = 0; essai < 3; essai += 1) {   // borné : jamais une boucle de GET
      const avant = ecrituresRef.current
      const res = (await crmApi.getLead(id, ...options)).data
      if (numero < poseeRef.current) return null
      if (avant !== ecrituresRef.current) continue
      poseeRef.current = numero
      dispatch({ type: 'SET_SERVER', res })
      return res
    }
    return null
  }, [])

  // ── flush : le PATCH partiel (blueprint D2#3) ────────────────────────────
  const flightRef = useRef(null)
  // R43-7 — champs du dernier refus (400/409) : le succès SUIVANT efface aussi leur alerte, même si le champ n'est plus
  // envoyé (valeur remise à celle du serveur) — sinon « … plage de 0 h » survivait à l'enregistrement réussi.
  const refusesRef = useRef([])
  const flush = useCallback(async ({ force = false, checkStale = false } = {}) => {
    let st = stateRef.current
    if (st.mode !== 'edit') return true          // création = pas d'autosave
    // Un flush déjà en vol ? On l'ATTEND puis on ré-évalue (critique Fable #4 :
    // « return true » mentait — leaveGuard fermait avec des frappes-en-vol
    // jamais envoyées). Boucle bornée : chaque tour attend un vrai vol.
    for (let i = 0; i < 5 && st.inflight && flightRef.current; i += 1) {
      await flightRef.current.catch(() => {})
      st = stateRef.current
    }
    let keys = dirtyKeys(st)
    if (!keys.length) return true
    // Règle métier (critique Fable #6) : « perdu » sans motif ne part JAMAIS —
    // l'ancien formulaire bloquait la soumission ; en autosauvegarde on retient
    // la clé et on marque le champ motif jusqu'à ce qu'il soit rempli.
    if (keys.includes('perdu') && getField(st, 'perdu')
        && !String(getField(st, 'motif_perte') || '').trim()) {
      keys = keys.filter((k) => k !== 'perdu')
      onFieldErrorsRef.current?.({ motif_perte: 'Motif requis pour marquer le lead perdu.' })
      if (!keys.length) return false
    }
    // Garde stale (VX243c) — uniquement sur les flushs manuels / de sortie
    // (jamais un GET par frappe débouncée). Un échec de vérif ne bloque JAMAIS.
    if (checkStale && !force && st.leadId != null) {
      try {
        const latest = (await crmApi.getLead(st.leadId)).data
        const latestAt = latest && latest.date_modification
        if (latestAt && openedAtRef.current.id === st.leadId
            && openedAtRef.current.at && latestAt !== openedAtRef.current.at) {
          dispatch({
            type: 'SET_STALE',
            theirs: (latest && (latest.updated_by_nom || latest.archived_by_nom)) || null,
            at: latestAt,
          })
          return false
        }
      } catch { console.warn('useLeadDraft (setOpenedAt) : best-effort : ne jamais bloquer une sauvegarde légitime') }
    }
    const subset = {}
    for (const k of keys) subset[k] = st.draft[k]
    const signature = signatureCharge(st)   // ALEA18 — charge telle que tentée
    dispatch({ type: 'FLUSH_START', keys })
    const flight = ecrire(st.leadId, toPayload(subset))
    flightRef.current = flight
    try {
      const res = await flight
      dispatch({ type: 'FLUSH_SUCCESS', res })
      // ALEA18 — un enregistrement réussi EFFACE l'erreur périmée sous les
      // champs qu'il vient d'écrire (jamais celle d'un champ non envoyé).
      onFieldsSavedRef.current?.([...new Set([...keys, ...refusesRef.current])])
      refusesRef.current = []
      // Écho serveur pour NOTRE lead uniquement (une réponse d'un autre lead
      // est jetée par le réducteur, on ne touche alors ni le miroir ni onSaved).
      if (res && res.id === st.leadId) {
        setOpenedAt(st.leadId, res.date_modification)
        clearMirror(st.leadId)
        relireConceptionLead(st.leadId)  // R5A-N6 — une fiche enregistrée peut créer/périmer la conception : relue une fois
        // MAJEUR2 — le PATCH n'embarque pas les blocs calculés (gardés à l'écran) : relus sans bloquer ni toaster.
        if (CLES_DETAIL_CALCULEES.some((c) => st.server && c in st.server && !(c in res))) {
          relire(st.leadId, { suppressErrorToast: true })
            .catch(() => console.warn('useLeadDraft (flush) : relecture du détail impossible — valeurs gardées'))
        }
        onSavedRef.current?.(res)
      }
      return true
    } catch (err) {
      // AERR166 — refus de A arrivé sur la fiche de B : rien sous B (le brouillon local de A garde sa saisie).
      if (stateRef.current.leadId !== st.leadId) return false
      // RÈGLE FONDATEUR 08/09/2026 — le message NOMME le champ fautif quand la
      // réponse 400 en porte un exploitable (messageChampErreur ci-dessus) ;
      // sinon on retombe sur le générique historique (detail, ou le message
      // fixe). `toast.error` fait connaître l'échec au moment où il survient
      // (une seule fois par échec — appelé ici, jamais au rendu) ; le même
      // texte alimente le chip d'état (SaveChip, LeadWorkspace.jsx) via
      // `state.saveError`.
      // ERR-ENF11-FUZZ-CRM — une règle que le schéma ne dit pas (heure de fin,
      // motif de perte, étape…) répond 409 avec les MÊMES erreurs par champ
      // qu'un 400 : même message nommé, même signature « refusée » (sinon
      // l'autosauvegarde réémettrait en boucle le même corps).
      const refuse400 = err?.response?.status === 400 || err?.response?.status === 409
      const champErreur = refuse400 ? messageChampErreur(err.response.data) : null
      const message = champErreur ?? (err?.response?.data?.detail ?? "Échec d'enregistrement — réessayez.")
      dispatch({ type: 'FLUSH_ERROR', error: message, refused: refuse400 ? signature : null })
      if (refuse400) refusesRef.current = keys
      toast.error(message)
      // Erreurs PAR CHAMP d'un 400 DRF (critique Fable #6) : sans ce relais,
      // l'utilisateur ne savait jamais QUEL champ bloquait l'autosauvegarde.
      if (refuse400 && err.response.data) {
        onFieldErrorsRef.current?.(err.response.data)
      }
      return false
    } finally {
      if (flightRef.current === flight) flightRef.current = null
    }
  }, [ecrire, relire])

  // « Réessayer » (bandeau d'erreur) et « Enregistrer quand même » (bandeau stale).
  const retry = useCallback(() => flush({ force: true }), [flush])
  const saveAnyway = useCallback(() => { dispatch({ type: 'CLEAR_STALE' }); return flush({ force: true }) }, [flush])
  const dismissStale = useCallback(() => dispatch({ type: 'CLEAR_STALE' }), [])
  const clearRestored = useCallback(() => dispatch({ type: 'CLEAR_RESTORED' }), [])

  // ── leaveGuard : flush-puis-agir pour TOUTES les sorties (blueprint D2#5) ──
  const leaveGuard = useCallback(async (action) => {
    const st = stateRef.current
    if (st.mode === 'create') {
      // On ne crée pas un lead à moitié saisi en douce.
      if (await confirmLeaveIfDirty(isDirty(st))) { action?.(); return true }
      return false
    }
    if (!isDirty(st)) { action?.(); return true }
    // Sortie = flush AVEC garde de fraîcheur (VX243c — critique Fable #3 :
    // checkStale n'avait AUCUN appelant, le bandeau stale était mort).
    const ok = await flush({ checkStale: true })
    if (ok) { action?.(); return true }
    if (stateRef.current.stale) {
      // Conflit de fraîcheur détecté : on RESTE — le bandeau stale s'affiche
      // (« Revoir » / « Enregistrer quand même »), jamais le confirm d'échec.
      return false
    }
    // Le flush a échoué → l'utilisateur tranche : abandonner ou rester.
    const abandonner = await confirmRef.current({
      title: 'Abandonner les modifications ?',
      description: "L'enregistrement a échoué. Quitter en abandonnant les modifications non enregistrées ?",
      confirmLabel: 'Abandonner',
      cancelLabel: 'Rester',
      destructive: true,
    })
    if (abandonner) {
      abandonneRef.current = true
      clearMirror(stateRef.current.leadId)
      action?.()
      return true
    }
    return false
  }, [flush])

  // ── changeStage : action du StageControl (blueprint D2#4) ─────────────────
  // `stage` n'entre jamais dans le draft : on vide d'abord les éditions en
  // cours, puis PATCH {stage} dédié. Le succès met à jour server.stage SEUL.
  // SIGNED est intercepté en amont par StageControl (SigneDialog). Un recul de
  // funnel NON confirmé remonte un 400 côté serveur — géré ICI, UN SEUL
  // endroit pour les DEUX appelants (raccourci clavier « 1-4 » LW23,
  // StageControl LW16) : jamais dupliqué au point d'appel.
  // ORDRE FONDATEUR 2026-08-01 — 2e argument `{ confirmeRecul }` : le moteur ne
  // POSE pas la question (il n'a pas d'UI), il TRANSPORTE la réponse. C'est
  // LeadWorkspace qui confirme avant d'appeler — un seul endroit pour les deux
  // entrées (menu d'étape LW16 et raccourcis « 1-4 » LW23), exactement comme
  // le 400 est géré ici et non au point d'appel. Le marqueur est write-only
  // côté serveur : il n'est jamais persisté sur le lead.
  const changeStage = useCallback(async (newStage, { confirmeRecul = false, parcRaison } = {}) => {
    const st = stateRef.current
    const prev = getField(st, 'stage')
    if (st.mode !== 'edit' || prev === newStage) return
    await flush({})
    try {
      const corps = { stage: newStage }
      if (confirmeRecul) corps.confirme_recul = true
      if (parcRaison) corps.parc_raison = parcRaison
      const res = await ecrire(st.leadId, corps)
      dispatch({ type: 'SET_SERVER', res })
      if (res) setOpenedAt(res.id, res.date_modification)
      onSavedRef.current?.()
      // AERR119 (D-AERR-2) — avancée (touches 1-4 / menu) : « Annuler » comme le kanban
      // (marqueur `undo`, LB39) ; recul confirmé, Froid avec raison, sortie de Signé : sans.
      if (confirmeRecul || parcRaison || !prev || prev === CONVERSION_STAGE) return
      const nom = [st.server?.prenom, st.server?.nom].filter(Boolean).join(' ')
      toastWithUndo({
        message: `Lead « ${nom} » → ${STAGE_LABELS[newStage] ?? newStage}`,
        onUndo: async () => {
          try {
            const r = await ecrire(st.leadId, { stage: prev, undo: true })
            dispatch({ type: 'SET_SERVER', res: r })
            if (r) setOpenedAt(r.id, r.date_modification)
            onSavedRef.current?.()
          } catch { toast.error('Annulation impossible — vérifiez votre connexion.') }
        },
      })
    } catch (err) {
      // LW42 — messages fidèles : un 400 avec `detail` (ex. lead perdu
      // verrouillé) affiche LE TEXTE SERVEUR, jamais le générique fixe
      // « Retour d'étape non autorisé » qui mentait sur la vraie raison.
      // Toute autre panne (réseau/serveur/400 sans detail) reste visible —
      // plus de clic muet en offline — via un toast générique distinct.
      const detail = refusEtape(err?.response?.data)
      toast.error(detail || "Échec du changement d'étape — réessayez.")
    }
  }, [flush, ecrire])

  // LW25/LW24 — GET complet systématique à l'ouverture (skeleton pendant le
  // vol côté LeadWorkspace) ET rejoué en arrière-plan à chaque navigation
  // J/K, MÊME sur un voisin déjà rendu depuis le cache LW24 (le cache n'est
  // qu'un premier rendu, jamais la source de vérité). Distinct de
  // `refreshServer` : ne notifie PAS `onSaved` (ouvrir/naviguer une fiche
  // n'est pas un enregistrement — `onSaved` sert au parent à rafraîchir SA
  // liste après une vraie mutation, pas à chaque simple consultation).
  const loadFresh = useCallback(async (id) => {
    if (id == null) return
    try {
      const res = await relire(id)
      if (res && res.id === id) setOpenedAt(id, res.date_modification)
    } catch { console.warn('useLeadDraft (setOpenedAt) : best-effort — le premier rendu (ligne/cache) reste affiché') }
  }, [relire])

  // Recharge la vérité serveur sans toucher au draft (après devis/facture/fusion).
  const refreshServer = useCallback(async () => {
    const st = stateRef.current
    if (st.mode !== 'edit' || st.leadId == null) return
    try {
      // ACAL1243 — relecture best-effort (souvent après un envoi RÉUSSI) : un délai
      // dépassé ne doit pas toaster « La connexion a expiré » pour une action qui a abouti.
      const res = await relire(st.leadId, { suppressErrorToast: true })
      if (res) setOpenedAt(res.id, res.date_modification)
      relireConceptionLead(st.leadId)  // R5A-N6 — devis/facture/fusion : la conception rangée a pu changer
      onSavedRef.current?.()
    } catch { console.warn('useLeadDraft (setOpenedAt) : best-effort') }
  }, [relire])

  // Écriture ponctuelle générique (ex. StageControl/point-write d'un autre lane).
  const patchServer = useCallback((res) => {
    ecrituresRef.current += 1
    dispatch({ type: 'SET_SERVER', res })
  }, [])

  // LW12 — reset « créer un autre » : rebâtit les défauts VX93 frais (owner=moi,
  // dernière ville mémorisée) et vide le draft — customData inclus par
  // construction (server.custom_data redevient {}).
  const resetForCreate = useCallback(() => {
    dispatch({
      type: 'LOAD_LEAD',
      payload: { lead: null, mode: 'create', currentUserId, lastVille: readLastVille() },
    })
  }, [currentUserId])

  const createPayload = useCallback(() => toPayload(currentFields(stateRef.current)), [])

  // ── LOAD_LEAD à chaque VRAI changement de lead/mode (navigation) ──────────
  useEffect(() => {
    const id = leadRef.current && leadRef.current.id != null ? leadRef.current.id : null
    if (loadedRef.current === id && loadedModeRef.current === mode) return
    loadedRef.current = id
    loadedModeRef.current = mode
    const restoredDraft = (mode === 'edit' && id != null) ? readMirror(id) : null
    // LW24 — navigation J/K vers un voisin déjà pré-chargé : premier rendu
    // instantané avec la donnée complète en cache (cf. withPrefetched
    // ci-dessus) au lieu de la seule ligne partielle de `leadsQueue`.
    const effectiveLead = withPrefetched(leadRef.current, mode)
    openedAtRef.current = { id: effectiveLead && effectiveLead.id, at: effectiveLead && effectiveLead.date_modification }
    dispatch({
      type: 'LOAD_LEAD',
      payload: { lead: effectiveLead, mode, currentUserId, lastVille: readLastVille(), restoredDraft },
    })
    // On lit `leadRef.current` (jamais `lead` directement) pour ne recharger
    // qu'à un VRAI changement d'id/mode (un simple re-rendu du parent ne doit
    // pas clobberer les éditions en cours — cf. commentaire liveLead LeadForm).
  }, [lead?.id, mode, currentUserId])

  // ── Autosauvegarde débouncée (édition seulement) ─────────────────────────
  // `dirty` dérivé des seules tranches listées en deps — jamais `state` entier
  // (exhaustive-deps) : le timer de debounce ne doit se réarmer QUE quand le
  // draft bouge réellement, pas quand saveState/stale/composer changent.
  const draftDirty = isDirty(state)
  // ALEA18 — charge déjà refusée en 400 et brouillon inchangé (scalaire dérivé :
  // seul ce booléen entre dans les deps de l'effet).
  const chargeRefusee = !!state.refused && state.refused === signatureCharge(state)
  useEffect(() => {
    if (state.mode !== 'edit') return undefined
    if (!draftDirty || state.inflight) return undefined
    // ALEA18 — charge déjà refusée en 400 et brouillon inchangé : on ne la
    // réémet pas (un seul PATCH, un seul toast par refus). « Réessayer »
    // (flush forcé) reste possible ; toute modification change la signature.
    if (chargeRefusee) return undefined
    // R5A-N5b — un brouillon RESTAURÉ de la session n'est envoyé qu'après un geste de l'utilisateur sur la fiche (saisie, ou
    // « OK » du chip) : l'ouvrir ne doit écrire aucune requête (le miroir le garde, le garde de sortie reste armé).
    if (state.restored && !state.touched) return undefined
    const t = setTimeout(() => { flush({}) }, AUTOSAVE_DEBOUNCE_MS)
    return () => clearTimeout(t)
  }, [state.mode, state.draft, draftDirty, state.inflight, chargeRefusee, state.restored, state.touched, flush])

  // R44-4 — plage refusée (8 → 8) puis heure remise à la valeur enregistrée (22) : aucun PATCH ne part (rien de sale),
  // donc aucun succès n'effaçait l'alerte « plage de 0 h ». Dès qu'aucun champ refusé n'est plus sale, l'alerte tombe.
  useEffect(() => {
    const st = stateRef.current
    if (st.mode !== 'edit' || st.inflight || !refusesRef.current.length) return
    const sales = dirtyKeys(st)
    if (refusesRef.current.some((k) => sales.includes(k))) return
    onFieldsSavedRef.current?.([...refusesRef.current])
    refusesRef.current = []
    dispatch({ type: 'REFUS_RESOLU' })
  }, [state.draft, state.inflight])

  // ── AERR108 — démontage / changement de lead : le brouillon part ───────────
  // Une frappe de < 1,5 s suivie d'un démontage (raccourci, clic de menu,
  // `?new=1`) n'envoyait jamais son PATCH : seul le miroir sessionStorage la
  // gardait. `stateRef` porte encore l'état de l'ANCIEN lead à ce moment.
  const flushRef = useRef(flush)
  useEffect(() => { flushRef.current = flush })
  useEffect(() => () => {
    const st = stateRef.current
    if (abandonneRef.current) { abandonneRef.current = false; return }
    if (st.mode !== 'edit' || !isDirty(st)) return
    if (st.refused && st.refused === signatureCharge(st)) return  // ALEA18
    if (st.restored && !st.touched) return  // R5A-N5b — brouillon restauré, aucun geste : rien ne part, le miroir le garde
    flushRef.current({})
  }, [lead?.id, mode])

  // ── Miroir sessionStorage (défense anti-perte) ───────────────────────────
  useEffect(() => {
    if (state.mode !== 'edit' || state.leadId == null) return
    if ((draftDirty && !abandonneRef.current) || state.composer.note) {
      writeMirror(state.leadId, { draft: state.draft, note: state.composer.note })
    } else {
      clearMirror(state.leadId)
    }
  }, [state.mode, state.leadId, state.draft, draftDirty, state.composer.note])

  return {
    state,
    dispatch,
    // Sélecteurs pratiques (les sections lisent `field`/`suggested`).
    field: (k) => getField(state, k),
    setField,
    suggested: (k) => isSuggested(state, k),
    dirty: isDirty(state),
    saveState: state.saveState,
    // Actions
    flush,
    retry,
    saveAnyway,
    dismissStale,
    clearRestored,
    leaveGuard,
    changeStage,
    refreshServer,
    loadFresh,
    patchServer,
    resetForCreate,
    createPayload,
  }
}

export default useLeadDraft
