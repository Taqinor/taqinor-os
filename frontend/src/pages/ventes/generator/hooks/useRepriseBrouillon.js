// V-E-12 — « Ni une coupure, ni une session expirée, ni un appel téléphonique ne
// fait perdre la saisie » : la saisie retrouvée sur l'appareil est remise en
// place à l'ouverture, SANS clic ; le bandeau le dit et offre de repartir de zéro.
//
// Création : remise au montage, avant toute lecture, et À LA PLACE de l'arrivée
// par `?lead=` — la saisie porte déjà le lead et ce qu'il avait pré-rempli ; le
// ré-appliquer par-dessus réécrirait des factures retouchées.
// Édition : dès que le devis est chargé, sur la même version seulement (QJR581).
import { useEffect, useRef, useState } from 'react'
import { useSelector } from 'react-redux'
import { devisDejaCree } from '../cleBrouillon'

// Une création partie de cette même porte a déjà abouti, sans que tout soit enregistré : c'est CE devis qui se
// rouvre, jamais un second. Lu une fois, à l'ouverture de l'écran.
export function useDevisDejaCree(editId, entree) {
  const compte = useSelector((s) => s.auth?.user?.id ?? null)
  const [dejaCree] = useState(() => (editId ? null : devisDejaCree(entree, compte, globalThis.localStorage)))
  return editId ? null : dejaCree
}

export function useRepriseBrouillon({
  repriseAuto, reprendreSeul, reprise, editId, autoRanRef, applyLead, overridesReg, dispatchSizing,
  setRecommendedChoice, confirm, clear, onRepartir, abandonRef, dirty, cancel, dejaCree = null, editDevis = null,
}) {
  // Ce devis a continué sa vie (envoyé, accepté…) : la porte d'entrée redevient celle d'un nouveau devis.
  const avance = Boolean(dejaCree && editDevis?.statut && editDevis.statut !== 'brouillon')
  const neuf = () => { clear(); onRepartir() }
  useEffect(() => { if (avance) neuf() }, [avance]) // eslint-disable-line react-hooks/exhaustive-deps -- une fois, quand le statut est connu (D-ENF22)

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

  // EDC6 (suite) — « Annuler » (barre en tête, pied) sur un écran MODIFIÉ : on le dit avant d'abandonner, comme Échap
  // et le voile du panneau (EDC6). Sans modification : sortie directe. `cancel()` reste le chemin brut (refus du
  // chargeur, écran vierge).
  const annuler = async () => {
    if (dirty) {
      const ok = await confirm({
        title: 'Abandonner les modifications ?',
        description: "Les modifications de ce devis n'ont pas été enregistrées : "
          + 'elles seront perdues si vous quittez.',
        confirmLabel: 'Abandonner',
        cancelLabel: 'Rester',
      })
      if (!ok) return
      clear() // V-E-12 — « seront perdues » est vrai : la saisie ne revient pas toute seule ensuite
    } else if (dejaCree) clear()
    cancel()
  }

  const repartirDeZero = async () => {
    const ok = await confirm(dejaCree ? {
      title: 'Commencer un autre devis ?',
      description: `Le devis ${editDevis?.reference ?? 'déjà créé'} reste dans la liste, tel qu’il est enregistré. `
        + 'La saisie gardée sur cet appareil est effacée.',
      confirmLabel: 'Commencer un autre devis',
      cancelLabel: 'Continuer celui-ci',
    } : {
      title: 'Repartir de zéro ?',
      description: editId
        ? 'La saisie retrouvée est effacée de cet appareil : le devis revient à sa dernière version enregistrée.'
        : 'La saisie retrouvée est effacée de cet appareil.',
      confirmLabel: 'Repartir de zéro',
      cancelLabel: 'Garder ma saisie',
    })
    if (ok) neuf()
  }

  return {
    repartirDeZero, annuler,
    // Le devis déjà créé ne s'ouvre pas (supprimé, gelé) : un nouveau devis, au lieu d'un écran sans issue.
    surRefusOuverture: dejaCree ? neuf : null,
  }
}
