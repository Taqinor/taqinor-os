// Gestes annulables du tableau des leads : édition en place, archivage,
// restauration, suppression. `busyId` désigne la ligne en cours de traitement.
import { useCallback, useState } from 'react'
import { useDispatch } from 'react-redux'
import { archiveLead, restoreLead, deleteLead } from '../../../../features/crm/store/crmSlice'
import crmApi from '../../../../api/crmApi'
import { toastWithUndo, toastError } from '../../../../lib/toast'
import { useConfirmDialog } from '../../../../ui/confirm'
// EZ14 — undo universel : « appliquer tout de suite + inverse à l'annulation »,
// jamais le commit différé qui perd l'écriture au démontage d'un board.
import { mutateWithUndo } from '../../../../lib/mutateWithUndo'
import { CONVERSION_STAGE } from '../../../../features/crm/stages'
import annulerEtape from '../../../../features/crm/signesListe/annulerEtape'
import { nomLeadModale } from '../nomLeadModale'

/* EZ14 — champs éditables en place qui gagnent l'undo, et leur genre au
   REGISTRE FERMÉ (lib/mutateWithUndo.js). Un champ absent d'ici s'enregistre
   exactement comme avant : c'est le cas voulu pour `facture_hiver` (un montant)
   et pour tout champ d'argent — jamais d'« Annuler » sur l'argent. */
const CHAMPS_UNDO = {
  stage: { kind: 'lead_stage' }, // L5F-253 — message : `annulerEtape`
  priorite: { kind: 'lead_priorite', message: 'Priorité modifiée.' },
  tags: { kind: 'lead_tags', message: 'Étiquettes modifiées.' },
  relance_date: { kind: 'lead_relance', message: 'Relance modifiée.' },
}

// Passe-outre du directeur : « Annuler » dans le dialogue commun est un choix,
// pas un échec — le refus marqué est rendu comme un refus serveur déjà dit
// (pas de second toast par `mutateWithUndo`) ; tout autre rejet passe tel quel.
function refusDejaDit(err) {
  throw err?.passe_outre ? { response: { status: 409, data: err } } : err
}

export default function useGestesTableau({ onInlineSave, onRefetch }) {
  const dispatch = useDispatch()
  const { confirm } = useConfirmDialog()
  const [busyId, setBusyId] = useState(null)

  // LB6 — useCallback : passées à CHAQUE ligne, une référence fraîche à
  // chaque rendu de ListView (ex. après un simple changement de `busyId`)
  // cassait memo(LigneLead) pour TOUTES les lignes (bug #4).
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
    // kanban (LeadsPage `changeStage`) : une entrée ou sortie de « Signé » ne
    // s'annule pas par un simple PATCH d'étape.
    if (champ === 'stage' && (valeur === CONVERSION_STAGE || precedent === CONVERSION_STAGE)) {
      return onInlineSave(lead, champ, valeur, opts)
    }
    // L5F-274 — Froid : `undo` rend l'étape et la raison d'avant. Un refus du
    // passage remonte à la cellule, sans « Annuler ».
    if (champ === 'stage' && opts.parcRaison) {
      const reponse = await onInlineSave(lead, champ, valeur, opts)
      annulerEtape({
        de: precedent,
        vers: valeur,
        onUndo: () => onInlineSave(lead, champ, precedent, { undo: true })
          .catch(() => toastError('Annulation impossible — vérifiez votre connexion.')),
      })
      return reponse
    }
    await mutateWithUndo({
      ...(champ === 'stage' && {
        annoncer: (onUndo) => annulerEtape({ de: precedent, vers: valeur, onUndo }),
      }),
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
    const nom = nomLeadModale(lead)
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
      title: `Supprimer ce lead « ${nomLeadModale(lead)} » ?`,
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

  return { busyId, inlineSaveAvecUndo, onArchive, onRestore, onDelete }
}
