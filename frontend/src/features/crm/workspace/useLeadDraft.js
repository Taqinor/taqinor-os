import { useState, useRef, useEffect, useLayoutEffect, useCallback } from 'react'
import crmApi from '../../../api/crmApi'
import { toast } from '../../../ui'
import { useConfirmDialog } from '../../../ui/confirm'
import { useDirtyGuard, confirmLeaveIfDirty } from '../../../ui/useDirtyGuard'
import {
  reducer, initState, getField, isDirty, dirtyKeys, isSuggested, signatureCharge,
  toPayload, chargeCreation,
  CLES_DETAIL_CALCULEES,
  champsMisEnCause, clesRetenues, erreursRetenues, chargeDejaRefusee, groupeInchange, CLES_SANS_CHAMP, delaiAvantEnvoi,
  clesAEnvoyer, aVerifier, brouillonAGarder, doutesAGarder, fusionnerServeur,
} from './draftCore'
import { refusEtape } from '../raisonsFroid'
import { STAGE_LABELS, CONVERSION_STAGE } from '../stages'
import { toastWithUndo } from '../../../lib/toast'
import { getPrefetched, LOGOUT_EVENT } from './leadPrefetch'
import {
  echangeDe, viderEchanges, retenir, plusAncienne, occupe, finSuivante, enVolAilleurs, fenetres, oublierLesFermees, reponsePerdue, ecrire,
} from './echangesLead'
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
// Ouverture d'une fiche dont un envoi attend encore sa réponse : au-delà, elle s'affiche avec l'avertissement « non relue ».
const PATIENCE_OUVERTURE_MS = 1000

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
// `horsSession` le remplace, le temps de la page, quand le navigateur refuse d'écrire (navigation privée, quota plein).
const MIRROR_PREFIX = 'taqinor.lead.draft.'
const horsSession = new Map()
function readMirror(id) {
  if (horsSession.has(id)) return horsSession.get(id)
  try {
    const raw = window.sessionStorage.getItem(MIRROR_PREFIX + id)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (parsed && parsed.draft && Object.keys(parsed.draft).length) return parsed
    return null
  } catch { return null }
}
function writeMirror(id, data) {
  if (ecrireStockage('session', MIRROR_PREFIX + id, JSON.stringify(data))) horsSession.delete(id)
  else horsSession.set(id, data)
}
function clearMirror(id) {
  horsSession.delete(id)
  retirerStockage('session', MIRROR_PREFIX + id)
}
// Après un enregistrement : seules les valeurs ENVOYÉES quittent le miroir, une frappe plus récente y reste.
function retirerDuMiroir(id, envoye) {
  const miroir = readMirror(id)
  if (!miroir) return
  const reste = Object.entries(miroir.draft).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(envoye[k]))
  if (reste.length) writeMirror(id, { ...miroir, draft: Object.fromEntries(reste) })
  else clearMirror(id)
}

// `taqinor.lead.doute.<id>` : les envois restés sans réponse (`state.doutes`), à côté du brouillon. En mémoire, seuls les envois
// vraiment perdus ; en session, aussi ceux en route, dont la réponse n'arriverait plus si la page était rechargée.
const PREFIXE_DOUTE = 'taqinor.lead.doute.'
const doutesConnus = new Map()
function lireDoutes(id) {
  if (doutesConnus.has(id)) return doutesConnus.get(id)
  try { return JSON.parse(window.sessionStorage.getItem(PREFIXE_DOUTE + id)) || {} } catch { return {} }
}
// Ce qu'une fiche garde d'elle-même en session : sa saisie à enregistrer (avec la note du composer), et ses doutes.
function garder(etat) {
  const { leadId: id } = etat
  if (etat.mode !== 'edit' || id == null) return
  const brouillon = brouillonAGarder(etat)
  if (Object.keys(brouillon).length || etat.composer.note) writeMirror(id, { draft: brouillon, note: etat.composer.note })
  else clearMirror(id)
  doutesConnus.set(id, doutesAGarder(etat))
  const doutes = doutesAGarder(etat, true)
  if (Object.keys(doutes).length) ecrireStockage('session', PREFIXE_DOUTE + id, JSON.stringify(doutes))
  else retirerStockage('session', PREFIXE_DOUTE + id)
}

// MAJEUR2 — ce qu'UNE fenêtre suit pour un lead : numéros de la dernière lecture demandée, posée et échouée (`tue` : échouée
// sans le dire, une plus récente étant en route), nombre de ses écritures en attente de réponse, l'écriture de champs EN FILE
// (une au plus, sans valeur : son corps est lu quand elle part), et si un geste a demandé l'envoi (son échec se dit).
function suiviDe(suivis, id) {
  if (!suivis.has(id)) suivis.set(id, { lecture: 0, posee: 0, echec: 0, tue: 0, enAttente: 0, enFile: null, geste: false })
  return suivis.get(id)
}

/** oublierEchanges — plus aucune écriture attendue (tests, et déconnexion : la session suivante n'attend pas celles d'avant). */
export function oublierEchanges() { viderEchanges(); dernieresOuvertures.clear(); horsSession.clear(); doutesConnus.clear() }
// Déconnexion : les doutes gardés en session sont ceux de la personne qui part ; la suivante ne renvoie rien à sa place.
function oublierDoutesGardes() {
  try {
    const session = window.sessionStorage
    const cles = Array.from({ length: session.length }, (_, i) => session.key(i)).filter((cle) => cle?.startsWith(PREFIXE_DOUTE))
    cles.forEach((cle) => session.removeItem(cle))
  } catch { /* stockage refusé : rien n'y a été gardé */ }
}
if (typeof window !== 'undefined') window.addEventListener(LOGOUT_EVENT, () => { oublierEchanges(); oublierDoutesGardes() })

// Par lead, la dernière fenêtre (le `suivisRef.current` de son hook) à l'avoir ouvert. Un envoi encore en file quand la fiche
// est rouverte ailleurs garde les valeurs d'AVANT : il ne porte alors que ce que le brouillon en session demande toujours.
const dernieresOuvertures = new Map()

// LW24 — voisin déjà pré-chargé en idle (cf. leadPrefetch.js) : premier rendu
// INSTANTANÉ avec la donnée COMPLÈTE en cache, superposée à la ligne partielle
// reçue (le cache gagne sur les clés qu'il connaît). Le GET frais repart
// TOUJOURS en arrière-plan et remplace via SET_SERVER — ce cache n'est jamais
// la source de vérité.
// L5F-142 — fiches que la page pleine vient de lire en entier : `loadFresh` ne les redemande pas à l'ouverture, et la
// copie pré-chargée (plus ancienne) ne les recouvre pas. L'objet lui-même est marqué : une ligne de liste ne l'est jamais.
// Une fiche lue garde son `depart`, pris AVANT la requête : une écriture du lead en route à ce moment, ou partie depuis,
// peut manquer à la copie. Elle est alors relue, et complétée d'ici là par la fiche que cette écriture a rendue.
const fichesLues = new WeakMap()
/** departLecture — à appeler juste avant de lire la fiche `id`, puis à donner à `marquerFicheLue` avec la réponse. */
export function departLecture(id) {
  const echange = echangeDe(id)
  return { echange, ecritures: occupe(echange) ? null : echange.ecritures, rendue: echange.rendue }
}
export function marquerFicheLue(fiche, depart) {
  if (fiche && typeof fiche === 'object') fichesLues.set(fiche, depart)
  return fiche
}
function lueApresLesEcritures(fiche) {
  const depart = fiche && fichesLues.get(fiche)
  if (!depart) return false
  const echange = echangeDe(fiche.id)
  return depart.echange === echange && !occupe(echange) && depart.ecritures === echange.ecritures
}
// La fiche lue par la page, avec ce qu'une écriture terminée PENDANT cette lecture a rendu (elle peut l'avoir manquée).
function completerFicheLue(fiche) {
  const depart = fichesLues.get(fiche)
  const { rendue } = echangeDe(fiche.id)
  return depart?.echange === echangeDe(fiche.id) && depart.rendue !== rendue && !plusAncienne(rendue, fiche)
    ? fusionnerServeur(fiche, rendue) : fiche
}

// Une ligne de liste plus ancienne que la dernière fiche rendue par le serveur est complétée par celle-ci : la valeur dont une
// saisie se distingue est la dernière CONFIRMÉE, pas celle de la ligne.
function withPrefetched(lead, mode) {
  const id = lead && lead.id != null ? lead.id : null
  if (mode !== 'edit' || id == null) return lead
  if (fichesLues.has(lead)) return completerFicheLue(lead)
  const cached = getPrefetched(id)
  const connue = cached ? { ...lead, ...cached } : lead
  const { rendue } = echangeDe(id)
  return rendue && plusAncienne(connue, rendue) ? { ...connue, ...fusionnerServeur(connue, rendue) } : connue
}

// RÈGLE FONDATEUR 08/09/2026 — « all the errors should point at the field
// creating this error and even say what is exactly the error ». Un 400 DRF
// ({ champ: ['message'] }) est traduit en un message qui NOMME le champ
// fautif (fieldLabels.js) au lieu du générique « Non enregistré — Réessayer »
// (incident du 08/09 : equip_clim_kw refusait « plus de 3 chiffres avant la
// virgule » sans jamais dire lequel champ). `null` si la réponse ne porte
// aucun champ exploitable (detail/non_field_errors seuls, ou pas un 400) —
// l'appelant retombe alors sur le message générique historique.
// L5F-138 — `error` est l'enveloppe technique ajoutée par `core/exceptions.py` à côté des champs : jamais comptée.
function messageChampErreur(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null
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

// L5F-139 — un nom vidé se dit « Nom requis », comme à la création, et non « Ce champ ne peut être nul » : la réponse
// du serveur est retraduite ici, avant le message, l'alerte sous le champ et les champs mis de côté.
function direNomRequis(data, envoi) {
  if (!data?.nom || !('nom' in envoi) || String(envoi.nom ?? '').trim()) return data
  return { ...data, nom: ['Nom requis'] }
}

// L5F-137 — le refus d'un envoi, champ par champ : la valeur du serveur, et la phrase à montrer si ce champ reste seul fautif.
function erreursParChamp(data, envoyes) {
  return Object.fromEntries(Object.keys(data).filter((k) => champsMisEnCause({ [k]: data[k] }, envoyes).length)
    .map((k) => [k, { brut: data[k], texte: messageChampErreur({ [k]: data[k] }) }]))
}
const alertesRetenues = (etat) => Object.fromEntries(
  Object.entries(erreursRetenues(etat)).map(([k, { brut }]) => [k, brut]))

// L5F-141 — un refus de droit ne se retente pas : le message dit que c'est une question de droit, avec la raison servie.
function messageDroit(data) {
  const raison = typeof data?.detail === 'string' && data.detail.trim()
  return `Non enregistré, droit insuffisant : ${raison || 'vous ne pouvez pas modifier cette fiche.'}`
}

export function useLeadDraft(lead, { mode = lead ? 'edit' : 'create', currentUserId = null, onSaved, onFieldErrors, onFieldsSaved } = {}) {
  const [state, afficher] = useState(() => {
    const effectiveLead = withPrefetched(lead, mode)
    const id = effectiveLead && effectiveLead.id != null ? effectiveLead.id : null
    const restoredDraft = (mode === 'edit' && id != null) ? readMirror(id) : null
    return initState({
      lead: effectiveLead, mode, currentUserId, lastVille: readLastVille(), restoredDraft,
      ailleurs: enVolAilleurs(id), doutes: mode === 'edit' && id != null ? lireDoutes(id) : {}, verifiee: lueApresLesEcritures(lead),
    })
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
  // Fraîcheur VX243c : `date_modification` connu à l'ouverture (ou après notre
  // dernière écriture réussie).
  // Fraîcheur keyée par LEAD (critique Fable #3-bis) : {id, at} — une réponse
  // tardive du lead A ne peut plus écraser la baseline de fraîcheur du lead B.
  const openedAtRef = useRef({ id: state.leadId, at: state.server?.date_modification })
  const setOpenedAt = (id, at) => {
    if (openedAtRef.current.id === id && at) openedAtRef.current = { id, at }
  }
  const visiteRef = useRef(0)  // +1 à chaque fiche chargée : une demande de sortie ne vaut que pour SA visite

  // Filet navigateur (beforeunload) — même contrat que les 7 adoptants VX166.
  useDirtyGuard(isDirty(state))


  // MAJEUR2 — l'ordre des réponses est tenu PAR LEAD. Les écritures d'un lead se suivent (une à la fois) ; une lecture
  // n'est posée que si aucune écriture de CE lead n'est partie entre son départ et son retour. D'où : une réponse
  // ne vaut que pour son lead, et rien de plus ancien que l'état affiché n'est posé.
  // `tache` s'exécute quand son tour vient ; elle compte pour attendue jusqu'à ce que sa réponse soit posée.
  const suivisRef = useRef(new Map())
  const setField = useCallback((key, value) => dispatch({ type: 'SET_FIELD', key, value }), [dispatch])
  const mettreEnFile = useCallback((id, tache) => {
    const suivi = suiviDe(suivisRef.current, id)
    const echange = echangeDe(id)
    const precedente = echange.enAttente ? echange.fin : null
    suivi.enAttente += 1
    echange.enAttente += 1
    const travail = (async () => {
      try {
        if (precedente) await precedente
        return await tache()
      } finally {
        suivi.enAttente -= 1
        echange.enAttente -= 1
        if (!suivi.enAttente) quitteesRef.current.delete(id)   // le miroir garde ce qui n'est pas enregistré
        oublierLesFermees()
      }
    })()
    echange.fin = travail.then(() => {}, () => {})  // la fin seule : l'échec est traité par l'appelant
    return travail
  }, [])
  // Le PATCH lui-même, appelé seulement depuis une tâche de la file. `valeurs` : ce qu'il écrit, tel que saisi.
  const patcher = useCallback((id, corps, valeurs = corps, config = undefined) => ecrire(id, suivisRef.current, valeurs, async () => (
    (await (config ? crmApi.updateLead(id, corps, config) : crmApi.updateLead(id, corps))).data
  )), [])
  // Une écriture de cette fiche partie d'une autre fenêtre (la même fiche, fermée avant la réponse) compte ici aussi.
  // En LAYOUT : aucune réponse ne peut arriver entre l'affichage de la fiche et cet abonnement.
  const monteeRef = useRef(true)
  const fenetreRef = useRef(null)
  useLayoutEffect(() => {
    const recevoir = (id, auteur, action) => {
      const moi = suivisRef.current
      if (auteur === moi) return
      const enVol = enVolAilleurs(id, moi)
      agir(id, action.type === 'AILLEURS' ? { ...action, valeurs: enVol } : { ...action, reste: enVol, encore: echangeDe(id).enVol.size > 0 })
      if (action.res) setOpenedAt(id, action.res.date_modification)
      const st = stateRef.current
      if (monteeRef.current || st.leadId !== id || dernieresOuvertures.get(id) !== moi) return
      garder(st)
      // Fermée pendant une écriture du store : l'origine remise attendait sa réponse, aucun minuteur ne la reprendra.
      if (auteur === null && action.type === 'AILLEURS_FINI' && st.touched && !chargeDejaRefusee(st)
        && (clesAEnvoyer(st).length || aVerifier(st).length)) enregistrerRef.current(id)
    }
    const finie = () => !monteeRef.current && !occupe(echangeDe(stateRef.current.leadId))
      && ![...suivisRef.current.values()].some((suivi) => suivi.enAttente)
    const { leadId, ailleurs } = stateRef.current
    const enVol = enVolAilleurs(leadId, suivisRef.current)
    if (enVol || ailleurs) agir(leadId, { type: 'AILLEURS', valeurs: enVol })
    fenetres.delete(fenetreRef.current)
    fenetreRef.current = { recevoir, finie }
    fenetres.add(fenetreRef.current)
  }, [agir])
  useEffect(() => { monteeRef.current = true; return () => { monteeRef.current = false } }, [])
  // Rend la fiche posée, ou `null` quand cette lecture n'a plus d'objet : fiche quittée, ou lecture plus récente qui
  // prend le relais. Pas de boucle : chaque GET de plus suppose une écriture locale de plus, et seule la dernière
  // lecture demandée est rejouée. Un échec de la dernière lecture est dit à l'écran (`state.nonRelue`).
  // `discrete` : relecture qui tranche un doute ; son échec ne lève pas d'erreur, le doute reste.
  const relire = useCallback(async (id, config, { discrete = false } = {}) => {
    const suivi = suiviDe(suivisRef.current, id)
    const echange = echangeDe(id)
    const numero = ++suivi.lecture
    for (;;) {
      while (occupe(echange)) await finSuivante(echange)
      if (stateRef.current.leadId !== id) return null
      const { ecritures } = echange
      if (numero !== suivi.lecture) return null  // une lecture plus récente est en route
      let res
      try {
        res = (await (config ? crmApi.getLead(id, config) : crmApi.getLead(id))).data
      } catch (err) {
        const derniere = numero === suivi.lecture
        const ici = stateRef.current.leadId === id
        const dire = (lecture) => { suivi.echec = lecture; suivi.tue = 0; dispatch({ type: 'RELECTURE', id, echec: true }) }
        if (discrete) {
          if (derniere) suivi.lecture -= 1
          // Son échec se dit quand même si un champ attendait cette lecture pour être tranché (l'écran montre une valeur que
          // le serveur n'a peut-être pas), ou si une lecture plus ancienne a échoué pendant celle-ci sans pouvoir le dire.
          if (derniere && ici && (suivi.tue === suivi.lecture || aVerifier(stateRef.current).length)) dire(suivi.lecture)
          return null
        }
        if (ici && derniere) dire(numero)
        else if (ici) suivi.tue = numero
        throw err
      }
      if (stateRef.current.leadId !== id || numero < suivi.posee || !monteeRef.current) return null   // fermée : `finir` s'en charge
      if (ecritures !== echange.ecritures) continue
      suivi.posee = numero
      suivi.tue = 0
      retenir(echange, id, res)
      dispatch({ type: 'SET_SERVER', res })
      dispatch({ type: 'RELECTURE', id, echec: suivi.echec > numero })
      if (res) setOpenedAt(res.id, res.date_modification)
      return res
    }
  }, [dispatch])

  // ── L'écriture des champs d'un lead (blueprint D2#3 : PATCH partiel) ──────
  // R43-7 — champs du dernier refus (400/409) : le succès SUIVANT efface aussi leur alerte, même si le champ n'est plus
  // envoyé (valeur remise à celle du serveur) — sinon « … plage de 0 h » survivait à l'enregistrement réussi.
  const refusesRef = useRef([])
  // UN envoi. Au départ : le corps est ce que l'utilisateur veut MAINTENANT pour ce lead. Rend `true` si tout est enregistré,
  // ou, après un refus qui désigne des champs, la liste des autres champs de CET envoi à faire repartir (`suite`).
  const envoyerUneFois = useCallback(async (id, suite = null) => {
    const affichee = () => stateRef.current.leadId === id
    const etat = etatDe(id)
    let keys = etat ? clesAEnvoyer(etat) : []
    if (suite) keys = keys.filter((k) => suite.includes(k))
    if (!keys.length) return !suite
    if (dernieresOuvertures.get(id) !== suivisRef.current) {
      const sales = dirtyKeys(etat)   // la session ne garde qu'elles ; les autres n'ont pas pu y être changées
      const voulu = { ...Object.fromEntries(Object.entries(etat.draft).filter(([k]) => !sales.includes(k))), ...readMirror(id)?.draft }
      keys = keys.filter((k) => groupeInchange(k, etat.draft, voulu))
      if (!keys.length) return false   // enregistré, retapé ou abandonné depuis la réouverture
    }
    // Règle métier (critique Fable #6) : « perdu » sans motif ne part JAMAIS —
    // l'ancien formulaire bloquait la soumission ; en autosauvegarde on retient
    // la clé et on marque le champ motif jusqu'à ce qu'il soit rempli.
    const motifManquant = keys.includes('perdu') && getField(etat, 'perdu')
      && !String(getField(etat, 'motif_perte') || '').trim()
    if (motifManquant) {
      keys = keys.filter((k) => k !== 'perdu')
      if (affichee()) {
        onFieldErrorsRef.current?.({ ...alertesRetenues(etat), motif_perte: 'Motif requis pour marquer le lead perdu.' })
      }
      if (!keys.length) return false
    }
    // L5F-137 — les champs mis de côté n'accompagnent jamais les autres (ils les feraient refuser). Seuls, ils ne repartent
    // que sur un geste (« Réessayer », sortie, étape).
    const retenues = clesRetenues(etat)
    const libres = keys.filter((k) => !retenues.includes(k))
    if (libres.length) keys = libres
    else if (motifManquant) return false
    // ALEA18 — charge telle que tentée. Une suite partie sans une saisie plus récente ne dit rien de celle-ci : pas de signature.
    const signature = suite && dirtyKeys(etat).some((k) => !keys.includes(k) && !retenues.includes(k)) ? null : signatureCharge(etat)
    const subset = {}
    for (const k of keys) subset[k] = etat.draft[k]
    agir(id, { type: 'FLUSH_START', keys })
    const suivi = suiviDe(suivisRef.current, id)
    // L5F-140 — un essai automatique pendant la panne se tait aussi côté intercepteur global (`api/axios.js`) ; un refus
    // reçu par cet essai est dit plus bas.
    const muet = Boolean(etat.panne) && !suivi.geste
    try {
      const res = await patcher(id, toPayload(subset), subset, muet ? { suppressErrorToast: true } : undefined)
      agir(id, { type: 'FLUSH_SUCCESS', res, encore: echangeDe(id).enVol.size > 0 })
      suivi.geste = false
      // ALEA18 — un enregistrement réussi EFFACE l'erreur périmée sous les
      // champs qu'il vient d'écrire (jamais celle d'un champ non envoyé).
      if (affichee()) {
        const encore = clesRetenues(etatDe(id))
        onFieldsSavedRef.current?.([...new Set([...keys, ...refusesRef.current])].filter((k) => !encore.includes(k)))
        refusesRef.current = encore
      }
      // Écho serveur pour NOTRE lead uniquement (une réponse d'un autre lead
      // est jetée par le réducteur, on ne touche alors ni le miroir ni onSaved).
      if (res && res.id === id) {
        setOpenedAt(id, res.date_modification)
        retirerDuMiroir(id, subset)
        relireConceptionLead(id)  // R5A-N6 — une fiche enregistrée peut créer/périmer la conception : relue une fois
        // MAJEUR2 — le PATCH n'embarque pas les blocs calculés (gardés à l'écran) : relus sans bloquer ni toaster.
        if (CLES_DETAIL_CALCULEES.some((c) => etat.server && c in etat.server && !(c in res))) {
          relire(id, { suppressErrorToast: true })
            .catch(() => console.warn('useLeadDraft (flush) : relecture du détail impossible — valeurs gardées'))
        }
        onSavedRef.current?.(res)
      }
      const reste = etatDe(id) ?? {}
      return !(suite ? isDirty(reste) : clesRetenues(reste).length)
    } catch (err) {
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
      // qu'un 400 : même message nommé, même signature « refusée » (sinon
      // l'autosauvegarde réémettrait en boucle le même corps).
      const refuse400 = err?.response?.status === 400 || err?.response?.status === 409
      const refuseDroit = err?.response?.status === 403
      const refuse = refuse400 || refuseDroit   // la même charge ne repart pas toute seule
      const reponse = refuse400 ? direNomRequis(err.response.data, subset) : null
      const champErreur = messageChampErreur(reponse)
      const message = refuseDroit ? messageDroit(err.response.data) : champErreur ?? (err?.response?.data?.detail ?? "Échec d'enregistrement — réessayez.")
      const aDire = refuse || !etat.panne || suivi.geste
      suivi.geste = false
      // L5F-137 — les champs que le serveur met en cause attendent leur correction ; s'il n'en désigne aucun, rien n'est
      // isolable et toute la charge attend, comme avant.
      const enCause = refuse400 ? champsMisEnCause(reponse, keys) : []
      agir(id, {
        type: 'FLUSH_ERROR', error: message, refused: refuse ? signature : null,
        panneA: refuse ? null : Date.now(), perdue: reponsePerdue(err),
        ecartes: enCause.length ? { cles: enCause, erreurs: erreursParChamp(reponse, keys) } : null,
      })
      const apres = etatDe(id) ?? {}
      // Repartent aussitôt les seuls champs non mis en cause et intacts depuis le départ : une frappe suit l'attente habituelle.
      const aSuivre = enCause.length > 0
        && keys.filter((k) => !enCause.includes(k) && groupeInchange(k, etat.draft, apres.draft))
      // AERR166 — refus de A arrivé sur la fiche de B : rien sous les champs de B (l'état de A et sa copie locale gardent sa
      // saisie). L'intercepteur global l'a dit, sauf sur un essai muet : un refus est alors dit ici, avec le nom de A.
      if (!affichee()) {
        if (muet && refuse) toast.error(`${etat.server?.nom || 'Lead'} : ${message}`)
        return aSuivre
      }
      if (!isDirty(apres)) return aSuivre   // remise à l'origine pendant l'envoi : plus rien à enregistrer
      if (aDire) toast.error(message)
      if (refuse) refusesRef.current = [...new Set([...(enCause.length ? enCause : keys), ...clesRetenues(apres)])]
      // Erreurs PAR CHAMP d'un 400 DRF (critique Fable #6) : sans ce relais,
      // l'utilisateur ne savait jamais QUEL champ bloquait l'autosauvegarde.
      if (refuse400 && reponse) {
        onFieldErrorsRef.current?.(retenues.length && enCause.length
          ? { ...alertesRetenues(apres), ...reponse } : reponse)
      }
      return aSuivre
    }
  }, [agir, etatDe, patcher, relire])
  // L5F-137 — après un refus, les champs non mis en cause repartent AUSSITÔT, dans le même tour de file (la fiche peut être
  // quittée entre-temps). Chaque refus retire au moins un champ de la liste : la suite s'arrête.
  const envoyerChamps = useCallback(async (id) => {
    const etat = etatDe(id)
    if (stateRef.current.leadId !== id && etat && chargeDejaRefusee(etat)) return false  // refusée depuis que la fiche est quittée : le miroir la garde
    const envoyer = async (cles) => {
      let issue = await envoyerUneFois(id, cles)
      while (Array.isArray(issue)) issue = issue.length > 0 && await envoyerUneFois(id, issue)
      return issue
    }
    const issue = await envoyer(null)
    // Fiche fermée ou quittée : plus aucun minuteur ne reprendra ce qui reste. Une relecture tranche les doutes, l'origine qu'ils
    // rendent repart une fois, et la session garde le reste. Rouverte ailleurs, c'est à l'autre fenêtre de le faire.
    if ((monteeRef.current && stateRef.current.leadId === id) || dernieresOuvertures.get(id) !== suivisRef.current) return issue
    const reste = () => etatDe(id) ?? {}
    const avant = issue === false ? dirtyKeys(reste()) : []
    if (aVerifier(reste()).length) {
      const echange = echangeDe(id)
      const { ecritures } = echange
      try {
        const res = (await crmApi.getLead(id, { suppressErrorToast: true })).data
        if (ecritures === echange.ecritures) agir(id, { type: 'SET_SERVER', res })
      } catch { console.warn('useLeadDraft (fermeture) : relecture impossible — le doute reste gardé en session') }
    }
    const rendues = clesAEnvoyer(reste()).filter((k) => !avant.includes(k) && !clesRetenues(reste()).includes(k))
    if (dernieresOuvertures.get(id) !== suivisRef.current) return issue
    if (rendues.length) await envoyer(rendues)
    if (dernieresOuvertures.get(id) === suivisRef.current && etatDe(id)) garder(etatDe(id))
    return issue
  }, [agir, envoyerUneFois, etatDe])
  // Jamais plus d'UNE écriture de champs en file par lead : une demande de plus rejoint celle qui attend, puisqu'elle
  // enverra de toute façon la dernière valeur voulue.
  const enregistrer = useCallback((id) => {
    const suivi = suiviDe(suivisRef.current, id)
    if (suivi.enFile) return suivi.enFile
    let partie = false
    const envoi = mettreEnFile(id, () => {
      partie = true
      suivi.enFile = null
      return envoyerChamps(id)
    })
    if (!partie) suivi.enFile = envoi
    return envoi
  }, [mettreEnFile, envoyerChamps])

  // ── flush : enregistrer la fiche affichée ────────────────────────────────
  // `auto` : envoi du minuteur, sans geste de l'utilisateur.
  const flush = useCallback(async ({ force = false, checkStale = false, auto = false } = {}) => {
    const { mode: modeFiche, leadId: id } = stateRef.current
    if (modeFiche !== 'edit' || !isDirty(stateRef.current)) return true   // création = pas d'autosave
    // Garde stale (VX243c) — uniquement sur les flushs manuels / de sortie
    // (jamais un GET par frappe débouncée). Un échec de vérif ne bloque JAMAIS.
    if (checkStale && !force && id != null) {
      const echange = echangeDe(id)
      while (echange.enAttente) await echange.fin     // nos propres écritures changent `date_modification`
      if (!isDirty(etatDe(id) ?? {})) return true
      const { ecritures } = echange
      const enRoute = echange.enVol.size > 0
      try {
        const latest = (await crmApi.getLead(id)).data
        const latestAt = latest && latest.date_modification
        // Une écriture de cette fiche partie entre-temps : la date lue ne dit plus rien d'un autre utilisateur.
        // De même si une écriture du store n'a toujours pas répondu.
        if (!enRoute && ecritures === echange.ecritures && latestAt && openedAtRef.current.id === id
            && openedAtRef.current.at && latestAt !== openedAtRef.current.at) {
          agir(id, {
            type: 'SET_STALE',
            theirs: (latest && (latest.updated_by_nom || latest.archived_by_nom)) || null,
            at: latestAt,
          })
          return false
        }
      } catch { console.warn('useLeadDraft (setOpenedAt) : best-effort : ne jamais bloquer une sauvegarde légitime') }
    }
    if (!auto) suiviDe(suivisRef.current, id).geste = true
    return enregistrer(id)
  }, [agir, etatDe, enregistrer])

  // « Réessayer » (bandeau d'erreur) et « Enregistrer quand même » (bandeau stale).
  const retry = useCallback(() => {
    dispatch({ type: 'OUBLIER_ECARTES' })   // L5F-137 — un geste : le champ mis de côté est retenté avec le reste
    return flush({ force: true })
  }, [dispatch, flush])
  const saveAnyway = useCallback(() => { dispatch({ type: 'CLEAR_STALE' }); return flush({ force: true }) }, [dispatch, flush])
  const dismissStale = useCallback(() => dispatch({ type: 'CLEAR_STALE' }), [dispatch])
  const clearRestored = useCallback(() => dispatch({ type: 'CLEAR_RESTORED' }), [dispatch])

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
    // MAJEUR2 — la sortie demandée ici ne vaut que pour cette visite : fiche changée entre-temps, il n'y a plus ni action
    // à faire, ni question à poser, ni saisie à abandonner (celle de la fiche quittée est déjà en file).
    const visite = visiteRef.current
    const quittee = () => visiteRef.current !== visite
    const ok = await flush({ checkStale: true })
    if (quittee()) return false
    if (ok || !isDirty(stateRef.current)) { action?.(); return true }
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
    if (!abandonner || quittee()) return false
    dispatch({ type: 'ABANDONNER' })             // AERR166 — rien ne repart au démontage
    garder(stateRef.current)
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
  const ecrireEtape = useCallback((id, corps) => {
    const travail = mettreEnFile(id, async () => {
      const res = await patcher(id, corps)
      agir(id, { type: 'SET_SERVER', res, encore: echangeDe(id).enVol.size > 0 })
      if (res) setOpenedAt(res.id, res.date_modification)
    })
    // Réponse perdue : l'étape a peut-être été écrite, la relecture dira laquelle afficher.
    travail.catch((err) => { if (reponsePerdue(err)) relire(id, { suppressErrorToast: true }, { discrete: true }) })
    return travail
  }, [agir, mettreEnFile, patcher, relire])
  const changeStage = useCallback(async (newStage, { confirmeRecul = false, parcRaison } = {}) => {
    const st = stateRef.current
    const prev = getField(st, 'stage')
    if (st.mode !== 'edit' || prev === newStage) return
    await flush({})
    try {
      const corps = { stage: newStage }
      if (confirmeRecul) corps.confirme_recul = true
      if (parcRaison) corps.parc_raison = parcRaison
      await ecrireEtape(st.leadId, corps)
      onSavedRef.current?.()
      // AERR119 (D-AERR-2) — avancée (touches 1-4 / menu) : « Annuler » comme le kanban
      // (marqueur `undo`, LB39) ; recul confirmé, Froid avec raison, sortie de Signé : sans.
      if (confirmeRecul || parcRaison || !prev || prev === CONVERSION_STAGE) return
      const nom = [st.server?.prenom, st.server?.nom].filter(Boolean).join(' ')
      toastWithUndo({
        message: `Lead « ${nom} » → ${STAGE_LABELS[newStage] ?? newStage}`,
        onUndo: async () => {
          try {
            await ecrireEtape(st.leadId, { stage: prev, undo: true })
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
  }, [flush, ecrireEtape])

  // LW25/LW24 — GET complet systématique à l'ouverture (skeleton pendant le
  // vol côté LeadWorkspace) ET rejoué en arrière-plan à chaque navigation
  // J/K, MÊME sur un voisin déjà rendu depuis le cache LW24 (le cache n'est
  // qu'un premier rendu, jamais la source de vérité). Distinct de
  // `refreshServer` : ne notifie PAS `onSaved` (ouvrir/naviguer une fiche
  // n'est pas un enregistrement — `onSaved` sert au parent à rafraîchir SA
  // liste après une vraie mutation, pas à chaque simple consultation).
  // Rend la main (la fiche s'affiche) dès qu'elle est relue. Un envoi sans réponse ne la masque pas au-delà de la patience :
  // elle est alors dite non relue, complétée par une lecture provisoire, et la vraie relecture suit la réponse.
  const loadFresh = useCallback(async (id) => {
    if (id == null) return
    const fiche = leadRef.current
    const suivi = suiviDe(suivisRef.current, id)
    // L5F-142 — déjà lue en entier par la page, et ni relue ni écrite depuis le DÉPART de cette lecture (par cette fenêtre
    // ou par la même fiche fermée juste avant) : pas de deuxième GET. Rien n'est consommé (l'effet d'ouverture peut se rejouer).
    if (fiche?.id === id && fichesLues.has(fiche) && !suivi.lecture && lueApresLesEcritures(fiche)) return
    const echange = echangeDe(id)
    const enAttente = occupe(echange)
    let relue = false
    const relecture = relire(id)
      .catch(() => console.warn('useLeadDraft (loadFresh) : fiche non relue — le premier rendu reste affiché, avec un avertissement'))
      .then(() => { relue = true })
    if (!enAttente) { await relecture; return }
    let minuteur
    await Promise.race([relecture, new Promise((fin) => { minuteur = setTimeout(fin, PATIENCE_OUVERTURE_MS) })])
    clearTimeout(minuteur)
    if (relue || stateRef.current.leadId !== id) return
    if (!occupe(echange)) { await relecture; return }   // la réponse est là, la relecture est partie
    dispatch({ type: 'RELECTURE', id, echec: true })
    const { ecritures } = echange
    crmApi.getLead(id, { suppressErrorToast: true }).then(({ data }) => {
      // Une écriture partie ou une réponse arrivée depuis : cette lecture est plus ancienne que l'écran.
      if (occupe(echange) && ecritures === echange.ecritures) dispatch({ type: 'SET_SERVER', res: data, provisoire: true })
    }).catch(() => console.warn('useLeadDraft (loadFresh) : lecture provisoire impossible — la fiche reste dite non relue'))
  }, [dispatch, relire])

  // Recharge la vérité serveur sans toucher au draft (après devis/facture/fusion).
  const refreshServer = useCallback(async () => {
    const st = stateRef.current
    if (st.mode !== 'edit' || st.leadId == null) return
    try {
      // ACAL1243 — relecture best-effort (souvent après un envoi RÉUSSI) : un délai
      // dépassé ne doit pas toaster « La connexion a expiré » pour une action qui a abouti.
      await relire(st.leadId, { suppressErrorToast: true })
    } catch { console.warn('useLeadDraft (refreshServer) : fiche non relue — avertissement affiché sur la fiche') }
    // Le geste a abouti même si la relecture échoue : la conception et la liste du parent sont relues quand même.
    relireConceptionLead(st.leadId)  // R5A-N6 — devis/facture/fusion : la conception rangée a pu changer
    onSavedRef.current?.()
  }, [relire])

  // Écriture ponctuelle générique (ex. StageControl/point-write d'un autre lane).
  const patchServer = useCallback((res) => {
    if (res?.id != null) echangeDe(res.id).ecritures += 1
    dispatch({ type: 'SET_SERVER', res })
  }, [dispatch])

  // LW12 — reset « créer un autre » : rebâtit les défauts VX93 frais (owner=moi,
  // dernière ville mémorisée) et vide le draft — customData inclus par
  // construction (server.custom_data redevient {}).
  const resetForCreate = useCallback(() => {
    dispatch({
      type: 'LOAD_LEAD',
      payload: { lead: null, mode: 'create', currentUserId, lastVille: readLastVille() },
    })
  }, [currentUserId, dispatch])

  const createPayload = useCallback(() => chargeCreation(stateRef.current), [])

  // ── LOAD_LEAD à chaque VRAI changement de lead/mode (navigation) ──────────
  useEffect(() => {
    const id = leadRef.current && leadRef.current.id != null ? leadRef.current.id : null
    const quittee = stateRef.current
    if (mode === 'edit' && id != null) dernieresOuvertures.set(id, suivisRef.current)
    if (quittee.leadId === id && quittee.mode === mode) return
    visiteRef.current += 1
    // MAJEUR2 — une écriture de la fiche quittée est encore attendue : son état est gardé, elle y lira ses valeurs.
    if (quittee.mode === 'edit' && suivisRef.current.get(quittee.leadId)?.enAttente) {
      quitteesRef.current.set(quittee.leadId, quittee)
    }
    const reprise = mode === 'edit' ? quitteesRef.current.get(id) : null
    if (reprise) {
      quitteesRef.current.delete(id)
      openedAtRef.current = { id, at: reprise.server.date_modification }
      dispatch({ type: 'REPRENDRE', etat: reprise })
      return
    }
    const restoredDraft = (mode === 'edit' && id != null) ? readMirror(id) : null
    // LW24 — navigation J/K vers un voisin déjà pré-chargé : premier rendu
    // instantané avec la donnée complète en cache (cf. withPrefetched
    // ci-dessus) au lieu de la seule ligne partielle de `leadsQueue`.
    const effectiveLead = withPrefetched(leadRef.current, mode)
    openedAtRef.current = { id: effectiveLead && effectiveLead.id, at: effectiveLead && effectiveLead.date_modification }
    dispatch({
      type: 'LOAD_LEAD',
      payload: {
        lead: effectiveLead, mode, currentUserId, lastVille: readLastVille(), restoredDraft,
        ailleurs: enVolAilleurs(id, suivisRef.current), doutes: mode === 'edit' && id != null ? lireDoutes(id) : {},
        verifiee: lueApresLesEcritures(leadRef.current),
      },
    })
    // On lit `leadRef.current` (jamais `lead` directement) pour ne recharger
    // qu'à un VRAI changement d'id/mode (un simple re-rendu du parent ne doit
    // pas clobberer les éditions en cours — cf. commentaire liveLead LeadForm).
  }, [lead?.id, mode, currentUserId, dispatch])

  // ── Autosauvegarde débouncée (édition seulement) ─────────────────────────
  // `dirty` dérivé des seules tranches listées en deps — jamais `state` entier
  // (exhaustive-deps) : le timer de debounce ne doit se réarmer QUE quand le
  // draft bouge réellement, pas quand saveState/stale/composer changent.
  const draftDirty = isDirty(state)
  // ALEA18 — charge déjà refusée en 400 et brouillon inchangé (scalaire dérivé :
  // seul ce booléen entre dans les deps de l'effet).
  const chargeRefusee = chargeDejaRefusee(state)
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
    const attente = delaiAvantEnvoi({ panne: state.panne }, AUTOSAVE_DEBOUNCE_MS, Date.now())
    const t = setTimeout(() => { flush({ auto: true }) }, attente)
    return () => clearTimeout(t)
  }, [state.mode, state.draft, draftDirty, state.inflight, chargeRefusee, state.restored, state.touched, state.panne, flush])

  // L5F-141 — le réseau revient : l'essai en attente part tout de suite, par le même minuteur (donc les mêmes gardes).
  const enPanne = Boolean(state.panne)
  useEffect(() => {
    if (!enPanne) return undefined
    const repartir = () => dispatch({ type: 'RESEAU_REVENU' })
    window.addEventListener('online', repartir)
    return () => window.removeEventListener('online', repartir)
  }, [enPanne, dispatch])

  // Valeur d'origine remise après un envoi sans réponse : la fiche est relue UNE fois, sans rien envoyer ; c'est ce que le serveur
  // porte qui tranche (`accueillir`). Relecture ratée : le doute attend l'ouverture suivante ou le retour du réseau. Des doutes
  // retrouvés à l'ouverture attendent la relecture d'ouverture.
  const doutesATrancher = state.mode === 'edit' ? aVerifier(state).join() : ''
  const ficheOuverteRef = useRef(undefined)
  useEffect(() => {
    const id = state.leadId
    const aLOuverture = ficheOuverteRef.current !== id
    ficheOuverteRef.current = id
    if (!doutesATrancher) return undefined
    const trancher = () => { relire(id, { suppressErrorToast: true }, { discrete: true }) }
    const t = aLOuverture ? null : setTimeout(trancher, AUTOSAVE_DEBOUNCE_MS)
    window.addEventListener('online', trancher)
    return () => { clearTimeout(t); window.removeEventListener('online', trancher) }
  }, [state.leadId, doutesATrancher, relire])

  // R44-4 — plage refusée (8 → 8) puis heure remise à la valeur enregistrée (22) : aucun PATCH ne part (rien de sale),
  // donc aucun succès n'effaçait l'alerte « plage de 0 h ». L'alerte d'un champ refusé tombe dès
  // qu'il n'est plus sale ; le chip, quand plus aucun ne l'est (L5F-137 : sinon il ne parle que de ceux qui restent).
  useEffect(() => {
    const st = stateRef.current
    if (st.mode !== 'edit' || st.inflight || !refusesRef.current.length) return
    const sales = dirtyKeys(st)
    const resolus = refusesRef.current.filter((k) => !sales.includes(k))
    if (!resolus.length) return
    onFieldsSavedRef.current?.(resolus)
    refusesRef.current = refusesRef.current.filter((k) => sales.includes(k))
    if (!refusesRef.current.length || clesRetenues(st).length) dispatch({ type: 'REFUS_RESOLU' })
  }, [state.draft, state.inflight, dispatch])

  // ── AERR108 — démontage / changement de lead : le brouillon part ───────────
  // Une frappe de < 1,5 s suivie d'un démontage (raccourci, clic de menu,
  // `?new=1`) n'envoyait jamais son PATCH : seul le miroir sessionStorage la
  // gardait. `stateRef` porte encore l'état de l'ANCIEN lead à ce moment.
  const flushRef = useRef(flush)
  const enregistrerRef = useRef(enregistrer)
  useEffect(() => { flushRef.current = flush; enregistrerRef.current = enregistrer })
  useEffect(() => () => {
    const st = stateRef.current
    if (st.mode !== 'edit' || !(isDirty(st) || aVerifier(st).length)) return
    if (chargeDejaRefusee(st)) return  // ALEA18
    if (!st.touched && (st.restored || !isDirty(st))) return  // R5A-N5b — brouillon restauré, aucun geste : rien ne part, le miroir le garde
    if (isDirty(st)) flushRef.current({})
    else enregistrerRef.current(st.leadId)
  }, [lead?.id, mode])
  useEffect(() => () => oublierLesFermees(), [])

  // ── Miroir sessionStorage (défense anti-perte) ───────────────────────────
  useEffect(() => { garder(state) }, [state])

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
