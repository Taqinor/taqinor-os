// V-E-12 — « Ni une coupure, ni une session expirée, ni un appel téléphonique ne
// fait perdre la saisie » : la saisie retrouvée sur l'appareil est remise en
// place à l'ouverture, SANS clic ; le bandeau le dit et offre de repartir de zéro.
//
// Création : remise au montage, avant toute lecture, et À LA PLACE de l'arrivée
// par `?lead=` — la saisie porte déjà le lead et ce qu'il avait pré-rempli ; le
// ré-appliquer par-dessus réécrirait des factures retouchées.
// Édition : dès que le devis est chargé, sur la même version seulement (QJR581).
import { useEffect, useRef } from 'react'

export function useRepriseBrouillon({
  repriseAuto, reprendreSeul, reprise, editId, autoRanRef, applyLead, overridesReg, dispatchSizing,
  setRecommendedChoice, confirm, clear, onRepartir, abandonRef,
}) {
  useEffect(() => {
    if (!repriseAuto) return
    if (!editId) {
      autoRanRef.current = true
      applyLead('') // la recherche du lead d'arrivée est close ; la saisie repose le sien
    }
    reprendreSeul()
  }, [repriseAuto]) // eslint-disable-line react-hooks/exhaustive-deps -- remise en place une seule fois, quand elle devient possible (D-ENF22)

  // Le registre d'un devis rouvert arrive APRÈS le devis et repose scénario, option et nombre de panneaux
  // (QJR572) : la première fois, les choix de la saisie remise en place sont reposés après lui.
  const registreVu = useRef(false)
  useEffect(() => {
    if (!editId || !reprise || !overridesReg || registreVu.current) return
    registreVu.current = true
    const { scenario, nbPanneaux, recommendedChoice } = reprise.choix ?? {}
    dispatchSizing({ type: 'REOUVERTURE', devis: { scenario, panneaux: nbPanneaux } })
    if (recommendedChoice != null) setRecommendedChoice(recommendedChoice)
  }, [editId, reprise, overridesReg, dispatchSizing, setRecommendedChoice])

  // Le panneau de la fiche lead quitte l'écran par SES gestes (Échap, ✕, voile) : une fois
  // « seront perdues » confirmé, la saisie ne doit pas revenir toute seule à la réouverture.
  useEffect(() => {
    if (!abandonRef) return undefined
    abandonRef.current = clear
    return () => { abandonRef.current = null }
  })

  return async () => {
    const ok = await confirm({
      title: 'Repartir de zéro ?',
      description: editId
        ? 'La saisie retrouvée est effacée de cet appareil : le devis revient à sa dernière version enregistrée.'
        : 'La saisie retrouvée est effacée de cet appareil.',
      confirmLabel: 'Repartir de zéro',
      cancelLabel: 'Garder ma saisie',
    })
    if (!ok) return
    clear()
    onRepartir()
  }
}
