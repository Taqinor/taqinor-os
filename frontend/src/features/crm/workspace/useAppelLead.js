import { useEffect, useState } from 'react'

// L5F-202 — l'appel de la fiche : ouvrir la fenêtre d'appel guidé ou composer,
// et l'état que cette fenêtre (`FenetreAppel.jsx`) partage avec le rail.
export default function useAppelLead({ leadId, callPhone }) {
  const composer = () => {
    if (callPhone) window.location.href = `tel:${callPhone}`
  }
  // CAD152 — les deux `tel:` du rail (lien du numéro, « Appeler » du menu)
  // ouvrent d'abord le panneau d'appel guidé : script, questions encore à
  // poser, écriture par le chemin de la fiche. On compose DEPUIS le panneau.
  // Sans fiche enregistrée (création), rien à charger : on compose.
  const [panneauAppel, setPanneauAppel] = useState(false)
  // SUIVI-BLOCAGE — les touches actionnables du lead, lues par la frise
  // embarquée : `null` tant qu'on ne sait pas, `[]` quand aucune étape n'est
  // ouverte (le script s'affiche seul et l'issue se note via « Journaliser »).
  const [touchesAppel, setTouchesAppel] = useState(null)
  const [friseAppelToken, setFriseAppelToken] = useState(0)
  // A6-01 — une issue vient d'être notée dans CETTE fenêtre : sans autre touche,
  // elle le dit, au lieu du texte « Aucune étape » qui se lisait comme un échec.
  const [appelNote, setAppelNote] = useState(false)
  const call = () => {
    if (!callPhone) return
    if (leadId) { setTouchesAppel(null); setPanneauAppel(true) } else composer()
  }
  // SUIVI-BLOCAGE — la barre-pouce mobile (LeadWorkspace, `lw:open-appel`)
  // ouvre cette même fenêtre au lieu d'un `tel:` nu qui sautait le script.
  useEffect(() => {
    const ouvrir = () => { if (callPhone && leadId) { setTouchesAppel(null); setPanneauAppel(true) } }
    window.addEventListener('lw:open-appel', ouvrir)
    return () => window.removeEventListener('lw:open-appel', ouvrir)
  }, [callPhone, leadId])

  return {
    panneauAppel, setPanneauAppel,
    touchesAppel, setTouchesAppel,
    friseAppelToken, setFriseAppelToken,
    appelNote, setAppelNote,
    call, composer,
  }
}
