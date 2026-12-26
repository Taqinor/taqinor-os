import { useEffect, useState } from 'react'
import crmApi from '../../../api/crmApi'

// Z11 A2-06/07 — sur la fiche d'exemple, le bouton WhatsApp de la fiche ouvre le
// même texte préparé que la ligne du suivi : une conversation vide n'apprend
// rien et ne coche rien. Un message à blanc à remplir reste à la ligne (CAD69).
// Lu d'avance pour que la fenêtre s'ouvre dans le clic.
export default function useWhatsAppExemple(leadId, actif) {
  const [prepare, setPrepare] = useState(null)
  useEffect(() => {
    if (!actif || !leadId) return undefined
    let vivant = true
    // Liste complète : ce point d'entrée n'est pas paginé (liste écrite à la main).
    Promise.resolve(crmApi.getRelanceEtapesLead(leadId))
      .then((r) => crmApi.getRelanceEtapeMessage(r.data.results[0].id))
      .then(({ data }) => {
        if (vivant && data.message?.trim() && !data.crochets?.length) {
          setPrepare({ leadId, url: data.wa_url })
        }
      })
      .catch(() => {}) // Pas d'étape lisible : rien à préparer.
    return () => { vivant = false }
  }, [actif, leadId])
  return actif && prepare?.leadId === leadId ? prepare.url : null
}
