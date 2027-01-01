import { useCallback, useEffect, useRef, useState } from 'react'
import { useDispatch } from 'react-redux'
import { useNavigate } from 'react-router-dom'
import crmApi from '../../../api/crmApi'
import ventesApi from '../../../api/ventesApi'
import { toastPromise, useConfirmDialog } from '../../../ui/confirm'
import { toastWithUndo } from '../../../lib/toast'
import { archiveLead, restoreLead } from '../store/crmSlice'
import { useSaisieCourte } from '../useSaisieCourte'
import { devisIntent } from './devisTabLogique'

// L5F-200 — les actions de la fiche (devis, conception, cadence, archivage) et
// l'état des satellites qu'elles ouvrent, sortis de `LeadWorkspace`.
export default function useActionsFiche({
  draft, state, mode, leadId, leadArchived, leadNom, variant, initialDevis,
  refreshHistorique, changeStageConfirme, onClose, onSaved,
}) {
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const { setField, leaveGuard } = draft

  // ── Satellites (dialogues) ────────────────────────────────────────────────
  const [devisPanel, setDevisPanel] = useState(null)
  const [panelDevisId, setPanelDevisId] = useState(null)
  // EZ5 — puissance cible (kWc) portée par l'intention « Devis automatique »
  // quand le commercial en a tapé une. Vit à côté du mode (et non DANS lui)
  // pour que `devisPanel` reste la chaîne que tout le reste compare.
  const [devisKwc, setDevisKwc] = useState(null)
  // D-ACAL-154 — la taille visée TAPÉE dans l'onglet Devis (seul endroit qui la
  // modifie : DevisTab) est portée ici pour que les TROIS entrées « Devis
  // automatique » (bouton de l'onglet, rail, palette) la lisent. Rattachée à un
  // lead : valeur d'un autre lead = vide (jamais de fuite d'une fiche à l'autre).
  const [kwcSaisie, setKwcSaisie] = useState({ leadId: null, valeur: '' })
  const kwcCible = kwcSaisie.leadId === leadId ? kwcSaisie.valeur : ''
  const onKwcCibleChange = useCallback(
    (valeur) => setKwcSaisie({ leadId, valeur }), [leadId])
  // Une cible refusée (« 1.234,5 ») retient le devis des trois entrées : le
  // refus est porté ici, l'onglet Devis n'étant pas toujours monté.
  const [kwcRefusSaisi, setKwcRefusSaisi] = useState({ leadId: null, refus: null })
  const kwcRefus = kwcRefusSaisi.leadId === leadId ? kwcRefusSaisi.refus : null
  const onKwcRefusChange = useCallback(
    (refus) => setKwcRefusSaisi({ leadId, refus }), [leadId])
  const cibleRefusee = kwcRefus?.pour === kwcCible
    && state.server?.type_installation !== 'agricole'
  // ALEA55 — format du PDF demandé sur la carte d'un devis EXISTANT ('onepage' |
  // null = premium) : un format, jamais un second devis.
  const [panelPdf, setPanelPdf] = useState(null)
  const [signeOpen, setSigneOpen] = useState(false)
  const [planOpen, setPlanOpen] = useState(false)
  const [convertOpen, setConvertOpen] = useState(false)
  // LANE Q-C — dialogue « Envoyer un questionnaire » (bouton du rail identité).
  const [questionnaireOpen, setQuestionnaireOpen] = useState(false)
  const [archiveBusy, setArchiveBusy] = useState(false)
  // F4 — bumpé par les raccourcis « ⋯ » du rail identité (onAction
  // 'relance-cadence'/'relance-arreter' ci-dessous) : transmis à
  // SectionPipeline via refData, combiné à son compteur local `friseReload`
  // (ses propres boutons Relancer/Arrêter), pour que CadenceFrise recharge
  // AUSSI après un geste pris hors de SectionPipeline.
  const [relanceVersion, setRelanceVersion] = useState(0)
  // R8-N1 — UN seul point pour « un geste a bougé la cadence / la prochaine touche » : relit la
  // fiche, recharge la frise ET relit l'historique (le serveur y écrit la ligne ; rien n'est
  // inventé à l'écran). `refreshHistorique` ne part qu'une fois par geste (une lecture en vol).
  const apresGesteRelance = useCallback(() => {
    const relu = draft.refreshServer(leadId)
    setRelanceVersion((n) => n + 1)
    refreshHistorique()
    return relu
  }, [draft, leadId, refreshHistorique])
  // MAJEUR2 — en pleine page la fiche reste ouverte après « Signé » : elle se relit (puis `onSaved`) ; en fenêtre
  // elle est déjà fermée, seule la liste est prévenue.
  const apresSigne = useCallback(
    () => (variant === 'page' ? apresGesteRelance() : onSaved?.(undefined, leadId)), [variant, apresGesteRelance, onSaved, leadId])
  // PV22 — « Concevoir la toiture (3D) » : la liste des brouillons à départager
  // (plusieurs candidats) et le message SERVEUR quand le dimensionnement
  // automatique est refusé. `null` = aucun dialogue ouvert.
  const [choixDesign, setChoixDesign] = useState(null)
  const [designBloque, setDesignBloque] = useState(null)

  // Ouverture directe sur un mode devis (⚡ d'une carte / liste).
  const devisIntentRan = useRef(false)
  useEffect(() => {
    if (mode === 'edit' && initialDevis && !devisIntentRan.current) {
      devisIntentRan.current = true
      setDevisPanel(initialDevis)
    }
  }, [mode, initialDevis])

  // AERR117 — saisie courte maison (plus de `window.prompt`).
  const { demanderSaisie, dialogueSaisie } = useSaisieCourte()

  // Archivage : passe TOUJOURS par leaveGuard (flush d'abord) — l'archivage ne
  // peut plus structurellement jeter des éditions non sauvées (tue P1#3).
  // INCIDENT 02/10/2026 — un lead réel, vivant, a été archivé
  // sans que la commerciale s'en rende compte : aucune question, la fenêtre se
  // refermait, et le lead quittait pipeline, agenda et relances. Désormais
  // ARCHIVER est TOUJOURS demandé en nommant le lead (menu « ⋯ » comme ⌘K —
  // plus aucun raccourci à une touche), puis un toast « Annuler » laisse 10 s
  // pour revenir en arrière. La RESTAURATION ne cache rien : pas de question.
  const { confirm: confirmer } = useConfirmDialog()
  const doArchive = useCallback(async () => {
    if (!leadId) return
    if (!leadArchived) {
      const ok = await confirmer({
        title: `Archiver « ${leadNom || 'ce lead'} » ?`,
        description: 'Le lead quitte le pipeline, l’agenda et les relances. '
          + 'Il reste retrouvable avec le filtre « Archivés » de la liste des '
          + 'leads, d’où il se restaure.',
        confirmLabel: 'Archiver',
        cancelLabel: 'Annuler',
        destructive: true,
      })
      if (!ok) return
    }
    leaveGuard(async () => {
      setArchiveBusy(true)
      try {
        if (leadArchived) await dispatch(restoreLead(leadId)).unwrap()
        else {
          await dispatch(archiveLead(leadId)).unwrap()
          toastWithUndo({
            message: `« ${leadNom || 'Lead'} » archivé.`,
            description: 'Retrouvable avec le filtre « Archivés » de la liste des leads.',
            duration: 10000,
            onUndo: () => {
              dispatch(restoreLead(leadId)).unwrap().then(() => onSaved?.(undefined, leadId)).catch(() => {})
            },
          })
        }
        onSaved?.(undefined, leadId)
        onClose?.()
      } catch { console.warn('LeadWorkspace (relay) : silencieux') } finally { setArchiveBusy(false) }
    })
  }, [leadId, leadArchived, leadNom, confirmer, leaveGuard, dispatch, onSaved, onClose])

  /* PV22 — « Concevoir la toiture (3D) » NE MÈNE PLUS À UN ÉCRAN VIDE.
     La conception 3D travaille désormais SUR un devis (PV20/PV21) : le geste
     résout donc d'abord quel devis calepiner.

     * exactement 1 devis concevable → on l'ouvre, sans rien demander ;
     * plusieurs                     → on les montre et le commercial choisit
                                       (on ne devine JAMAIS lequel est le bon) ;
     * aucun                         → le Copilote en dimensionne un depuis la
                                       fiche (jamais un brouillon vide) ; s'il
                                       refuse (422), son message FR est affiché
                                       tel quel et la seule sortie est le
                                       générateur complet.

     QJR636 — « concevable » est décidé par le SERVEUR (`?concevable=1`, la
     table de modifiabilité : brouillon + envoyé, hors agricole et
     multi-villa) ; aucun filtre de statut ici. */
  const ouvrirConceptionToiture = useCallback(async () => {
    if (!leadId) return
    setChoixDesign(null)
    setDesignBloque(null)

    let concevables = []
    try {
      const res = await ventesApi.getDevis({ lead: leadId, concevable: 1 })
      const rows = Array.isArray(res?.data) ? res.data : (res?.data?.results ?? [])
      concevables = rows.filter(Boolean)
    } catch { concevables = [] }

    if (concevables.length === 1) {
      navigate(`/ventes/devis/${concevables[0].id}/design`)
      return
    }
    if (concevables.length > 1) {
      setChoixDesign(concevables)
      return
    }

    try {
      // ACAL1325 — la création peut durer ~50 s : l'écran dit seul le résultat,
      // jamais le toast global « La connexion a expiré » (comme autoQuote.js).
      const res = await ventesApi.creerDevisAuto({ lead: leadId }, { suppressErrorToast: true })
      const nouveau = res?.data?.id
      if (nouveau) {
        navigate(`/ventes/devis/${nouveau}/design`)
        return
      }
      setDesignBloque('Devis créé sans identifiant — ouvrez-le depuis la liste des devis.')
    } catch (err) {
      if (err?.code === 'ECONNABORTED') {
        // Délai dépassé : le serveur a pu finir la création (même début de message qu'autoQuote.js).
        setDesignBloque('Le devis a peut-être été créé : vérifiez la liste des devis avant de réessayer.')
        return
      }
      setDesignBloque(
        err?.response?.data?.detail
        || "Impossible de créer un devis pour ce lead — ouvrez le générateur.")
    }
  }, [leadId, navigate])

  // Contrat d'action des rails (IdentityRail/ContextRail — autres lanes) :
  // toutes les sorties/points de mutation passent par ici.
  const onAction = useCallback((type, payload) => {
    switch (type) {
      case 'archive': return doArchive()
      case 'convert': return setConvertOpen(true)
      case 'plan': return setPlanOpen(true)
      case 'signe': return setSigneOpen(true)
      // LANE Q-C — « Envoyer un questionnaire » (IdentityRail, menu « Plus
      // d'actions »).
      case 'questionnaire': return setQuestionnaireOpen(true)
      // PV22 — le geste résout le devis à calepiner avant de naviguer.
      // ACAL904 — l'IdentityRail n'émet plus cette action (son entrée « ⋯ »
      // est remplacée par le bouton « Dessiner le toit ») : la branche reste
      // servie à qui l'émet encore (LeadWorkspace.toiture3d.test.jsx).
      case 'toiture-3d':
        return leaveGuard(() => { ouvrirConceptionToiture() })
      // EZ5 — le payload reste la CHAÎNE de mode historique ('auto', 'remise',
      // 'onepage', 'premium', 'edit' — IdentityRail, palette, DevisTab sans
      // cible) ; il accepte EN PLUS un objet { mode, targetKwc } quand une
      // puissance cible a été saisie. Aucun appelant existant ne change.
      // DEV-202611-0061 (13/11/2026) — « Batterie souhaitée » changée puis
      // « devis automatique » 1 s après : le devis partait AVANT l'autosauvegarde
      // (debounce 1,5 s) et le serveur lisait l'ancien choix. Le panneau devis
      // s'ouvre désormais APRÈS le flush de la fiche (leaveGuard, comme
      // « toiture-3d »).
      case 'open-devis': {
        // D-ACAL-154 — un mode nu (rail, palette) reprend la taille tapée, par le
        // MÊME analyseur que le bouton de l'onglet (devisIntent) ; un objet vient
        // déjà de l'onglet, avec sa cible.
        const brut = (payload && typeof payload === 'object') ? payload : devisIntent(payload, kwcCible)
        const intent = (brut && typeof brut === 'object') ? brut : { mode: brut }
        // « edit » ouvre le générateur, qui a son propre champ kWc.
        if (cibleRefusee && intent.mode !== 'edit') {
          return window.dispatchEvent(new CustomEvent('lw:show-kwc-cible'))
        }
        return leaveGuard(() => {
          setDevisKwc(intent.targetKwc || null)
          setDevisPanel(intent.mode || 'auto')
        })
      }
      // ALEA55 — `payload` = id du devis, ou { id, pdf: 'onepage' | 'full' | 'final' }
      // (format choisi ; 'final' = Premium + modalités de paiement + RIB).
      case 'view-devis': {
        const cible = (payload && typeof payload === 'object') ? payload : { id: payload }
        setPanelDevisId(cible.id)
        setPanelPdf(cible.pdf || null)
        return setDevisPanel('view')
      }
      // QJR534 — « Modifier » une carte devis : ouvre le panneau en phase
      // `edit` SUR CE devis (existingDevisId), plus un nouveau devis.
      case 'edit-devis': setPanelDevisId(payload); return setDevisPanel('edit')
      // LW16-wire — édition rapide du rail (responsable/relance) : un simple
      // SET_FIELD, débouncé/flushé par le moteur comme toute autre frappe.
      case 'set-field': return setField(payload.key, payload.value)
      // LW16-wire — StageControl (transitions non-SIGNED) : passe TOUJOURS par
      // le moteur `changeStage` (flush-puis-PATCH dédié) ; un recul de funnel
      // refusé (400) surface un toast — géré à l'INTÉRIEUR de `changeStage`
      // (useLeadDraft.js).
      // ORDRE FONDATEUR 2026-08-01 — un recul est désormais possible, sous
      // confirmation. La QUESTION se pose ici et pas dans StageControl, qui
      // reste ce que son contrat annonce — un déclencheur qui ne patche jamais.
      case 'change-stage': return changeStageConfirme(payload)
      // 'apply-card' : volontairement inerte pour l'instant (hors périmètre).
      // Un `refresh` générique ne change pas la relance : fiche + historique seulement, aucun bump
      // de `relanceVersion` (il relirait la frise et les étapes pour rien).
      case 'refresh': { const relu = draft.refreshServer(leadId); refreshHistorique(); return relu }
      // MRY15 — raccourcis du menu « ⋯ » du rail identité (contrat
      // PerduPopover : jamais de crmApi direct dans le rail, il passe
      // toujours par onAction). Cadence par défaut 'contact' — le choix
      // complet (contact/après devis/réveil) vit dans la section Suivi
      // commercial (SectionPipeline), plus visible pour un geste réfléchi.
      // F4 — bump `relanceVersion` EN PLUS de refreshServer() : ce raccourci
      // vit hors SectionPipeline, son compteur local `friseReload` ne peut
      // donc pas le voir — sans ce bump la frise de la fiche (CadenceFrise)
      // restait figée après un geste pris ICI.
      // Geste fait ailleurs (recontact d'un lead Froid) : recharge fiche + frise.
      case 'cadence-refresh': apresGesteRelance(); return undefined
      case 'relance-cadence': {
        if (!leadId) return undefined
        return toastPromise(
          crmApi.initialiserRelance(leadId, { cadence: 'contact' })
            .then(() => apresGesteRelance()),
          {
            loading: 'Relance de la cadence…',
            success: 'Cadence relancée.',
            error: 'Relance de la cadence impossible.',
          },
        ).catch(() => {})
      }
      case 'relance-arreter': {
        if (!leadId) return undefined
        return demanderSaisie('Arrêter la cadence', "Motif d'arrêt de la cadence").then((motif) => {
          if (!motif) return undefined
          return toastPromise(
            crmApi.arreterCadence(leadId, { motif })
              .then(() => apresGesteRelance()),
            {
              loading: 'Arrêt de la cadence…',
              success: 'Cadence arrêtée.',
              error: 'Arrêt de la cadence impossible.',
            },
          ).catch(() => {})
        })
      }
      case 'close': return leaveGuard(onClose)
      default: return undefined
    }
  }, [doArchive, leaveGuard, onClose, setField, leadId, kwcCible, cibleRefusee,
    changeStageConfirme, ouvrirConceptionToiture, demanderSaisie, apresGesteRelance, refreshHistorique, draft])

  return {
    onAction, apresGesteRelance, apresSigne, relanceVersion, archiveBusy,
    devisPanel, setDevisPanel, panelDevisId, setPanelDevisId, devisKwc, setDevisKwc,
    panelPdf, setPanelPdf, kwcCible, onKwcCibleChange, kwcRefus, onKwcRefusChange,
    signeOpen, setSigneOpen, planOpen, setPlanOpen, convertOpen, setConvertOpen,
    questionnaireOpen, setQuestionnaireOpen, choixDesign, setChoixDesign,
    designBloque, setDesignBloque, dialogueSaisie,
  }
}
