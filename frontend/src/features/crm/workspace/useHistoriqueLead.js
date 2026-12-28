import { useCallback, useEffect, useRef, useState } from 'react'
import api from '../../../api/axios'
import useVisibilityAwarePolling from '../../../hooks/useVisibilityAwarePolling'
import { ecouterNotificationsRecues, lienDuLead } from '../../../lib/evenementsNotification'
import { relireConceptionLead } from './useConceptionLead'

// Historique du lead (fondateur, prod : « i dont see this ») — l'historique d'une fiche OUVERTE est RELU, il n'est plus figé
// à l'ouverture. Rien ici ne touche au brouillon, au composer, à la liste défilante ni au démontage de l'onglet : seul le
// tableau `historique` est remplacé, et seulement s'il a CHANGÉ. Une lecture en échec ne vide jamais ce qui est à l'écran.
//  • à l'ouverture d'un lead : une lecture fraîche (`chatter_recent` n'est que le premier rendu) ;
//  • au retour au premier plan (fenêtre ou onglet) ;
//  • à intervalle calme, onglet visible — la MÊME cadence et le MÊME mécanisme que le sondage de la cloche (30 s,
//    `useVisibilityAwarePolling`) ;
//  • tout de suite quand une notification NON LUE de CE lead arrive (canal `evenementsNotification`, émis par la cloche).
// Une seule lecture en vol par lead ; une relecture demandée par une action de l'utilisateur pendant ce vol est rejouée
// une fois derrière lui (elle ne peut pas être perdue). Une réponse pour un lead qui n'est plus ouvert est jetée.
export const HISTORIQUE_INTERVALLE_MS = 30 * 1000

export default function useHistoriqueLead(leadId, mode) {
  const [lu, setLu] = useState({ pour: null, entrees: [] })
  // Lead dont la dernière lecture du journal a échoué : « pas lu » n'est pas « vide ».
  const [echec, setEchec] = useState(null)
  const idRef = useRef(leadId)
  const enVol = useRef(new Map())
  const lireRef = useRef(null)
  const vue = useRef({ id: null, signature: '' })
  useEffect(() => { idRef.current = leadId })

  const lire = useCallback((id, rejouable) => {
    if (!id) return
    const vol = enVol.current.get(id)
    if (vol) { if (rejouable) vol.rejouer = true; return }
    const etat = { rejouer: false }
    enVol.current.set(id, etat)
    // ACAL1243 — lecture d'arrière-plan (ouverture, focus, sondage) : un échec se tait, comme `getLead` dans useLeadDraft.
    api.get(`/crm/leads/${id}/historique/`, { suppressErrorToast: true })
      .then((r) => {
        if (idRef.current !== id) return
        if (!Array.isArray(r?.data)) { setEchec(id); return }
        setEchec(null)
        const signature = JSON.stringify(r.data)
        // Chaque recalcul de la conception écrit une ligne « Conception recalculée » à l'historique : un historique qui CHANGE
        // (pas sa première lecture) fait relire la conception une fois — la carte suit même après la fenêtre bornée.
        const avant = vue.current
        vue.current = { id, signature }
        if (avant.id === id && avant.signature !== signature) relireConceptionLead(id, { attendre: false })
        setLu((prev) => (prev.pour === id && JSON.stringify(prev.entrees) === signature
          ? prev : { pour: id, entrees: r.data }))
      })
      .catch(() => { if (idRef.current === id) setEchec(id) })
      .finally(() => {
        enVol.current.delete(id)
        if (etat.rejouer && idRef.current === id) lireRef.current?.(id, false)
      })
  }, [])
  useEffect(() => { lireRef.current = lire }, [lire])

  // Après une action de l'utilisateur (note, appel, autosave, épingle) : jamais perdue.
  const refreshHistorique = useCallback(() => lire(idRef.current, true), [lire])
  // Lecture passive (ouverture, retour au premier plan, intervalle, notification) : ignorée si une lecture est en vol.
  const relirePassif = useCallback(() => lire(idRef.current, false), [lire])

  const actif = mode === 'edit' && !!leadId
  useEffect(() => { if (actif) lire(leadId, false) }, [actif, leadId, lire])
  useVisibilityAwarePolling([{ fn: relirePassif, intervalMs: HISTORIQUE_INTERVALLE_MS }], { enabled: actif })
  useEffect(() => {
    if (!actif) return undefined
    const auRetour = () => { if (document.visibilityState !== 'hidden') relirePassif() }
    window.addEventListener('focus', auRetour)
    const retirer = ecouterNotificationsRecues((liens) => {
      if (liens.some((l) => lienDuLead(l, leadId))) lire(leadId, true)
    })
    return () => { window.removeEventListener('focus', auRetour); retirer() }
  }, [actif, leadId, lire, relirePassif])

  // Un sondage raté APRÈS une lecture réussie ne signale rien : ce qui est à l'écran a été lu.
  const historiqueNonLu = !!leadId && echec === leadId && lu.pour !== leadId
  // Ni lu ni raté : la première lecture n'est pas revenue, « vide » serait faux.
  const historiqueEnCours = actif && lu.pour !== leadId && echec !== leadId
  return { historique: lu.pour === leadId ? lu.entrees : [], historiqueNonLu, historiqueEnCours, refreshHistorique }
}
