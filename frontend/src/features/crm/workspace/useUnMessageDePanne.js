import { useEffect, useRef } from 'react'
import { toast } from '../../../ui/Toaster'
import { voice } from '../../../lib/voice'

// D6 / L5F-140 — pendant une panne, une seule bulle : « Connexion perdue » (l'avis global) dit la cause, le bandeau
// dit l'état. Au retour, plus aucune bulle d'échec à côté de « ✓ Enregistré ».
// Le même texte que l'avis d'échec du moteur d'enregistrement (`useLeadDraft`).
const ECHEC = "Échec d'enregistrement — réessayez."

const retirer = (bulles) => bulles.forEach((b) => toast.dismiss(b.id))

export default function useUnMessageDePanne(panne, etat) {
  const etaitEnPanne = useRef(false)
  useEffect(() => {
    const erreurs = toast.getToasts().filter((b) => b.type === 'error')
    if (panne) {
      etaitEnPanne.current = true
      if (erreurs.some((b) => b.title !== ECHEC)) retirer(erreurs.filter((b) => b.title === ECHEC))
    } else if (etat === 'enregistre') {
      // Enregistré : plus aucune bulle d'échec d'enregistrement, panne ou refus sans motif. « Connexion perdue »
      // ne part qu'après une panne de cette fiche : ailleurs, elle parle d'autre chose.
      const apresPanne = etaitEnPanne.current
      etaitEnPanne.current = false
      retirer(erreurs.filter((b) => b.title === ECHEC || (apresPanne && b.title === voice.networkError)))
    }
  }, [panne, etat])
}
