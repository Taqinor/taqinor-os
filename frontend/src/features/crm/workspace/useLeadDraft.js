import { useState, useRef, useEffect, useCallback } from 'react'
import crmApi from '../../../api/crmApi'
import { toast } from '../../../ui'
import { useConfirmDialog } from '../../../ui/confirm'
import { useDirtyGuard, confirmLeaveIfDirty } from '../../../ui/useDirtyGuard'
import {
  reducer, initState, getField, isDirty, dirtyKeys, isSuggested, signatureCharge,
  toPayload, chargeCreation,
  CLES_DETAIL_CALCULEES, CLES_SANS_CHAMP,
  champsMisEnCause, clesAEnvoyer, clesEcartees, clesEnConflit, resteAEnvoyer, delaiAvantEnvoi,
  versionDe, conflitsAMontrer, etatEnregistrement,
} from './draftCore'
import { refusEtape, MESSAGE_FICHE_CHANGEE } from '../raisonsFroid'
import { STAGE_LABELS, CONVERSION_STAGE } from '../stages'
import annulerEtape, { retirerAnnulerEtape } from '../signesListe/annulerEtape'
import { getPrefetched, clearPrefetched } from './leadPrefetch'
import { relireConceptionLead } from './useConceptionLead'
import fieldLabels from './fieldLabels'
import { ecrireStockage, retirerStockage } from '../../../lib/stockageBestEffort.js'

// LW9/LW12 — Hook moteur d'état du Lead Workspace : branche les effets (PATCH
// réseau, debounce d'autosauvegarde, miroir sessionStorage, version lue et refus
// 409, leaveGuard) AU-DESSUS du réducteur pur `draftCore.js`. Tout l'état mutable
// vit dans le store keyé par `leadId` — la navigation J/K/◀▶ remplace l'état
// ENTIER atomiquement (LOAD_LEAD), donc aucun satellite ne fuit d'un lead à
// l'autre (bugs recon 05 tués par construction).

// Debounce d'autosauvegarde : ~1 PATCH par champ QUITTÉ, jamais par frappe
// (blueprint D2#9). L5F-237 : quitter un champ envoie tout de suite, sans attendre ce délai.
const AUTOSAVE_DEBOUNCE_MS = 1500
// L5F-280 — après un refus de version sans vrai conflit, l'envoi repart seul avec la nouvelle version : trois fois au plus.
const RENVOIS_VERSION_MAX = 3
const MESSAGE_PANNE = "Échec d'enregistrement — réessayez."
const MESSAGE_DROIT = "Non enregistré : vous n'avez pas le droit de modifier cette fiche."
const MESSAGE_NOM_REQUIS = 'Nom requis'
const CHAMPS_DE_SAISIE = 'input, textarea, select, [contenteditable="true"]'

// VX93 — dernière ville saisie (création).
const LAST_VILLE_KEY = 'vx93.lead.ville'
const readLastVille = () => {
  try { return localStorage.getItem(LAST_VILLE_KEY) || '' } catch { return '' }
}
export const rememberVille = (v) => {
  if (v && v.trim()) ecrireStockage('local', LAST_VILLE_KEY, v.trim())
}

// L5F-183 — dernier canal CHOISI à la création (même clé que la création express) : la fiche neuve le reprend, sinon le
// canal reste vide. Jamais « Visite » d'office.
const LAST_CANAL_KEY = 'l5f.lead.canal'
const readLastCanal = () => {
  try { return localStorage.getItem(LAST_CANAL_KEY) || '' } catch { return '' }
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
    if (parsed && parsed.note) return { ...parsed, draft: {} }
    return null
  } catch { return null }
}
function writeMirror(id, data) {
  ecrireStockage('session', MIRROR_PREFIX + id, JSON.stringify(data))
}
function clearMirror(id) {
  retirerStockage('session', MIRROR_PREFIX + id)
}
// Après un enregistrement : seules les valeurs ENVOYÉES quittent le miroir, une frappe plus récente y reste.
function retirerDuMiroir(id, envoye) {
  const miroir = readMirror(id)
  if (!miroir) return
  const reste = Object.entries(miroir.draft).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(envoye[k]))
  if (reste.length || miroir.note) writeMirror(id, { ...miroir, draft: Object.fromEntries(reste) })
  else clearMirror(id)
}

// MAJEUR2 — le suivi des échanges d'UN lead : numéros de la dernière lecture demandée, posée et échouée, nombre
// d'écritures parties, nombre encore en attente de réponse, fin de la dernière demandée, et l'écriture de champs EN FILE
// (une au plus, sans valeur : son corps est lu quand elle part).
function suiviDe(suivis, id) {
  if (!suivis.has(id)) suivis.set(id, { lecture: 0, posee: 0, echec: 0, ecritures: 0, enAttente: 0, fin: null, enFile: null })
  return suivis.get(id)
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
  // L5F-138 — `error` (enveloppe technique de `core/exceptions.py`) et `code` ne sont pas des champs.
  const entries = Object.entries(data).filter(([k]) => !CLES_SANS_CHAMP.includes(k))
  if (!entries.length) return null
  const [firstKey, firstVal] = entries[0]
  const msg = Array.isArray(firstVal) ? firstVal.find((v) => typeof v === 'string') : firstVal
  if (!msg || typeof msg !== 'string') return null
  const label = fieldLabels[firstKey]?.label || firstKey
  const reste = entries.length - 1
  const suffixe = reste > 0 ? ` (+ ${reste} autre${reste > 1 ? 's' : ''})` : ''
  return `Non enregistré — « ${label} » : ${msg}${suffixe}`
}

// L5F-139 — un nom vidé se dit « Nom requis », comme à la création, jamais « Ce champ ne peut être nul ».
const nomVide = (v) => !String(v ?? '').trim()
function direNomRequis(data, envoye) {
  if (!data || typeof data !== 'object' || !('nom' in data) || !('nom' in envoye) || !nomVide(envoye.nom)) return data
  return { ...data, nom: [MESSAGE_NOM_REQUIS] }
}

// Les seules erreurs PAR CHAMP d'une réponse (sans texte libre ni enveloppe technique).
function erreursParChamp(data) {
  return Object.fromEntries(Object.entries(data).filter(([k]) => k !== 'error' && k !== 'code'))
}

const estRefusVersion = (err) => err?.response?.status === 409 && err.response.data?.code === 'conflit_version'

// L5F-280 — la fiche actuelle d'un refus de version : `actuel` (fiche entière), complétée par `champs_changes` et la
// version du refus si `actuel` ne les porte pas.
function ficheDuRefus(data) {
  const nommes = Object.fromEntries((Array.isArray(data?.champs_changes) ? data.champs_changes : [])
    .filter((c) => c && typeof c.champ === 'string').map((c) => [c.champ, c.valeur_actuelle]))
  const fiche = { ...nommes, ...(data?.actuel || {}) }
  if (fiche.lock_version == null && data?.lock_version != null) fiche.lock_version = data.lock_version
  return fiche
}

// Les champs que le refus nomme comme changés depuis la version envoyée.
const champsNommes = (data) => (Array.isArray(data?.champs_changes) ? data.champs_changes : [])
  .map((c) => c?.champ).filter((c) => typeof c === 'string')

// `conflitsMontres` : l'écran affiche lui-même `conflits` (bandeau « fiche modifiée ailleurs ») ; sans cette option, le
// moteur annonce chaque nouveau conflit par un message, pour qu'il ne soit jamais muet.
export function useLeadDraft(lead, {
  mode = lead ? 'edit' : 'create', currentUserId = null, onSaved, onFieldErrors, onFieldsSaved, conflitsMontres = false,
} = {}) {
  const [state, afficher] = useState(() => {
    const effectiveLead = withPrefetched(lead, mode)
    const id = effectiveLead && effectiveLead.id != null ? effectiveLead.id : null
    const restoredDraft = (mode === 'edit' && id != null) ? readMirror(id) : null
    return initState({ lead: effectiveLead, mode, currentUserId, lastVille: readLastVille(), lastCanal: readLastCanal(), restoredDraft })
  })
  // MAJEUR2 — UN état par lead. `stateRef` est l'état de la fiche affichée, à jour dès l'action (l'écran suit au rendu) ;
  // `quitteesRef` garde celui des fiches quittées dont une écriture est encore attendue.
  const stateRef = useRef(state)
  const quitteesRef = useRef(new Map())
  const dispatch = useCallback((action) => {
    stateRef.current = reducer(stateRef.current, action)
    afficher(stateRef.current)
  }, [])
  const etatDe = useCallback((id) => (
    stateRef.current.leadId === id ? stateRef.current : quitteesRef.current.get(id)), [])
  // La réponse d'un lead va à l'état de CE lead, affiché ou quitté.
  const agir = useCallback((id, action) => {
    if (stateRef.current.leadId === id) dispatch(action)
    else if (quitteesRef.current.has(id)) quitteesRef.current.set(id, reducer(quitteesRef.current.get(id), action))
  }, [dispatch])

  // Refs pour des callbacks STABLES (jamais de closure périmée ni de timer de
  // debounce réarmé à chaque rendu du parent).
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
    leadRef.current = lead
    onSavedRef.current = onSaved
    onFieldErrorsRef.current = onFieldErrors
    onFieldsSavedRef.current = onFieldsSaved
    confirmRef.current = confirmerAbandon
  })
  const visiteRef = useRef(0)  // +1 à chaque fiche chargée : une demande de sortie ne vaut que pour SA visite

  // Filet navigateur (beforeunload) — même contrat que les 7 adoptants VX166.
  useDirtyGuard(isDirty(state))

  const setField = useCallback((key, value) => { dispatch({ type: 'SET_FIELD', key, value }) }, [dispatch])

  // MAJEUR2 — l'ordre des réponses est tenu PAR LEAD. Les écritures d'un lead se suivent (une à la fois) ; une lecture
  // n'est posée que si aucune écriture de CE lead n'est partie entre son départ et son retour. D'où : une réponse
  // ne vaut que pour son lead, et rien de plus ancien que l'état affiché n'est posé.
  // `tache` s'exécute quand son tour vient ; elle compte pour attendue jusqu'à ce que sa réponse soit posée.
  const suivisRef = useRef(new Map())
  const mettreEnFile = useCallback((id, tache) => {
    const suivi = suiviDe(suivisRef.current, id)
    const precedente = suivi.enAttente ? suivi.fin : null
    suivi.enAttente += 1
    const travail = (async () => {
      try {
        if (precedente) await precedente
        return await tache()
      } finally {
        suivi.enAttente -= 1
        if (!suivi.enAttente) quitteesRef.current.delete(id)   // le miroir garde ce qui n'est pas enregistré
      }
    })()
    suivi.fin = travail.then(() => {}, () => {})  // la fin seule : l'échec est traité par l'appelant
    return travail
  }, [])
  // Le PATCH lui-même, appelé seulement depuis une tâche de la file.
  // L5F-280 — la version détenue est lue ICI, au départ : la seconde écriture porte la version rendue par la première.
  // Une fiche sans `lock_version` s'enregistre comme avant (corps inchangé).
  // `sansVersion` : la sortie de « Signé ». Le serveur y écrit la fiche lui-même (devis dés-accepté) AVANT de revérifier
  // la version reçue : toute version envoyée est alors refusée (409), à chaque essai. Ce geste part donc sans version,
  // comme depuis la liste ; il est confirmé par une fenêtre et le serveur garde ses propres refus.
  const patcher = useCallback(async (id, corps, config, sansVersion = false) => {
    suiviDe(suivisRef.current, id).ecritures += 1
    const version = sansVersion ? null : versionDe(etatDe(id)?.server)
    const charge = version == null ? corps : { ...corps, lock_version: version }
    try {
      return (await (config ? crmApi.updateLead(id, charge, config) : crmApi.updateLead(id, charge))).data
    } finally {
      clearPrefetched(id)  // LW24 — la copie pré-chargée date d'avant l'écriture
    }
  }, [etatDe])
  // Rend la fiche posée, ou `null` quand cette lecture n'a plus d'objet : fiche quittée, ou lecture plus récente qui
  // prend le relais. Pas de boucle : chaque GET de plus suppose une écriture locale de plus, et seule la dernière
  // lecture demandée est rejouée. Un échec de la dernière lecture est dit à l'écran (`state.nonRelue`).
  const relire = useCallback(async (id, config) => {
    const suivi = suiviDe(suivisRef.current, id)
    const numero = ++suivi.lecture
    for (;;) {
      while (suivi.enAttente) await suivi.fin
      if (stateRef.current.leadId !== id) return null
      const { ecritures } = suivi
      if (numero !== suivi.lecture) return null  // une lecture plus récente est en route
      let res
      try {
        res = (await (config ? crmApi.getLead(id, config) : crmApi.getLead(id))).data
      } catch (err) {
        if (numero === suivi.lecture && stateRef.current.leadId === id) {
          suivi.echec = numero
          dispatch({ type: 'RELECTURE', id, echec: true })
        }
        throw err
      }
      if (stateRef.current.leadId !== id || numero < suivi.posee) return null
      if (ecritures !== suivi.ecritures) continue
      suivi.posee = numero
      dispatch({ type: 'SET_SERVER', res })
      dispatch({ type: 'RELECTURE', id, echec: suivi.echec > numero })
      return res
    }
  }, [dispatch])

  // ── L'écriture des champs d'un lead (blueprint D2#3 : PATCH partiel) ──────
  // R43-7 — champs du dernier refus (400/409) : le succès SUIVANT efface aussi leur alerte, même si le champ n'est plus
  // envoyé (valeur remise à celle du serveur) — sinon « … plage de 0 h » survivait à l'enregistrement réussi.
  const refusesRef = useRef([])
  // Au départ : le corps est ce que l'utilisateur veut MAINTENANT pour ce lead. Rend `true` si tout est enregistré.
  // `force` (« Réessayer ») reprend les champs mis de côté ; `geste` : un geste de l'utilisateur attend la réponse (son
  // échec se redit même pendant une panne déjà annoncée).
  const envoyerChamps = useCallback(async (id, { force = false, geste = false } = {}) => {
    const affichee = () => stateRef.current.leadId === id
    let renvois = 0
    let forcer = force
    for (;;) {
      const etat = etatDe(id)
      let keys = etat ? clesAEnvoyer(etat, { force: forcer }) : []
      // Rien à envoyer : tout est enregistré, sauf si un champ attend (mis de côté, ou en conflit).
      if (!keys.length) return !etat || !dirtyKeys(etat).length
      // Règle métier (critique Fable #6) : « perdu » sans motif ne part JAMAIS —
      // l'ancien formulaire bloquait la soumission ; en autosauvegarde on retient
      // la clé et on marque le champ motif jusqu'à ce qu'il soit rempli.
      if (keys.includes('perdu') && getField(etat, 'perdu')
          && !String(getField(etat, 'motif_perte') || '').trim()) {
        keys = keys.filter((k) => k !== 'perdu')
        if (affichee()) onFieldErrorsRef.current?.({ motif_perte: 'Motif requis pour marquer le lead perdu.' })
        if (!keys.length) return false
      }
      // L5F-139 — un nom vidé ne part pas : « Nom requis » sous le champ, les autres champs partent.
      if (keys.includes('nom') && nomVide(etat.draft.nom)) {
        const message = messageChampErreur({ nom: [MESSAGE_NOM_REQUIS] })
        forcer = false
        agir(id, { type: 'ECARTER', cles: ['nom'], error: message })
        if (affichee()) {
          toast.error(message)
          refusesRef.current = [...new Set([...refusesRef.current, 'nom'])]
          onFieldErrorsRef.current?.({ nom: [MESSAGE_NOM_REQUIS] })
        }
        continue
      }
      const signature = signatureCharge(etat)   // ALEA18 — charge telle que tentée
      if (!affichee() && etat.refused === signature) return false  // refusée depuis que la fiche est quittée : le miroir la garde
      const subset = {}
      for (const k of keys) subset[k] = etat.draft[k]
      agir(id, { type: 'FLUSH_START', keys })
      // L5F-140 — pendant une panne déjà dite, les essais automatiques se taisent (le toast global aussi).
      const enPanne = !!etat.panne && !geste
      try {
        const res = await patcher(id, toPayload(subset), enPanne ? { suppressErrorToast: true } : undefined)
        forcer = false
        agir(id, { type: 'FLUSH_SUCCESS', res })
        // ALEA18 — un enregistrement réussi EFFACE l'erreur périmée sous les
        // champs qu'il vient d'écrire (jamais celle d'un champ non envoyé).
        if (affichee()) {
          const attendent = clesEcartees(etatDe(id) ?? {})
          onFieldsSavedRef.current?.([...new Set([...keys, ...refusesRef.current])].filter((k) => !attendent.includes(k)))
          refusesRef.current = refusesRef.current.filter((k) => attendent.includes(k))
        }
        // Écho serveur pour NOTRE lead uniquement (une réponse d'un autre lead
        // est jetée par le réducteur, on ne touche alors ni le miroir ni onSaved).
        if (res && res.id === id) {
          retirerDuMiroir(id, subset)
          relireConceptionLead(id)  // R5A-N6 — une fiche enregistrée peut créer/périmer la conception : relue une fois
          // MAJEUR2 — le PATCH n'embarque pas les blocs calculés (gardés à l'écran) : relus sans bloquer ni toaster.
          if (CLES_DETAIL_CALCULEES.some((c) => etat.server && c in etat.server && !(c in res))) {
            relire(id, { suppressErrorToast: true })
              .catch(() => console.warn('useLeadDraft (flush) : relecture du détail impossible — valeurs gardées'))
          }
          onSavedRef.current?.(res)
        }
        // L5F-137, L5F-280 — un champ mis de côté ou en conflit attend encore : les autres sont enregistrés, pas lui.
        const apres = etatDe(id) ?? {}
        return !clesEcartees(apres).length && !clesEnConflit(apres).length
      } catch (err) {
        // L5F-280 — refus de VERSION : rien n'est écrit. La fiche actuelle est posée, chaque champ tapé est trié ; ce
        // qui n'est pas disputé repart aussitôt avec la nouvelle version (trois fois au plus), le reste est montré.
        if (estRefusVersion(err)) {
          agir(id, { type: 'CONFLIT_VERSION', actuel: ficheDuRefus(err.response.data), nommes: champsNommes(err.response.data) })
          onSavedRef.current?.(undefined, id)  // la fiche a changé ailleurs : le parent relit CE lead
          const apres = etatDe(id) ?? {}
          if (!clesAEnvoyer(apres, { force: forcer }).length) return !dirtyKeys(apres).length
          if (renvois < RENVOIS_VERSION_MAX) { renvois += 1; continue }
          agir(id, { type: 'FLUSH_ERROR', error: MESSAGE_FICHE_CHANGEE, refused: signatureCharge(apres) })
          if (affichee()) toast.error(MESSAGE_FICHE_CHANGEE)
          return false
        }
        // RÈGLE FONDATEUR 08/09/2026 — le message NOMME le champ fautif quand la
        // réponse 400 en porte un exploitable (messageChampErreur ci-dessus) ;
        // sinon on retombe sur le générique historique (detail, ou le message
        // fixe). `toast.error` fait connaître l'échec au moment où il survient
        // (appelé ici, jamais au rendu ; L5F-140 : une panne se dit une fois, les
        // essais automatiques qui suivent se taisent, un geste la redit) ; le même
        // texte alimente le chip d'état (SaveChip, LeadWorkspace.jsx) via
        // `state.saveError`.
        // ERR-ENF11-FUZZ-CRM — une règle que le schéma ne dit pas (heure de fin,
        // motif de perte, étape…) répond 409 avec les MÊMES erreurs par champ
        // qu'un 400 : même message nommé, même mise de côté.
        const statut = err?.response?.status
        const refuse400 = statut === 400 || statut === 409
        // L5F-141 — un refus de DROIT ne se retente jamais : une requête, un message qui parle du droit.
        const refusDroit = statut === 403
        const reponse = refuse400 ? direNomRequis(err.response.data, subset) : null
        const champErreur = messageChampErreur(reponse)
        const message = refusDroit ? MESSAGE_DROIT
          : champErreur ?? (refuse400 && err.response.data?.detail ? err.response.data.detail : (err?.response?.data?.detail ?? MESSAGE_PANNE))
        const refus = refuse400 || refusDroit
        // L5F-137 — les champs que le serveur met en cause attendent leur correction, les autres repartent aussitôt ;
        // s'il n'en désigne aucun, rien n'est isolable et toute la charge attend, comme avant.
        const enCause = refuse400 ? champsMisEnCause(reponse, keys) : []
        forcer = false
        agir(id, {
          type: 'FLUSH_ERROR', error: message,
          messages: Object.fromEntries(enCause.filter((k) => k in reponse)
            .map((k) => [k, messageChampErreur({ [k]: reponse[k] }) ?? message])),
          refused: refus && !enCause.length ? signature : null,
          ecartes: enCause,
          sansReponse: !refus,
          panneA: refus ? null : Date.now(),
        })
        onSavedRef.current?.(undefined, id)  // refusée ou sans réponse : le parent relit CE lead
        const apres = etatDe(id) ?? {}
        const suite = enCause.length > 0 && clesAEnvoyer(apres).length > 0
        // AERR166 — refus de A arrivé sur la fiche de B : rien sous B (l'état de A et sa copie locale gardent sa saisie).
        if (affichee()) {
          if (refus || !enPanne) toast.error(message)
          if (refuse400) refusesRef.current = [...new Set([...refusesRef.current, ...(enCause.length ? enCause : keys)])]
          // Erreurs PAR CHAMP d'un 400 DRF (critique Fable #6) : sans ce relais,
          // l'utilisateur ne savait jamais QUEL champ bloquait l'autosauvegarde.
          if (refuse400 && reponse) onFieldErrorsRef.current?.(erreursParChamp(reponse))
        }
        if (!suite) return false
      }
    }
  }, [agir, etatDe, patcher, relire])
  // Jamais plus d'UNE écriture de champs en file par lead : une demande de plus rejoint celle qui attend, puisqu'elle
  // enverra de toute façon la dernière valeur voulue.
  const enregistrer = useCallback((id, options = {}) => {
    const suivi = suiviDe(suivisRef.current, id)
    suivi.options = { force: !!(suivi.options?.force || options.force), geste: !!(suivi.options?.geste || options.geste) }
    if (suivi.enFile) return suivi.enFile
    let partie = false
    const envoi = mettreEnFile(id, () => {
      partie = true
      suivi.enFile = null
      const voulues = suivi.options
      suivi.options = null
      return envoyerChamps(id, voulues ?? {})
    })
    if (!partie) suivi.enFile = envoi
    return envoi
  }, [mettreEnFile, envoyerChamps])

  // ── flush : enregistrer la fiche affichée ────────────────────────────────
  // `force` : « Réessayer » (reprend les champs mis de côté). `geste` : demandé par l'utilisateur (sortie, bouton).
  // L5F-280 — plus de relecture avant la sortie : la version envoyée laisse le serveur juger.
  const flush = useCallback(async ({ force = false, geste = force } = {}) => {
    const { mode: modeFiche, leadId: id } = stateRef.current
    if (modeFiche !== 'edit' || !isDirty(stateRef.current)) return true   // création = pas d'autosave
    return enregistrer(id, { force, geste })
  }, [enregistrer])

  // « Réessayer » (bandeau d'erreur).
  const retry = useCallback(() => flush({ force: true }), [flush])
  const clearRestored = useCallback(() => dispatch({ type: 'CLEAR_RESTORED' }), [dispatch])

  // L5F-280 — les deux gestes du bandeau « fiche modifiée ailleurs », pour un champ (et son groupe).
  // « Garder la mienne » : la saisie repart avec la version détenue ; si le champ a encore changé, un nouveau conflit
  // s'affiche. Pour l'étape, le moteur rend `{ stage }` : l'écran rejoue son propre changement d'étape (confirmation
  // de recul comprise, calculée sur la NOUVELLE étape).
  const garderLaMienne = useCallback((champ) => {
    const conflit = stateRef.current.conflits?.[champ]
    if (!conflit) return null
    dispatch({ type: 'TRANCHER_CONFLIT', champ, garder: true })
    if (champ === 'stage') return { stage: conflit.voulue }
    flush({ geste: true })
    return null
  }, [dispatch, flush])
  // « Prendre la sienne » : la saisie est retirée et la fiche est RELUE. La valeur montrée est celle d'aujourd'hui, pas
  // celle du moment du refus : l'autre personne a pu la changer encore pendant que la fenêtre restait ouverte.
  const prendreLaSienne = useCallback((champ) => {
    if (!stateRef.current.conflits?.[champ]) return
    dispatch({ type: 'TRANCHER_CONFLIT', champ, garder: false })
    if (champ !== 'stage') onFieldsSavedRef.current?.([champ])
    relire(stateRef.current.leadId, { suppressErrorToast: true }).catch(() => {})
  }, [dispatch, relire])

  // ── leaveGuard : flush-puis-agir pour TOUTES les sorties (blueprint D2#5) ──
  const leaveGuard = useCallback(async (action) => {
    const st = stateRef.current
    if (st.mode === 'create') {
      // On ne crée pas un lead à moitié saisi en douce.
      if (await confirmLeaveIfDirty(isDirty(st))) { action?.(); return true }
      return false
    }
    if (!isDirty(st)) { action?.(); return true }
    // MAJEUR2 — la sortie demandée ici ne vaut que pour cette visite : fiche changée entre-temps, il n'y a plus ni action
    // à faire, ni question à poser, ni saisie à abandonner (celle de la fiche quittée est déjà en file).
    const visite = visiteRef.current
    const quittee = () => visiteRef.current !== visite
    const ok = await flush({ geste: true })
    if (quittee()) return false
    if (ok) { action?.(); return true }
    // L5F-280 — un champ a changé ici et ailleurs : on RESTE, le bandeau le montre ; une fois tranché, la sortie marche.
    if (conflitsAMontrer(stateRef.current).some((c) => c.champ !== 'stage')) return false
    // Le flush a échoué → l'utilisateur tranche : abandonner ou rester.
    const abandonner = await confirmRef.current({
      title: 'Abandonner les modifications ?',
      description: "L'enregistrement a échoué. Quitter en abandonnant les modifications non enregistrées ?",
      confirmLabel: 'Abandonner',
      cancelLabel: 'Rester',
      destructive: true,
    })
    if (!abandonner || quittee()) return false
    dispatch({ type: 'ABANDONNER' })             // AERR166 — rien ne repart au démontage
    clearMirror(st.leadId)
    action?.()
    return true
  }, [dispatch, flush])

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
  // L5F-280 — l'étape porte aussi la version. Refus de version : si l'étape n'a pas changé ailleurs (`attendue`), l'envoi
  // repart seul avec la nouvelle version ; sinon elle n'est JAMAIS forcée : l'erreur rendue porte `conflitEtape`.
  const ecrireEtape = useCallback((id, corps, attendue) => mettreEnFile(id, async () => {
    for (let renvois = 0; ; renvois += 1) {
      try {
        const res = await patcher(id, corps, undefined, attendue === CONVERSION_STAGE && corps.stage !== CONVERSION_STAGE)
        agir(id, { type: 'SET_SERVER', res })
        return res
      } catch (err) {
        if (!estRefusVersion(err)) throw err
        const actuel = ficheDuRefus(err.response.data)
        agir(id, { type: 'CONFLIT_VERSION', actuel, nommes: champsNommes(err.response.data) })
        if (actuel.stage !== attendue) {
          agir(id, { type: 'CONFLIT_ETAPE', actuelle: actuel.stage, voulue: corps.stage })
          err.conflitEtape = true
          throw err
        }
        if (renvois >= RENVOIS_VERSION_MAX) throw err
      }
    }
  }), [agir, mettreEnFile, patcher])
  const changeStage = useCallback(async (newStage, {
    confirmeRecul = false, parcRaison, refusSousChamp = false,
  } = {}) => {
    const st = stateRef.current
    const prev = getField(st, 'stage')
    if (st.mode !== 'edit' || prev === newStage) return
    retirerAnnulerEtape() // le déplacement d'avant ne s'annule plus dès que celui-ci part
    await flush({})
    try {
      const corps = { stage: newStage }
      if (confirmeRecul) corps.confirme_recul = true
      if (parcRaison) corps.parc_raison = parcRaison
      const res = await ecrireEtape(st.leadId, corps, prev)
      // Le lead MODIFIÉ voyage avec l'appel : la fiche ouverte a pu changer entre-temps (« lead suivant »).
      onSavedRef.current?.(res, st.leadId)
      // AERR119 (D-AERR-2) — avancée (touches 1-4 / menu) : « Annuler » comme le kanban
      // (marqueur `undo`, LB39), Froid compris (L5F-274) ; recul confirmé, sortie de Signé : sans.
      if (confirmeRecul || !prev || prev === CONVERSION_STAGE) return
      const nom = [st.server?.nom, st.server?.prenom].filter(Boolean).join(' ') // L5F-155 : nom puis prénom, comme la liste
      annulerEtape({
        de: prev, vers: newStage, description: nom || undefined,
        onUndo: async () => {
          try {
            const defait = await ecrireEtape(st.leadId, { stage: prev, undo: true }, newStage)
            onSavedRef.current?.(defait, st.leadId)
          } catch (echec) {
            // Étape changée ailleurs entre-temps : le bandeau le montre, rien n'est forcé.
            // Un refus du serveur se dit avec SES mots ; « vérifiez votre connexion » seulement sans réponse.
            if (!echec?.conflitEtape) {
              toast.error(echec?.response
                ? (refusEtape(echec.response.data) || 'Annulation refusée : l’étape a changé depuis.')
                : 'Annulation impossible — vérifiez votre connexion.')
            }
            onSavedRef.current?.(undefined, st.leadId)
          }
        },
      })
    } catch (err) {
      // LW42 — messages fidèles : un 400 avec `detail` (ex. lead perdu
      // verrouillé) affiche LE TEXTE SERVEUR, jamais le générique fixe
      // « Retour d'étape non autorisé » qui mentait sur la vraie raison.
      // Toute autre panne (réseau/serveur/400 sans detail) reste visible —
      // plus de clic muet en offline — via un toast générique distinct.
      const detail = refusEtape(err?.response?.data)
      onSavedRef.current?.(undefined, st.leadId)
      // Un refus ne laisse jamais à l'écran l'état que le serveur a défait (devis dit « envoyé » alors qu'il reste
      // accepté) : la fiche est relue. Sans réponse du serveur (réseau), rien à relire.
      if (err?.response) relire(st.leadId, { suppressErrorToast: true }).catch(() => {})
      // L5F-280 — l'étape a changé ailleurs : jamais forcée, montrée par `conflits` (annoncée par le moteur si l'écran
      // ne la montre pas).
      if (err?.conflitEtape) return refusSousChamp ? detail : undefined
      // L5F-308 — refus d'un passage au Froid : rendu au dialogue, sans toast.
      if (refusSousChamp && detail) return detail
      toast.error(detail || "Échec du changement d'étape — réessayez.")
    }
  }, [flush, ecrireEtape, relire])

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
      await relire(id)
    } catch { console.warn('useLeadDraft (loadFresh) : fiche non relue — le premier rendu reste affiché, avec un avertissement') }
  }, [relire])

  // Recharge la vérité serveur sans toucher au draft (après devis/facture/fusion).
  // `id` : le lead du geste ; si la fiche en montre un autre depuis, seul le parent relit celui du geste.
  const refreshServer = useCallback(async (id) => {
    const st = stateRef.current
    if (id != null && id !== st.leadId) { onSavedRef.current?.(undefined, id); return }
    if (st.mode !== 'edit' || st.leadId == null) return
    try {
      // ACAL1243 — relecture best-effort (souvent après un envoi RÉUSSI) : un délai
      // dépassé ne doit pas toaster « La connexion a expiré » pour une action qui a abouti.
      await relire(st.leadId, { suppressErrorToast: true })
    } catch { console.warn('useLeadDraft (refreshServer) : fiche non relue — avertissement affiché sur la fiche') }
    // Le geste a abouti même si la relecture échoue : la conception et la liste du parent sont relues quand même.
    relireConceptionLead(st.leadId)  // R5A-N6 — devis/facture/fusion : la conception rangée a pu changer
    onSavedRef.current?.(undefined, st.leadId)
  }, [relire])

  // LW12 — reset « créer un autre » : rebâtit les défauts VX93 frais (owner=moi,
  // dernière ville mémorisée) et vide le draft — customData inclus par
  // construction (server.custom_data redevient {}).
  const resetForCreate = useCallback(() => {
    dispatch({
      type: 'LOAD_LEAD',
      payload: { lead: null, mode: 'create', currentUserId, lastVille: readLastVille(), lastCanal: readLastCanal() },
    })
  }, [currentUserId, dispatch])

  // La charge de création ; le canal choisi (ou son absence) est retenu pour la prochaine fiche neuve (L5F-183).
  const createPayload = useCallback(() => {
    const charge = chargeCreation(stateRef.current)
    ecrireStockage('local', LAST_CANAL_KEY, charge.canal || '')
    return charge
  }, [])

  // ── LOAD_LEAD à chaque VRAI changement de lead/mode (navigation) ──────────
  useEffect(() => {
    const id = leadRef.current && leadRef.current.id != null ? leadRef.current.id : null
    const quittee = stateRef.current
    if (quittee.leadId === id && quittee.mode === mode) return
    visiteRef.current += 1
    // MAJEUR2 — une écriture de la fiche quittée est encore attendue : son état est gardé, elle y lira ses valeurs.
    if (quittee.mode === 'edit' && suivisRef.current.get(quittee.leadId)?.enAttente) {
      quitteesRef.current.set(quittee.leadId, quittee)
    }
    const reprise = mode === 'edit' ? quitteesRef.current.get(id) : null
    if (reprise) {
      quitteesRef.current.delete(id)
      dispatch({ type: 'REPRENDRE', etat: reprise })
      return
    }
    const restoredDraft = (mode === 'edit' && id != null) ? readMirror(id) : null
    // LW24 — navigation J/K vers un voisin déjà pré-chargé : premier rendu
    // instantané avec la donnée complète en cache (cf. withPrefetched
    // ci-dessus) au lieu de la seule ligne partielle de `leadsQueue`.
    const effectiveLead = withPrefetched(leadRef.current, mode)
    dispatch({
      type: 'LOAD_LEAD',
      payload: { lead: effectiveLead, mode, currentUserId, lastVille: readLastVille(), lastCanal: readLastCanal(), restoredDraft },
    })
    // On lit `leadRef.current` (jamais `lead` directement) pour ne recharger
    // qu'à un VRAI changement d'id/mode (un simple re-rendu du parent ne doit
    // pas clobberer les éditions en cours).
  }, [lead?.id, mode, currentUserId, dispatch])

  // ── Autosauvegarde débouncée (édition seulement) ─────────────────────────
  // `dirty` dérivé des seules tranches listées en deps — jamais `state` entier
  // (exhaustive-deps) : le timer de debounce ne doit se réarmer QUE quand le
  // draft bouge réellement, pas quand saveState/composer changent.
  const draftDirty = isDirty(state)
  // Un envoi automatique a quelque chose à emporter : ni champ en conflit, ni champ mis de côté, ni charge déjà
  // refusée telle quelle (ALEA18 : un seul PATCH, un seul toast par refus ; « Réessayer » reste possible).
  const aEnvoyer = resteAEnvoyer(state)
  // R5A-N5b — un brouillon RESTAURÉ de la session n'est envoyé qu'après un geste de l'utilisateur sur la fiche (saisie, ou
  // « OK » du chip) : l'ouvrir ne doit écrire aucune requête (le miroir le garde, le garde de sortie reste armé).
  const peutPartirSeul = (st) => st.mode === 'edit' && !st.inflight && resteAEnvoyer(st) && !(st.restored && !st.touched)
  useEffect(() => {
    if (state.mode !== 'edit') return undefined
    if (!aEnvoyer || state.inflight) return undefined
    if (state.restored && !state.touched) return undefined
    // L5F-140 — après une panne, les essais s'espacent (2, 5, 15, 30 puis 60 s) au lieu d'un essai toutes les 1,5 s.
    const delai = delaiAvantEnvoi({ panne: state.panne }, AUTOSAVE_DEBOUNCE_MS, Date.now())
    const t = setTimeout(() => { flush({}) }, delai)
    return () => clearTimeout(t)
  }, [state.mode, state.draft, aEnvoyer, state.inflight, state.panne, state.restored, state.touched, flush])

  // L5F-237 — quitter un champ de saisie envoie tout de suite, sans attendre le délai. L'écoute est posée sur le
  // document (le moteur n'a pas d'écran) ; `quitterChamp` fait la même chose pour un composant qui n'a pas de champ
  // natif. Pendant une panne, c'est le minuteur espacé qui renvoie, pas chaque sortie de champ.
  const quitterChamp = useCallback(() => {
    const st = stateRef.current
    if (!peutPartirSeul(st) || st.panne) return
    flush({})
  }, [flush])
  useEffect(() => {
    if (state.mode !== 'edit') return undefined
    const surSortie = (e) => {
      if (!e.target?.matches?.(CHAMPS_DE_SAISIE)) return
      // Après le rendu : un champ qui n'écrit sa valeur qu'à la sortie l'a posée avant l'envoi.
      setTimeout(quitterChamp, 0)
    }
    document.addEventListener('focusout', surSortie)
    return () => document.removeEventListener('focusout', surSortie)
  }, [state.mode, quitterChamp])

  // L5F-141 — le réseau revient : l'envoi repart tout de suite, une fois, sans attendre le palier.
  useEffect(() => {
    if (state.mode !== 'edit') return undefined
    const surRetour = () => {
      const st = stateRef.current
      if (st.panne && peutPartirSeul(st)) flush({})
    }
    window.addEventListener('online', surRetour)
    return () => window.removeEventListener('online', surRetour)
  }, [state.mode, flush])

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
  }, [state.draft, state.inflight, dispatch])

  // ── AERR108 — démontage / changement de lead : le brouillon part ───────────
  // Une frappe de < 1,5 s suivie d'un démontage (raccourci, clic de menu,
  // `?new=1`) n'envoyait jamais son PATCH : seul le miroir sessionStorage la
  // gardait. `stateRef` porte encore l'état de l'ANCIEN lead à ce moment.
  const flushRef = useRef(flush)
  useEffect(() => { flushRef.current = flush })
  useEffect(() => () => {
    const st = stateRef.current
    // ALEA18, R5A-N5b — charge refusée, champ en conflit ou brouillon restauré sans geste : rien ne part, le miroir le garde.
    if (st.mode !== 'edit' || !resteAEnvoyer(st) || (st.restored && !st.touched)) return
    flushRef.current({})
  }, [lead?.id, mode])

  // L5F-280 — un conflit ne reste jamais muet : chaque NOUVEAU champ disputé est annoncé une fois, sauf si l'écran
  // montre lui-même `conflits` (option `conflitsMontres`).
  const annoncesRef = useRef({ id: null, champs: [] })
  const champsDisputes = conflitsAMontrer(state).map((c) => c.champ).sort().join(',')
  useEffect(() => {
    const champs = champsDisputes ? champsDisputes.split(',') : []
    const connus = annoncesRef.current.id === state.leadId ? annoncesRef.current.champs : []
    annoncesRef.current = { id: state.leadId, champs }
    if (!conflitsMontres && champs.some((c) => !connus.includes(c))) toast.error(MESSAGE_FICHE_CHANGEE)
  }, [champsDisputes, state.leadId, conflitsMontres])

  // ── Miroir sessionStorage (défense anti-perte) ───────────────────────────
  const version = versionDe(state.server)
  useEffect(() => {
    if (state.mode !== 'edit' || state.leadId == null) return
    if (draftDirty || state.composer.note) {
      // L5F-280 — la copie garde aussi la base de chaque champ tapé, ce qui est parti sans réponse et la version lue :
      // fiche fermée puis rouverte (ou hors ligne), le tri se refait contre la lecture d'ouverture.
      const copie = { draft: state.draft, note: state.composer.note }
      if (Object.keys(state.base).length) copie.base = state.base
      if (Object.keys(state.envoye).length) copie.envoye = state.envoye
      if (version != null) copie.version = version
      writeMirror(state.leadId, copie)
    } else {
      clearMirror(state.leadId)
    }
  }, [state.mode, state.leadId, state.draft, state.base, state.envoye, version, draftDirty, state.composer.note])

  return {
    state,
    dispatch,
    // Sélecteurs pratiques (les sections lisent `field`/`suggested`).
    field: (k) => getField(state, k),
    setField,
    suggested: (k) => isSuggested(state, k),
    dirty: isDirty(state),
    saveState: state.saveState,
    // L5F-236 — l'état à DIRE dans le bandeau : 'modifie' dès la frappe, 'enregistrement', 'enregistre', 'erreur',
    // 'conflit', 'repos' (cf. etatEnregistrement).
    etatEnregistrement: etatEnregistrement(state),
    // L5F-280 — champs changés ici ET ailleurs : [{ champ, valeurServeur, valeurSaisie, groupe }].
    conflits: conflitsAMontrer(state),
    // Actions
    flush,
    retry,
    quitterChamp,
    garderLaMienne,
    prendreLaSienne,
    clearRestored,
    leaveGuard,
    changeStage,
    refreshServer,
    loadFresh,
    resetForCreate,
    createPayload,
  }
}

export default useLeadDraft
