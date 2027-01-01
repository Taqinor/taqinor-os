// D11 — sans réseau, l'appui est retenu et joué UNE fois au retour du réseau,
// tant que l'écran reste ouvert. Rien n'est gardé en file après un rechargement.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'

const suivre = (rappel) => {
  window.addEventListener('online', rappel)
  window.addEventListener('offline', rappel)
  return () => {
    window.removeEventListener('online', rappel)
    window.removeEventListener('offline', rappel)
  }
}
const coupe = () => navigator.onLine === false

export default function useAttenteReseau(envoyer) {
  const horsReseau = useSyncExternalStore(suivre, coupe)
  const [attente, setAttente] = useState(null)
  const dernier = useRef(envoyer)
  useEffect(() => { dernier.current = envoyer })

  useEffect(() => {
    if (!attente) return undefined
    // La saisie la plus récente part : elle a pu être corrigée en attendant.
    const partir = () => { setAttente(null); dernier.current(attente.rapide) }
    window.addEventListener('online', partir, { once: true })
    return () => window.removeEventListener('online', partir)
  }, [attente])

  const lancer = (rapide) => {
    if (coupe()) { setAttente({ rapide }); return }
    dernier.current(rapide)
  }

  return { horsReseau, attente: !!attente, lancer }
}
