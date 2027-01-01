/* Gestes sur un lead depuis la page : étape, perdu, responsable, relance, « Signé ». */
import { useEffect, useState, useCallback } from 'react'
import { useDispatch } from 'react-redux'
import { updateLead, leadStagePatched } from '../../../features/crm/store/crmSlice'
import crmApi from '../../../api/crmApi'
import { CONVERSION_STAGE, devisAccepteReference } from '../../../features/crm/stages'
import { refusEtape } from '../../../features/crm/raisonsFroid'
import annulerEtape from '../../../features/crm/signesListe/annulerEtape'
import { toastWithUndo, toastError, toastSuccess } from '../../../lib/toast'
import { SIGNE_INTERCEPT } from './signeIntercept'

export default function useGestesLead({ relire }) {
  const dispatch = useDispatch()

  // Changement d'étape optimiste avec retour-arrière.
  const [busyLeadId, setBusyLeadId] = useState(null)
  const [stageError, setStageError] = useState(null)
  // A2 — lead en attente de confirmation « Signé » (choix du devis + option).
  const [signeLead, setSigneLead] = useState(null)
  // ACVI68 — la saisie du dialogue « Signé » refusé par le serveur, rendue à sa réouverture.
  const [signeSaisie, setSigneSaisie] = useState(null)

  useEffect(() => {
    if (!stageError) return undefined
    const t = setTimeout(() => setStageError(null), 6000)
    return () => clearTimeout(t)
  }, [stageError])

  // QX25 — « Planifier une relance » (bouton jusqu'ici inerte sur la carte
  // kanban, LeadCard.jsx) : ouvrait la fiche du lead sur la section « Suivi
  // commercial ».
  // EZ1 — il ouvre désormais LE MÊME popover que le journal d'appel, en mode
  // planification : une seule surface de planification rapide dans tout
  // l'écran (fin des 3 mécanismes rivaux), avec date libre, objet optionnel et
  // la relance existante AFFICHÉE. Ouvrir la fiche entière pour poser une date
  // coûtait la fiche entière.
  // LB6 — useCallback : passée à CHAQUE carte/ligne via viewProps ; les
  // setters `useState` sont stables par définition, `[]` suffit (bug #4).
  const [relanceLead, setRelanceLead] = useState(null)
  // AERR189 — fenêtre gardée montée : seule son ouverture bascule (saisie gardée).
  const [relanceOuverte, setRelanceOuverte] = useState(false)
  const onPlanifierRelance = useCallback((lead) => {
    setRelanceLead(lead)
    setRelanceOuverte(true)
  }, [])

  // (Ré)assignation rapide du responsable depuis la carte / la liste. Le PATCH
  // journalise ancien → nouveau côté serveur (Historique) et est ouvert à la
  // Commerciale comme à l'admin.
  // LB6 — useCallback : passée à CHAQUE carte/ligne via viewProps (bug #4).
  // LB7 — bugs recon2-03 #5/#11 : plus de refetch intégral après ce PATCH
  // mono-lead (updateLead.fulfilled remplace déjà le lead au complet dans le
  // store) ; le catch silencieux toaste désormais (I8).
  const reassign = useCallback(async (lead, ownerId, { relancer = false } = {}) => {
    // AERR117 — l'intercepteur axios toaste DÉJÀ le refus : aucun second toast.
    // AERR135 — `relancer` : le kanban (undo) doit savoir que l'écriture a échoué.
    try {
      await dispatch(updateLead({ id: lead.id, data: { owner: ownerId } })).unwrap()
    } catch (err) {
      if (relancer) throw err
      console.warn('LeadsPage (reassign) : refus déjà signalé par le toast global')
    }
  }, [dispatch])

  // Édition en place d'un champ de la liste (T4) : PATCH d'UN seul champ.
  // perform_update journalise ancien → nouveau dans l'Historique côté serveur.
  // Renvoie la promesse pour qu'InlineEdit restaure la valeur si ça échoue.
  // LB3 — l'interception « Signé » est honnête (blueprint I3, bug #2) :
  // A2 — passer un lead en « Signé » en place ouvre le dialogue d'acceptation
  // (choix du devis + option) au lieu de modifier l'étape directement. Ancien
  // code : `return Promise.resolve()` (faux succès) laissait useOptimisticSave
  // GARDER l'étape optimiste 'SIGNED' + « Enregistré » alors que rien n'était
  // enregistré. On REJETTE avec la sentinelle SIGNE_INTERCEPT : le select
  // revient honnêtement à l'étape réelle (rollback), et l'onError de
  // StageMover avale spécifiquement cette sentinelle sans toaster.
  // LB6 — useCallback : passée à CHAQUE carte/ligne via viewProps (bug #4).
  // LB7 — bug recon2-03 #5 : plus de refetch intégral après ce PATCH
  // mono-lead. `updateLead.fulfilled` (crmSlice.js) remplace déjà le lead au
  // COMPLET dans le store (score recalculé, stage_since_days, devis…) — le
  // `.then(() => refetch())` re-déclenchait un GET /leads ENTIER pour un
  // changement d'UN champ sur UN lead, en pure perte réseau.
  // ORDRE FONDATEUR 2026-08-01 — 4e argument `opts` : les MARQUEURS de la
  // famille write-only du LeadSerializer (jamais des champs de lead ; le
  // serveur les pop() dans validate() et ne les persiste jamais).
  //   • confirmeRecul → `confirme_recul` : l'utilisatrice a confirmé un retour
  //     en arrière d'étape dans une boîte de dialogue qui nommait le lead et
  //     les deux étapes ;
  //   • undo → `undo` (LB39) : annulation du dernier mouvement, revérifiée
  //     serveur contre le chatter.
  // Ils restent OMIS du corps quand ils sont faux — un `confirme_recul: false`
  // traînant dans chaque PATCH banaliserait le marqueur.
  const onInlineSave = useCallback((lead, field, value, opts = {}) => {
    if (field === 'stage' && value === CONVERSION_STAGE) {
      setSigneLead(lead)
      return Promise.reject(SIGNE_INTERCEPT)
    }
    const data = { [field]: value }
    if (opts.confirmeRecul) data.confirme_recul = true
    if (opts.undo) data.undo = true
    if (opts.parcRaison) data.parc_raison = opts.parcRaison
    return dispatch(updateLead({ id: lead.id, data })).unwrap()
      .catch((err) => {
        // Décision fondateur 08/10/2026 — un refus serveur de changement
        // d'étape (409 « Impossible de sortir ce lead de Signé : … ») est
        // montré tel quel ; InlineEdit revient seul à la valeur réelle.
        // L5F-308 — `refusSousChamp` : le dialogue du Froid le montre lui-même.
        if (field === 'stage' && refusEtape(err) && !opts.refusSousChamp) {
          toastError(refusEtape(err))
        }
        throw err
      })
  }, [dispatch])

  // LB5 — « ✗ Perdu » passe ENFIN par le store (blueprint I2, bug #3) :
  // LeadCard.confirmPerdu appelait crmApi.updateLead en DIRECT (contournait
  // Redux) puis `onChanged?.()`, une prop que ni KanbanView ni ForecastView
  // ne passaient JAMAIS — la carte restait active jusqu'à un refetch sans
  // rapport. Callback stable unique, partagé par LeadCard/ListView/
  // ForecastView : dispatch updateLead (le store se met à jour SEUL,
  // updateLead.fulfilled remplace déjà le lead au complet — AUCUN refetch),
  // toastError + relance l'erreur en échec (I8) pour que l'appelant garde la
  // popover ouverte plutôt que de perdre le motif saisi.
  const onMarkPerdu = useCallback((lead, motif) => (
    dispatch(updateLead({ id: lead.id, data: { perdu: true, motif_perte: motif } }))
      .unwrap()
      .catch((err) => {
        // AERR117 — toast global déjà émis ; le refus nommé (400 `{motif_perte}`)
        // remonte à la popover, qui l'affiche sous le motif.
        throw err
      })
  ), [dispatch])

  // ACVI68 — refus d'acceptation : le dialogue revient pré-rempli (même depuis
  // une fiche fermée par la fête au clic). Conflit (`echec` absent) : rien.
  const rouvrirSigne = useCallback((fiche, echec) => {
    if (!echec) return
    setSigneSaisie({ ...echec.saisie, erreurs: echec.erreurs })
    setSigneLead(fiche)
  }, [])

  // VX187 — useCallback (même raison que onOpenLead/onAutoQuote ci-dessus) :
  // passé à chaque carte/ligne comme `onChangeStage`. Seule dépendance externe
  // réelle : `dispatch` (stable, useDispatch) — `setStageError`/`setBusyLeadId`
  // sont des setters `useState`, également stables.
  // ORDRE FONDATEUR 2026-08-01 — 3e argument `{ confirmeRecul }` : le drop
  // kanban peut désormais aller EN ARRIÈRE, à condition que KanbanView ait
  // obtenu un oui explicite avant d'appeler (la garde n'a pas disparu, elle
  // est devenue une question). Sans le marqueur, le serveur 400 toujours.
  const changeStage = useCallback(async (lead, newStage, {
    confirmeRecul = false, parcRaison, refusSousChamp = false,
  } = {}) => {
    if (!lead || lead.stage === newStage) return
    // A2 — déplacer un lead dans « Signé » exige de choisir le devis accepté
    // et l'option : on ouvre le dialogue au lieu de déplacer l'étape.
    if (newStage === CONVERSION_STAGE) {
      setSigneLead(lead)
      return
    }
    const prev = lead.stage
    setBusyLeadId(lead.id)
    dispatch(leadStagePatched({ id: lead.id, stage: newStage }))
    try {
      const data = { stage: newStage }
      if (confirmeRecul) data.confirme_recul = true
      if (parcRaison) data.parc_raison = parcRaison
      await dispatch(updateLead({ id: lead.id, data })).unwrap()
      // Décision fondateur 08/10/2026 — sortir de « Signé » a DÉS-ACCEPTÉ le
      // devis côté serveur : un « Annuler » qui re-PATCHerait l'étape Signé
      // laisserait un lead signé sans devis accepté. Pas d'undo ici : on
      // revient en « Signé » par le SigneDialog (ré-acceptation, célébrée).
      if (prev === CONVERSION_STAGE) {
        const ref = devisAccepteReference(lead)
        if (parcRaison) toastSuccess('Lead rangé au Froid.')
        else toastSuccess(ref
          ? `Étape modifiée — le devis ${ref} est repassé en « Envoyé ».`
          : 'Étape modifiée.')
        return
      }
      // VX95 — ce chemin est atteint par le drop kanban (jamais SIGNED —
      // gardé ci-dessus par SigneDialog). « Annuler » restaure l'étape
      // antérieure EXACTE : c'est l'undo de sa propre action, pas un recul
      // manuel. Le marqueur `undo` suffit dans les DEUX sens : annuler une
      // avancée recule (c'est le cas LB39 d'origine), annuler un recul
      // confirmé ré-avance (que la garde funnel autorise nativement).
      // LB39 — jusqu'ici ce PATCH arrière se prenait un 400 SYSTÉMATIQUE de la
      // garde funnel du serializer : chaque « Annuler » finissait en
      // « Annulation impossible » (l'undo VX95 était mort en production, le
      // test unitaire mockait le dispatch et ne l'a jamais vu). Le marqueur
      // `undo` n'AUTORISE rien à lui seul — le serveur revérifie dans le
      // chatter que c'est bien le mouvement inverse exact du dernier
      // changement d'étape de ce lead, dans une fenêtre courte.
      // L5F-274 — après un passage au Froid, `undo` rend aussi la raison d'avant.
      const proposer = parcRaison
        ? (onUndo) => annulerEtape({ de: prev, vers: newStage, onUndo })
        : (onUndo) => toastWithUndo({ message: 'Étape modifiée.', onUndo })
      proposer(async () => {
        dispatch(leadStagePatched({ id: lead.id, stage: prev }))
        try {
          await dispatch(updateLead({
            id: lead.id, data: { stage: prev, undo: true },
          })).unwrap()
        } catch {
          dispatch(leadStagePatched({ id: lead.id, stage: newStage }))
          relire(lead.id)
          toastError("Annulation impossible — vérifiez votre connexion.")
        }
      })
    } catch (err) {
      // ACNC53 — un rejet SANS corps (délai, réseau) ne prouve pas que le serveur
      // n'a rien appliqué (sortie de « Signé » appliquée, réponse expirée) : on
      // RELIT le lead et la carte prend l'étape SERVIE ; seule une relecture en
      // échec (ou un refus avec corps) remet l'étape précédente.
      let servie = prev
      if (typeof err === 'string' || err == null) {
        try { servie = (await crmApi.getLead(lead.id)).data?.stage ?? prev } catch { servie = prev }
      }
      dispatch(leadStagePatched({ id: lead.id, stage: servie }))
      relire(lead.id)
      if (servie === newStage) return
      // L5F-308 — refus d'un passage au Froid : rendu au dialogue, sans bandeau.
      if (refusSousChamp && refusEtape(err)) return refusEtape(err)
      // Décision fondateur 08/10/2026 — quitter « Signé » est REFUSÉ (409)
      // quand le devis accepté a une suite réelle (facture émise, chantier
      // avancé…) : le texte serveur nomme la cause, on l'affiche tel quel
      // (l'optimiste est déjà annulé ci-dessus). `unwrap()` rejette avec le
      // corps de la réponse (rejectWithValue de updateLead).
      // ACVI93 — le corps peut nommer le champ (`stage`) sans `detail`.
      setStageError(refusEtape(err)
        || "Le changement d'étape n'a pas pu être enregistré — vérifiez votre connexion et réessayez.")
    } finally {
      setBusyLeadId(null)
    }
  }, [dispatch, relire])

  return {
    busyLeadId, stageError, setStageError, signeLead, setSigneLead, signeSaisie, setSigneSaisie,
    relanceLead, setRelanceLead, relanceOuverte, setRelanceOuverte, onPlanifierRelance,
    reassign, onInlineSave, onMarkPerdu, rouvrirSigne, changeStage,
  }
}
