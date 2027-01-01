import { useCallback, useEffect, useRef, useState } from 'react'
import api from '../../api/axios'
import reportingApi from '../../api/reportingApi'
import { cleDe } from './mots'

/* L5 H8 — « Approuvé · Annuler » : l'approbation attend 8 s avant de partir.
   Chaque ligne a son propre délai. Elle part aussitôt si l'écran est démonté ou
   si la page se cache ou se ferme ; une entrée est retirée AVANT l'envoi, elle
   ne peut donc pas partir deux fois. « Annuler » n'envoie rien. */

export const DELAI_ANNULATION_MS = 8000

// Envois partis mais sans réponse : une relecture de la file les attend, sinon
// elle réafficherait comme « à décider » une demande en train d'être approuvée.
const enVol = new Set()
export const envoisEnCours = () => (enVol.size ? Promise.allSettled([...enVol]) : null)

// Se déconnecter ou changer de société retire le droit d'envoyer : l'approbation
// passe AVANT ces deux requêtes. Un envoi sans réponse ne les retient pas plus
// de quatre secondes.
const FIN_DE_SESSION = /\/auth\/(logout|switch-company)\//
const ATTENTE_MAX_MS = 4000

export default function useEnvoiDiffere({ onEnvoye, onEchec }) {
  // clé -> { phase: 'attente' | 'envoi', fin }
  const [attentes, setAttentes] = useState({})
  const file = useRef(new Map()) // clé -> { item, minuteur }
  const rappels = useRef({ onEnvoye, onEchec })
  useEffect(() => { rappels.current = { onEnvoye, onEchec } })

  const oublier = useCallback((cle) => setAttentes((a) => {
    const reste = { ...a }
    delete reste[cle]
    return reste
  }), [])

  const envoyer = useCallback((cle, enQuittant) => {
    const entree = file.current.get(cle)
    if (!entree) return
    file.current.delete(cle)
    clearTimeout(entree.minuteur)
    setAttentes((a) => ({ ...a, [cle]: { phase: 'envoi' } }))
    const { item } = entree
    const appel = enQuittant
      ? reportingApi.approuverEnQuittant(item.source, item.id)
      : reportingApi.deciderApprobation(item.source, item.id, 'approuver', '')
    const suivi = appel.then(
      () => { oublier(cle); rappels.current.onEnvoye(item) },
      (err) => { oublier(cle); rappels.current.onEchec(item, err) },
    ).finally(() => enVol.delete(suivi))
    enVol.add(suivi)
  }, [oublier])

  const lancer = useCallback((item) => {
    const cle = cleDe(item)
    if (file.current.has(cle)) return
    file.current.set(cle, { item, minuteur: setTimeout(() => envoyer(cle, false), DELAI_ANNULATION_MS) })
    setAttentes((a) => ({ ...a, [cle]: { phase: 'attente', fin: Date.now() + DELAI_ANNULATION_MS } }))
  }, [envoyer])

  const annuler = useCallback((cle) => {
    const entree = file.current.get(cle)
    if (!entree) return
    clearTimeout(entree.minuteur)
    file.current.delete(cle)
    oublier(cle)
  }, [oublier])

  useEffect(() => {
    const enAttente = file.current
    const vider = () => [...enAttente.keys()].forEach((cle) => envoyer(cle, true))
    const siCachee = () => { if (document.visibilityState === 'hidden') vider() }
    window.addEventListener('pagehide', vider)
    const garde = api.interceptors.request.use(async (config) => {
      if (FIN_DE_SESSION.test(config.url || '')) {
        vider()
        await Promise.race([envoisEnCours(), new Promise((ok) => { setTimeout(ok, ATTENTE_MAX_MS) })])
      }
      return config
    })
    document.addEventListener('visibilitychange', siCachee)
    return () => {
      window.removeEventListener('pagehide', vider)
      api.interceptors.request.eject(garde)
      document.removeEventListener('visibilitychange', siCachee)
      vider()
    }
  }, [envoyer])

  return { attentes, lancer, annuler }
}
