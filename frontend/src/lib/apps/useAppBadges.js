// ODY10 — Badges vivants de la grille d'apps (l'accueil respire).
// ----------------------------------------------------------------------------
// UN SEUL appel réseau, agrégé côté serveur : l'endpoint fédéré ARC40 EXISTANT
// `GET /reporting/reports/kpi-federes/?vue=badges` (les providers sont
// déclarés par chaque app dans son `platform.py`, collectés par
// `core/platform.py`, gating ModuleToggle inclus). On ne ré-agrège JAMAIS à la
// main côté client, et on n'interroge jamais une app en particulier.
//
// Trois garanties tenues ici :
//   • JAMAIS BLOQUANT — le hook rend `{}` immédiatement ; la grille est
//     peinte d'abord, les badges arrivent ensuite. Aucun état « chargement »
//     n'est exposé : il n'y a rien à faire attendre.
//   • CACHE COURT partagé par le module (60 s) : revenir sur l'accueil après
//     être entré dans une app ne redéclenche pas un appel.
//   • ÉCHEC SILENCIEUX — un badge est un agrément, pas une information dont
//     l'absence doit alarmer : une erreur réseau laisse simplement la grille
//     sans compteurs.
import { useContext, useEffect, useState } from 'react'
import { ReactReduxContext } from 'react-redux'
import { estResponsable } from '../../hooks/useHasPermission'
import reportingApi from '../../api/reportingApi'
import { useBadgeTaches } from '../../features/taches/useBadgeTaches'
import { AUTH_LOGOUT_EVENT } from '../../providers/session-bridge'

const TTL_MS = 60_000

/**
 * TCH124 — badge PERSONNEL d'une app : un compte qui ne dépend que de l'utilisateur (jamais
 * agrégé par le serveur fédéré). Aujourd'hui : « taches » = les tâches GARDÉES encore ouvertes
 * (A16-N5, `n` de `GET taches/badge/`) ; 0 ou inconnu → `null` (pas de pastille).
 */
export function badgePersonnel(cleApp, { n } = {}) {
  if (cleApp === 'taches' && Number.isInteger(n) && n > 0) {
    return { valeur: n, label: 'Tâches du jour', unite: 'tâches' }
  }
  return null
}

// Cache module (par onglet) : { expire, badges } + la requête en vol, pour que
// deux montages rapprochés partagent le MÊME appel.
let cache = null
let enVol = null

/** Vide le cache — à la déconnexion, et par les tests. */
export function _resetBadgeCache() {
  cache = null
  enVol = null
}

// Poste partagé : les chiffres d'un compte ne passent jamais au suivant.
if (typeof window !== 'undefined') window.addEventListener(AUTH_LOGOUT_EVENT, _resetBadgeCache)

/** Normalise la réponse en `{ [cleApp]: {valeur, label, unite?} }`. */
export function indexerBadges(payload) {
  const liste = Array.isArray(payload?.badges) ? payload.badges : []
  const out = {}
  liste.forEach((b) => {
    if (!b?.app || typeof b.valeur !== 'number') return
    out[b.app] = { valeur: b.valeur, label: b.label || '', unite: b.unite || '' }
  })
  return out
}

/** chargerBadges — un seul appel en vol, résultat mis en cache TTL_MS. */
export function chargerBadges() {
  const maintenant = Date.now()
  if (cache && cache.expire > maintenant) return Promise.resolve(cache.badges)
  if (enVol) return enVol
  const requete = reportingApi.kpiBadges()
    .then((res) => {
      // Cache vidé entre-temps (déconnexion) : la réponse est celle du compte parti.
      if (enVol !== requete) return {}
      const badges = indexerBadges(res?.data)
      cache = { expire: Date.now() + TTL_MS, badges }
      return badges
    })
    .catch(() => ({})) // agrément, jamais une alarme
    .finally(() => { if (enVol === requete) enVol = null })
  enVol = requete
  return requete
}

/**
 * useAppBadges — `{ [cleApp]: {valeur, label, unite} }`, vide tant que la
 * réponse n'est pas là. Ne bloque JAMAIS le rendu de la grille.
 */
export function useAppBadges() {
  const [badges, setBadges] = useState(() => cache?.badges ?? {})
  // ADRG141 — `kpi-federes` est IsResponsableOrAdmin : un Viewer prendrait 403 à
  // chaque arrivée sur l'accueil. Store lu par son contexte (rendu sans store : on appelle).
  const auth = useContext(ReactReduxContext)?.store?.getState().auth
  const codes = auth?.permissions || []
  // ADRG144 — un rôle fin non admin exige aussi un code `reporting_*` (peut_lire_module).
  const roleFin = auth && auth.role !== 'admin' && (auth.role_nom || codes.length > 0)
  const autorise = !auth || (estResponsable(auth.role, auth.role_nom, codes)
    && (!roleFin || codes.some((c) => typeof c === 'string' && c.startsWith('reporting_'))))

  useEffect(() => {
    if (!autorise) return undefined
    let vivant = true
    chargerBadges().then((valeurs) => { if (vivant) setBadges(valeurs) })
    return () => { vivant = false }
  }, [autorise])

  // TCH124 — le badge personnel de Tâches : seulement avec le droit `taches_voir` (sinon le
  // serveur répondrait 403 à chaque arrivée sur l'accueil) ; il s'ajoute au fédéré sans l'écraser.
  const { n: tachesN } = useBadgeTaches({ actif: codes.includes('taches_voir') })
  const taches = badgePersonnel('taches', { n: tachesN })
  // Sans le droit, rien du cache partagé n'est servi (ni l'état déjà lu).
  const federes = autorise ? badges : {}
  return taches ? { ...federes, taches } : federes
}

export default useAppBadges
