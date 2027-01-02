// VX86 — Compteur partagé des approbations en attente (boîte XKB1/ZCTR7-9),
// pour rendre l'inbox `/approbations` VISIBLE là où l'utilisateur regarde déjà
// (badge nav Sidebar, carte Dashboard, rangée cloche) sans tripler l'appel
// réseau : un seul hook, ré-utilisé par les trois consommateurs.
//
// VX207 — source désormais l'endpoint canonique unique `GET notifications/
// attention-summary/` (champ `approbations`, MÊMES `_SOURCE_LOADERS` que
// `reporting.approbations_en_attente` et « Ma file ») au lieu d'interroger
// `reporting/approbations-en-attente/` séparément — une seule dérivation de
// comptage, jamais un chemin parallèle. Forme de retour INCHANGÉE
// (`{ total, loading, error }`) : aucun consommateur n'a besoin de changer.
//
// Sondage périodique léger (30 s, comme `NotificationBell`'s `checkUnread`) ;
// se met en pause quand l'onglet est masqué (`document.visibilityState`) pour
// ne pas cogner l'API en arrière-plan — VX56 (`useVisibilityAwarePolling`)
// n'existe pas encore dans ce dépôt : ce hook implémente sa propre garde
// visibilité minimale et pourra migrer sur VX56 telle quelle plus tard sans
// changer sa forme de retour.
import { useCallback, useEffect, useRef, useState } from 'react'
import notificationsApi from '../api/notificationsApi'

const POLL_MS = 30 * 1000

// L5F-161 — la cloche et le menu sont montés ensemble : ils partagent la lecture en
// cours au lieu d'en envoyer une chacun. Rien n'est gardé après la réponse.
let enCours = null
let montes = 0
const lireUneFois = () => {
  if (!enCours) {
    const lecture = notificationsApi.attentionSummary().finally(() => { if (enCours === lecture) enCours = null })
    enCours = lecture
  }
  return enCours
}

/**
 * @returns {{ total: number, loading: boolean, error: boolean }}
 *   `total` = nombre d'approbations en attente tous rôles/sources confondus
 *   pour la société de l'utilisateur courant ; 0 tant que rien n'est chargé
 *   ou en cas d'erreur (jamais de badge/carte affiché sur un `0` inventé —
 *   c'est aux consommateurs de vérifier `loading`/`error` avant de masquer).
 */
export function useApprobationsCount() {
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const aliveRef = useRef(true)
  const relireRef = useRef(() => {})

  useEffect(() => {
    aliveRef.current = true
    montes += 1

    const load = () => {
      // Ne sonde pas un onglet masqué (économie réseau) ; le prochain sondage
      // visible ou le retour au premier plan rattrapera l'état réel.
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
      lireUneFois()
        .then((r) => {
          if (!aliveRef.current) return
          setTotal(r.data?.approbations ?? 0)
          setError(false)
        })
        .catch(() => {
          if (!aliveRef.current) return
          setError(true)
        })
        .finally(() => {
          if (aliveRef.current) setLoading(false)
        })
    }

    relireRef.current = load
    load()
    const iv = setInterval(load, POLL_MS)
    const onVisible = () => {
      if (document.visibilityState === 'visible') load()
    }
    document.addEventListener('visibilitychange', onVisible)

    return () => {
      aliveRef.current = false
      montes -= 1
      if (montes === 0) enCours = null // une lecture bloquée ne suit pas l'écran suivant
      clearInterval(iv)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])

  // NT-21 — une décision prise dans la cloche se voit sans attendre le sondage.
  const relire = useCallback(() => relireRef.current(), [])
  return { total, loading, error, relire }
}

export default useApprobationsCount
