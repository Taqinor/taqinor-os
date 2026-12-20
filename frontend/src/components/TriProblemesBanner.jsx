import { useEffect, useRef, useState } from 'react'
import { useSelector } from 'react-redux'
import api from '../api/axios'
import { isPortalUser } from '../features/portail/portalScope'

/* BPQ6 — Dead-man's switch du tri quotidien des problèmes. Le endpoint santé
   expose `dernier_tri_problemes` (ISO 8601, battement de cœur posé par la passe
   `tri=1` de la routine, BPQ4/BPQ8). Un superuser voit un bandeau si le tri n'a
   pas tourné depuis plus de 48 h : sans lui, une routine morte ne se remarque
   jamais.

   UN SEUL appel par chargement (ref), jamais périodique ; réservé aux
   superusers internes (jamais un compte portail : ShellGlobal.portail.test
   interdit tout endpoint interne). ADCG98 : `null` (clé PRÉSENTE) = le tri n'a
   JAMAIS tourné — l'alarme était muette en prod le 10/11 — donc bandeau
   « jamais tourné » (aussi quand Redis manque côté serveur : voulu). Échec
   réseau, clé absente, corps vide ou date illisible : AUCUN bandeau, jamais
   un toast. */

const SEUIL_HEURES = 48

/* Lot 64 — le bandeau est FIXE (hors flux) : il recouvre le haut de tout écran plein cadre. Sa hauteur est publiée sur <html> :
   `--bandeau-systeme-h` (px, absente sans bandeau) et `data-bandeau-systeme`. La coque de l'atelier de calepinage
   (50-coque-atelier.css) s'y cale ; sans bandeau, rien n'est posé et rien ne bouge. */
function usePublierHauteurBandeau(ref, actif) {
  useEffect(() => {
    const el = ref.current
    if (!actif || !el) return undefined
    const racine = document.documentElement
    const publier = () => {
      racine.style.setProperty('--bandeau-systeme-h', `${el.getBoundingClientRect().height}px`)
      racine.setAttribute('data-bandeau-systeme', '')
    }
    publier()
    const obs = typeof ResizeObserver === 'function' ? new ResizeObserver(publier) : null
    obs?.observe(el)
    return () => {
      obs?.disconnect()
      racine.style.removeProperty('--bandeau-systeme-h')
      racine.removeAttribute('data-bandeau-systeme')
    }
  }, [ref, actif])
}

function heuresDepuis(iso, maintenant = Date.now()) {
  const t = Date.parse(iso)
  if (!iso || Number.isNaN(t)) return null
  return Math.floor((maintenant - t) / 3600000)
}

export default function TriProblemesBanner() {
  const isAuthenticated = useSelector((s) => s.auth?.isAuthenticated)
  const superuser = useSelector((s) => (
    s.auth?.user?.is_superuser === true && !isPortalUser(s.auth?.user)
  ))
  const [message, setMessage] = useState(null)
  const fetchedRef = useRef(false)
  const bandeauRef = useRef(null)
  usePublierHauteurBandeau(bandeauRef, superuser && message !== null)

  useEffect(() => {
    if (!isAuthenticated || !superuser || fetchedRef.current) return
    fetchedRef.current = true
    const lire = (data) => {
      if (data && typeof data === 'object' && 'dernier_tri_problemes' in data
          && data.dernier_tri_problemes === null) {
        setMessage("Le tri quotidien des problèmes n'a jamais tourné.")
        return
      }
      const h = heuresDepuis(data?.dernier_tri_problemes)
      if (h !== null && h > SEUIL_HEURES) {
        setMessage(`Le tri quotidien des problèmes n'a pas tourné depuis ${h} h.`)
      }
    }
    api.get('/core/health/ready/', { suppressErrorToast: true })
      .then((res) => lire(res.data))
      // BPQ12 : beat arrêté ⇒ 503 « degraded », le corps garde la date du tri.
      .catch((err) => lire(err?.response?.data))
  }, [isAuthenticated, superuser])

  if (!superuser || message === null) return null
  return (
    <div
      ref={bandeauRef}
      role="status"
      data-testid="bandeau-tri-problemes"
      className="fixed inset-x-0 top-0 z-50 bg-amber-100 px-4 py-2 text-center text-sm text-amber-900"
    >
      {message}
    </div>
  )
}
