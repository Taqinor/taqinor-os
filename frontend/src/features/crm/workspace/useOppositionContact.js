// « Ne plus contacter » annule la relance prévue côté serveur, et lever le blocage ne la rétablit pas : la fiche
// le demande avant, l'écrit après, et laisse revenir en arrière.
import { useCallback, useRef } from 'react'
import { toast, useConfirmDialog } from '../../../ui/confirm'
import { toastWithUndo } from '../../../lib/toast'
import crmApi from '../../../api/crmApi'
import { jourTitre } from '../relances/datesSuivi'
import { etapePrincipale } from './prochaineActionFiche'

const nommer = (etape) => (etape?.libelle
  ? `La relance « ${etape.libelle} »${etape.due_date ? ` du ${jourTitre(etape.due_date)}` : ''}`
  : 'La relance prévue')

const NON_RETABLIE = 'annulée au blocage n’est pas rétablie : vérifiez la prochaine action.'

export default function useOppositionContact({ draft, leadId, leadNom, apresGeste }) {
  const { confirm: confirmer } = useConfirmDialog()
  const { setField, flush } = draft
  // La relance annulée pendant cette visite de la fiche, pour la nommer si le contact est de nouveau autorisé.
  const perdue = useRef({})

  const poser = useCallback(async (valeur) => {
    setField('ne_plus_contacter', valeur)
    const enregistre = await flush({ geste: true })
    if (enregistre) apresGeste()
    return enregistre
  }, [setField, flush, apresGeste])

  return useCallback(async (bloquer) => {
    if (!leadId) return
    if (!bloquer) {
      const quoi = perdue.current[leadId] ?? 'Une relance'
      if (await poser(false)) toast.success(`Contact de nouveau autorisé. ${quoi} ${NON_RETABLIE}`)
      return
    }
    // Les étapes d'un lead ne sont pas paginées (`RelanceEtapeViewSet`, pagination_class = None) : une lecture les rend toutes.
    const etape = await crmApi.getRelanceEtapesLead(leadId)
      .then(({ data: { results: toutes } = {} }) => etapePrincipale(toutes)).catch(() => null)
    const quoi = nommer(etape)
    const ok = await confirmer({
      title: `Ne plus contacter « ${leadNom || 'ce lead'} » ?`,
      description: `${quoi} sera annulée, ainsi qu’une visite prévue. `
        + 'Autoriser de nouveau le contact ne la rétablira pas. Répondre à un appel reste permis.',
      confirmLabel: 'Ne plus contacter',
      cancelLabel: 'Annuler',
      destructive: true,
    })
    if (!ok || !(await poser(true))) return
    perdue.current[leadId] = quoi
    toastWithUndo({
      message: `« ${leadNom || 'Lead'} » : ne plus contacter.`,
      description: `${quoi} est annulée.`,
      duration: 10000,
      onUndo: async () => {
        if (await poser(false)) toast.success(`Blocage retiré. ${quoi} ${NON_RETABLIE}`)
      },
    })
  }, [leadId, leadNom, confirmer, poser])
}
